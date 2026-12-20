import { FieldState, SHOTS_INTERVAL, ShotState, TankState, TerrainChange } from "../../shared/protocol";
import { SHIELD_RADIUS, shieldMiddle, TANK_HEIGHT, widthOf } from "../../shared/sim/field";
import {
  damageOnShield,
  damageTo,
  fallSeconds,
  funkyFlight,
  funkyRise,
  funkyUp,
  onShield,
  ORIGINAL_SCALE,
  SPEED_PER_POWER
} from "../../shared/sim/shots";
import { applyTerrainOp, Terrain } from "../../shared/sim/terrain";
import { findWeapon, WeaponKind } from "../../shared/weapons";
import type { Landing } from "../components/fallDust";

/**
 * Which sounds the things that happen on the playing field make, from what the server tells of the
 * projectiles, the explosions, the dirt and the tanks. The server does not say that a tank fired,
 * fell or was destroyed, or that something landed: these are told from how the list of the
 * projectiles and the tanks change.
 */

/** How far from the top of a tank a projectile can be when it is first told and still have been fired from that tank, in pixels. */
const LAUNCH_REACH = 80;
/** The kinds of weapons whose going off is an explosion to the ear. The rest dig, fill or only flash. */
const EXPLOSIVE: WeaponKind[] = ["blast", "mirv", "leapfrog", "funky", "roller", "sandhog"];
/** An explosion smaller than this, in pixels, is only the flash of where something started to dig. */
const LEAST_EXPLOSION = 16;

/**
 * The weapons of the shots that were fired between two tellings of the projectiles: the new ones that
 * are at a tank. The warheads of a weapon that splits in the air are new too, but they are far from the tanks.
 */
export function launched(before: ShotState[], now: ShotState[], tanks: { x: number; y: number }[]) {
  return launchedShots(before, now, tanks).map((shot) => shot.weapon);
}

/** The shots that were fired between two tellings of the projectiles (see launched), with where they are. */
export function launchedShots(before: ShotState[], now: ShotState[], tanks: { x: number; y: number }[]) {
  return now.filter(
    (shot) =>
      shot.part === undefined &&
      !before.some((earlier) => earlier.id === shot.id) &&
      tanks.some((tank) => Math.hypot(shot.x - tank.x, shot.y - tank.y) <= LAUNCH_REACH)
  );
}

/**
 * The sounds a weapon can be fired with. There is one for each sort of weapon and not for each weapon:
 * - pop: the smallest missiles.
 * - shot: the ordinary ones, and what is not known.
 * - heavy: the large missiles and the nuclear weapons.
 * - cluster: what splits, leaps or throws bombs (MIRV, Death's Head, Leap Frog, Funky Bomb).
 * - roller: the rollers.
 * - earth: what digs, fills or moves dirt.
 * - napalm: what burns.
 * - tracer: the tracers, which do nothing.
 * - none: the energy weapons and the charges, which are not thrown and have the sound of what they do.
 */
export type LaunchSound = "pop" | "shot" | "heavy" | "cluster" | "roller" | "earth" | "napalm" | "tracer" | "none";

/** A missile whose explosion is at most this large is fired with a pop, in pixels of the original: a Baby Missile. */
const POP_RADIUS = 10;
/** A missile whose explosion is larger than this is a heavy one, in pixels of the original: the nuclear weapons. */
const HEAVY_RADIUS = 20;

const LAUNCH_SOUNDS: Record<Exclude<WeaponKind, "blast">, LaunchSound> = {
  mirv: "cluster",
  leapfrog: "cluster",
  funky: "cluster",
  roller: "roller",
  dirt: "earth",
  riot: "earth",
  digger: "earth",
  sandhog: "earth",
  liquid: "earth",
  disrupter: "earth",
  napalm: "napalm",
  tracer: "tracer",
  charge: "none",
  plasma: "none",
  laser: "none"
};

