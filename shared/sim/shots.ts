import {
  DEFAULT_BORDERS,
  DEFAULT_GRAVITY,
  ExplosionScale,
  FieldPoint,
  FieldState,
  MAX_ANGLE,
  MIN_ANGLE,
  SHOTS_INTERVAL,
  TankState,
  WallMode
} from "../protocol";
import { SHIELD_RADIUS, shieldMiddle, TANK_HEIGHT, TURRET_LENGTH, widthOf } from "./field";
import {
  DEFLECT_COST,
  findAccessory,
  GuidanceKind,
  HEAVY_SHIELD_HIT_PART,
  PARACHUTE_THRESHOLD,
  REPEL_COST,
  REPEL_HEIGHT,
  REPEL_WIDTH,
  SHIELD_HIT_PART
} from "../accessories";
import {
  chargeOf,
  DEFAULT_WEAPON,
  findWeapon,
  FUNKY_BOMBS_LEAST,
  FUNKY_BOMBS_MOST,
  LEAP_FROG_RADII,
  MIRV_WARHEADS,
  TRIPLE_SPREAD,
  Weapon,
  WeaponKind,
  WEAPONS
} from "../weapons";
import { changeTerrain, flow, groundAt, hasCeiling, isDirt, standBelow, TerrainOp } from "./terrain";

/**
 * The flight of the projectiles.
 *
 * The numbers come from the original game (docs/ORIGINAL.md, "Ballistics"): at 640x480 a projectile
 * leaves at 0.02 pixels a step for each unit of power, and gravity is 0.2 pixels a step squared.
 * This field is twice as wide as that screen, so a pixel of the original is two of ours. How long a
 * step of the original takes is ours to choose: with this, a shot across the whole field at 45
 * degrees is in the air for three seconds.
 */
export const ORIGINAL_SCALE = 2;
const ORIGINAL_STEP = 0.0375;

/** How many times a second the simulation moves the projectiles. */
export const STEPS_PER_SECOND = 60;
/** The pull of the gravity of a new room (0.2 in the original), in pixels a second squared. */
export const GRAVITY = (DEFAULT_GRAVITY * ORIGINAL_SCALE) / (ORIGINAL_STEP * ORIGINAL_STEP);
/**
 * The pull of gravity on what flies over a field, in pixels a second squared. The Gravity of the original is the
 * speed a projectile gains downwards each step, in its pixels, as measured (docs/ORIGINAL.md, "Gravity").
 */
export const gravityOf = (field: Pick<FieldState, "gravity">) =>
  ((field.gravity ?? DEFAULT_GRAVITY) * ORIGINAL_SCALE) / (ORIGINAL_STEP * ORIGINAL_STEP);
/**
 * How much a unit of wind pushes a projectile sideways, in pixels a second squared. Measured from
 * the original (docs/ORIGINAL.md, "Wind"): 0.0005 pixels a step squared at 640x480, so that a wind
 * of 400 pushes sideways as hard as gravity pulls down.
 */
export const WIND_PER_UNIT = (0.0005 * ORIGINAL_SCALE) / (ORIGINAL_STEP * ORIGINAL_STEP);
/**
 * How viscous air slows down what flies, measured from the original (docs/ORIGINAL.md, "Air viscosity"): each step
 * of the original the speed is divided by 1 + the viscosity / 36, before gravity and the wind pull.
 */
const VISCOSITY_PER_STEP = 36;
/** The part of its speed that a projectile keeps over a time in air of a viscosity. */
export const airKeeps = (viscosity: number, dt: number) =>
  viscosity > 0 ? Math.pow(VISCOSITY_PER_STEP / (VISCOSITY_PER_STEP + viscosity), dt / ORIGINAL_STEP) : 1;
/** The speed of a projectile for each unit of power, in pixels a second. */
export const SPEED_PER_POWER = (0.02 * ORIGINAL_SCALE) / ORIGINAL_STEP;
/**
 * How far past the sides of a field a projectile is followed before it counts as a miss (Borders Extend), in pixels
 * of the field. Above the field there is no such limit, in the original either (docs/ORIGINAL.md, "Borders Extend").
 */
export const borderOf = (field: Pick<FieldState, "borders">) => (field.borders ?? DEFAULT_BORDERS) * ORIGINAL_SCALE;
/** The radius of the explosion of a weapon in pixels of this field. */
export const blastRadius = (weapon: Weapon) => weapon.radius * ORIGINAL_SCALE;

/** How many times larger than the radius of the weapon the explosions are at each Scale: measured from the original. */
export const SCALE_FACTORS: Record<ExplosionScale, number> = { normal: 1, medium: 2, large: 3 };
/** How many times larger than the radius of the weapon the explosions of a field are. */
export const scaleOf = (field: Pick<FieldState, "scale">) => SCALE_FACTORS[field.scale ?? "normal"];
/** The radius of the explosion of the weapon everyone has, the Baby Missile. */
export const BABY_MISSILE_RADIUS = blastRadius(WEAPONS[0]);
/**
 * How much faster or slower each warhead of a MIRV goes sideways than the one next to it, in pixels
 * a second. Our own value: the spread of the original is not measured yet.
 */
export const MIRV_SPREAD = 40;
/**
 * A MIRV that hits something before it has split throws its other warheads on from there. How much faster or
 * slower sideways the outermost of them go than the middle of them, in pixels a second: about 1.4 pixels of the
 * original a step, measured for both a MIRV and a Death's Head, with the others evenly between.
 */
export const MIRV_THROWN_FAN = (1.4 * ORIGINAL_SCALE) / ORIGINAL_STEP;
/**
 * How fast the warheads are thrown on at the most, in pixels a second: the way the MIRV was going, but slower. In
 * the original they went on at anything up to 7 pixels a step when the shot came at 10 to 18, and the rule was
 * not found: this is our own value, 2.5 pixels of the original a step, as fast as a projectile goes through dirt.
 */
export const MIRV_THROWN_SPEED = (2.5 * ORIGINAL_SCALE) / ORIGINAL_STEP;
/**
 * How a Leap Frog leaps on after an explosion: upwards at this speed, in pixels a second, and
 * sideways the way it was going at a part of the speed it came with, but never slower than the
 * least. Our own values: the leap of the original is not measured.
 */
export const LEAP_SPEED = 150;
export const LEAP_KEEP = 0.5;
export const LEAP_LEAST = 50;
/**
 * How fast a Funky Bomb throws its bombs upwards, in pixels of the original a step in the default gravity: all the
 * bombs of one as fast, and the faster the lower on the field it goes off. Measured from the original
 * (docs/ORIGINAL.md, "The Funky Bomb"): 8.55 at the bottom of the field, and 0.0184 less for each pixel above it.
 * The least is our own value, for the top of our field, which the measurements did not reach.
 */
export const FUNKY_UP_BOTTOM = 8.55;
export const FUNKY_UP_PER_PIXEL = 0.0184;
export const FUNKY_UP_LEAST = 2;
/**
 * How many times as fast a Funky Bomb throws its bombs in the gravity of a field as in the default one: as the
 * square root of the gravity, so that they rise as high and come down as far in every gravity, only sooner or
 * later. Measured from the original (docs/ORIGINAL.md, "The Funky Bomb").
 */
const funkyHaste = (field: Pick<FieldState, "gravity">) => Math.sqrt(gravityOf(field) / GRAVITY);
/** How fast a Funky Bomb that goes off at a height of a field throws its bombs upwards, in pixels a second. */
export const funkyUp = (field: Pick<FieldState, "height" | "gravity">, y: number) =>
  (Math.max(FUNKY_UP_LEAST, FUNKY_UP_BOTTOM - (FUNKY_UP_PER_PIXEL * Math.max(0, field.height - y)) / ORIGINAL_SCALE) *
    ORIGINAL_SCALE *
    funkyHaste(field)) /
  ORIGINAL_STEP;
/**
 * How much further sideways a Funky Bomb throws its bombs in the default graphics mode of the original, 360x480,
 * than at 640x480, against the width of the screen and the size of the explosions: the original throws them as
 * many pixels in both, and draws its explosions and flies its shots by the width of the screen. SCORCH takes
 * the default mode here, the one most played: a choice between the two that is our own (docs/ORIGINAL.md,
 * "The Funky Bomb").
 */
export const FUNKY_MODE = 640 / 360;
/**
 * How fast sideways a Funky Bomb throws a bomb at the most in the default gravity, in pixels a second: each bomb
 * at a speed of its own, any speed up to a pixel of the original a step to either side as likely, as measured,
 * on a screen as wide as that of the default mode (FUNKY_MODE).
 */
export const FUNKY_ASIDE = (FUNKY_MODE * ORIGINAL_SCALE) / ORIGINAL_STEP;
/** How fast sideways a Funky Bomb throws a bomb at the most in the gravity of a field, in pixels a second. */
export const funkyAside = (field: Pick<FieldState, "gravity">) => FUNKY_ASIDE * funkyHaste(field);
/**
 * How near a side of the field a bomb of a Funky Bomb comes at the most, in pixels: one that would pass a side on
 * its way down to the bottom of the field is thrown slower, so that it would come to the bottom this far inside
 * the side. A pixel of the original, as measured at 640x480 (two at 360x480).
 */
export const FUNKY_INSIDE = ORIGINAL_SCALE;
/**
 * How many times as fast as any other projectile the bombs of a Funky Bomb fly: the same way through the air, in a
 * part of the time. In the original a bomb is up and down as fast as the machine can count it, from 2 ms to a
 * tenth of a second on the machines that were tried (docs/ORIGINAL.md, "The Funky Bomb"). This is our own value:
 * with it a bomb is in the air for about as long as on the slowest of them, and is still seen on its way.
 */
export const FUNKY_PACE = 24;
/** The furthest a Funky Bomb throws a bomb over level ground, in pixels: as far in every gravity. */
export const FUNKY_FURTHEST = (FUNKY_ASIDE * (2 * FUNKY_UP_BOTTOM * ORIGINAL_SCALE)) / ORIGINAL_STEP / GRAVITY;
/**
 * How long a bomb that a Funky Bomb throws is in the air, in seconds as it is shown: by how fast it is thrown
 * upwards (funkyUp), over level ground, in the gravity of a field.
 */
export const funkyFlight = (field: Pick<FieldState, "gravity">, up: number) => (2 * up) / gravityOf(field) / FUNKY_PACE;
/** How high above where it was thrown from such a bomb rises, in pixels of the field. */
export const funkyRise = (field: Pick<FieldState, "gravity">, up: number) => (up * up) / (2 * gravityOf(field));
/**
 * How large the last ball of a Funky Bomb is, as a multiple of the radius of the weapon: when the balls of its
 * bombs are gone, one more explosion goes off where the Funky Bomb hit, of a radius of 40 pixels of the original
 * against the 20 of the first. Measured from the original, with its crater and what it takes from a tank
 * (docs/ORIGINAL.md, "The Funky Bomb").
 */
export const FUNKY_LAST = 2;
/**
 * Whether an explosion is the last, large ball of a Funky Bomb: it is told as any explosion of the weapon, and is
 * known by its size. The bombs have a number of their own, and the first ball is of the radius of the weapon.
 */
export function isFunkyLast(
  explosion: { weapon: string; radius: number; part?: number },
  scale: ExplosionScale = "normal"
) {
  const weapon = findWeapon(explosion.weapon);
  if (weapon?.kind !== "funky" || explosion.part !== undefined) return false;
  return explosion.radius > (blastRadius(weapon) * SCALE_FACTORS[scale] * (1 + FUNKY_LAST)) / 2;
}
/** How close to the turret a charge starts to destroy dirt from, as the radius of what is destroyed there, in pixels. */
const CHARGE_START = 8;
/** How large the flash of an Earth Disrupter is shown, in pixels. It destroys nothing. */
const DISRUPTER_FLASH = 16;
/** How many circles the wedge of a charge is made of. */
const CHARGE_CIRCLES = 8;
/** How far from the end of the turret the dirt of a Dirt Charge starts, in pixels: it is thrown, and does not bury the turret that threw it. */
const DIRT_CHARGE_START = 24;
/**
 * How many times as far a Dirt Charge throws its dirt with Extra Dirt on: half as far again, so the wedge is
 * as much wider too, and has a little over twice the dirt. Our own value: how much more the original lets out
 * is not measured.
 */
export const EXTRA_DIRT = 1.5;
/** How fast liquid dirt oozes out of where it landed, in pixels of dirt a second. Our own value. */
export const POUR_SPEED = 6000;
/** Over how many columns Napalm rises by a pixel where it lies: it is runnier than liquid dirt. Our own value. */
export const NAPALM_REACH = 16;
/** How thick a film of Napalm sticks to the ground it flows over, in pixels: a slope burns too, not only the hollow under it. Our own value. */
export const NAPALM_FILM = 3;
/** How far beside a tank Napalm still burns it, in pixels. Our own value. */
export const NAPALM_BESIDE = 16;
/** How high above its surface the flames of Napalm that lies this deep reach, in pixels: about as high as they are drawn. */
const flameReach = (depth: number) => 6 + depth * 3;
/** How long what was spilled burns on the ground, in milliseconds: about 0.9 s in the original (docs/ORIGINAL.md, "Napalm"). */
export const BURN_TIME = 900;
/**
 * How long the beam that a destroyed tank goes up in is shown, in milliseconds: in the original it was
 * still there after 1.9 s. Our own value.
 */
