/**
 * How a destroyed tank blows up, what is left of it and how that burns (issue 299), chosen on a trial page (PR 313). Our
 * own: in the original a destroyed tank explodes and is gone. It is drawing only: when a tank is destroyed, when it
 * explodes and what that does are as the game tells it.
 *
 * Which of the three ways a tank blows up and which of the three wrecks is left is drawn for each tank from the seed of
 * the round and its id, and so is what flies, so every screen shows the same, and so does a page that is loaded again.
 */
import { onPicturesLost } from "../lostPictures";
import { FieldState, Sky, TankState, TankType } from "../../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS } from "../../shared/sim/field";
import { DEATH_DELAY, explosionTime, STEPS_PER_SECOND } from "../../shared/sim/shots";
import { placeOf } from "../sound/stereo";
import { Allowance } from "../tankPaint";
import { drawScrap, drawTurret, drawWreck, prepareWreck, turretOf, WRECK_LOOKS, WreckLook } from "../wreckPaint";
import { blastKind, drawBlast, drawGlow, WRECK_BALL } from "./blasts";
import type { Action } from "./Field";
import { chance, clamp, rise, Rgb } from "./fireFilm";
import { FLAME_FILMS, FLAME_FRAMES, FLAME_TIME, flamePicture } from "./flameFilm";
import { LIGHT, puffPictures } from "./smoke";

/** What flies when a tank blows up: two plates that drop beside it, six that are thrown, or its turret and a few plates. */
export type BlowLook = "drop" | "plates" | "turret";
const BLOWS: BlowLook[] = ["drop", "plates", "turret"];
/** How many plates fly in each way. The wreck has a hole where each of them was. */
const PLATES: Record<BlowLook, number> = { drop: 2, plates: 6, turret: 3 };

/** How a tank ends. Every way to blow up goes with every wreck, as the wreck lacks what flew from it (`drawDead`). */
export interface End {
  blow: BlowLook;
  wreck: WreckLook;
}

/** How a tank ends in a round: each way and each wreck as likely, drawn apart, from the seed of the round and its id. */
export function endOf(seed: number, id: number): End {
  const draw = (salt: number) => Math.floor(chance(seed | 0, id, salt, 2990) * 3);
  return { blow: BLOWS[draw(1)], wreck: WRECK_LOOKS[draw(2)] };
}

/** A plate or a turret that flies from a tank, in pixels of the field and seconds. */
export interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  turned: number;
  spin: number;
  /** How large a plate is, and which of its shapes. A turret has none. */
  size: number;
  which: number;
  turret: boolean;
  /** The side the barrel of a turret points to when it is not turned: 1 to the right, -1 to the left. */
  way: number;
  lies: boolean;
  /** The ground it has come to rest on: while that is the same, it is not moved. */
  rests?: FieldState["terrain"];
}

/** A tank that was destroyed, as it is followed from frame to frame. */
export interface Dead {
  end: End;
  /** When it was seen to be destroyed, and when it blew up, on the clock of the explosions. */
  died: number;
  blew: number | null;
  /**
   * How much of the time until its explosion has passed, in milliseconds at the usual pace: more than on the clock in a
   * round that is hurried. And since when, on the clock, what goes off at it is its own explosion, once that can come.
   */
  waited: number;
  due: number | null;
  /** Whether it was a wreck already when it was first seen: it has burnt out. */
  cold: boolean;
  /** Whether it needs a ball of fire of its own: not when its explosion is one. */
  ball: boolean;
  /** Whether it went up in sparks: their pop of light is drawn in place of its ball of fire. */
  sparks?: boolean;
  bits: Bit[];
  /** Whether dirt has fallen over it: that puts its fire out for good. */
  buried: boolean;
  at: number;
}

const DELAY = (DEATH_DELAY / STEPS_PER_SECOND) * 1000;
/** How long after a tank should have exploded it is taken to have gone with nothing to be seen, in milliseconds. */
const PATIENCE = 160;
/**
 * How long before its time the explosion of a tank may be seen, in milliseconds. The least is at the usual pace, and the
 * other on the clock: the ticks and the frames, which are what it can be early by, are no shorter in a hurried round.
 */