/** The sound a weapon is fired with: by what kind of a weapon it is, and of a missile by how large it is. */
export function launchSound(weapon: string): LaunchSound {
  const found = findWeapon(weapon);
  if (!found) return "shot";
  if (found.kind !== "blast") return LAUNCH_SOUNDS[found.kind];
  return found.radius <= POP_RADIUS ? "pop" : found.radius <= HEAVY_RADIUS ? "shot" : "heavy";
}

/**
 * The explosions of destroyed tanks among the projectiles that are new now. One is told for a moment as a projectile at its
 * tank before it goes off, but nothing was fired and nothing lands: it is not heard as a shot (issue 315). Its tank may
 * have fallen since the explosion was set.
 *
 * @returns Their ids.
 */
export function deathShots(before: ShotState[], now: ShotState[], tanks: TankState[]) {
  return now
    .filter(
      (shot) =>
        shot.part === undefined &&
        !before.some((earlier) => earlier.id === shot.id) &&
        tanks.some(
          (tank) => tank.energy <= 0 && Math.abs(shot.x - tank.x) <= 4 && Math.abs(shot.y - tank.y) <= LAUNCH_REACH
        )
    )
    .map((shot) => shot.id);
}

/**
 * How many projectiles ended on the field between two tellings: those that are gone and were last
 * over the field. One that flew out past a side or fell under the field is not among them.
 */
export function landed(before: ShotState[], now: ShotState[], field: { width: number; height: number }) {
  return landedShots(before, now, field).length;
}

/** The projectiles that ended on the field between two tellings (see landed), as they were last told. */
export function landedShots(before: ShotState[], now: ShotState[], field: { width: number; height: number }) {
  return before.filter(
    (shot) =>
      !now.some((later) => later.id === shot.id) && shot.x >= 0 && shot.x <= field.width && shot.y < field.height - 4
  );
}

/**
 * The bombs that a weapon has just thrown (a Funky Bomb): those that are in the air now and were not when the
 * projectiles were last told. Each is heard as it leaves.
 */
export function thrown(before: ShotState[], now: ShotState[]) {
  return now.filter(
    (shot) => shot.part !== undefined && !shot.landed && !before.some((earlier) => earlier.id === shot.id)
  );
}

/**
 * Where the shots that were fired between two tellings of the projectiles left from: the height of the top of the
 * tank that the first of them is at, in pixels of the field. Null when none was fired.
 */
export function leftFrom(before: ShotState[], now: ShotState[], tanks: { x: number; y: number }[]) {
  for (const shot of now) {
    if (shot.part !== undefined || before.some((earlier) => earlier.id === shot.id)) continue;
    const tank = tanks.find((candidate) => Math.hypot(shot.x - candidate.x, shot.y - candidate.y) <= LAUNCH_REACH);
    if (tank) return tank.y;
  }
  return null;
}

/** For how many pixels of the original that a thrown bomb rises its chirp sweeps up and down once: measured. */
export const CHIRP_RISE = 30;

/**
 * The chirp of a bomb that a Funky Bomb has just thrown: how long the bomb is in the air, in seconds, and how many
 * times its chirp sweeps up and down on the way, the more the higher the bomb rises. In the original a bomb that
 * rose 43 pixels swept twice and one that rose 150 five times (docs/ORIGINAL.md, "Sounds").
 *
 * @param y The height the Funky Bomb went off at, in pixels of the field.
 */
export function chirp(field: Pick<FieldState, "height" | "gravity">, y: number) {
  const up = funkyUp(field, y);
  const sweeps = Math.max(1, Math.round(funkyRise(field, up) / ORIGINAL_SCALE / CHIRP_RISE));
  return { time: funkyFlight(field, up), sweeps };
}

export type ExplosionSound = "nuke" | "plasma" | "funky" | "explosion" | "dirt" | "click";

/**
 * The sound of something that went off: the roar of a nuclear weapon, the crackle of a Plasma Blast, the jumping
 * tones of a ball of a Funky Bomb, the rumble of an explosion, the thud of dirt that lands, or the click of what
 * does not explode. The last, large ball of a Funky Bomb roars as a nuclear weapon does: in the original it
 * growls as a Baby Nuke, and so it has the sound that a Baby Nuke has here (docs/ORIGINAL.md, "Sounds").
 *
 * @param last Whether it is the last, large ball of a Funky Bomb (isFunkyLast).
 */