export const DEATH_BEAM_TIME = 2000;
/** How many steps of the simulation something that is seen for so many milliseconds takes, with one broadcast to spare. */
const stepsAt = (ms: number) => Math.ceil(((ms + SHOTS_INTERVAL) * STEPS_PER_SECOND) / 1000);
/**
 * Keeps the air from being clear while something is still seen to happen, so that the next turn does
 * not start before it is over: an empty settlement, which is not seen and changes nothing.
 */
const seenFor = (world: World, shot: Shot, ms: number) =>
  world.settleAfterBlast({ x: shot.x, y: shot.y }, { ops: [], steps: stepsAt(ms), seen: true }, shot);
/** How deep Napalm lies on a tank, in pixels, when it takes all that the weapon can take. Our own value. */
export const NAPALM_DEEP = 6;
/** How much of its speed a projectile keeps when it bounces off a shield, and the least speed sideways it leaves with, in pixels a second. Our own values. */
const DEFLECT_KEEP = 0.7;
const DEFLECT_ASIDE = 90;
/**
 * How long a digger digs, in seconds, as the original does on a fast machine: there all of its tunnels are
 * there in about a tenth of a second at 30,000 cycles of the emulator, and in 0.32 s at 8,000, where they are
 * seen to grow (docs/ORIGINAL.md, "Diggers"). The original digs as fast as the machine can.
 */
export const DIG_MEASURED = 0.1;
/**
 * How long a digger digs in the game, in seconds, slower than DIG_MEASURED, as on a slower machine, so that its
 * tunnels are seen to grow: our own value, chosen on a trial page from 0.3 to 0.6 s (issue 489). A sandhog is slowed
 * as much, against what was measured of it. Only the time changes: what is dug, and what falls, stay as they are.
 */
export const DIG_TIME = 0.4;
/** How long after a digger is done the dirt above its tunnels falls, in milliseconds: about 0.1 s in the original. */
export const DIG_HOLD = 100;
/**
 * The chance that the head of a tunnel of a digger turns left at a step, and the same that it turns
 * right, by an eighth of a turn. Our own value, which makes tunnels that twist as those of the original.
 */
const DIG_TURN = 0.45;
/** The eight ways the head of a tunnel of a digger can go, a pixel of the original at a step: from right, clockwise. */
const DIG_WAYS = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1]
];
/**
 * How fast the walls that throw a projectile back throw it, for the speed it comes with: Rubber as
 * fast, Padded slower and Spring faster (docs/ORIGINAL.md, "Walls").
 */
export const WALL_BOUNCE: Partial<Record<WallMode, number>> = { padded: 0.5, rubber: 1, spring: 1.3 };
/** Half the width of the tunnels of a sandhog, in pixels of the original game: they are a pixel or two wide. */
const SANDHOG_TUNNEL = 1;
/**
 * How many pixels of the original the heads of a sandhog dig in a step of the simulation: in the
 * original a Baby Sandhog is done in about 0.2 s and a Heavy Sandhog in about 0.45 s
 * (docs/ORIGINAL.md, "Sandhogs").
 */
const SANDHOG_PACE = 25;

/**
 * How many pixels of the original a head digs in a step of the simulation as the original on a fast machine: all
 * the steps of a digger in DIG_MEASURED, a sandhog at SANDHOG_PACE. A slower time of digging (DIG_TIME) walks these
 * same steps in the same order, only over more steps of the simulation (digGroup).
 */
function digPace(weapon: Weapon) {
  if (weapon.kind === "sandhog") return SANDHOG_PACE;
  return Math.max(1, Math.ceil((weapon.tunnel ?? 0) / (DIG_MEASURED * STEPS_PER_SECOND)));
}
/**
 * How far the head of a tunnel of a sandhog goes straight before it turns, at least and at most, in
 * pixels of the original: as the straight pieces of the tunnels of the original.
 */
const SANDHOG_RUN = [10, 50];
/** How long after a sandhog is done the dirt above its tunnels falls, in milliseconds: 0.2 to 0.3 s in the original. */
export const SANDHOG_HOLD = 250;
/**
 * How fast a roller rolls, in pixels of the original for each of its steps: about 1.6 on level
 * ground and 1.8 down slopes, counting a pixel sideways and a pixel down alike, and the same from the
 * start of a slope to its foot (docs/ORIGINAL.md, "Rollers").
 */
const ROLLER_STEP = 1.7;
/** How fast a roller rolls, in pixels a second: a pixel sideways and a pixel down count alike. */
export const ROLLER_SPEED = (ROLLER_STEP * ORIGINAL_SCALE) / ORIGINAL_STEP;
/**
 * How long a roller rolls at most before it explodes, in seconds: on level ground between rubber
 * walls it would roll for ever. Our own value, longer than a roll across the whole field.
 */
export const ROLLER_TIME = 20;
/** How high above the ground a rolling projectile is shown, in pixels. */
const ROLLER_HEIGHT = 3;

/**
 * The energy a tank loses for each pixel it falls when the ground goes from under it, in pixels of
 * the original: as measured (docs/ORIGINAL.md, "Falling").
 */
export const FALL_DAMAGE = 2;
export const FALL_GRAVITY = 900;

/**
 * How many times as long a tank takes to come down under a parachute as without one: as measured, a
 * tank of the original falls at half its speed under a parachute (docs/ORIGINAL.md, "Parachutes").
 */
export const PARACHUTE_SLOWER = 2;

/**
 * How long a tank is shown falling a distance in pixels, in seconds. Without a parachute it speeds up
 * as it falls (FALL_GRAVITY, our own value); under one it takes PARACHUTE_SLOWER times as long, and
 * comes down at a steady speed.
 */
export const fallSeconds = (fall: number, parachute = false) =>
  Math.sqrt((2 * Math.max(0, fall)) / FALL_GRAVITY) * (parachute ? PARACHUTE_SLOWER : 1);

/** The fraction of the animation spent growing to full radius. */
export const EXPLOSION_GROWTH = 0.25;

/**
 * Plasma clouds linger longer than the other explosions.
 *
 * @param plasma Whether it is a ball of plasma of a weapon that otherwise has none: the last ball of a Funky Bomb.
 */
export function explosionTime(radius: number, weapon?: string, plasma = false) {
  const lingers = plasma || weapon === "nuke" || weapon === "baby-nuke" || weapon === "plasma-blast";
  return (400 + radius * 5) * (lingers ? 2 : 1);
}

/**
 * How near a tank of another player a projectile with Heat Guidance has to come before it flies straight to the
 * tank, in pixels. Between 45 and 53 pixels of the original was measured (docs/ORIGINAL.md, "Guidance").
 */
export const HEAT_RANGE = 50 * ORIGINAL_SCALE;
/**
 * How fast a guided projectile flies at least once it is steered, in pixels a second: it keeps its speed, as in
 * the original, but one that is steered at the top of its flight does not creep. Our own value.
 */
export const GUIDED_LEAST = 300;
/**
 * How fast a projectile with a Lazy Boy flies to its target, in pixels a second. In the original it is there at
 * once; here it can be seen on its way. Our own value.
 */
export const LAZY_SPEED = 900;

/** How long the ball of a dirt weapon hangs in the air before what has nothing under it falls, in milliseconds: about 150 in the original. */
export const DIRT_HOLD = 150;

/**
 * Tunneling: a projectile that lands in the dirt goes on into it, slowly, and explodes once it has gone
 * through TUNNEL_DEPTH of dirt, or where it meets a tank or the bottom before that; one that comes out of
 * the other side of a thin pile flies on as fast as it came. As measured from the original (docs/ORIGINAL.md,
 * "Tunneling"): about 10 pixels of the original deep, much the same however fast it comes, at 2 to 3 pixels
 * of the original a step.
 */
export const TUNNEL_DEPTH = 10 * ORIGINAL_SCALE;
export const TUNNEL_SPEED = (2.5 * ORIGINAL_SCALE) / ORIGINAL_STEP;
/**
 * The weapons that do their work on or in the ground. One that is steered to a point of the field does not go off
 * at a point in the air: it is let go there, and falls on as any other. Our own rule.
 */
const NEEDS_GROUND: readonly WeaponKind[] = ["roller", "digger", "sandhog", "liquid", "napalm"];
/** The weapons whose projectiles burrow: those that explode where they land. */
const TUNNELLING: readonly WeaponKind[] = ["blast", "mirv", "leapfrog", "funky", "riot"];

/** Whether a projectile burrows into the dirt where it lands: with Tunneling on, unless a Contact Trigger is armed. */
export const burrows = (field: Pick<FieldState, "tunnelling">, shot: Shot, weapon: Weapon) =>
  field.tunnelling === true && !shot.contact && TUNNELLING.includes(weapon.kind);

/** A projectile in the air, or one that rolls along the ground. */
export interface Shot {
  id: number;
  /** How many steps a bomb that a Funky Bomb throws still waits before it leaves: they leave one after another. */
  wait?: number;
  /**
   * A bomb of a Funky Bomb that is thrown only when the bomb before it is gone: its wait starts then, and lasts
   * until the ball of that bomb has grown. They are thrown one at a time, as in the original.
   */
  behind?: boolean;
  /** A pending landing keeps the turn open but is not a visible projectile. */
  landing?: { tank: number; damage: number; steps: number };
  /** The original projectile shared by the warheads, bounces and pending blasts of a shot. */
  blastGroup?: number;
  /** A crater opens at peak radius; gravity waits until its whole group has finished. */
  settlement?: {
    ops: TerrainOp[];
    steps: number;
    crater?: { op: TerrainOp; at: number };
    /**
     * What the blast takes from each tank it reaches, by the id of the tank: by where the tank was
     * when the blast went off, but taken only when the blast has faded.
     */
    harm?: Record<number, number>;
    /** Whether it only keeps the air from clearing while something is still seen: it settles nothing. */
    seen?: boolean;
  };
  /** The id of the player who fired it. */
  owner: number;
  /** The id of the weapon. */
  weapon: string;
  /** A warhead of a MIRV that has split, or a bomb that a Funky Bomb threw: it does not split again. */
  warhead?: boolean;
  /** How many times a Leap Frog has exploded so far. */
  stage?: number;
  /**
   * A bomb that was thrown from where something else went off: nothing stops it until it has come
   * out of whatever it started inside of, a tank or the ground, but only for this many pixels more,
   * the radius of the crater it was thrown from. Its crater opens a moment later: dirt beyond it stays.
   */
  leaving?: number;
  /** A Contact Trigger was armed for the shot: its projectiles explode where they land, and do not burrow. */
  contact?: boolean;
  /** How much dirt the projectile has gone through since it last was in the air, with Tunneling. */
  dug?: number;
  /** The ids of the tanks whose shields have pushed this projectile away: each shield pays for a projectile once. */
  repelled?: number[];
  /** Which of the bombs that a Funky Bomb threw this is, from 0. */
  part?: number;
  /** How large the explosion of such a bomb is, as a multiple of that of the weapon: they are of different sizes. */
  size?: number;
  /**
   * The last, large ball of a Funky Bomb, which waits where the Funky Bomb went off: it goes off when the bombs
   * have all gone off and their balls are gone.
   */
  last?: boolean;
  /**
   * Napalm that has landed and spills out: how much of it there is, and the tops of the ground it
   * flows over.
   */
  spill?: { left: number; ground: number[] };
  /**
   * The explosion of a destroyed tank, which goes off when it has waited: how it explodes
   * (DEATH_KINDS), and which tank it is. It goes off where the tank is then: it may have fallen.
   */
  death?: { kind: DeathKind; tank: number };
  /** How many batteries an energy weapon uses for this shot. */
  batteries?: number;
  /** Liquid dirt that has landed and oozes out: how much of it is left, in pixels of dirt. */
  pour?: { left: number };
  /**
   * The head of a tunnel that a digger or a sandhog digs as it goes through the dirt: which of the
   * eight ways it goes (DIG_WAYS), how many steps it has left, and the id of the projectile it came
   * from. The head of a sandhog also has how many steps it still goes straight.
   */
  walk?: {
    way: number;
    left: number;
    group: number;
    run?: number;
    /** Which of the heads of its weapon it is, and how many steps it has walked. */
    slot?: number;
    steps?: number;
    /** How far the heads of the weapon have come, in steps of the simulation of a fast machine (digGroup). */
    clock?: number;
    /** What it has dug of its share of a step of the fast machine that it has not finished: not yet in the field. */
    pending?: TerrainOp[];
  };
  /**
   * A roller that has landed and rolls along the ground: which way (-1 is left), how far it has
   * still to go towards the next pixel, the lowest ground it has been on and for how long it has
   * rolled in seconds.
   */
  roll?: { direction: 1 | -1; progress: number; low: number; time: number };
  /**
   * The guidance system that steers the projectile (shared/accessories.ts): the id of the tank it steers to or the
   * point of the field it steers to, and once it steers, how fast it flies. Heat Guidance has no target until it
   * finds one.
   */
  guide?: Guide;
  x: number;
  y: number;
  /** The speed in pixels a second. y grows downwards. */
  vx: number;
  vy: number;
}