const EARLY = 300;
const EARLY_SEEN = 150;
/** How large the fire of a tank that blows up is (blasts.ts, which makes its pictures before they are needed). */
const BALL = WRECK_BALL;
const BALL_TIME = explosionTime(BALL);
/** How fast what flies falls, in pixels a second each second, and how much of its speed it keeps when it bounces. */
const FALLS = 330;
const BOUNCE = 0.28;

/** What went off at a tank since a time: the explosion of the tank itself, and whether it is a ball of fire. */
function ownBlast(tank: TankState, action: Action, from: number, field: FieldState) {
  const near = (x: number) => Math.abs(x - tank.x) <= 4;
  const explosion = action.explosions.find(
    ({ x, y, at, part }) =>
      at >= from && near(x) && Math.abs(y - (tank.y - TANK_HEIGHT / 2)) <= 12 && part === undefined
  );
  if (explosion) {
    const kind = blastKind(explosion, field.scale ?? "normal");
    return { at: explosion.at, fire: kind !== "other" && explosion.radius >= BALL, sparks: !!explosion.sparks };
  }
  const beam = action.beams.find(({ x1, at, death }) => death && at >= from && near(x1));
  if (beam) return { at: beam.at, fire: false };
  const burn = action.burns.find(
    ({ x, depths, at }) => at >= from && tank.x >= x - 6 && tank.x <= x + depths.length + 6
  );
  return burn ? { at: burn.at, fire: false } : null;
}

/** How much room a turret needs on its side, from the middle of its tank to that of the next one, in pixels. */
const ROOM = 70;

/** What flies from a tank that blows up: by the seed and its id, the same on every screen. */
export function bitsOf(
  blow: BlowLook,
  tank: TankState,
  type: TankType,
  seed: number,
  soft: boolean,
  field: Pick<FieldState, "tanks" | "width">
): Bit[] {
  // With less motion asked for nothing flies
  if (soft) return [];
  const of = (seed | 0) + tank.id * 7919;
  const force = blow === "drop" ? 0.55 : 1;
  const bits: Bit[] = [];
  for (let i = 0; i < PLATES[blow]; i++) {
    const h = (salt: number) => chance(of, i, salt, 299);
    // To both sides in turn, and more up than aside
    const side = (i + Math.floor(h(1) * 1.4)) % 2 === 0 ? 1 : -1;
    bits.push({
      x: tank.x + side * h(2) * TANK_WIDTHS[type] * 0.35,
      y: tank.y - TANK_HEIGHT * (0.4 + 0.4 * h(3)),
      vx: side * (18 + 46 * h(4)) * force,
      vy: -(95 + 85 * h(5)) * force,
      turned: h(6) * 6,
      spin: side * (3 + 8 * h(7)),
      size: Math.round((1.7 + 1.6 * h(8)) * 2) / 2,
      which: Math.floor(h(9) * 8),
      turret: false,
      way: 0,
      lies: false
    });
  }
  if (blow === "turret") {
    const drawn = chance(of, 50, 1, 299) < 0.5 ? -1 : 1;
    // Not onto a neighbour or out of the field, when there is room on the other side
    const free = (side: number) =>
      tank.x + side * ROOM >= 0 &&
      tank.x + side * ROOM <= field.width &&
      !field.tanks.some(({ x }) => (x - tank.x) * side > 0 && (x - tank.x) * side < ROOM);
    const side = free(drawn) || !free(-drawn) ? drawn : -drawn;
    const { middle } = turretOf(type);
    const across = tank.angle > 90 ? TANK_WIDTHS[type] - middle[0] : middle[0];
    bits.push({
      x: tank.x - TANK_WIDTHS[type] / 2 + across,
      y: tank.y - TANK_HEIGHT + middle[1],
      vx: side * (25 + 8 * chance(of, 50, 2, 299)),
      vy: -(135 + 25 * chance(of, 50, 3, 299)),
      turned: 0,
      spin: side * (2.2 + 1.2 * chance(of, 50, 4, 299)),
      size: 3,
      which: 0,
      turret: true,
      way: tank.angle > 90 ? -1 : 1,
      lies: false
    });
  }
  return bits;
}

/** The top of the dirt that a height of a column is in, or of the first under it. */
function topUnder(field: Pick<FieldState, "terrain" | "height">, x: number, y: number) {
  const column = field.terrain[x];
  for (let i = 0; i + 1 < column.length; i += 2) if (column[i + 1] > y) return column[i];
  return field.height;
}