export function explosionSound(weapon: string, radius: number, last = false): ExplosionSound {
  const found = findWeapon(weapon);
  const kind = found?.kind;
  if (weapon === "baby-nuke" || weapon === "nuke") return "nuke";
  if (kind === "funky") return last ? "nuke" : "funky";
  if (kind === "plasma") return "plasma";
  // What throws dirt: the dirt weapons, Liquid Dirt and a Dirt Charge
  if (kind === "dirt" || kind === "liquid" || found?.dirt) return "dirt";
  return kind && EXPLOSIVE.includes(kind) && radius >= LEAST_EXPLOSION ? "explosion" : "click";
}

/** The sounds of the explosions that hit: what digs, throws dirt or only flashes does not, and plasma is no blast. */
const HITTING: ExplosionSound[] = ["explosion", "nuke", "funky"];

/**
 * Whether an explosion went off on a tank, as a projectile that strikes it does: on its body, where the simulation
 * stops a projectile at a tank (`hitsTank` in shared/sim/shots.ts), and not beside it. The simulation tells where
 * an explosion is in whole pixels, which keeps one on the body on it: the middle and the half width of a tank are
 * whole pixels too. A roller that reaches a tank goes off on the ground under it, which on a slope is lower than the
 * tank by as much as the height of a tank (`rollShot`).
 */
export function onTank({ x, y, weapon }: { x: number; y: number; weapon: string }, tank: TankState) {
  const below = findWeapon(weapon)?.kind === "roller" ? TANK_HEIGHT : 0;
  return Math.abs(x - tank.x) <= widthOf(tank) / 2 && y >= tank.y - TANK_HEIGHT && y <= tank.y + below;
}

/**
 * What an explosion hits, at the moment it goes off: the most energy it takes from a tank, whether it reaches a
 * shield, and where the tank is that it hurts the most, or else whose shield it reaches (x, undefined when none). The
 * server takes the energy only when the explosion has faded, so that nothing is seen to be hurt before that, but a
 * hit is heard together with the explosion: so it is told here as the server reckons it (`blastDamage`).
 *
 * Of a tank that the projectile struck itself (onTank) it tells also how much energy it takes, and where that tank
 * is (direct): only such a tank clangs, not one that the blast only reaches (issue 474). The charges of a Sandhog
 * dig their way to a tank, and do not strike it. The last, large ball of a Funky Bomb goes off where the Funky Bomb
 * came down, which may be on a tank: but it was not thrown at it, and the Funky Bomb that struck it clanged already.
 *
 * @param by The id of the one who fired, whose own shield does not stop it. Undefined when it is not known.
 * @param last Whether it is the last, large ball of a Funky Bomb (isFunkyLast).
 */
export function blastHits(
  { x, y, radius, weapon }: { x: number; y: number; radius: number; weapon: string },
  tanks: TankState[],
  by?: number,
  last = false
): { damage: number; shield: boolean; x?: number; direct?: { damage: number; x: number } } {
  let damage = 0;
  let shield = false;
  let hit: number | undefined;
  let shielded: number | undefined;
  let direct: { damage: number; x: number } | undefined;
  const most = findWeapon(weapon)?.damage ?? 0;
  if (most <= 0 || !HITTING.includes(explosionSound(weapon, radius))) return { damage, shield };
  // The charges of a sandhog go through a shield
  const through = findWeapon(weapon)?.kind === "sandhog";
  for (const tank of tanks) {
    if (tank.energy <= 0) continue;
    const stops = tank.shield > 0 && tank.id !== by && !through;
    const taken =
      stops && onShield(tank, x, y, by ?? -1)
        ? damageOnShield(tank, x, y, radius, most)
        : damageTo(tank, x, y, radius, most);
    if (stops && taken > 0) {
      shield = true;
      shielded ??= tank.x;
    }
    const left = stops ? taken - tank.shield : taken;
    if (left > damage) {
      damage = left;
      hit = tank.x;
    }
    if (left > 0 && !through && !last && left > (direct?.damage ?? 0) && onTank({ x, y, weapon }, tank)) {
      direct = { damage: left, x: tank.x };
    }
  }
  return { damage, shield, x: hit ?? shielded, ...(direct ? { direct } : {}) };
}