/** A guidance system that steers a projectile in flight. Ballistic Guidance only chooses the power of the shot. */
export interface Guide {
  kind: Exclude<GuidanceKind, "ballistic">;
  /** The id of the tank it steers to. */
  target?: number;
  /** The point of the field it steers to, when the target is not a tank. Heat Guidance has none. */
  point?: FieldPoint;
  speed?: number;
}

/** Something that happened during a step of the simulation. */
export type ShotEvent =
  /** A projectile exploded. */
  | { event: "explode"; x: number; y: number; radius: number; weapon: string; part?: number }
  /** The terrain changed. */
  | { event: "terrain"; ops: TerrainOp[] }
  /**
   * A tank was damaged, by an explosion or by falling when the ground went from under it. Its energy
   * is what is left; 0 means it was destroyed. The amount is how much it lost, and "by" the id of
   * the player whose shot did it.
   */
  | { event: "damage"; id: number; energy: number; amount: number; by: number }
  /** The shield of a tank took damage that the shot of another player would have done to the tank. What is left of it is in the tank. */
  | { event: "shield"; id: number; amount: number; by: number }
  /**
   * Something that burns lies on the ground: how deep on each column from x to the right, in pixels.
   * It is told again with the same id as it spreads: each telling is all of it.
   */
  | { event: "burn"; id: number; x: number; depths: number[]; weapon: string }
  /** A beam went from one point to another: it is there for a moment. */
  | { event: "beam"; x1: number; y1: number; x2: number; y2: number; weapon: string }
  /** A projectile bounced off the shield of a tank, which lost some of itself. What is left of it is in the tank. */
  | { event: "deflect"; id: number; x: number; y: number }
  /** A parachute of a tank opened, and took the damage of a fall. */
  | { event: "parachute"; id: number };

/** What the simulation is told from outside the field: the parachutes of the tanks, and whether dirt in the air stays there. */
interface World {
  parachutes: Record<number, number>;
  thresholds: Record<number, number>;
  hangs: () => boolean;
  settleAfterBlast: (at: { x: number; y: number }, settlement: NonNullable<Shot["settlement"]>, shot: Shot) => void;
  land: (tank: TankState, damage: number, fall: number, by: number, parachute: boolean) => void;
  /** How long a digger digs, in seconds (DIG_TIME). */
  digTime?: number;
}

/** The dirt that has nothing under it falls, unless it stays hanging this time. */
const settling = (world: World): TerrainOp[] => (world.hangs() ? [] : [{ op: "settle" }]);

/**
 * A barrel of a tank: how far right of the middle of the tank its turret turns, how many degrees it is turned from
 * the aim of the tank, and how long it is. The barrels all turn about the top of the box of the tank.
 */
export interface Barrel {
  dx: number;
  turn: number;
  length: number;
}

/** The one barrel of a tank: at the middle, as long as TURRET_LENGTH, where the tank aims. */
export const MIDDLE_BARREL: Barrel = { dx: 0, turn: 0, length: TURRET_LENGTH };

/**
 * The two other barrels of a triple turret (issue 165), side by side with the middle one in one wide turret, 2 pixels
 * to each side of it. They turn with it, each turned TRIPLE_SPREAD away from it, outwards, so that they splay and do
 * not cross. Our own values, chosen by the look of it: in the original the three missiles leave from one point, as far
 * as is known. The barrels are as long as the middle one, so that each missile starts only those 2 pixels further out
 * than from one point, and lands about as much further out. The tips of the barrels are always out of the box of the
 * tank, so that a missile does not start in its own tank.
 */
export const SIDE_BARRELS: readonly Barrel[] = [
  { dx: -2, turn: TRIPLE_SPREAD, length: TURRET_LENGTH },
  { dx: 2, turn: -TRIPLE_SPREAD, length: TURRET_LENGTH }
];

/** The angle a barrel points at, in degrees: the aim of the tank turned as the barrel is, never below the ground. */
export const barrelAngle = (angle: number, barrel: Barrel) =>
  Math.min(MAX_ANGLE, Math.max(MIN_ANGLE, angle + barrel.turn));

/** The tip of a barrel of a tank: where its projectile starts. The middle one, unless told otherwise. */
export function turretTip(tank: TankState, barrel: Barrel = MIDDLE_BARREL) {
  const angle = (barrelAngle(tank.angle, barrel) * Math.PI) / 180;
  return {
    x: tank.x + barrel.dx + Math.cos(angle) * barrel.length,
    y: tank.y - TANK_HEIGHT - Math.sin(angle) * barrel.length
  };
}

/** A projectile that a tank fires with its aim. */
/** The kinds of weapons that are not thrown: they go off at the tank, at once. */
const NOT_THROWN: WeaponKind[] = ["charge", "plasma", "laser"];

/**
 * Whether a guidance system can steer a weapon: not what is not thrown, and not a MIRV or a Death's Head, which
 * split, as in the original. A guidance system is not used up by a shot it cannot steer.
 */
export const canGuide = (weapon: Weapon) => !NOT_THROWN.includes(weapon.kind) && weapon.kind !== "mirv";

/**
 * A projectile that a tank fires with its aim, from the tip of one of its barrels and the way that barrel points.
 *
 * @param batteries How many batteries the shot uses, for an energy weapon.
 * @param barrel The barrel it leaves from: the middle one, unless it is one of the others of a triple turret.
 */
export function launch(
  tank: TankState,
  id: number,
  weapon: string = DEFAULT_WEAPON,
  batteries = 0,
  barrel: Barrel = MIDDLE_BARREL
): Shot {
  const angle = (barrelAngle(tank.angle, barrel) * Math.PI) / 180;
  // What is not thrown goes nowhere: its speed only tells which way the turret points
  const kind = findWeapon(weapon)?.kind;
  const still = kind !== undefined && NOT_THROWN.includes(kind);
  const speed = still ? 1 : tank.power * SPEED_PER_POWER;
  const velocity = { vx: Math.cos(angle) * speed, vy: -Math.sin(angle) * speed };
  const shot: Shot = { id, owner: tank.id, weapon, ...turretTip(tank, barrel), ...velocity };
  return kind === "plasma" || kind === "laser" ? { ...shot, batteries } : shot;
}

/** The shield of a tank is used up or taken down: it is gone, with what it did. */
export function dropShield(tank: TankState) {
  tank.shield = 0;
  tank.shieldMax = 0;
  delete tank.deflects;
  delete tank.repels;
  delete tank.laserproof;
}

/** Whether a point is inside the body of a tank. A wreck does not stop a projectile. */
const hitsTank = (tank: TankState, x: number, y: number) =>
  tank.energy > 0 && Math.abs(x - tank.x) <= widthOf(tank) / 2 && y <= tank.y && y >= tank.y - TANK_HEIGHT;

/** How far from a tank the middle of a beam can pass and still hit it, in pixels: half the width of the beam. Our own value. */
const BEAM_WIDTH = 3;

/**
 * Whether a point of a beam is on a tank: on its body or on its turret, or right beside them. A beam
 * is aimed at what is seen of a tank, and the turret is a part of that: a body alone is a thin target
 * for a beam that comes level.
 */
function beamHitsTank(tank: TankState, x: number, y: number) {
  if (tank.energy <= 0) return false;
  const beside = Math.abs(x - tank.x) <= widthOf(tank) / 2 + BEAM_WIDTH;
  if (beside && y <= tank.y + BEAM_WIDTH && y >= tank.y - TANK_HEIGHT - BEAM_WIDTH) return true;
  // The turret: a line from the top of the body to its tip
  const from = { x: tank.x, y: tank.y - TANK_HEIGHT };
  const tip = turretTip(tank);
  const along = { x: tip.x - from.x, y: tip.y - from.y };
  const length = along.x * along.x + along.y * along.y;
  const part = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - from.x) * along.x + (y - from.y) * along.y) / length));
  return Math.hypot(x - from.x - along.x * part, y - from.y - along.y * part) <= BEAM_WIDTH;
}

/**
 * The energy an explosion takes from a tank: the most at the middle of the tank, less in proportion
 * to the distance from it, and none a blast radius away or further.
 *
 * The one clean measurement from the original fits this: a Baby Missile whose crater was 7 pixels
 * from the middle of a tank took 37 of its energy (docs/ORIGINAL.md, "Damage"). How much a weapon
 * takes at the most is its own number (shared/weapons.ts).
 *
 * @param most What the explosion takes at the middle of the tank.
 */
export function damageTo(tank: TankState, x: number, y: number, radius: number, most = 100) {
  const distance = Math.hypot(x - tank.x, y - (tank.y - TANK_HEIGHT / 2));
  return distance >= radius ? 0 : Math.round(most * (1 - distance / radius));
}

/** Whether a point is on or inside the shield of a tank that is up, and that shield is not of the one who fired. */
export const onShield = (tank: TankState, x: number, y: number, by: number) =>
  tank.energy > 0 &&
  tank.shield > 0 &&
  tank.id !== by &&
  Math.hypot(x - shieldMiddle(tank).x, y - shieldMiddle(tank).y) <= SHIELD_RADIUS + 1;

/** A shield as strong as this or stronger is a heavy one. */
const HEAVY_SHIELD = findAccessory("heavy-shield")?.strength ?? Infinity;

/**
 * How much of itself the shield of a tank loses when a projectile hits it directly: a part of its full strength,
 * and at least one.
 */
export const shieldHitCost = (tank: Pick<TankState, "shieldMax">) =>
  Math.max(1, Math.round(tank.shieldMax * (tank.shieldMax >= HEAVY_SHIELD ? HEAVY_SHIELD_HIT_PART : SHIELD_HIT_PART)));

/**
 * The energy an explosion takes from a tank, when it goes off on its shield. The shield takes it as
 * a hit on the top of the tank was taken before the projectile met the shield there, so that the
 * shield lasts as long as it did: the distance from its face counts as from the top of the tank.
 */
export function damageOnShield(tank: TankState, x: number, y: number, radius: number, most = 100) {
  const face = Math.max(0, Math.hypot(x - shieldMiddle(tank).x, y - shieldMiddle(tank).y) - SHIELD_RADIUS);
  const distance = face + TANK_HEIGHT / 2;
  return distance >= radius ? 0 : Math.round(most * (1 - distance / radius));
}

/**
 * A weapon goes off at a point of the field.
 *
 * - A blast destroys the dirt around it and damages the tanks it reaches.
 * - A riot bomb destroys the dirt but leaves the tanks alone.
 * - A dirt weapon makes a ball of dirt. A tank under it is buried: it has to shoot its way out,
 *   and its own explosion right at the turret hurts it.
 * - A tracer does nothing.
 *
 * @param r The radius of the explosion, when it is not that of the weapon.
 */
function detonate(
  field: FieldState,
  weapon: Weapon,
  at: { x: number; y: number },
  shot: Shot,
  events: ShotEvent[],
  world: World,
  r = blastRadius(weapon),
  part?: number,
  plasma = false
) {
  const by = shot.owner;
  if (weapon.kind === "tracer") return;
  if (weapon.kind === "disrupter") {
    // An Earth Disrupter brings down all the dirt that hangs in the air, everywhere
    events.push({ event: "explode", ...at, radius: DISRUPTER_FLASH, weapon: weapon.id });
    return changeField(field, [{ op: "settle" }], null, by, events, world);
  }
  r = Math.round(r * scaleOf(field));
  const cut: TerrainOp = { op: weapon.kind === "dirt" ? "fill" : "carve", ...at, r };
  const settle = settling(world);
  events.push({ event: "explode", ...at, radius: r, weapon: weapon.id, ...(part === undefined ? {} : { part }) });
  const through = weapon.kind === "sandhog";
  const harm = {
    to: (tank: TankState) =>
      !through && onShield(tank, at.x, at.y, by)
        ? damageOnShield(tank, at.x, at.y, r, weapon.damage)
        : damageTo(tank, at.x, at.y, r, weapon.damage),
    through
  };
  if (weapon.kind === "dirt" && settle.length > 0) {
    // The ball of dirt is there at once, as in the original, and what of it has nothing under it falls
    // a moment later (docs/ORIGINAL.md, "Dirt weapons")
    const steps = stepsAt(DIRT_HOLD);
    world.settleAfterBlast(at, { ops: settle, steps, crater: { op: cut, at: steps - 1 } }, shot);
    return;
  }
  if (["blast", "mirv", "funky", "leapfrog", "roller"].includes(weapon.kind)) {
    // The crater opens at full radius. The tanks lose their energy when the blast has faded, so that
    // nothing is seen to be hurt before the explosion is over, and gravity waits for the fade too.
    const duration = explosionTime(r, weapon.id, plasma);
    const steps = stepsAt(duration);
    world.settleAfterBlast(
      at,
      {
        ops: settle,
        steps,
        crater: { op: cut, at: steps - stepsAt(duration * EXPLOSION_GROWTH) },
        ...(weapon.damage > 0
          ? {
              harm: Object.fromEntries(
                field.tanks.map((tank) => [tank.id, harm.to(tank)]).filter(([, amount]) => amount > 0)
              )
            }
          : {})
      },
      shot
    );
  } else {
    changeField(field, [cut, ...settle], weapon.damage > 0 ? harm : null, by, events, world);
  }
}

