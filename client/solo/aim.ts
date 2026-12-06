import { DEFAULT_GRAVITY, FieldState, MAX_ANGLE, MIN_ANGLE, TankState } from "../../shared/protocol";
import { launch, stepShots, STEPS_PER_SECOND } from "../../shared/sim/shots";
import { createRandom, randomInteger } from "../../shared/sim/random";

export type Difficulty = "easy" | "normal" | "hard";
export type Aim = Pick<TankState, "angle" | "power">;
export interface Attempt extends Aim {
  target: number;
  impactX: number;
}

export interface AimRequest {
  field: FieldState;
  shooter: number;
  difficulty: Difficulty;
  weapon: string;
  seed: number;
  attempt?: Attempt;
}

const clamp = (n: number, min: number, max: number) => Math.round(Math.max(min, Math.min(n, max)));

export function chooseAim({ field, shooter, difficulty, weapon, seed, attempt }: AimRequest) {
  const tank = field.tanks.find(({ id }) => id === shooter);
  if (!tank || tank.energy <= 0) return null;
  const opponents = field.tanks.filter(({ id, energy }) => id !== shooter && energy > 0);
  const target =
    opponents.find(({ id }) => id === attempt?.target) ??
    opponents.reduce<TankState | undefined>(
      (nearest, other) => (!nearest || Math.abs(other.x - tank.x) < Math.abs(nearest.x - tank.x) ? other : nearest),
      undefined
    );
  if (!target) return null;

  const random = createRandom(seed);
  const direction = target.x >= tank.x ? 1 : -1;
  const maxPower = tank.energy * 10;
  const aim = (angle: number, power: number): Aim => ({
    angle: clamp(direction === 1 ? angle : 180 - angle, MIN_ANGLE, MAX_ANGLE),
    power: clamp(power, 0, maxPower)
  });
  const result = (shot: Aim) => ({ ...shot, target: target.id });
  if (difficulty === "easy") return result(aim(randomInteger(random, 22, 86), maxPower * (0.25 + 0.6 * random())));

  const distance = Math.abs(tank.x - target.x);
  // The power a distance takes grows with the square root of the gravity, and the time of the flight shrinks with it
  const heavier = Math.sqrt((field.gravity ?? DEFAULT_GRAVITY) / DEFAULT_GRAVITY);
  const estimate = 1000 * Math.sqrt(distance / (field.width * 3.125)) * heavier;
  if (difficulty === "normal") {
    const correction = attempt?.target === target.id ? (target.x - attempt.impactX) * direction : null;
    const elevation = attempt && correction !== null ? (direction === 1 ? attempt.angle : 180 - attempt.angle) : 52;
    const power =
      attempt && correction !== null ? attempt.power + Math.max(-180, Math.min(180, correction * 0.55)) : estimate;
    return result(aim(elevation + randomInteger(random, -5, 7), power + randomInteger(random, -42, 42)));
  }

  // Each test shot gets its own terrain and tanks. Any terrain changes from a candidate are discarded.
  const score = (candidate: Aim) => {
    const copy = {
      ...field,
      terrain: field.terrain.map((column) => [...column]),
      tanks: field.tanks.map((t) => ({ ...t }))
    };
    let shots = [launch({ ...tank, ...candidate }, 1, weapon)];
    let closest = Infinity;
    let hit = 0;
    for (let i = 0; i < (STEPS_PER_SECOND * 9) / Math.min(1, heavier) && shots.length; i++) {
      const next = stepShots(copy, shots);
      shots = next.shots;
      for (const event of next.events) {
        if (event.event === "explode") closest = Math.min(closest, Math.hypot(event.x - target.x, event.y - target.y));
        if (event.event === "damage" && event.id === target.id) hit += event.amount;
        if (event.event === "damage" && event.id === shooter) hit -= 3 * event.amount;
      }
    }
    return hit * 8 - Math.min(closest, field.width);
  };
  let best = aim(55, estimate);
  let bestScore = score(best);
  const consider = (candidate: Aim) => {
    const value = score(candidate);
    if (value > bestScore) {
      best = candidate;
      bestScore = value;
    }
  };
  for (const angle of [18, 30, 42, 54, 66, 76, 84]) {
    for (const scale of [0.55, 0.8, 1, 1.2, 1.5, 2]) consider(aim(angle, estimate * scale));
  }
  const elevation = direction === 1 ? best.angle : 180 - best.angle;
  const power = best.power;
  for (const angle of [-5, 0, 5]) {
    for (const offset of [-45, -20, 0, 20, 45]) consider(aim(elevation + angle, power + offset));
  }
  return result(
    aim(
      (direction === 1 ? best.angle : 180 - best.angle) + randomInteger(random, -2, 2),
      best.power + randomInteger(random, -14, 14)
    )
  );
}