type Ground = Pick<FieldState, "terrain" | "height" | "width">;

/** How far a turret reaches behind its middle and with its barrel before it, in pixels of the field. */
const BEHIND_TURRET = 5;
const BARREL = 17;
/** How something lies on the ground at its place: how it leans, in radians, and where its underside is at its middle. */
function layOf(bit: Bit, field: Ground) {
  const top = (x: number) => topUnder(field, Math.round(clamp(x, 0, field.width - 1)), bit.y - 4);
  const here = top(bit.x);
  // Ground that is steeper than it can lie on is a wall or a drop, and it does not lean on that
  const beside = (far: number) => {
    const height = top(bit.x + far) - here;
    return Math.abs(height) > 1.8 * Math.abs(far) + 3 ? 0 : height;
  };
  // A turret lies on its whole length, with the barrel to the side it points to now
  const way = bit.way * Math.cos(bit.turned) < 0 ? -1 : 1;
  const [back, front] = bit.turret ? [-way * BEHIND_TURRET, way * BARREL] : [-4, 4];
  const steep = clamp((beside(front) - beside(back)) / (front - back), -1.6, 1.6);
  let lowest = here;
  if (bit.turret)
    for (let i = 0; i <= 4; i++) {
      const far = back + ((front - back) * i) / 4;
      lowest = Math.min(lowest, here + beside(far) - steep * far);
    }
  return { lean: Math.atan(steep), lowest };
}

/** How high the middle of something is over what it lies on: a turret stands on its barrel while that points down. */
const standsOn = (bit: Bit, lean: number) =>
  bit.turret ? bit.size + 13 * Math.max(0, bit.way * Math.sin(bit.turned - lean)) : bit.size * 0.45;

/** How far into the dirt something may be and still land on top of it, in pixels. */
const STEEP = 6;

/** What flies moves in steps of this many seconds, the same on a slow screen as on a fast one. */
export const BIT_STEP = 1 / 240;

/**
 * Moves what flies on by a number of steps: it falls, bounces a little, and then lies on the ground and goes down with it.
 *
 * @param landed Told each time something comes down on the ground: how fast, in pixels a second, and whether it lies then.
 */
export function moveBits(
  bits: Bit[],
  steps: number,
  field: Ground,
  landed?: (bit: Bit, speed: number, lies: boolean) => void
) {
  for (const bit of bits) {
    for (let step = 0; step < steps && bit.rests !== field.terrain; step++) {
      const from = bit.x;
      bit.vy += FALLS * BIT_STEP;
      if (!bit.lies) {
        bit.x += bit.vx * BIT_STEP;
        bit.turned += bit.spin * BIT_STEP;
      }
      bit.y += bit.vy * BIT_STEP;
      const column = Math.round(bit.x);
      if (column < 0 || column >= field.width) continue;
      const top = topUnder(field, column, bit.y);
      // Still high in the air
      if (bit.y < top - 3 * BARREL) continue;
      const { lean, lowest } = layOf(bit, field);
      if (bit.lies) {
        // It comes to rest flat
        const flat = Math.round(bit.turned / Math.PI) * Math.PI + lean;
        bit.turned += (flat - bit.turned) * BIT_STEP * 14;
      }
      const floor = lowest - standsOn(bit, lean);
      if (bit.y < floor) continue;
      if (!bit.lies && bit.y > top + STEEP) {
        // Into the side of a hill: it falls down along it
        bit.x = from;
        bit.vx *= -0.3;
        continue;
      }
      bit.y = floor;
      if (!bit.lies) landed?.(bit, Math.abs(bit.vy), Math.abs(bit.vy) < 70);
      if (bit.lies || Math.abs(bit.vy) < 70) {
        if (bit.lies && Math.abs(Math.sin(bit.turned - lean)) < 0.001) bit.rests = field.terrain;
        bit.lies = true;
        bit.vy = 0;
        continue;
      }
      bit.vy *= -BOUNCE;
      bit.vx *= 0.45;
      bit.spin *= 0.4;
    }
  }
}