/** The least radius of a Plasma Blast, with no batteries, in pixels of the original game: as in its manual. */
export const PLASMA_LEAST = 10;

/**
 * A Plasma Blast goes off: a burst of energy around the tank that fired it, the larger and the
 * stronger the more batteries it uses. It goes through the dirt and leaves it as it is, and takes
 * energy from the other tanks it reaches, the more the nearer they are. The tank itself is not hurt.
 */
function plasma(field: FieldState, weapon: Weapon, shot: Shot, events: ShotEvent[], world: World) {
  const tank = field.tanks.find((candidate) => candidate.id === shot.owner);
  if (!tank) return;
  const charge = chargeOf(shot.batteries ?? 0);
  const full = (charge - chargeOf(0)) / (1 - chargeOf(0));
  const r = Math.round((PLASMA_LEAST + (weapon.radius - PLASMA_LEAST) * full) * ORIGINAL_SCALE);
  const at = { x: Math.round(tank.x), y: Math.round(tank.y - TANK_HEIGHT / 2) };
  events.push({ event: "explode", ...at, radius: r, weapon: weapon.id });
  const to = (other: TankState) =>
    other.id === shot.owner
      ? 0
      : damageTo(other, at.x, at.y, r + widthOf(other) / 2, Math.round(weapon.damage * charge));
  changeField(field, [], { to }, shot.owner, events, world);
}

/**
 * A Laser fires: a straight beam from the end of the turret to the edge of the field, through the
 * dirt. It takes the same energy from every other tank on its way, whether it goes through the body
 * of the tank or through its turret, the more the more batteries it
 * uses, and a shield does not stop it.
 */
function laser(field: FieldState, weapon: Weapon, shot: Shot, events: ShotEvent[], world: World) {
  const speed = Math.hypot(shot.vx, shot.vy);
  const way = speed > 0 ? { x: shot.vx / speed, y: shot.vy / speed } : { x: 0, y: -1 };
  // As far as it takes to be out of the field, whichever way it goes
  const reach = field.width + field.height;
  const end = { x: Math.round(shot.x + way.x * reach), y: Math.round(shot.y + way.y * reach) };
  events.push({
    event: "beam",
    x1: Math.round(shot.x),
    y1: Math.round(shot.y),
    x2: end.x,
    y2: end.y,
    weapon: weapon.id
  });
  const most = Math.round(weapon.damage * chargeOf(shot.batteries ?? 0));
  const to = (tank: TankState) => {
    if (tank.id === shot.owner) return 0;
    // A shield that is proof against lasers lets nothing of the beam to the tank
    if (tank.laserproof && tank.shield > 0) return 0;
    // The beam is walked a couple of pixels at a time: no part of a tank is thinner than that
    for (let distance = 0; distance <= reach; distance += 2) {
      if (beamHitsTank(tank, shot.x + way.x * distance, shot.y + way.y * distance)) return most;
    }
    return 0;
  };
  changeField(field, [], { to, through: true }, shot.owner, events, world);
}

/**
 * Spills Napalm that has landed: all of it at once, as in the original (docs/ORIGINAL.md, "Napalm"),
 * flowing over the ground like a liquid, downhill and into the holes, and burning where it lies. It
 * takes energy from the tanks by how deep it lies on them, so a tank in a hollow is hurt the most.
 * The dirt does not burn away, but it is blackened where the Napalm lies, as in the original.
 *
 * @returns Null: nothing of it is left to spill.
 */
function spillShot(field: FieldState, shot: Shot, weapon: Weapon, events: ShotEvent[], world: World): Shot | null {
  const { ground } = shot.spill!;
  const tops = [...ground];
  flow(tops, shot.x, shot.spill!.left, NAPALM_REACH, { under: ground, film: NAPALM_FILM });
  const depths = ground.map((top, x) => top - tops[x]);
  const from = depths.findIndex((depth) => depth > 0);
  let to = depths.length - 1;
  while (to > from && depths[to] === 0) to--;
  const burns: TerrainOp[] = [];
  if (from >= 0) {
    events.push({ event: "burn", id: shot.id, x: from, depths: depths.slice(from, to + 1), weapon: weapon.id });
    burns.push({ op: "scorch", x: from, depths: depths.slice(from, to + 1) });
    // The turn goes on while it burns
    seenFor(world, shot, BURN_TIME);
  }
  const taken = (tank: TankState) => {
    // As deep as it lies anywhere under the tank or right beside it, where its flames reach the tank: a tank on a
    // ledge over a pool of it burns too. What lies far below does not reach it.
    let deepest = 0;
    const reach = widthOf(tank) / 2 + NAPALM_BESIDE;
    for (let x = Math.max(0, Math.round(tank.x - reach)); x <= Math.min(tops.length - 1, tank.x + reach); x++) {
      if (depths[x] > 0 && tops[x] - flameReach(depths[x]) <= tank.y) deepest = Math.max(deepest, depths[x]);
    }
    return Math.min(weapon.damage, Math.round((weapon.damage * deepest) / NAPALM_DEEP));
  };
  changeField(field, burns, { to: taken }, shot.owner, events, world);
  return null;
}

/**
 * A weapon that tunnels has hit the dirt: it goes on into it. A digger sends its heads the way it
 * was going, which then wander (walkShot). The heads of a sandhog dig straight tunnels into the dirt:
 * down under the ground, or up into a ceiling that it rose into. Each head is a projectile like the others.
 *
 * @param way The speed the weapon came down with: only its direction matters.
 * @returns The heads of the tunnels.
 */
function burrow(
  weapon: Weapon,
  shot: Shot,
  at: { x: number; y: number },
  way: { vx: number; vy: number },
  nextId: () => number,
  events: ShotEvent[]
): Shot[] {
  const hog = weapon.kind === "sandhog";
  const r = (hog ? SANDHOG_TUNNEL : weapon.radius) * ORIGINAL_SCALE;
  const count = weapon.warheads ?? 1;
  const straight = Math.atan2(way.vy, way.vx);
  events.push({ event: "explode", ...at, radius: r, weapon: weapon.id });
  // The heads of a digger set off the way it came, and wander from there. Those of a sandhog set off
  // into the dirt, each its own way, and go straight for a while: down or down to a side, or, into a
  // ceiling from below, up or up to a side (docs/ORIGINAL.md, "Sandhogs")
  const first = (Math.round(straight / (Math.PI / 4)) + 8) % 8;
  const into = way.vy < 0 ? 5 : 1;
  const heads: Shot[] = [];
  for (let i = 0; i < count; i++) {
    const id = i === 0 ? shot.id : nextId();
    const walk = hog
      ? {
          way: into + Math.floor(scatter(shot.id, i, 2.71) * 3),
          left: weapon.tunnel ?? 0,
          group: shot.id,
          run: hogRun(id, 0),
          slot: i
        }
      : { way: first, left: weapon.tunnel ?? 0, group: shot.id, slot: i };
    heads.push({ ...shot, ...at, id, vx: 0, vy: 0, warhead: true, walk });
  }
  return heads;
}

/** How far the head of a tunnel of a sandhog goes straight from its step `at` on, in steps. */
function hogRun(id: number, at: number) {
  return SANDHOG_RUN[0] + Math.floor(scatter(id * 7.7, at, 5.37) * (SANDHOG_RUN[1] - SANDHOG_RUN[0] + 1));
}

/**
 * The open air of a column, from its top to its bottom, which the head of a sandhog does not dig out
 * into: over the ground, or under a ceiling the cave. The cave is the widest stretch of air under the
 * ceiling: the tunnels and the holes that the charges blow in the ceiling and in the ground are much
 * narrower, and dirt under a hole in the ceiling still lies over the cave.
 */
function openAir(column: number[], ceiling: boolean, height: number): [number, number] {
  let cave: [number, number] | null = null;
  // The stretches of air between the dirt of the column, and under its lowest dirt
  for (let i = 1; ceiling && i < column.length; i += 2) {
    const below = i + 1 < column.length ? column[i + 1] : height;
    if (below > column[i] && (!cave || below - column[i] > cave[1] - cave[0])) cave = [column[i], below];
  }
  return cave ?? [0, column.length > 0 ? column[0] : height];
}

/**
 * Moves the head of a tunnel of a digger or a sandhog one step of the simulation forward. As in the
 * original it goes through the dirt a pixel of the original at a time, in one of eight ways, and eats
 * a narrow tunnel where it goes.
 *
 * - The head of a digger turns this way and that at any step by chance, and all of its steps take
 *   DIG_TIME. One that reaches a tank, a side or the bottom of the field stops there; from the top it
 *   turns back down.
 * - The head of a sandhog goes straight for a while, then turns by an eighth or a quarter of a turn,
 *   and it keeps in the dirt: where the ground or the ceiling ends, it turns back into it, and from the
 *   edges of the field it turns back in. Along its tunnel it sets off its charges,
 *   the last at the end of it, and one that reaches a tank goes off there.
 *
 * When the last head of the weapon is done, the dirt above the tunnels falls a moment later.
 *
 * @param until How many steps the head has walked in all when it stops this time.
 * @param pace How many steps it walks in a step of the fast machine: what it digs is put into the field at the end of
 *   those, or where a charge goes off, as on the fast machine, also when it stops in between.
 * @param alone Whether this is the last head of its weapon that still digs.
 * @returns The head after the steps, or null when it is done.
 */
function walkShot(
  field: FieldState,
  shot: Shot,
  weapon: Weapon,
  until: number,
  pace: number,
  events: ShotEvent[],
  world: World,
  alone: () => boolean
) {
  const { pending, ...kept } = shot.walk!;
  const walk: NonNullable<Shot["walk"]> = { ...kept, steps: kept.steps ?? 0 };
  const hog = weapon.kind === "sandhog";
  const r = (hog ? SANDHOG_TUNNEL : weapon.radius) * ORIGINAL_SCALE;
  // The charges of a sandhog go off along the tunnel at even distances
  const every = Math.max(1, Math.round((weapon.tunnel ?? 0) / (weapon.charges ?? 1)));
  let { x, y } = shot;
  let ops: TerrainOp[] = pending ?? [];
  const blow = (at: { x: number; y: number }) => {
    if (ops.length > 0) changeField(field, ops, null, shot.owner, events, world);
    ops = [];
    // The dirt falls when all of the sandhog is done, not at each charge
    detonate(field, weapon, at, shot, events, { ...world, hangs: () => true });
  };
  const stepOf = (way: number) => ({
    x: x + DIG_WAYS[way][0] * ORIGINAL_SCALE,
    y: y + DIG_WAYS[way][1] * ORIGINAL_SCALE
  });
  // Where a head of a sandhog that steps to p, going that way, would go out of the dirt or off the field: the way
  // that leads back, away from the edge or the air. -1 when it stays in the dirt, where it goes on through tunnels
  // and caves, and through the mouth of a tunnel that opens on the air towards the dirt, which in the picture of
  // a column is the air
  const awayFrom = (p: { x: number; y: number }, way: number) => {
    if (p.x < 0 || p.x >= field.width || p.y < 0 || p.y >= field.height) {
      return p.x < 0 ? 0 : p.x >= field.width ? 4 : p.y < 0 ? 2 : 6;
    }
    const [open, ground] = openAir(field.terrain[p.x], hasCeiling(field), field.height);
    // The dirt of a head in the open air is the ceiling above it when it is nearer to that than to the ground
    const up = open > 0 && p.y - open < ground - p.y;
    const dy = DIG_WAYS[way][1];
    return p.y < ground && p.y >= open && (up ? dy >= 0 : dy <= 0) ? (up ? 6 : 2) : -1;
  };
  for (; walk.steps! < until && walk.left > 0; walk.steps!++) {
    if (hog) {
      if (walk.run! <= 0) {
        const turn = scatter(shot.id * 7.7, walk.left, 7.31);
        walk.way = (walk.way + [1, 7, 2, 6][Math.floor(turn * 4)]) % 8;
        walk.run = hogRun(shot.id, walk.left);
      }
      walk.run! -= 1;
    } else {
      const turn = scatter(shot.id, walk.left, 7.31);
      if (turn < DIG_TURN) walk.way = (walk.way + 1) % 8;
      else if (turn < 2 * DIG_TURN) walk.way = (walk.way + 7) % 8;
    }
    let next = stepOf(walk.way);
    if (next.y < 0 && !hog) {
      // At the top of the field the head of a digger turns back down, as a mirror throws it: in the original
      // a digger dug as much up into a ceiling as down into the ground (docs/ORIGINAL.md, "Diggers")
      walk.way = (8 - walk.way) % 8;
      next = stepOf(walk.way);
    }
    const off = next.x < 0 || next.x >= field.width || next.y < 0 || next.y >= field.height;
    if (off && !hog) {
      walk.left = 0;
      break;
    }
    if (!off && field.tanks.some((tank) => tank.energy > 0 && hitsTank(tank, next.x, next.y))) {
      if (hog) blow(next);
      walk.left = 0;
      break;
    }
    walk.left -= 1;
    const away = hog ? awayFrom(next, walk.way) : -1;
    if (away >= 0) {
      // It turns to the way away or to one beside it, by chance, and stays where it is for this step. If that
      // way leads out too, it takes the next that leads back into the dirt, the nearest to the way away first.
      // Where none does, it goes on away through the open air, as through a cave
      const first = Math.floor(scatter(shot.id * 7.7, walk.left, 3.91) * 3);
      const ways = [0, 1, 2].map((k) => (away + 7 + ((first + k) % 3)) % 8);
      ways.push((away + 2) % 8, (away + 6) % 8, (away + 3) % 8, (away + 5) % 8);
      const back = ways.find((way) => awayFrom(stepOf(way), way) < 0);
      walk.way = back ?? away;
      walk.run = hogRun(shot.id, walk.left);
      const on = stepOf(away);
      if (back === undefined && on.x >= 0 && on.x < field.width && on.y >= 0 && on.y < field.height) {
        ({ x, y } = on);
        ops.push({ op: "carve", x, y, r });
      }
    } else {
      ({ x, y } = next);
      ops.push({ op: "carve", x, y, r });
    }
    if (hog && walk.left % every === 0) blow({ x, y });
  }
  if (walk.left > 0 && walk.steps! % pace !== 0) return { ...shot, x, y, walk: { ...walk, pending: ops } };
  if (ops.length > 0) changeField(field, ops, null, shot.owner, events, world);
  if (walk.left > 0) return { ...shot, x, y, walk };
  if (alone() && !world.hangs()) {
    const steps = Math.ceil(((hog ? SANDHOG_HOLD : DIG_HOLD) * STEPS_PER_SECOND) / 1000);
    world.settleAfterBlast({ x, y }, { ops: [{ op: "settle" }], steps }, shot);
  }
  return null;
}

