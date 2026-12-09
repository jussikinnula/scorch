import { DEFAULT_GRAVITY, FieldState, MAX_ANGLE, MIN_ANGLE, TankState } from "../../shared/protocol";
import { TANK_HEIGHT, widthOf } from "../../shared/sim/field";
import {
  gravityOf,
  launch,
  SPEED_PER_POWER,
  stepShots,
  STEPS_PER_SECOND,
  turretTip,
  WALL_BOUNCE
} from "../../shared/sim/shots";
import { createRandom, Random, randomInteger } from "../../shared/sim/random";

/**
 * The kinds of computer players of the original, from the weakest to the strongest. How each aims is our reading
 * of what the manual tells of it: nothing of it was measured (docs/ORIGINAL.md, "The computer players").
 */
export const COMPUTER_KINDS = ["moron", "shooter", "poolshark", "tosser", "chooser", "spoiler", "cyborg"] as const;
export type ComputerKind = (typeof COMPUTER_KINDS)[number];
/** What an opponent can be set to: a kind, or Unknown, which is one of the kinds by chance and does not tell which. */
export type ComputerChoice = ComputerKind | "unknown";

/** The names of the original. */
export const KIND_NAMES: Record<ComputerChoice, string> = {
  moron: "Moron",
  shooter: "Shooter",
  poolshark: "Poolshark",
  tosser: "Tosser",
  chooser: "Chooser",
  spoiler: "Spoiler",
  cyborg: "Cyborg",
  unknown: "Unknown"
};

/** The kinds that try their shots out with the simulation, which takes time: they think in a worker when there is one. */
export const SIMULATES: readonly ComputerKind[] = ["poolshark", "chooser", "spoiler", "cyborg"];

/** The kind each opponent is: an Unknown becomes one of the seven by chance, the others are what they were set to. */
export const drawKinds = (choices: readonly ComputerChoice[], random: Random): ComputerKind[] =>
  choices.map((choice) =>
    choice === "unknown" ? COMPUTER_KINDS[Math.floor(random() * COMPUTER_KINDS.length)] : choice
  );

export type Aim = Pick<TankState, "angle" | "power">;
export interface Attempt extends Aim {
  target: number;
  impactX: number;
}

export interface AimRequest {
  field: FieldState;
  shooter: number;
  kind: ComputerKind;
  weapon: string;
  seed: number;
  attempt?: Attempt;
  /** For a Cyborg: the id of the player who leads the game, when someone does. */
  leader?: number;
  /** For a Cyborg: the ids of the players whose shots have hurt it in this round. */
  attackers?: number[];
  /** In a game of teams: the ids of the players on its side, whose tanks it does not aim at and tries not to hit. */
  allies?: number[];
  /**
   * Whether the shots may be tried out with the simulation, which takes time. When not, a kind that would try
   * its shots out corrects them shot by shot instead, as a Tosser. They may when it is not told.
   */
  simulate?: boolean;
}

const clamp = (n: number, min: number, max: number) => Math.round(Math.max(min, Math.min(n, max)));

/** Whether there is dirt at a point of the field. */
function isDirt(field: FieldState, x: number, y: number) {
  const column = field.terrain[Math.round(x)];
  if (!column) return false;
  for (let i = 0; i + 1 < column.length; i += 2) if (y >= column[i] && y < column[i + 1]) return true;
  return false;
}

/** Whether a straight line from the turret of a tank to the middle of another is free of dirt: a straight line of fire. */
export function hasLineOfFire(field: FieldState, tank: TankState, target: TankState) {
  const from = { x: tank.x, y: tank.y - TANK_HEIGHT - 2 };
  const to = { x: target.x, y: target.y - TANK_HEIGHT / 2 };
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 3);
  for (let i = 1; i < steps; i++) {
    const x = from.x + ((to.x - from.x) * i) / steps;
    // The dirt the tanks themselves stand in does not count
    if (Math.abs(x - tank.x) <= widthOf(tank) / 2 || Math.abs(x - target.x) <= widthOf(target) / 2) continue;
    if (isDirt(field, x, from.y + ((to.y - from.y) * i) / steps)) return false;
  }
  return true;
}

/** How often the hand of a Spoiler or a Cyborg slips, so that the shot is a little off: they hit nearly every time, not every time. */
const SPOILER_SLIPS = 0.1;

/** How fast a shot goes up at the least, in pixels a second, when its turning down in one step tells that the top of the field threw it back. */
const BOUNCE_LEAST = 30;

/** How much a Cyborg wants to shoot at a tank that leads the game, and at one that has hurt it, beside how weak the tank is (0 to 1). */
const LEADER_WEIGHT = 0.4;
const ATTACKER_WEIGHT = 0.5;

/**
 * The tank a computer player shoots at. A Cyborg goes for the tanks that are weak, that lead the game or that
 * have attacked it; the others keep to the one they shot at last, and begin with the nearest.
 */