/** How hard something has to land to be heard as hard as can be, in pixels a second. */
const HARDEST = 190;
/** What happened longer ago than this is not heard any more, as after a tab was hidden, in milliseconds. */
const TOO_LATE = 250;

/**
 * What is heard of the tanks that blow up, at the moment it is seen (`Effects`), where it is seen: at a place on the
 * field, as a share of its width (sound/stereo.ts).
 */
export interface WreckSounds {
  tankBlows(blow: { ball: boolean; plates: number; turret: boolean; seen: boolean; at?: number }): void;
  partLands(landing: { turret: boolean; size: number; hard: number; first: boolean }, at?: number): void;
}

/** How long everything that flies is at rest after, in steps. */
const AT_REST = 6 / BIT_STEP;

/**
 * Follows the tanks that were destroyed: since when, when each blew up and where what flew from it is.
 *
 * @param dead What was followed at the last frame, by the id of the tank. It is brought up to date.
 * @param field The field, with the energy the tanks have and not that which their bars still show.
 * @param fresh Whether the field was not seen just before: what is destroyed in it now was so already.
 * @param sounds Told when a tank blows up and when what flew from it lands.
 * @param pace How many times the usual pace the round goes at: a tank explodes the sooner, and what flies does not.
 */
export function followDead(
  dead: Map<number, Dead>,
  typeOf: (id: number) => TankType,
  action: Action,
  field: FieldState,
  now: number,
  fresh: boolean,
  soft: boolean,
  sounds?: WreckSounds,
  pace = 1
) {
  let blows = 0;
  const seed = field.scenery?.seed ?? 0;
  const bits = (tank: TankState, { blow }: End) => bitsOf(blow, tank, typeOf(tank.id), seed, soft, field);
  for (const tank of field.tanks) {
    if (tank.energy > 0) {
      dead.delete(tank.id);
      continue;
    }
    let one = dead.get(tank.id);
    if (!one) {
      const end = endOf(seed, tank.id);
      one = {
        end,
        died: now,
        blew: null,
        waited: 0,
        due: null,
        cold: fresh,
        ball: false,
        bits: [],
        buried: false,
        at: now
      };
      if (fresh) {
        // What flew from it lies where it fell
        one.blew = now;
        one.bits = bits(tank, end);
        moveBits(one.bits, AT_REST, field);
      }
      dead.set(tank.id, one);
    }
    if (one.blew === null) {
      one.waited += (now - one.at) * pace;
      one.at = now;
      const over = one.waited - (DELAY - Math.max(EARLY, EARLY_SEEN * pace));
      if (over >= 0) one.due ??= now - over / pace;
      const own = one.due !== null && ownBlast(tank, action, one.due, field);
      if (own) Object.assign(one, { blew: own.at, ball: !own.fire, sparks: !!own.sparks });
      else if (one.waited > DELAY + PATIENCE * pace) Object.assign(one, { blew: now, ball: true });
      if (one.blew !== null) {
        one.bits = bits(tank, one.end);
        one.at = one.blew;
        if (now - one.blew < TOO_LATE) {
          const turret = one.end.blow === "turret";
          const plates = PLATES[one.end.blow];
          sounds?.tankBlows({
            ball: one.ball,
            plates,
            turret,
            seen: one.bits.length > 0,
            at: placeOf(tank.x, field.width)
          });
        }
      }
    }
    // One that has not blown up yet does so at the latest when the patience with it is over
    if (one.blew === null) blows = Math.max(blows, now + (DELAY + PATIENCE * pace - one.waited) / pace + BALL_TIME);
    else if (one.ball) blows = Math.max(blows, one.blew + BALL_TIME);
    one.buried ||= one.blew !== null && isBuried(tank, field);
    const steps = Math.max(0, Math.floor((now - one.at) / 1000 / BIT_STEP));
    const heard =
      sounds && now - one.at < TOO_LATE
        ? (bit: Bit, speed: number, lies: boolean) =>
            sounds.partLands(
              {
                turret: bit.turret,
                size: clamp((bit.size - 1.7) / 1.6),
                hard: clamp(speed / HARDEST),
                first: !lies
              },
              placeOf(bit.x, field.width)
            )
        : undefined;
    moveBits(one.bits, Math.min(steps, AT_REST), field, heard);
    one.at += steps * BIT_STEP * 1000;
  }
  action.blowsUntil = blows;
}