/**
 * Moves the heads of a digger or a sandhog on by a step of the simulation. They walk the steps they would on a fast
 * machine, where each head walks digPace steps in a step, one head after the other; when the time of digging is
 * longer (DIG_TIME), a step of the simulation walks only a part of that, and the next goes on where it stopped. So
 * the heads always take their steps in the same order, whatever the time: the tunnels of a sandhog depend on the
 * dirt that the others have dug and blown up, and on the tanks they have hurt, so the order matters.
 *
 * @param heads The heads of one weapon, in the order of their slots.
 * @returns Those that still dig.
 */
function digGroup(field: FieldState, heads: Shot[], weapon: Weapon, events: ShotEvent[], world: World): Shot[] {
  const pace = digPace(weapon);
  const count = weapon.warheads ?? 1;
  const clock = heads[0].walk!.clock ?? 0;
  const target = clock + DIG_MEASURED / (world.digTime ?? DIG_TIME);
  const walking = new Map<number, Shot | null>(heads.map((head) => [head.walk!.slot ?? 0, head]));
  const slots = [...walking.keys()].sort((a, b) => a - b);
  const left = () => [...walking.values()].filter((head) => head !== null).length;
  for (let step = Math.floor(clock); step < target; step++) {
    for (const slot of slots) {
      const head = walking.get(slot);
      if (!head) continue;
      // Each head has its share of a step of the fast machine, one after the other
      const start = step + slot / count;
      if (start >= target) break;
      const share = Math.min(1, (target - start) * count);
      const until = Math.floor(step * pace + share * pace + 1e-9);
      walking.set(
        slot,
        walkShot(field, head, weapon, until, pace, events, world, () => left() === 1)
      );
    }
  }
  return slots.flatMap((slot) => {
    const head = walking.get(slot);
    return head ? [{ ...head, walk: { ...head.walk!, clock: target } }] : [];
  });
}

/**
 * A charge goes off at the turret: it destroys a wedge of dirt, from the turret the way it points,
 * or throws one there if it is a Dirt Charge: that dirt then falls where it is.
 * It harms nobody, but a tank whose ground it takes falls. The wedge is made of circles that grow
 * with the distance, so that the changes are ones that everyone who draws the field already knows.
 */
function charge(field: FieldState, weapon: Weapon, shot: Shot, events: ShotEvent[], world: World) {
  const speed = Math.hypot(shot.vx, shot.vy);
  const way = speed > 0 ? { x: shot.vx / speed, y: shot.vy / speed } : { x: 0, y: -1 };
  const narrow = Math.sin(((weapon.spread ?? 30) * Math.PI) / 180);
  // The middle of the last circle is where the circle just reaches the radius of the weapon
  // With Extra Dirt a Dirt Charge throws further; a charge that destroys dirt is as it was
  const more = weapon.dirt && field.extraDirt === true ? EXTRA_DIRT : 1;
  const far = (blastRadius(weapon) * scaleOf(field) * more) / (1 + narrow);
  const ops: TerrainOp[] = [];
  const near = weapon.dirt ? DIRT_CHARGE_START : 0;
  for (let i = 0; i <= CHARGE_CIRCLES; i++) {
    const distance = near + ((far - near) * i) / CHARGE_CIRCLES;
    const r = Math.max(weapon.dirt ? 1 : CHARGE_START, Math.round(distance * narrow));
    ops.push({
      op: weapon.dirt ? "fill" : "carve",
      x: Math.round(shot.x + way.x * distance),
      y: Math.round(shot.y + way.y * distance),
      r
    });
  }
  ops.push(...settling(world));
  events.push({
    event: "explode",
    x: Math.round(shot.x),
    y: Math.round(shot.y),
    radius: CHARGE_START,
    weapon: weapon.id
  });
  changeField(field, ops, null, shot.owner, events, world);
}

/**
 * Changes the terrain, and makes what follows happen to the tanks: an explosion among the changes
 * damages those it reaches, the dirt that has nothing under it falls, and the tanks come down with
 * the ground: a fall takes energy from a tank too, by its height.
 *
 * @param harm What damages tanks, if something does: how much it takes from a tank, and whether it gets through a shield.
 */
interface BlastHarm {
  to: (tank: TankState) => number;
  through?: boolean;
}

function blastDamage(tank: TankState, harm: BlastHarm, by: number, events: ShotEvent[]) {
  if (tank.energy <= 0) return 0;
  const amount = harm.to(tank);
  if (amount <= 0 || tank.shield <= 0 || by === tank.id || harm.through) return amount;
  const taken = Math.min(tank.shield, amount);
  tank.shield -= taken;
  if (tank.shield === 0) dropShield(tank);
  events.push({ event: "shield", id: tank.id, amount: taken, by });
  return amount - taken;
}

function changeField(
  field: FieldState,
  ops: TerrainOp[],
  harm: BlastHarm | null,
  by: number,
  events: ShotEvent[],
  world: World,
  delayFalls = false
) {
  ops.forEach((op) => changeTerrain(field, op));
  for (const tank of field.tanks) {
    const amount = harm ? blastDamage(tank, harm, by, events) : 0;
    // A tank falls with the ground under it, and the fall hurts it. Dirt that lands on it does not lift it.
    // What it falls to is the dirt below it: dirt that hangs above it is not ground. It stands while
    // any of the columns under it has ground at its height
    const fall = standBelow(field.terrain, tank.x, widthOf(tank) / 2, tank.y, field.height) - tank.y;
    tank.y += fall;
    let hurt = Math.floor((fall / ORIGINAL_SCALE) * FALL_DAMAGE);
    // A parachute opens when the fall would hurt enough to be worth one, and takes all of its damage
    let parachute = false;
    if (tank.energy > 0 && hurt > (world.thresholds[tank.id] ?? PARACHUTE_THRESHOLD) && world.parachutes[tank.id] > 0) {
      world.parachutes[tank.id] -= 1;
      hurt = 0;
      parachute = true;
      events.push({ event: "parachute", id: tank.id });
    }
    if (delayFalls && tank.energy > 0 && fall > 0) world.land(tank, hurt, fall, by, parachute);
    else damageTank(tank, amount + hurt, by, events);
  }
  events.push({ event: "terrain", ops });
}

function damageTank(tank: TankState, amount: number, by: number, events: ShotEvent[]) {
  amount = Math.min(tank.energy, amount);
  if (amount <= 0) return;
  tank.energy -= amount;
  // A tank cannot fire harder than its energy allows.
  tank.power = Math.min(tank.power, tank.energy * 10);
  events.push({ event: "damage", id: tank.id, energy: tank.energy, amount, by });
}

/**
 * A number from 0 up to 1 that looks like chance but is always the same for the same three numbers:
 * what is scattered is scattered the same way whenever the same thing happens.
 */
function scatter(a: number, b: number, c: number) {
  const value = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return value - Math.floor(value);
}

/**
 * What a roller of a player rolls on at a column: the ground, or the top of the ring of a Shield or a
 * Heavy Shield of another tank where that is over the ground. As measured from the original, such a
 * ring is as ground to a roller: one that comes down on it rolls off along it, and one that rolls to
 * it along the ground cannot go up it (docs/ORIGINAL.md, "Shields"). The shields that deflect or lift
 * what comes are not measured, and a roller does not roll on them.
 */
function rollerGround(field: FieldState, x: number, by: number) {
  let y = groundAt(field.terrain, Math.min(field.width - 1, Math.max(0, x)), field.height, hasCeiling(field));
  for (const tank of field.tanks) {
    if (tank.energy <= 0 || tank.shield <= 0 || tank.deflects || tank.repels || tank.id === by) continue;
    const middle = shieldMiddle(tank);
    const aside = Math.abs(x - middle.x);
    if (aside > SHIELD_RADIUS) continue;
    y = Math.min(y, Math.round(middle.y - Math.sqrt(SHIELD_RADIUS ** 2 - aside ** 2)));
  }
  return y;
}

/**
 * A roller that has come down at a column and starts to roll: downhill, as in the original even when
 * it came the other way; on level ground the way it was going.
 */
function startRoll(field: FieldState, shot: Shot, at: number, vx: number): Shot {
  const x = Math.min(field.width - 1, Math.max(0, Math.round(at)));
  const ground = (x: number) => rollerGround(field, x, shot.owner);
  const way = vx < 0 ? -1 : 1;
  // A few pixels to each side: a gentle slope is a staircase of whole pixels
  const direction: 1 | -1 = ground(x - 4 * way) > ground(x + 4 * way) ? (way === 1 ? -1 : 1) : way;
  const roll = { direction, progress: 0, low: ground(x), time: 0 };
  return { ...shot, x, y: ground(x) - ROLLER_HEIGHT, vx: 0, vy: 0, roll };
}

/**
 * Moves a roller that is on the ground one step of the simulation forward. As in the original it
 * rolls at an even pace, down slopes and along level ground but never up: where the ground rises
 * ahead of it, it is in a valley and explodes. It also explodes when it reaches a tank, and when it
 * has rolled for too long. The ring of a shield is ground to it (`rollerGround`).
 *
 * @returns The roller after the step, or null when it has exploded or rolled off the field.
 */
function rollShot(field: FieldState, shot: Shot, weapon: Weapon, events: ShotEvent[], world: World): Shot | null {
  const roll = { ...shot.roll! };
  const ground = (x: number) => rollerGround(field, x, shot.owner);
  const explode = (x: number) => {
    detonate(field, weapon, { x, y: ground(x) }, shot, events, world);
    return null;
  };
  const atTank = (x: number) =>
    field.tanks.some(
      (tank) =>
        tank.energy > 0 && Math.abs(x - tank.x) <= widthOf(tank) / 2 && Math.abs(ground(x) - tank.y) <= TANK_HEIGHT
    );

  let x = Math.round(shot.x);
  roll.time += 1 / STEPS_PER_SECOND;
  if (roll.time > ROLLER_TIME || atTank(x)) return explode(x);

  roll.progress += ROLLER_SPEED / STEPS_PER_SECOND;
  for (;;) {
    let next = x + roll.direction;
    if (next < 0 || next >= field.width) {
      if (roll.progress < 1) break;
      roll.progress -= 1;
      // At the edge of the field a roller does what the walls say: rolls out, goes off against it, turns back
      // or comes in from the other side
      if (field.walls === "none") return null;
      if (field.walls === "concrete") return explode(x);
      if (WALL_BOUNCE[field.walls] !== undefined) {
        roll.direction = roll.direction === 1 ? -1 : 1;
        continue;
      }
      next = next < 0 ? field.width - 1 : 0;
      x = next;
      roll.low = Math.max(roll.low, ground(x));
      continue;
    }
    // y grows downwards. Ground a pixel of ours higher is still level in the original, whose pixels are two of ours.
    if (ground(next) < roll.low - 1) return explode(x);
    // A pixel down takes as long as a pixel sideways
    const cost = 1 + Math.max(0, ground(next) - ground(x));
    if (roll.progress < cost) break;
    roll.progress -= cost;
    x = next;
    roll.low = Math.max(roll.low, ground(x));
    if (atTank(x)) return explode(x);
  }
  return { ...shot, roll, x, y: ground(x) - ROLLER_HEIGHT, vx: 0, vy: 0 };
}