/** A tank that came down less than this, in pixels, did not fall: it sank with the ground or took a step downhill. */
const LEAST_FALL = 8;

/** What is heard of a tank, from how it changed between two tellings of the tanks: of which tank, by its id. */
export type TankSound = { id: number } &
  /** It fell: how far, in pixels. */
  (
    | { sound: "fall"; drop: number }
    | { sound: "destroyed" }
    /** An explosion took some of its shield. */
    | { sound: "shield-hit" }
    /** Its shield is gone: how much damage it took when it was put up. */
    | { sound: "shield-down"; strength: number }
    /** It has a new shield, or another one: how much damage it takes. */
    | { sound: "shield-up"; strength: number }
    /** A battery gave it some of its energy back. */
    | { sound: "battery" }
    /** It drove a step with its fuel, or slid down from one. */
    | { sound: "drive" }
    /** Its Force Shield threw a projectile back. */
    | { sound: "bounce" }
    /** Its Mag Deflector pushed a projectile away. */
    | { sound: "push" }
  );

/**
 * What is heard of the tanks between two tellings of them. The server does not say what happened to a
 * tank, only how the tank is now: so a tank that is lower fell, one that lost its last energy was
 * destroyed, and a shield that is weaker was hit. In the same way one that is at another place drove there, one whose
 * shield is stronger or another one has put it up, and one with more energy has used a battery: nothing else moves a
 * tank sideways, and nothing else gives it a shield or energy in a round.
 *
 * A shield loses of itself in an explosion, and when it turns a projectile away. The two are told apart
 * by whether something went off since the tanks were last told. A plain shield that grew weaker with
 * nothing going off is not heard here: it stopped a projectile, which the server tells only later, with
 * the next change (see `absorbed`), or its player took it down.
 *
 * @param blast Whether something exploded, burned or struck since the tanks were last told.
 */
export function tankSounds(before: TankState[], now: TankState[], blast: boolean): TankSound[] {
  const sounds: TankSound[] = [];
  for (const tank of now) {
    const was = before.find((candidate) => candidate.id === tank.id);
    if (!was) continue;
    if (was.energy > 0 && tank.energy <= 0) sounds.push({ sound: "destroyed", id: tank.id });
    if (tank.y - was.y >= LEAST_FALL) sounds.push({ sound: "fall", drop: tank.y - was.y, id: tank.id });
    if (tank.energy > 0) {
      if (tank.x !== was.x) sounds.push({ sound: "drive", id: tank.id });
      if (was.energy > 0 && tank.energy > was.energy) sounds.push({ sound: "battery", id: tank.id });
      if (tank.shield > 0 && (tank.shield > was.shield || tank.shieldMax !== was.shieldMax)) {
        sounds.push({ sound: "shield-up", strength: tank.shieldMax, id: tank.id });
      }
    }
    // A shield that is weaker and still the same one, or gone. A weaker one put up in its place is not a hit
    const gone = tank.shield <= 0;
    if (was.shield <= 0 || tank.shield >= was.shield || (!gone && tank.shieldMax !== was.shieldMax)) continue;
    const turns = was.deflects || was.repels;
    if (!blast && !turns) continue;
    if (!blast) sounds.push({ sound: was.deflects ? "bounce" : "push", id: tank.id });
    if (gone) sounds.push({ sound: "shield-down", strength: was.shieldMax, id: tank.id });
    else if (blast) sounds.push({ sound: "shield-hit", id: tank.id });
  }
  return sounds;
}

/** How long a tank is shown falling a distance, in seconds: it falls as the field draws it (fallTanks). */
export const fallTime = fallSeconds;

/** How much further than it last flew between two tellings a projectile that is gone may have been from the shield that stopped it. */
const ABSORB_REACH = 1.5;