/** Whether a tank that was destroyed is drawn as its wreck yet: from just after it went off, behind its fire. */
export const isWreck = (one: Dead | undefined, now: number) =>
  one !== undefined && one.blew !== null && (one.cold || now >= one.blew + 90);

// How a wreck burns

/**
 * The fire of a wreck: how high its flames are, in pixels of the field, and, in seconds, how long they are at their full
 * height, when they are out and until when it smokes: dark and thick while it burns, and then thinner and thinner.
 */
const FIRE = { high: 15, full: 4, out: 11, smokes: 22, thick: 0.75 };
export type Fire = typeof FIRE;

/** How much of its full height the fire of a wreck has, from 0 to 1, so many seconds after the tank blew up. */
export const flameLevel = (seconds: number, fire = FIRE) =>
  seconds < 0 ? 0 : rise(seconds, 0, 0.5) * (1 - clamp((seconds - fire.full) / (fire.out - fire.full))) ** 0.8;

/** How thick the smoke of a wreck is as it leaves it, from 0 to 1. */
export function smokeLevel(seconds: number, fire = FIRE) {
  if (seconds < 0.2 || seconds >= fire.smokes) return 0;
  const thin = 0.45 * (1 - rise(seconds, fire.out, fire.smokes));
  return Math.max(thin, flameLevel(seconds, fire)) * fire.thick;
}

/** The fire of a tank that was destroyed and has not blown up yet: it comes out of its hatches. */
const CAUGHT: Fire = { high: 9, full: 5, out: 6, smokes: 6, thick: 0.5 };

/** Where the tongues of a fire stand, from -0.5 to 0.5 of what burns, and how large each is. */
export type Tongue = { at: number; size: number };
/** The large flames come up behind a wreck, so that the wreck is seen against them, and a few small ones lick over it. */
const BEHIND: Tongue[] = [
  { at: -0.24, size: 0.75 },
  { at: 0.27, size: 0.62 },
  { at: 0.02, size: 1 }
];
const OVER: Tongue[] = [
  { at: -0.2, size: 0.4 },
  { at: 0.22, size: 0.3 }
];
const HATCH: Tongue[] = [
  { at: -0.2, size: 0.7 },
  { at: 0.1, size: 1 }
];

/** Draws flames that stand on something this wide, with the middle of their foot at (x, y). */
export function drawFire(
  context: CanvasRenderingContext2D,
  tongues: readonly Tongue[],
  x: number,
  y: number,
  wide: number,
  high: number,
  id: number,
  now: number,
  soft: boolean
) {
  if (high < 1) return;
  context.imageSmoothingEnabled = true;
  tongues.forEach(({ at, size }, i) => {
    const own = chance(id, i, tongues.length, 299);
    const pace = (soft ? 3.5 : 1) * FLAME_TIME * (0.9 + 0.25 * own);
    const frame = Math.floor(((now / pace + own) % 1) * FLAME_FRAMES);
    const tall = high * size * 1.25;
    const half = Math.min(tall * 0.36, wide * 0.3);
    context.drawImage(
      flamePicture((i + id) % FLAME_FILMS, frame),
      x + at * wide * (0.9 + 0.2 * own) - half,
      y - tall,
      2 * half,
      tall
    );
  });
}

const glows = new Map<number, HTMLCanvasElement>();
onPicturesLost(() => glows.clear());

/**
 * Draws the light of a fire around it. The picture is as large as it is drawn, and laid on whole pixels: to scale one for
 * each wreck in every frame is what costs the most at 4K without a GPU.
 */
export function drawFireGlow(context: CanvasRenderingContext2D, x: number, y: number, radius: number, level: number) {
  const before = context.getTransform();
  const size = Math.round(2 * radius * before.a);
  let glow = glows.get(size);
  if (!glow) {
    glow = document.createElement("canvas");
    glow.width = glow.height = size;
    const own = glow.getContext("2d");
    if (own) drawGlow(own, size / 2, size / 2, size / 2, [255, 120, 36], 1);
    if (glows.size > 8) glows.clear();
    glows.set(size, glow);
  }
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalAlpha = level;
  context.drawImage(
    glow,
    Math.round(before.a * x + before.e - size / 2),
    Math.round(before.d * y + before.f - size / 2)
  );
  context.globalAlpha = 1;
  context.setTransform(before);
}