/**
 * How many bombs a Funky Bomb throws: from five to ten, by chance, but the same whenever the same bomb goes off
 * at the same place.
 */
export const funkyCount = (id: number, x: number) =>
  FUNKY_BOMBS_LEAST + Math.floor(scatter(id + 2, x, 3) * (FUNKY_BOMBS_MOST - FUNKY_BOMBS_LEAST + 1));

/**
 * A Funky Bomb throws bombs from where it went off: each of them explodes where it comes down. As in the original
 * (docs/ORIGINAL.md, "The Funky Bomb") they all rise as high, the higher the lower on the field it went off, and
 * each goes sideways at a speed of its own, but none so fast that it could leave the field. With them comes the
 * last, large ball, which waits for them.
 */
function funkyBombs(
  field: FieldState,
  shot: Shot,
  at: { x: number; y: number },
  weapon: Weapon,
  nextId: () => number
): Shot[] {
  const up = funkyUp(field, at.y);
  const aside = funkyAside(field);
  // No bomb is thrown out of the field, as in the original: one that would pass a side before it has fallen to the
  // bottom of the field is thrown slower, so that it would come to the bottom just inside the side
  const gravity = gravityOf(field);
  const rise = (up * up) / (2 * gravity);
  const air = up / gravity + Math.sqrt((2 * (rise + Math.max(0, field.height - at.y))) / gravity);
  const least = Math.min(0, (FUNKY_INSIDE - at.x) / air);
  const most = Math.max(0, (field.width - FUNKY_INSIDE - at.x) / air);
  const blastGroup = shot.blastGroup ?? shot.id;
  // From six tenths of the size of the weapon to a fifth larger: radii of 12 to 24 pixels of the
  // original at Normal, as measured
  const sizes = Array.from({ length: funkyCount(shot.id, at.x) }, (_, i) => 0.6 + 0.6 * scatter(shot.id + 1, at.x, i));
  /** How many steps the ball of an explosion of the weapon of a size grows for: the next bomb is thrown then. */
  const grows = (size: number) =>
    stepsAt(explosionTime(Math.round(blastRadius(weapon) * size * scaleOf(field)), weapon.id) * EXPLOSION_GROWTH);
  const bombs = sizes.map((size, i): Shot => {
    return {
      ...shot,
      // A bomb thrown from a tank that explodes is a bomb as any other, and one thrown from a guided shot is not guided
      death: undefined,
      guide: undefined,
      ...at,
      id: nextId(),
      weapon: weapon.id,
      blastGroup,
      warhead: true,
      leaving: blastRadius(weapon) * scaleOf(field),
      part: i,
      // One at a time, as in the original: the first when the ball of the Funky Bomb has grown, and each of the
      // others when the bomb before it has gone off and its ball has grown
      wait: grows(i === 0 ? 1 : sizes[i - 1]),
      ...(i > 0 ? { behind: true } : {}),
      size,
      vx: Math.min(most, Math.max(least, (2 * scatter(at.x + 1, shot.id, i) - 1) * aside)),
      vy: -up
    };
  });
  const last: Shot = {
    id: nextId(),
    owner: shot.owner,
    weapon: weapon.id,
    blastGroup,
    last: true,
    ...at,
    vx: 0,
    vy: 0
  };
  return [...bombs, last];
}

/**
 * How long a destroyed tank stays before it explodes, in steps: its turret spins for about 1.2
 * seconds in the original (docs/ORIGINAL.md, "Death explosions").
 */
export const DEATH_DELAY = Math.round(1.2 * STEPS_PER_SECOND);

/**
 * The ways a destroyed tank explodes in the original, with how many times each was seen in 21 deaths
 * (docs/ORIGINAL.md, "Death explosions"), and the weapon each is like. One is drawn by chance.
 */
export const DEATH_KINDS = [
  { death: "baby-nuke", weapon: "baby-nuke", seen: 3 },
  { death: "nuke", weapon: "nuke", seen: 2 },
  { death: "funky-bomb", weapon: "funky-bomb", seen: 2 },
  { death: "napalm", weapon: "napalm", seen: 2 },
  { death: "beam", weapon: "laser", seen: 3 },
  { death: "sparks", weapon: "riot-blast", seen: 2 },
  { death: "dirt", weapon: "dirt-ball", seen: 1 },
  { death: "missile", weapon: "missile", seen: 1 },
  { death: "vanish", weapon: DEFAULT_WEAPON, seen: 5 }
] as const;

export type DeathKind = (typeof DEATH_KINDS)[number]["death"];

/** Which way a tank explodes: by chance, but the same whenever the same tank dies at the same place. */
export function deathKind(tank: TankState): (typeof DEATH_KINDS)[number] {
  const all = DEATH_KINDS.reduce((sum, kind) => sum + kind.seen, 0);
  let left = scatter(tank.id + 0.5, tank.x, tank.y) * all;
  for (const kind of DEATH_KINDS) {
    left -= kind.seen;
    if (left < 0) return kind;
  }
  return DEATH_KINDS[0];
}

/**
 * The explosion of a tank that was destroyed, waiting to go off where the tank is. What it does to the
 * others is done in the name of the one who destroyed the tank.
 */
export function deathShot(tank: TankState, by: number, id: number, kind = deathKind(tank)): Shot {
  return {
    id,
    owner: by,
    weapon: kind.weapon,
    death: { kind: kind.death, tank: tank.id },
    x: Math.round(tank.x),
    y: Math.round(tank.y - TANK_HEIGHT / 2),
    // What goes off at the tank goes up from it
    vx: 0,
    vy: -1,
    wait: DEATH_DELAY
  };
}

/** Half the width of the beam that a tank can go up in, in pixels: about 8 pixels of the original wide. */
export const DEATH_BEAM = 8;
/** How many rays of sparks burst from a tank, and how far each reaches at most, in pixels. Our own values. */
export const SPARK_RAYS = 9;
export const SPARK_REACH = 60 * ORIGINAL_SCALE;
/**
 * The holes that a ray of sparks burns, in pixels: circles this large, one every SPARK_STEP along the ray. The screens
 * read the rays from them to draw the sparks (client/components/deathSparks.ts). Our own values.
 */
export const SPARK_HOLE = 4;
export const SPARK_STEP = 8;

/** A destroyed tank explodes, in one of the ways of DEATH_KINDS. */
function deathBlast(
  field: FieldState,
  shot: Shot,
  events: ShotEvent[],
  world: World,
  nextId: () => number,
  flying: Shot[]
) {
  const weapon = findWeapon(shot.weapon) ?? WEAPONS[0];
  const tank = field.tanks.find(({ id }) => id === shot.death?.tank);
  const at = tank
    ? { x: Math.round(tank.x), y: Math.round(tank.y - TANK_HEIGHT / 2) }
    : { x: Math.round(shot.x), y: Math.round(shot.y) };
  const settle = settling(world);
  switch (shot.death?.kind) {
    case "vanish":
      // It is gone, with nothing to be seen
      return;
    case "napalm": {
      const x = Math.min(field.width - 1, Math.max(0, at.x));
      const ground = field.terrain.map((_, column) => groundAt(field.terrain, column, field.height, hasCeiling(field)));
      flying.push({ ...shot, death: undefined, x, y: at.y, vx: 0, vy: 0, spill: { left: weapon.amount ?? 0, ground } });
      return;
    }
    case "beam": {
      // A beam of light from the top of the field to the bottom, through the tank: it burns a shaft
      // through the dirt and hurts the tanks it goes through as a Laser does
      events.push({ event: "beam", x1: at.x, y1: 0, x2: at.x, y2: field.height, weapon: "death-beam" });
      const ops: TerrainOp[] = [];
      for (let y = 0; y <= field.height; y += DEATH_BEAM) ops.push({ op: "carve", x: at.x, y, r: DEATH_BEAM });
      const to = (tank: TankState) =>
        (tank.laserproof && tank.shield > 0) || Math.abs(tank.x - at.x) > DEATH_BEAM + widthOf(tank) / 2
          ? 0
          : weapon.damage;
      changeField(field, [...ops, ...settle], { to, through: true }, shot.owner, events, world);
      // The turn goes on while the beam is seen
      seenFor(world, shot, DEATH_BEAM_TIME);
      return;
    }
    case "sparks": {
      // Sparks burst up and to the sides, and burn rays of holes into the dirt they fly through. They hurt no one.
      events.push({ event: "explode", ...at, radius: CHARGE_START, weapon: weapon.id });
      const ops: TerrainOp[] = [];
      for (let ray = 0; ray < SPARK_RAYS; ray++) {
        const angle = Math.PI * (0.05 + (0.9 * (ray + scatter(shot.id, ray, 1))) / SPARK_RAYS);
        const reach = SPARK_REACH * (0.4 + 0.6 * scatter(ray, shot.id, 2));
        for (let distance = SPARK_STEP; distance <= reach; distance += SPARK_STEP) {
          const x = Math.round(at.x + Math.cos(angle) * distance);
          ops.push({ op: "carve", x, y: Math.round(at.y - Math.sin(angle) * distance), r: SPARK_HOLE });
        }
      }
      changeField(field, [...ops, ...settle], null, shot.owner, events, world);
      return;
    }
    case "funky-bomb":
      detonate(field, weapon, at, shot, events, world);
      flying.push(...funkyBombs(field, { ...shot, ...at }, at, weapon, nextId));
      return;
    default:
      detonate(field, weapon, at, shot, events, world);
  }
}

/**
 * Moves the projectiles one step of the simulation forward, and makes what follows happen to the
 * field: an explosion destroys the dirt around it, the dirt above falls, and the tanks come down
 * with the ground.
 *
 * @param nextId Gives the id of a new projectile: the warheads of a MIRV are new ones.
 * @param parachutes How many parachutes each tank has, by the id of its player. One that opens is taken from here.
 * @param hangs Asked whenever dirt is left with nothing under it: whether it stays hanging in the air instead of falling (Suspend Dirt).
 * @param thresholds The safety threshold of the parachutes of each tank, by the id of its player: PARACHUTE_THRESHOLD for one that is not told.
 * @returns The projectiles that are still in the air, and what happened.
 */
/** Where a guided projectile is aimed at a tank: the middle of it. */
const middleOf = (tank: TankState) => ({ x: tank.x, y: tank.y - TANK_HEIGHT / 2 });

/**
 * The speed of a projectile in the next step: as viscous air, gravity and the wind change it, or as its guidance system steers
 * it. A guidance system steers from when the projectile has come where it works (docs/ORIGINAL.md, "Guidance"):
 * Heat Guidance near a tank of another player, Horz Guidance level with its target, Vert Guidance over it, and a
 * Lazy Boy from the start. From then on the projectile flies straight to its target, the middle of the tank or the
 * point of the field that was chosen, without gravity or wind. When the tank it steers to is gone, the projectile
 * flies on as any other; a point is never gone.
 */
function steer(field: FieldState, shot: Shot, dt: number): { vx: number; vy: number; guide?: Guide } {
  const keeps = airKeeps(field.viscosity ?? 0, dt);
  // The wind does not push the bombs that a Funky Bomb throws, as measured (docs/ORIGINAL.md, "The Funky Bomb")
  const push = shot.part === undefined ? field.wind * WIND_PER_UNIT * dt : 0;
  const free = { vx: shot.vx * keeps + push, vy: shot.vy * keeps + gravityOf(field) * dt };
  const guide = shot.guide;
  if (!guide) return free;
  const alive = (tank: TankState) => tank.energy > 0;
  let target = guide.point ? undefined : field.tanks.find((tank) => tank.id === guide.target && alive(tank));
  if (!guide.point && guide.target !== undefined && !target) {
    // The target is gone: Heat Guidance looks for another, the others fly on as any other
    return guide.kind === "heat" ? { ...free, guide: { kind: "heat" } } : free;
  }
  if (!target && !guide.point && guide.kind !== "heat") return free;
  let speed = guide.speed;
  if (speed === undefined) {
    const next = { x: shot.x + free.vx * dt, y: shot.y + free.vy * dt };
    if (guide.kind === "heat") {
      // The nearest tank of another player that it has come near enough to
      const near = field.tanks
        .filter((tank) => alive(tank) && tank.id !== shot.owner)
        .map((tank) => ({ tank, distance: Math.hypot(shot.x - tank.x, shot.y - middleOf(tank).y) }))
        .filter(({ distance }) => distance <= HEAT_RANGE)
        .sort((a, b) => a.distance - b.distance)[0];
      if (!near) return { ...free, guide };
      target = near.tank;
    } else if (guide.kind === "horizontal") {
      const level = (guide.point ?? middleOf(target!)).y;
      if ((shot.y - level) * (next.y - level) > 0) return { ...free, guide };
    } else if (guide.kind === "vertical") {
      // Only from above: one that passes under the target is not sent up to it
      const over = guide.point ?? middleOf(target!);
      if ((shot.x - over.x) * (next.x - over.x) > 0 || shot.y >= over.y) return { ...free, guide };
    }
    speed = guide.kind === "lazy" ? LAZY_SPEED : Math.max(GUIDED_LEAST, Math.hypot(shot.vx, shot.vy));
  }
  // Heat Guidance is never given a point: it has found a tank
  const to = target ? middleOf(target) : guide.point!;
  const distance = Math.hypot(to.x - shot.x, to.y - shot.y) || 1;
  return {
    vx: ((to.x - shot.x) / distance) * speed,
    vy: ((to.y - shot.y) / distance) * speed,
    guide: { ...guide, ...(target ? { target: target.id } : {}), speed }
  };
}