/**
 * How many projectiles a plain shield stopped between two tellings: those that are gone and were
 * flying into the shield of another tank, one that neither throws back nor pushes away. The server
 * tells of this only that the projectile is gone, with no explosion. It is a guess from where the
 * projectile was going: one that is told only once before it is gone is not counted.
 *
 * @param earlier The projectiles as they were told before `before`.
 */
export function absorbed(earlier: ShotState[], before: ShotState[], now: ShotState[], tanks: TankState[]) {
  return before.filter((shot) => {
    if (shot.landed || now.some((later) => later.id === shot.id)) return false;
    const from = earlier.find((old) => old.id === shot.id);
    if (!from) return false;
    const way = { x: (shot.x - from.x) * ABSORB_REACH, y: (shot.y - from.y) * ABSORB_REACH };
    const length = way.x * way.x + way.y * way.y || 1;
    return tanks.some((tank) => {
      if (tank.energy <= 0 || tank.shield <= 0 || tank.deflects || tank.repels || tank.id === shot.owner) return false;
      // The nearest the projectile came to the middle of the shield on the way it was going
      const middle = shieldMiddle(tank);
      const along = Math.max(0, Math.min(1, ((middle.x - shot.x) * way.x + (middle.y - shot.y) * way.y) / length));
      return Math.hypot(shot.x + way.x * along - middle.x, shot.y + way.y * along - middle.y) <= SHIELD_RADIUS + 1;
    });
  }).length;
}

/** How much of a column that falls moves, and how far its top comes down: all but the pile on the bottom. */
function landingOf(column: number[], x: number, height: number): Landing {
  let dirt = 0;
  for (let i = 0; i + 1 < column.length; i += 2) dirt += column[i + 1] - column[i];
  const resting = column.length >= 2 && column[column.length - 1] === height ? height - column[column.length - 2] : 0;
  return { x, amount: dirt - resting, drop: height - dirt - column[0] };
}

/**
 * Makes changes to a terrain, and to the marks of its burnt dirt when it has any, and tells in how many columns
 * dirt fell when it settled: those that had dirt with nothing under it. The terrain and the marks are changed, and
 * the columns where dirt fell are added to `fallen`, when it is given.
 */
export function settleDirt(
  terrain: Terrain,
  changes: TerrainChange[],
  height: number,
  burnt?: Terrain,
  /** Whether the field has a ceiling, which does not fall: it is not counted. */
  ceiling = false,
  fallen?: number[],
  /** How much fell in each of those columns and how far, for the dust where it lands (fallDust.ts). */
  landings?: Landing[]
) {
  let fell = 0;
  for (const change of changes) {
    if (change.op === "settle") {
      terrain.forEach((column, x) => {
        const rest = ceiling && column[0] === 0 ? column.slice(2) : column;
        if (rest.length > 2 || (rest.length === 2 && rest[1] !== height)) {
          fell++;
          fallen?.push(x);
          if (landings) landings.push(landingOf(rest, x, height));
        }
      });
    }
    applyTerrainOp(terrain, change, height, burnt, ceiling);
  }
  return fell;
}

/**
 * The flight tone of the original, measured (docs/ORIGINAL.md, "Sounds"): 1,010 Hz as a shot leaves, and 7.94 Hz
 * more for each of its pixels that the shot is above where it left, as much less for each pixel below.
 */
export const FLIGHT_START = 1010;
export const FLIGHT_PER_PIXEL = 7.94;
/**
 * The lowest and the highest the flight tone goes, in hertz, for a shot far below or far above where it left. Our
 * own values: the original was measured from 564 to 2,777 Hz.
 */
export const FLIGHT_LEAST = 75;
export const FLIGHT_MOST = 6000;

/**
 * The pitch of the flight tone, in hertz, as in the original with Flight Sounds at Pos: it follows how high the
 * shot is above where it left. Null when nothing flies. With several in the air it follows the highest: it has
 * one voice. What has landed and digs or rolls has no tone, nor do the bombs a weapon threw, which have a sound
 * of their own.
 *
 * @param from The height the shot left from, in pixels of the field: the top of the tank that fired it.
 */