function chooseTarget({ field, shooter, kind, attempt, leader, attackers, allies }: AimRequest, tank: TankState) {
  const opponents = field.tanks.filter(({ id, energy }) => id !== shooter && energy > 0 && !allies?.includes(id));
  const nearer = (a: TankState, b: TankState) => Math.abs(a.x - tank.x) < Math.abs(b.x - tank.x);
  if (kind === "cyborg") {
    const wanted = (other: TankState) =>
      (100 - other.energy) / 100 +
      (other.id === leader ? LEADER_WEIGHT : 0) +
      (attackers?.includes(other.id) ? ATTACKER_WEIGHT : 0);
    return opponents.reduce<TankState | undefined>((best, other) => {
      if (!best) return other;
      const difference = wanted(other) - wanted(best);
      return difference > 0 || (difference === 0 && nearer(other, best)) ? other : best;
    }, undefined);
  }
  return (
    opponents.find(({ id }) => id === attempt?.target) ??
    opponents.reduce<TankState | undefined>(
      (nearest, other) => (!nearest || nearer(other, nearest) ? other : nearest),
      undefined
    )
  );
}

export function chooseAim(request: AimRequest) {
  const { field, shooter, kind, weapon, seed, attempt, allies, simulate = true } = request;
  const tank = field.tanks.find(({ id }) => id === shooter);
  if (!tank || tank.energy <= 0) return null;
  const target = chooseTarget(request, tank);
  if (!target) return null;

  const random = createRandom(seed);
  const direction = target.x >= tank.x ? 1 : -1;
  const maxPower = tank.energy * 10;
  /** An aim from an elevation above the ground towards the target (over 90: away from it) and a power. */
  const aim = (angle: number, power: number): Aim => ({
    angle: clamp(direction === 1 ? angle : 180 - angle, MIN_ANGLE, MAX_ANGLE),
    power: clamp(power, 0, maxPower)
  });
  const elevationOf = (shot: Aim) => (direction === 1 ? shot.angle : 180 - shot.angle);
  const result = (shot: Aim) => ({ ...shot, target: target.id });
  const distance = Math.abs(tank.x - target.x);
  // The power a distance takes grows with the square root of the gravity, and the time of the flight shrinks with it
  const heavier = Math.sqrt((field.gravity ?? DEFAULT_GRAVITY) / DEFAULT_GRAVITY);
  const estimate = 1000 * Math.sqrt(distance / (field.width * 3.125)) * heavier;

  /** Moron: an angle and a power by chance, towards the target. */
  const moron = () => aim(randomInteger(random, 22, 86), maxPower * (0.25 + 0.6 * random()));

  /**
   * Shooter: a low, flat and hard shot along the straight line of fire, with the gravity counted and the wind
   * not. Null when the target is too far for such a shot.
   */
  const direct = (): Aim | null => {
    const gravity = gravityOf(field);
    const hard = Math.min(maxPower, 1000) * 0.9 * SPEED_PER_POWER;
    const offset = (elevation: number) => {
      const tip = turretTip({ ...tank, angle: direction === 1 ? elevation : 180 - elevation });
      return { x: Math.abs(target.x - tip.x), up: tip.y - (target.y - TANK_HEIGHT / 2) };
    };
    const { x, up } = offset(0);
    const reach = hard ** 4 - gravity * (gravity * x * x + 2 * up * hard * hard);
    if (x < 1 || reach < 0) return null;
    // The lower of the two angles that reach the target at that speed, and then the power that the whole degrees take
    const elevation = Math.max(
      0,
      Math.ceil((Math.atan((hard * hard - Math.sqrt(reach)) / (gravity * x)) * 180) / Math.PI)
    );
    for (let lift = 0; lift < 4; lift++) {
      const radians = ((elevation + lift) * Math.PI) / 180;
      const at = offset(elevation + lift);
      const rise = at.x * Math.tan(radians) - at.up;
      if (rise <= 0) continue;
      const speed = Math.sqrt((gravity * at.x * at.x) / (2 * Math.cos(radians) ** 2 * rise));
      if (speed / SPEED_PER_POWER <= maxPower) return aim(elevation + lift, speed / SPEED_PER_POWER);
    }
    return null;
  };

  /**
   * Tries a shot out on a copy of the field and tells how good it was: the damage to the target counts most, the
   * damage to the tank itself against it, and otherwise how near the target it went off. Each test shot gets its
   * own terrain and tanks: any terrain changes from a candidate are discarded.
   */
  const score = (view: FieldState, candidate: Aim) => {
    const copy = {
      ...view,
      terrain: view.terrain.map((column) => [...column]),
      tanks: view.tanks.map((t) => ({ ...t }))
    };
    let shots = [launch({ ...tank, ...candidate }, 1, weapon)];
    let closest = Infinity;
    let hit = 0;
    let bounced = false;
    for (let i = 0; i < (STEPS_PER_SECOND * 9) / Math.min(1, heavier) && shots.length; i++) {
      const before = shots[0];
      const next = stepShots(copy, shots);
      shots = next.shots;
      // Thrown back by a wall: it turns round sideways, or comes down from the top without having slowed to a stop
      const after = shots.find(({ id }) => id === before.id);
      if (after && (after.vx * before.vx < 0 || (before.vy < -BOUNCE_LEAST && after.vy > 0))) bounced = true;
      for (const event of next.events) {
        if (event.event === "explode") closest = Math.min(closest, Math.hypot(event.x - target.x, event.y - target.y));
        if (event.event === "damage" && event.id === target.id) hit += event.amount;
        // What a shot would do to the tank itself counts against it, and so does what it would do to a teammate
        if (event.event === "damage" && (event.id === shooter || allies?.includes(event.id))) hit -= 3 * event.amount;
      }
    }
    return { value: hit * 8 - Math.min(closest, field.width), hit, bounced };
  };

  /** The best of some shots and of those near it, tried out on a view of the field: nearer and nearer, down to a degree and a few units of power. */
  const search = (view: FieldState, candidates: Aim[], offWalls = false) => {
    const tryOut = (candidate: Aim) => {
      const tried = score(view, candidate);
      // When only the shots off the walls will do, any of them is better than any other shot
      return offWalls && !tried.bounced ? { ...tried, value: tried.value - 1e6, hit: 0 } : tried;
    };
    let best = candidates[0];
    let found = tryOut(best);
    const consider = (candidate: Aim) => {
      const tried = tryOut(candidate);
      if (tried.value > found.value) {
        best = candidate;
        found = tried;
      }
    };
    candidates.slice(1).forEach(consider);
    for (const [angles, powers] of [
      [5, 45],
      [5, 20],
      [2, 12],
      [1, 6],
      [1, 3]
    ]) {
      const elevation = elevationOf(best);
      const power = best.power;
      for (const angle of [-angles, 0, angles]) {
        for (const offset of [-powers, 0, powers]) consider(aim(elevation + angle, power + offset));
      }
    }
    return { best, hit: found.hit };
  };

  /**
   * Poolshark: a shot off the walls, when they throw a shot back. It tries flat and steep shots both ways, with
   * the walls and the gravity but without the wind, and takes the one off a wall that hurts the target most. Null
   * when the walls do not rebound or no such shot hits.
   */
  const bank = (): Aim | null => {
    if (!simulate || WALL_BOUNCE[field.walls] === undefined) return null;
    const candidates: Aim[] = [];
    for (let angle = 5; angle <= 175; angle += 5) {
      for (const scale of [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]) {
        candidates.push(aim(angle, Math.min(maxPower, 1000) * scale));
      }
    }
    const { best, hit } = search({ ...field, wind: 0, viscosity: 0 }, candidates, true);
    return hit > 0 ? best : null;
  };

  /**
   * Tosser: starts as a Moron, and then corrects the shot before by where it came down. The distance of a shot
   * grows with the square of its power, so the power is changed by that; a shot that is short at full power
   * changes its angle.
   */
  const toss = (): Aim => {
    if (!attempt || attempt.target !== target.id) return moron();
    const reached = (attempt.impactX - tank.x) * direction;
    const short = reached < distance;
    let elevation = elevationOf(attempt);
    if (short && attempt.power >= maxPower - 1) {
      elevation += elevation < 45 ? 8 : elevation > 55 ? -8 : randomInteger(random, -5, 5);
    }
    const wanted = reached > 20 ? attempt.power * Math.sqrt(distance / reached) : attempt.power + 180;
    const power = attempt.power + Math.max(-180, Math.min(180, wanted - attempt.power));
    return aim(elevation, power + randomInteger(random, -12, 12));
  };

  /**
   * Spoiler: tries its shots out with the wind, the gravity, the walls and the dirt, and takes the best. Now and
   * then its hand slips. It does not know that viscous air slows a shot down, as the manual says: its shots fall
   * short in such air.
   */
  const spoil = (): Aim => {
    const candidates = [aim(55, estimate)];
    for (const angle of [18, 30, 42, 54, 66, 76, 84]) {
      for (const scale of [0.55, 0.8, 1, 1.2, 1.5, 2]) candidates.push(aim(angle, estimate * scale));
    }
    const { best } = search({ ...field, viscosity: 0 }, candidates);
    if (random() >= SPOILER_SLIPS) return best;
    return aim(elevationOf(best) + randomInteger(random, -2, 2), best.power + randomInteger(random, -14, 14));
  };

  const sight = () => (hasLineOfFire(field, tank, target) ? direct() : null);
  switch (kind) {
    case "moron":
      return result(moron());
    case "shooter":
      // Without a straight line of fire it is no better than a Moron
      return result(sight() ?? moron());
    case "poolshark":
      return result(sight() ?? bank() ?? moron());
    case "tosser":
      return result(toss());
    case "chooser":
      // The straight shot when there is a line of fire, the walls when they help, and otherwise shot by shot
      return result(sight() ?? bank() ?? toss());
    default:
      return result(simulate ? spoil() : toss());
  }
}