/** A puff fainter than this is not drawn, as it would not be seen. */
const FAINT = 0.025;

/** How long a puff of the smoke of a wreck is seen, in seconds, how many there are at once, and how high they rise. */
const PUFF_LIFE = 4.2;
const PUFFS = 13;
const RISES = 62;
/** How far a wind of 100 leans the smoke at its top, in pixels of the field. */
const LEANS = 46;

/** Whether a wreck has burnt out and no longer smokes, so that snow can lie on it (issue 387). */
export const isCold = (one: Dead, now: number) =>
  one.cold || (one.blew !== null && now - one.blew > FIRE.smokes * 1000);

/** The colour of the smoke of what burns: black, and a little lighter by day. */
export function sootColor(sky: Sky) {
  return [40, 37, 36].map((part, i) => Math.round(part * Math.min(1.35, LIGHT[sky][i]))) as Rgb;
}

/**
 * Draws the smoke that rises from (x, y): each puff is as thick as the fire was when it left. `share` is the part of
 * the puffs that is drawn, for a smaller fire (a burning tree, issue 386).
 */
export function drawSoot(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  fire: Fire,
  seconds: number,
  id: number,
  wind: number,
  color: Rgb,
  soft: boolean,
  share = 1
) {
  if (seconds > fire.smokes + PUFF_LIFE) return;
  const list = puffPictures(color);
  if (list.length === 0) return;
  context.imageSmoothingEnabled = true;
  const count = Math.max(2, Math.round((soft ? 5 : PUFFS) * share));
  const life = soft ? PUFF_LIFE * 2 : PUFF_LIFE;
  for (let i = 0; i < count; i++) {
    const round = seconds / life + i / count;
    const u = round % 1;
    const left = seconds - u * life;
    const level = smokeLevel(left, fire);
    if (level <= 0) continue;
    const of = Math.floor(round) * count + i;
    const h = (salt: number) => chance(id + 1, of, salt, 991);
    const size = (2.6 + 8.5 * u ** 0.8) * (0.8 + 0.4 * h(1));
    const alpha = level * Math.min(1, u * 9) * (1 - u) ** 1.2;
    if (alpha <= FAINT) continue;
    const up = RISES * (0.8 + 0.3 * h(2)) * u ** 0.85;
    const lean = (LEANS * clamp(wind, -200, 200) * u ** 1.4) / 100;
    const sway = Math.sin(u * 4 + h(3) * 6) * 3 * u;
    context.globalAlpha = alpha;
    context.drawImage(
      list[of % list.length],
      x + lean + sway + (h(4) - 0.5) * 4 - size,
      y - up - size,
      2 * size,
      2 * size
    );
  }
  context.globalAlpha = 1;
}

/** Whether dirt lies over the whole of a tank, so that nothing burns there. */
export function isBuried(tank: TankState, field: Pick<FieldState, "terrain" | "height">) {
  const x = Math.round(tank.x);
  const over = tank.y - TANK_HEIGHT - 2;
  return x >= 0 && x < field.terrain.length && topUnder(field, x, over) < over;
}

/** The fire of a destroyed tank now: that of its wreck, or that in it before it blows up. */
function fireNow(one: Dead, now: number) {
  if (one.cold || one.buried) return null;
  if (one.blew === null) return { fire: CAUGHT, seconds: (now - one.died) / 1000, caught: true };
  return { fire: FIRE, seconds: (now - one.blew) / 1000, caught: false };
}

/** How brightly a wreck burns now, from 0 to 1, as its flames are drawn: for their light on the land (landGlow.ts). */
export function wreckFire(one: Dead, now: number) {
  const burning = fireNow(one, now);
  return burning ? flameLevel(burning.seconds, burning.fire) * (burning.caught ? 0.6 : 1) : 0;
}

/**
 * Draws what is behind the tanks: the smoke of the wrecks, so that the barrels, bars and names of the others stay over
 * it, and the flames that come up behind each wreck.
 */