/**
 * The way of a projectile with a Lazy Boy in a step, a pixel at a time: straight to the target, and up along what
 * is in the way, as in the original, where it climbs the side of a hill and goes on from the top. What is right
 * under it, as dirt over a buried tank, it does not climb: it goes off on it.
 */
function lazyWay(field: FieldState, from: { x: number; y: number }, to: { x: number; y: number }, length: number) {
  const points: { x: number; y: number }[] = [];
  let at = from;
  for (let i = 0; i < Math.ceil(length); i++) {
    const distance = Math.hypot(to.x - at.x, to.y - at.y);
    if (distance <= 1) {
      points.push(to);
      break;
    }
    const step = { x: (to.x - at.x) / distance, y: (to.y - at.y) / distance };
    let next = { x: at.x + step.x, y: at.y + step.y };
    const climb = { x: at.x, y: at.y - 1 };
    const tank = field.tanks.some((candidate) => hitsTank(candidate, next.x, next.y));
    const blocked = !tank && isDirt(field.terrain, next.x, next.y);
    if (blocked && Math.abs(step.x) > 0.1 && !isDirt(field.terrain, climb.x, climb.y)) next = climb;
    points.push(next);
    at = next;
  }
  return points;
}

/** Whether a projectile is a bomb of a Funky Bomb in the air: it flies FUNKY_PACE times as fast as the others. */
const hurries = (shot: Shot) =>
  shot.part !== undefined && !shot.wait && !shot.settlement && !shot.last && !shot.landing && !shot.death;

/**
 * Moves everything that flies by a step. The bombs of a Funky Bomb that are in the air are moved FUNKY_PACE steps:
 * they fly the way any projectile would, only faster, as in the original.
 */
export function stepShots(
  field: FieldState,
  shots: Shot[],
  nextId: () => number = (() => {
    let id = Math.max(0, ...shots.map((shot) => shot.id));
    return () => ++id;
  })(),
  parachutes: Record<number, number> = {},
  hangs: () => boolean = () => false,
  thresholds: Record<number, number> = {},
  /** How long a digger digs, in seconds: DIG_TIME in the game, others in the tests. */
  digTime: number = DIG_TIME
): { shots: Shot[]; events: ShotEvent[] } {
  const step = stepOnce(field, shots, nextId, parachutes, hangs, thresholds, digTime);
  for (let pass = 1; pass < FUNKY_PACE; pass++) {
    const fast = step.shots.filter(hurries);
    if (fast.length === 0) break;
    const more = stepOnce(field, fast, nextId, parachutes, hangs, thresholds, digTime);
    step.shots = [...step.shots.filter((shot) => !fast.includes(shot)), ...more.shots];
    step.events.push(...more.events);
  }
  return step;
}