export function flightPitch(shots: ShotState[], from: number): number | null {
  const flying = shots.filter((shot) => !shot.landed && shot.part === undefined);
  if (flying.length === 0) return null;
  const top = Math.min(...flying.map((shot) => shot.y));
  const pitch = FLIGHT_START + (FLIGHT_PER_PIXEL * (from - top)) / ORIGINAL_SCALE;
  return Math.min(FLIGHT_MOST, Math.max(FLIGHT_LEAST, pitch));
}

/**
 * How much higher the flight tone of the original is with Flight Sounds at Vel for each pixel of the original that
 * the shot moves in a step of the original, in hertz. Measured (docs/ORIGINAL.md, "Sounds"): from 1,010 Hz when it
 * stands still, at the top of a shot fired straight up, and by its whole speed, not only how fast it rises or falls.
 */
export const FLIGHT_PER_SPEED = 74;
/**
 * The fastest a shot is taken to move between two tellings, in pixels of the original a step: twice what full
 * power gives. More than that is a shot that went through a wall to the other side, or was carried by a Mag
 * Deflector, and not a speed to be heard.
 */
const FASTEST = 2 * 1000 * 0.02;

/**
 * The pitch of the flight tone, in hertz, as in the original with Flight Sounds at Vel: it follows how fast the
 * shot moves, by where it was told before and where it is now. Null when nothing flies, and undefined when nothing
 * that flies was told before, as just after a shot is fired: then its speed is not known yet. With several in the
 * air it follows the fastest: it has one voice. What has landed and the bombs a weapon threw have no tone, as with
 * the height.
 *
 * @param seconds How long it was between the two tellings, in the time of the game.
 */
export function speedPitch(before: ShotState[], now: ShotState[], seconds = SHOTS_INTERVAL / 1000) {
  const flying = now.filter((shot) => !shot.landed && shot.part === undefined);
  if (flying.length === 0) return null;
  const speeds = flying.flatMap((shot) => {
    const was = before.find((earlier) => earlier.id === shot.id && !earlier.landed);
    if (!was) return [];
    // In pixels of the original a step: the speed of the original is 0.02 of them for each unit of power
    const speed = (Math.hypot(shot.x - was.x, shot.y - was.y) / seconds / SPEED_PER_POWER) * 0.02;
    return speed <= FASTEST ? [speed] : [];
  });
  if (speeds.length === 0) return undefined;
  const pitch = FLIGHT_START + FLIGHT_PER_SPEED * Math.max(...speeds);
  return Math.min(FLIGHT_MOST, Math.max(FLIGHT_LEAST, pitch));
}

/**
 * How heavy a weapon is in its family, from 0 to 1: a Baby one is the lightest, a Heavy one the heaviest, and the one
 * between them is in the middle. A roller rolls and a digger digs the deeper the heavier it is.
 */
export function heaviness(weapon: string) {
  return weapon.startsWith("baby-") ? 0 : weapon.startsWith("heavy-") ? 1 : 0.5;
}

/**
 * Whether anything of some kinds of weapons works on the ground now, by the shots as they are told: a roller that
 * rolls, or the heads of a digger or a sandhog that dig. How heavy the heaviest of them is (heaviness), or null when
 * none is: a sound that goes on is heard for as long as this is not null.
 */
export function working(shots: ShotState[], kinds: readonly WeaponKind[]): number | null {
  let heaviest: number | null = null;
  for (const shot of workingShots(shots, kinds)) heaviest = Math.max(heaviest ?? 0, heaviness(shot.weapon));
  return heaviest;
}

/** What of some kinds of weapons works on the ground now (see working), with where it is. */
export function workingShots(shots: ShotState[], kinds: readonly WeaponKind[]) {
  return shots.filter((shot) => {
    const kind = findWeapon(shot.weapon)?.kind;
    return shot.landed && kind !== undefined && kinds.includes(kind);
  });
}

/** The weapons that roll, and those whose heads dig: the sandhogs dig as the diggers do, and are heard alike. */
export const ROLLING: readonly WeaponKind[] = ["roller"];
export const DIGGING: readonly WeaponKind[] = ["digger", "sandhog"];