export function drawBehindWrecks(
  context: CanvasRenderingContext2D,
  tanks: readonly TankState[],
  dead: ReadonlyMap<number, Dead>,
  typeOf: (id: number) => TankType,
  field: FieldState,
  now: number,
  wind: number,
  soft: boolean
) {
  const color = sootColor(field.scenery?.sky ?? "plain");
  for (const tank of tanks) {
    const one = dead.get(tank.id);
    const burning = one && fireNow(one, now);
    if (!burning) continue;
    const { fire, seconds } = burning;
    drawSoot(context, tank.x, tank.y - TANK_HEIGHT * 0.8, fire, seconds, tank.id, wind, color, soft);
    const high = fire.high * flameLevel(seconds, fire);
    const wide = TANK_WIDTHS[typeOf(tank.id)] * 0.8;
    if (!burning.caught) drawFire(context, BEHIND, tank.x, tank.y, wide, high + 6, tank.id, now, soft);
  }
}

/** Draws the wreck of a tank, where the tank is. Its turret and its plates are missing when, and only when, they flew. */
export function drawDead(
  context: CanvasRenderingContext2D,
  tank: TankState,
  type: TankType,
  color: string,
  { end, bits }: Dead,
  allowance?: Allowance
) {
  const turret = !bits.some((bit) => bit.turret);
  const plates = bits.filter((bit) => !bit.turret).length;
  drawWreck(context, type, tank.x, tank.y, color, tank.angle, { look: end.wreck, turret, plates }, allowance);
}

/** Paints what the tanks that are about to blow up need, as far as the allowance goes, so that no frame waits for it then. */
export function prepareDead(
  context: CanvasRenderingContext2D,
  tanks: readonly TankState[],
  dead: ReadonlyMap<number, Dead>,
  typeOf: (id: number) => TankType,
  colorOf: (id: number) => string,
  soft: boolean,
  allowance: Allowance
) {
  for (const tank of tanks) {
    const one = dead.get(tank.id);
    if (!one || one.blew !== null) continue;
    const { blow, wreck: look } = one.end;
    const wreck = { look, turret: soft || blow !== "turret", plates: soft ? 0 : PLATES[blow] };
    prepareWreck(context, typeOf(tank.id), tank.angle, colorOf(tank.id), wreck, allowance);
  }
}

/** Draws what is over the tanks: what lies and flies around the wrecks, their flames, and the fire of one that blows up. */
export function drawWreckFires(
  context: CanvasRenderingContext2D,
  tanks: readonly TankState[],
  dead: ReadonlyMap<number, Dead>,
  typeOf: (id: number) => TankType,
  colorOf: (id: number) => string,
  now: number,
  pixel: number,
  soft: boolean,
  tint: Rgb
) {
  context.save();
  for (const tank of tanks) {
    const one = dead.get(tank.id);
    if (!one) continue;
    const type = typeOf(tank.id);
    for (const bit of one.bits) {
      if (bit.turret) drawTurret(context, type, bit.x, bit.y, bit.turned, colorOf(tank.id), tank.angle);
      else drawScrap(context, type, bit, colorOf(tank.id));
    }
    const burning = fireNow(one, now);
    if (burning) {
      const { fire, seconds, caught } = burning;
      const level = flameLevel(seconds, fire);
      if (level > 0) {
        const shake = soft ? 1 : 0.9 + 0.1 * Math.sin(now * 0.013 + tank.id * 2) * Math.sin(now * 0.0071 + tank.id);
        drawFireGlow(context, tank.x, tank.y - 7, 8 + fire.high, 0.42 * level * shake);
        const [tongues, wide, foot] = caught ? [HATCH, 0.4, 0.72] : [OVER, 0.8, one.end.wreck === "heap" ? 0.25 : 0.5];
        const [x, y] = [tank.x, tank.y - TANK_HEIGHT * foot];
        drawFire(context, tongues, x, y, TANK_WIDTHS[type] * wide, fire.high * level, tank.id, now, soft);
      }
    }
    // A tank that goes up in sparks has their pop of light in place of its ball of fire (deathSparks.ts): it is heard
    // and waited for all the same
    if (one.ball && !one.sparks && one.blew !== null) {
      const ball = { x: tank.x, y: tank.y - TANK_HEIGHT / 2, radius: BALL, weapon: "missile", at: one.blew };
      drawBlast(context, ball, now, "normal", pixel, soft, false, tint);
    }
  }
  context.restore();
}