/** Moves everything by one step of the simulation. */
function stepOnce(
  field: FieldState,
  shots: Shot[],
  nextId: () => number,
  parachutes: Record<number, number>,
  hangs: () => boolean,
  thresholds: Record<number, number>,
  digTime: number
): { shots: Shot[]; events: ShotEvent[] } {
  const dt = 1 / STEPS_PER_SECOND;
  const flying: Shot[] = [];
  const events: ShotEvent[] = [];

  const world: World = {
    parachutes,
    thresholds,
    hangs,
    digTime,
    settleAfterBlast: (at, settlement, shot) =>
      flying.push({
        ...at,
        id: nextId(),
        owner: shot.owner,
        weapon: shot.weapon,
        vx: 0,
        vy: 0,
        blastGroup: shot.blastGroup ?? shot.id,
        settlement
      }),
    land: (tank, damage, fall, by, parachute) =>
      flying.push({
        id: nextId(),
        owner: by,
        weapon: DEFAULT_WEAPON,
        x: tank.x,
        y: tank.y,
        vx: 0,
        vy: 0,
        // The turn stays open for as long as the tank is shown coming down
        landing: { tank: tank.id, damage, steps: Math.ceil(fallSeconds(fall, parachute) * STEPS_PER_SECOND) }
      })
  };

  // Whether a Funky Bomb is not over yet: its bombs, its last ball or what they blow up are still to be seen
  const funkyGoesOn = shots.some(
    (other) =>
      !other.death &&
      findWeapon(other.weapon)?.kind === "funky" &&
      (other.part !== undefined || other.last || (other.settlement !== undefined && other.settlement.steps > 0))
  );

  // The heads of diggers and sandhogs that have walked this step with the first head of their weapon
  const driven = new Set<Shot>();
  for (const [index, shot] of shots.entries()) {
    // A tank that a Funky Bomb destroyed waits for all of it before it explodes: its time starts only then
    if (shot.death && shot.wait && funkyGoesOn) {
      flying.push(shot);
      continue;
    }
    if (shot.settlement) {
      const { steps, crater, harm } = shot.settlement;
      if (crater && crater.at === steps - 1) {
        changeTerrain(field, crater.op);
        events.push({ event: "terrain", ops: [crater.op] });
      }
      if (harm && steps === 1) {
        // The blast has faded: now it is seen what it did
        const to = (tank: TankState) => harm[tank.id] ?? 0;
        for (const tank of field.tanks) {
          damageTank(tank, blastDamage(tank, { to }, shot.owner, events), shot.owner, events);
        }
      }
      flying.push({ ...shot, settlement: { ...shot.settlement, steps: Math.max(0, steps - 1) } });
      continue;
    }
    if (shot.last) {
      // The last ball of a Funky Bomb goes off when nothing else of the Funky Bomb is in the air or seen
      const others = [...flying, ...shots.slice(index + 1)].some(
        (other) =>
          other.blastGroup === shot.blastGroup && !other.last && (!other.settlement || other.settlement.steps > 0)
      );
      if (others) flying.push(shot);
      else {
        const at = { x: Math.round(shot.x), y: Math.round(shot.y) };
        const weapon = findWeapon(shot.weapon) ?? WEAPONS[0];
        detonate(field, weapon, at, shot, events, world, blastRadius(weapon) * FUNKY_LAST, undefined, true);
      }
      continue;
    }
    if (shot.wait) {
      // Not thrown yet: it waits where the weapon went off. A bomb that is thrown after another starts to wait
      // only when that one is gone: it went off, or it flew out of the field
      if (shot.behind) {
        const before = shots.some(
          (other) =>
            other.blastGroup === shot.blastGroup &&
            other.part === (shot.part ?? 0) - 1 &&
            !other.settlement &&
            !other.last
        );
        flying.push(before ? shot : { ...shot, behind: undefined });
        continue;
      }
      const { wait, ...thrown } = shot;
      flying.push(wait > 1 ? { ...thrown, wait: wait - 1 } : thrown);
      continue;
    }
    if (shot.landing) {
      const { steps, tank: id, damage } = shot.landing;
      if (steps > 1) flying.push({ ...shot, landing: { ...shot.landing, steps: steps - 1 } });
      else {
        const tank = field.tanks.find(({ id: tankId }) => tankId === id);
        if (tank) damageTank(tank, damage, shot.owner, events);
      }
      continue;
    }
    if (shot.death) {
      deathBlast(field, shot, events, world, nextId, flying);
      continue;
    }
    const weapon = findWeapon(shot.weapon) ?? WEAPONS[0];
    if (shot.pour) {
      // Liquid dirt oozes out of where it landed, a little at every step
      const amount = Math.min(shot.pour.left, Math.ceil(POUR_SPEED / STEPS_PER_SECOND));
      changeField(field, [{ op: "pour", x: Math.round(shot.x), amount }], null, shot.owner, events, world);
      if (shot.pour.left > amount) flying.push({ ...shot, pour: { left: shot.pour.left - amount } });
      continue;
    }
    if (shot.spill) {
      const spilling = spillShot(field, shot, weapon, events, world);
      if (spilling) flying.push(spilling);
      continue;
    }
    if (shot.walk) {
      // The heads of a weapon walk together, when the first of them comes
      if (driven.has(shot)) continue;
      const group = shot.walk.group;
      const heads = shots.slice(index).filter((other) => other.walk?.group === group);
      for (const head of heads) driven.add(head);
      flying.push(...digGroup(field, heads, weapon, events, world));
      continue;
    }
    if (weapon.kind === "charge") {
      charge(field, weapon, shot, events, world);
      continue;
    }
    if (weapon.kind === "plasma") {
      plasma(field, weapon, shot, events, world);
      continue;
    }
    if (weapon.kind === "laser") {
      laser(field, weapon, shot, events, world);
      continue;
    }
    if (shot.roll) {
      const rolling = rollShot(field, shot, weapon, events, world);
      if (rolling) flying.push(rolling);
      continue;
    }
    let { vx, vy, guide } = steer(field, shot, dt);
    // A shield that repels pushes the projectile of another that is over its tank up and aside, the harder the
    // nearer it is: one that comes down on the tank is turned away, if it is not too fast
    let repelled = shot.repelled;
    for (const tank of shot.leaving ? [] : field.tanks) {
      if (!tank.repels || tank.shield <= 0 || tank.energy <= 0 || tank.id === shot.owner) continue;
      // Upwards, as in the original, and on the way it is going: it flies over the tank and lands beyond it. One
      // that comes straight down is pushed to a side, so that it does not hang in the air
      const aside = shot.x - tank.x;
      const above = tank.y - TANK_HEIGHT - shot.y;
      if (Math.abs(aside) > REPEL_WIDTH || above <= 0 || above > REPEL_HEIGHT) continue;
      const push = tank.repels * gravityOf(field) * (1 - above / REPEL_HEIGHT);
      const onward = Math.abs(vx) > 1 ? Math.sign(vx) : shot.id % 2 === 0 ? 1 : -1;
      vy -= push * dt;
      vx += onward * push * 0.6 * dt;
      // A shield that pushes a guided projectile away takes its guidance from it: our own rule
      guide = undefined;
      if (!repelled?.includes(tank.id)) {
        repelled = [...(repelled ?? []), tank.id];
        tank.shield = Math.max(0, tank.shield - REPEL_COST);
        events.push({ event: "deflect", id: tank.id, x: Math.round(shot.x), y: Math.round(shot.y) });
        if (tank.shield === 0) dropShield(tank);
      }
    }
    const from = { x: shot.x, y: shot.y };
    // A Lazy Boy goes its own way, to its target inside the field: the walls have nothing to do with it
    const lazy = guide?.kind === "lazy" && guide.speed ? guide : undefined;
    const aimed = lazy && !lazy.point ? field.tanks.find((tank) => tank.id === lazy.target) : undefined;
    const target = lazy?.point ?? (aimed && middleOf(aimed));
    const way = target ? lazyWay(field, from, target, lazy!.speed! * dt) : null;
    const to = way ? { ...way[way.length - 1] } : { x: shot.x + vx * dt, y: shot.y + vy * dt };
    // A projectile that is steered to a point of the field is there when the step takes it that far: it stops at
    // the point, and does not fly past it
    const point = guide?.speed ? guide.point : undefined;
    const arrives =
      point !== undefined && Math.hypot(point.x - from.x, point.y - from.y) <= Math.max(1, guide!.speed! * dt);
    if (arrives && !way) Object.assign(to, point);
    const bounce = WALL_BOUNCE[field.walls];
    if (way) {
      // Not near the walls
    } else if (bounce !== undefined) {
      // Walls that throw back: the sides and the top of the field turn the projectile back, Rubber as fast
      // as it came, Padded slower and Spring faster
      if (to.x < 0 || to.x > field.width) {
        to.x = to.x < 0 ? -to.x * bounce : field.width - (to.x - field.width) * bounce;
        vx = -vx * bounce;
      }
      if (to.y < 0) {
        to.y = -to.y * bounce;
        vy = -vy * bounce;
      }
    } else if (field.walls === "wraparound" && (to.x < 0 || to.x >= field.width)) {
      // What leaves from one side comes in from the other, at the same height and speed
      const shift = to.x < 0 ? field.width : -field.width;
      from.x += shift;
      to.x += shift;
    }

    // The way from the old place to the new one is walked a pixel at a time, so that a fast
    // projectile does not jump over a thin wall or a tank
    const steps = way ? way.length : Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y)));
    let hit: { x: number; y: number; tank: boolean } | null = null;
    let absorbed: TankState | null = null;
    let leaving = shot.leaving;
    // With Tunneling it goes on through the dirt, as far as TUNNEL_SPEED takes it in a step. A projectile that is
    // steered at a speed of its own explodes where it lands: our own rule, as the guidance would keep it going
    const tunnels = burrows(field, shot, weapon) && !guide?.speed;
    const pixel = Math.hypot(to.x - from.x, to.y - from.y) / steps;
    let dug = shot.dug ?? 0;
    let burrowed = 0;
    let halt: { x: number; y: number } | null = null;
    let bounced: Shot | null = null;
    let wall = false;
    let before = from;
    // A shield holds the air over its tank, and stops what comes into that air, from outside the ring or up out of
    // the dirt under it. What is in it already, as a bomb thrown from in there, goes on
    const inShield = (tank: TankState, point: { x: number; y: number }) =>
      !tank.deflects &&
      !tank.repels &&
      onShield(tank, point.x, point.y, shot.owner) &&
      !isDirt(field.terrain, point.x, point.y);
    const inside = new Set(field.tanks.filter((tank) => inShield(tank, from)));
    for (let i = 1; i <= steps && !hit && !bounced && !halt && !absorbed; i++) {
      const x = way ? way[i - 1].x : from.x + ((to.x - from.x) * i) / steps;
      const y = way ? way[i - 1].y : from.y + ((to.y - from.y) * i) / steps;
      // A shield that deflects throws back the projectile of another that flies into it from outside: it goes
      // off the shield as a ball off a wall, and the shield loses some of itself
      for (const tank of leaving ? [] : field.tanks) {
        if (!tank.deflects || tank.shield <= 0 || tank.energy <= 0 || tank.id === shot.owner) continue;
        const middle = shieldMiddle(tank);
        const distance = Math.hypot(x - middle.x, y - middle.y);
        if (distance > SHIELD_RADIUS || Math.hypot(before.x - middle.x, before.y - middle.y) <= SHIELD_RADIUS) continue;
        const out = { x: (x - middle.x) / (distance || 1), y: (y - middle.y) / (distance || 1) };
        const inward = vx * out.x + vy * out.y;
        if (inward >= 0) continue;
        // Off the shield, and always away from the tank sideways too: what came straight down does not come back
        const away = x === middle.x ? (shot.id % 2 === 0 ? 1 : -1) : Math.sign(x - middle.x);
        const off = { vx: (vx - 2 * inward * out.x) * DEFLECT_KEEP, vy: (vy - 2 * inward * out.y) * DEFLECT_KEEP };
        if (off.vx * away < DEFLECT_ASIDE) off.vx = away * DEFLECT_ASIDE;
        // It loses its guidance: our own rule
        bounced = { ...shot, x: before.x, y: before.y, ...off, guide: undefined };
        tank.shield = Math.max(0, tank.shield - DEFLECT_COST);
        if (tank.shield === 0) dropShield(tank);
        events.push({ event: "deflect", id: tank.id, x: Math.round(x), y: Math.round(y) });
        break;
      }
      if (bounced) break;
      const last = before;
      before = { x, y };
      // A shield that is up stops what flies into it from outside: the projectile does not explode, and the shield
      // loses a little of itself, as in the original. One that deflects or lifts what comes has done that above.
      // Where the ring is in the dirt there is no shield to meet: the dirt stops the projectile first. Also what was
      // just thrown from an explosion beside the shield, or comes up out of the dirt inside it, is stopped
      const shield = field.tanks.find(
        (candidate) => !inside.has(candidate) && inShield(candidate, { x, y }) && !inShield(candidate, last)
      );
      if (shield) {
        absorbed = shield;
        break;
      }
      const tank = field.tanks.some((candidate) => hitsTank(candidate, x, y));
      // The bottom of the field is ground too: what falls down a hole dug to it goes off there
      const bottom = y >= field.height && x >= 0 && x < field.width;
      // A Concrete wall stops what reaches a side or the top of the field: it goes off there
      wall = field.walls === "concrete" && (x < 0 || x > field.width || y < 0);
      const stopped = tank || bottom || wall || isDirt(field.terrain, x, y);
      // What was thrown from inside something is not stopped by it: only by what it meets after it has come out
      if (leaving && stopped && leaving > 1) leaving -= 1;
      else if (leaving && !stopped) leaving = 0;
      else if (stopped && wall) {
        hit = { x: Math.min(field.width - 1, Math.max(0, x)), y: Math.max(0, y), tank };
      } else if (stopped && tunnels && !tank && !bottom) {
        // As far into this pixel as it still gets in the step
        const left = TUNNEL_SPEED * dt - burrowed;
        const part = Math.min(1, left / pixel);
        dug += pixel * part;
        burrowed += pixel * part;
        if (dug >= TUNNEL_DEPTH) hit = { x, y, tank: false };
        else if (part < 1) halt = { x: last.x + (x - last.x) * part, y: last.y + (y - last.y) * part };
      } else if (stopped) hit = { x, y: Math.min(y, field.height), tank };
      // Out in the air again
      else dug = 0;
    }

    // Where it is after the step: the dirt may have stopped it part of the way, in the field still
    const end = halt ?? to;

    if (bounced) {
      flying.push(bounced);
      continue;
    }
    if (arrives && !hit && !halt && !absorbed && before.x === point!.x && before.y === point!.y) {
      if (NEEDS_GROUND.includes(weapon.kind)) {
        // What works on the ground is let go at the point, and comes down from there
        flying.push({ ...shot, ...point!, vx: 0, vy: 0, guide: undefined, ...(repelled ? { repelled } : {}) });
        continue;
      }
      // At the point it was steered to it goes off, as on anything it lands on: "exactly where you click"
      hit = { ...point!, tank: false };
    }
    if (absorbed && weapon.kind === "roller") {
      // A roller is not stopped by the shield, and takes nothing from it: it rolls off along the ring
      flying.push(startRoll(field, shot, before.x, vx));
      continue;
    }
    if (absorbed) {
      // The projectile is gone, and the shield is a little weaker. It pays the one who fired as other damage to a shield
      const taken = Math.min(absorbed.shield, shieldHitCost(absorbed));
      absorbed.shield -= taken;
      if (absorbed.shield === 0) dropShield(absorbed);
      events.push({ event: "shield", id: absorbed.id, amount: taken, by: shot.owner });
      continue;
    }
    if (hit && wall && ["roller", "digger", "sandhog"].includes(weapon.kind)) {
      // What rolls or tunnels has no ground at a wall to do it on: it goes off as it is
      detonate(field, weapon, { x: Math.round(hit.x), y: Math.round(hit.y) }, shot, events, world);
    } else if (hit && weapon.kind === "roller" && !hit.tank) {
      flying.push(startRoll(field, shot, hit.x, vx));
    } else if (hit && (weapon.kind === "digger" || weapon.kind === "sandhog")) {
      const at = { x: Math.round(hit.x), y: Math.round(hit.y) };
      // On a tank a digger fizzles, and a sandhog goes off as the one charge it still is
      if (!hit.tank) flying.push(...burrow(weapon, shot, at, { vx, vy }, nextId, events));
      else if (weapon.kind === "sandhog") detonate(field, weapon, at, shot, events, world);
    } else if (hit && weapon.kind === "liquid") {
      const at = { x: Math.min(field.width - 1, Math.max(0, Math.round(hit.x))), y: Math.round(hit.y) };
      flying.push({ ...shot, ...at, vx: 0, vy: 0, pour: { left: weapon.amount ?? 0 } });
    } else if (hit && weapon.kind === "napalm") {
      const at = { x: Math.min(field.width - 1, Math.max(0, Math.round(hit.x))), y: Math.round(hit.y) };
      const ground = field.terrain.map((_, x) => groundAt(field.terrain, x, field.height, hasCeiling(field)));
      const spill = { left: weapon.amount ?? 0, ground };
      flying.push({ ...shot, ...at, vx: 0, vy: 0, spill });
    } else if (hit && weapon.kind === "leapfrog") {
      // A Leap Frog explodes three times, each time larger: after the first two it leaps on the way it was going
      const at = { x: Math.round(hit.x), y: Math.round(hit.y) };
      const stage = shot.stage ?? 0;
      const last = LEAP_FROG_RADII.length - 1;
      const r = LEAP_FROG_RADII[Math.min(stage, last)] * ORIGINAL_SCALE;
      detonate(field, weapon, at, shot, events, world, r);
      if (stage < last) {
        // From a tank it leaps straight up, and comes down on it again: that is what makes it good against shields
        const leap = hit.tank ? 0 : Math.max(LEAP_LEAST, Math.abs(vx) * LEAP_KEEP) * (vx < 0 ? -1 : 1);
        flying.push({
          ...shot,
          ...at,
          vx: leap,
          vy: -LEAP_SPEED,
          leaving: r * scaleOf(field),
          stage: stage + 1,
          // A leap is not steered: the guidance was for the shot
          guide: undefined,
          blastGroup: shot.blastGroup ?? shot.id
        });
      }
    } else if (hit) {
      const at = { x: Math.round(hit.x), y: Math.round(hit.y) };
      const r = shot.size === undefined ? undefined : Math.round(blastRadius(weapon) * shot.size);
      detonate(field, weapon, at, shot, events, world, r, shot.part);
      if (weapon.kind === "funky" && !shot.warhead) flying.push(...funkyBombs(field, shot, at, weapon, nextId));
      // A MIRV that hits something before it has split goes off there as one warhead, and throws the others on
      // the way it was going, as in the original: each goes off where it comes down, most often close by. At a
      // Concrete wall there is nowhere to throw them
      if (weapon.kind === "mirv" && !shot.warhead && !wall) {
        const others = (weapon.warheads ?? MIRV_WARHEADS) - 1;
        const slower = Math.min(1, MIRV_THROWN_SPEED / (Math.hypot(vx, vy) || 1));
        for (let i = 0; i < others; i++) {
          const spread = others > 1 ? ((2 * i) / (others - 1) - 1) * MIRV_THROWN_FAN : 0;
          flying.push({
            ...shot,
            ...at,
            id: nextId(),
            blastGroup: shot.blastGroup ?? shot.id,
            warhead: true,
            vx: vx * slower + spread,
            vy: vy * slower,
            // Out of the explosion that threw it: the hole is not there yet
            leaving: blastRadius(weapon) * scaleOf(field),
            dug: undefined
          });
        }
      }
    } else if (
      end.x < -borderOf(field) ||
      end.x > field.width + borderOf(field) ||
      end.y >= field.height ||
      (end.y < 0 && hasCeiling(field))
    ) {
      // Past the sides a projectile is gone. Above the field it flies on: it comes back down. Over a cavern there is
      // rock above the top of the field, and what goes up there is gone: it went through the ceiling, or out of a hole
      // blown in it (docs/ORIGINAL.md, "The Cavern")
    } else if (weapon.kind === "mirv" && !shot.warhead && shot.vy < 0 && vy >= 0) {
      // At the top of its flight a MIRV splits into warheads that spread sideways
      const warheads = weapon.warheads ?? MIRV_WARHEADS;
      for (let i = 0; i < warheads; i++) {
        const spread = (i - (warheads - 1) / 2) * MIRV_SPREAD;
        flying.push({
          ...shot,
          ...to,
          id: i === 0 ? shot.id : nextId(),
          blastGroup: shot.id,
          warhead: true,
          vx: vx + spread,
          vy
        });
      }
    } else {
      flying.push({
        ...shot,
        ...end,
        vx,
        vy,
        leaving: leaving || undefined,
        dug: dug || undefined,
        guide,
        ...(repelled ? { repelled } : {})
      });
    }
  }
  // A tank that was destroyed explodes a moment later, in the name of the one who destroyed it
  for (const event of events) {
    const tank = event.event === "damage" && event.energy === 0 && field.tanks.find(({ id }) => id === event.id);
    if (tank && event.event === "damage") flying.push(deathShot(tank, event.by, nextId()));
  }
  const ready = flying.filter((shot) => shot.settlement?.steps === 0);
  if (ready.length > 0) {
    const groups = new Set(ready.map((shot) => shot.blastGroup));
    // Settling affects the whole field, so wait for visible blasts and the rest of their groups.
    const waiting = flying.some((shot) =>
      shot.settlement ? shot.settlement.steps > 0 : shot.blastGroup !== undefined && groups.has(shot.blastGroup)
    );
    if (!waiting) {
      // One settle operation suffices, even if several craters requested it.
      // What only kept the air from clearing while it was seen has nothing to settle
      const settling = ready.filter((shot) => !shot.settlement!.seen);
      const source = settling.find((shot) => shot.settlement!.ops.length > 0) ?? settling[0];
      if (source) changeField(field, source.settlement!.ops, null, source.owner, events, world, true);
      return { shots: flying.filter((shot) => !shot.settlement), events };
    }
  }
  return { shots: flying, events };
}
