/**
 * How a destroyed tank blows up, what is left of it and how that burns (issue 299), on trial on the page #/wrecks. Our
 * own: in the original a destroyed tank explodes and is gone. It is drawing only: when a tank is destroyed, when it
 * explodes and what that does are as the game tells it.
 *
 * What flies and how it burns follows from the seed of the round and the id of the tank, so every screen shows the same.
 */
import { FieldState, Sky, TankState, TankType } from "../../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS } from "../../shared/sim/field";
import { DEATH_DELAY, STEPS_PER_SECOND } from "../../shared/sim/shots";
import { Allowance } from "../tankPaint";
import { drawScrap, drawTurret, drawWreck, turretOf, WreckLook } from "../wreckPaint";
import { blastKind, drawBlast, drawGlow } from "./blasts";
import type { Action } from "./Field";
import { chance, clamp, rise, Rgb } from "./fireFilm";
import { FLAME_FILMS, FLAME_FRAMES, FLAME_TIME, flamePicture } from "./flameFilm";
import { LIGHT, puffPictures } from "./smoke";

/** What flies when a tank blows up: two plates that drop beside it, six that are thrown, or its turret and a few plates. */
export type BlowLook = "drop" | "plates" | "turret";
/** How a wreck burns: it only smoulders, it burns out, or it burns on. */
export type BurnLook = "smoulder" | "burnout" | "long";
/** When a tank becomes a wreck: with its own explosion, 1.2 seconds after it was destroyed, or at once. */
export type BlowWhen = "with" | "once";

/** The looks on trial. What is left out is as it is now. */
export interface WreckTrial {
  blow: BlowLook;
  wreck: WreckLook;
  burn: BurnLook | null;
  when: BlowWhen;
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
}

/** A tank that was destroyed, as it is followed from frame to frame. */
export interface Dead {
  /** When it was seen to be destroyed, and when it blew up, on the clock of the explosions. */
  died: number;
  blew: number | null;
  /** Whether it was a wreck when the field was first seen: it has burnt out. */
  cold: boolean;
  /** Whether it needs a ball of fire of its own: not when its explosion is one. */
  ball: boolean;
  bits: Bit[];
  /** Whether dirt has fallen over it: that puts its fire out for good. */
  buried: boolean;
  at: number;
}

const DELAY = (DEATH_DELAY / STEPS_PER_SECOND) * 1000;
/** How long after a tank should have exploded it is taken to have gone with nothing to be seen, in milliseconds. */
const PATIENCE = 160;
/** How large the fire of a tank that blows up is: about the tank itself, so that it is not taken for a weapon. */
const BALL = 17;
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
    return { at: explosion.at, fire: kind !== "other" && explosion.radius >= BALL };
  }
  const beam = action.beams.find(({ x1, at, death }) => death && at >= from && near(x1));
  if (beam) return { at: beam.at, fire: false };
  const burn = action.burns.find(
    ({ x, depths, at }) => at >= from && tank.x >= x - 6 && tank.x <= x + depths.length + 6
  );
  return burn ? { at: burn.at, fire: false } : null;
}

/** What flies from a tank that blows up: by the seed and its id, the same on every screen. */
export function bitsOf(blow: BlowLook, tank: TankState, type: TankType, seed: number, soft: boolean): Bit[] {
  // With less motion asked for nothing flies
  if (soft) return [];
  const of = (seed | 0) + tank.id * 7919;
  const plates = blow === "plates" ? 6 : blow === "turret" ? 3 : 2;
  const force = blow === "drop" ? 0.55 : 1;
  const bits: Bit[] = [];
  for (let i = 0; i < plates; i++) {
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
    const side = chance(of, 50, 1, 299) < 0.5 ? -1 : 1;
    const { middle } = turretOf(type);
    const across = tank.angle > 90 ? TANK_WIDTHS[type] - middle[0] : middle[0];
    bits.push({
      x: tank.x - TANK_WIDTHS[type] / 2 + across,
      y: tank.y - TANK_HEIGHT + middle[1],
      vx: side * (24 + 16 * chance(of, 50, 2, 299)),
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

/** How steep the ground is around a place, in radians: what lies on it lies along it. */
function slopeAt(field: Pick<FieldState, "terrain" | "height" | "width">, x: number, y: number) {
  const top = (at: number) => topUnder(field, Math.round(clamp(at, 0, field.width - 1)), y - 4);
  return clamp(Math.atan2(top(x + 8) - top(x - 8), 16), -0.6, 0.6);
}

/** How high over the ground the middle of what lies or lands is: a turret stands on its barrel while that points down. */
function standsOn(bit: Bit, field: Pick<FieldState, "terrain" | "height" | "width">) {
  if (!bit.turret) return bit.size * 0.45;
  return bit.size + 13 * Math.max(0, bit.way * Math.sin(bit.turned - slopeAt(field, bit.x, bit.y)));
}

/** How far into the dirt something may be and still land on top of it, in pixels. */
const STEEP = 6;

/** Moves what flies on by a time: it falls, bounces a little once or twice, and then lies on the ground and goes down with it. */
export function moveBits(bits: Bit[], seconds: number, field: Pick<FieldState, "terrain" | "height" | "width">) {
  for (const bit of bits) {
    // In small steps, so that a slow screen shows the same flight
    for (let left = seconds; left > 1e-6; left -= 1 / 60) {
      const dt = Math.min(left, 1 / 60);
      const from = bit.x;
      bit.vy += FALLS * dt;
      if (bit.lies) {
        // It comes to rest flat
        const flat = Math.round(bit.turned / Math.PI) * Math.PI + slopeAt(field, bit.x, bit.y);
        bit.turned += (flat - bit.turned) * Math.min(1, dt * 14);
      } else {
        bit.x += bit.vx * dt;
        bit.turned += bit.spin * dt;
      }
      bit.y += bit.vy * dt;
      const column = Math.round(bit.x);
      if (column < 0 || column >= field.width) continue;
      const top = topUnder(field, column, bit.y);
      const floor = top - standsOn(bit, field);
      if (bit.y < floor) continue;
      if (!bit.lies && bit.y > top + STEEP) {
        // Into the side of a hill: it falls down along it
        bit.x = from;
        bit.vx *= -0.3;
        continue;
      }
      bit.y = floor;
      if (bit.lies || Math.abs(bit.vy) < 70) {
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

/**
 * Follows the tanks that were destroyed: since when, when each blew up and where what flew from it is.
 *
 * @param dead What was followed at the last frame, by the id of the tank. It is brought up to date.
 * @param tanks The tanks with the energy they have, and not that which their bars still show.
 * @param fresh Whether the field is seen for the first time: what is a wreck then is an old one.
 */
export function followDead(
  dead: Map<number, Dead>,
  tanks: readonly TankState[],
  typeOf: (id: number) => TankType,
  trial: WreckTrial,
  action: Action,
  field: FieldState,
  now: number,
  fresh: boolean,
  soft: boolean
) {
  for (const tank of tanks) {
    if (tank.energy > 0) {
      dead.delete(tank.id);
      continue;
    }
    let one = dead.get(tank.id);
    if (!one) {
      one = { died: now, blew: fresh ? now : null, cold: fresh, ball: false, bits: [], buried: false, at: now };
      dead.set(tank.id, one);
    }
    if (one.blew === null) {
      const own = trial.when === "once" ? null : ownBlast(tank, action, one.died + DELAY - 300, field);
      if (trial.when === "once") Object.assign(one, { blew: one.died, ball: true });
      else if (own) Object.assign(one, { blew: own.at, ball: !own.fire });
      else if (now > one.died + DELAY + PATIENCE) Object.assign(one, { blew: now, ball: true });
      if (one.blew !== null) {
        one.bits = bitsOf(trial.blow, tank, typeOf(tank.id), field.scenery?.seed ?? 0, soft);
        one.at = one.blew;
      }
    }
    one.buried ||= one.blew !== null && isBuried(tank, field);
    moveBits(one.bits, Math.min(0.25, Math.max(0, now - one.at) / 1000), field);
    one.at = now;
  }
}

/** Whether a tank that was destroyed is drawn as its wreck yet: from just after it went off, behind its fire. */
export const isWreck = (one: Dead | undefined, now: number) =>
  one !== undefined && one.blew !== null && (one.cold || now >= one.blew + 90);

// How a wreck burns

interface Fire {
  /** How high its flames are, in pixels of the field, how long they are at their full height and when they are out, in seconds. */
  high: number;
  full: number;
  out: number;
  /** How long it smokes: thick and dark while it burns, and then thinner until this, in seconds. */
  smokes: number;
  thick: number;
}

/** The fires of the wrecks: all values of our own. */
export const FIRES: Record<BurnLook, Fire> = {
  smoulder: { high: 10, full: 1, out: 4, smokes: 12, thick: 0.5 },
  burnout: { high: 15, full: 4, out: 11, smokes: 22, thick: 0.75 },
  long: { high: 18, full: 12, out: 30, smokes: 60, thick: 0.85 }
};

/** How much of its full height the fire of a wreck has, from 0 to 1, so many seconds after the tank blew up. */
export const flameLevel = (fire: Fire, seconds: number) =>
  seconds < 0 ? 0 : rise(seconds, 0, 0.5) * (1 - clamp((seconds - fire.full) / (fire.out - fire.full))) ** 0.8;

/** How thick the smoke of a wreck is as it leaves it, from 0 to 1. */
export function smokeLevel(fire: Fire, seconds: number) {
  if (seconds < 0.2 || seconds >= fire.smokes) return 0;
  const thin = 0.45 * (1 - rise(seconds, fire.out, fire.smokes));
  return Math.max(thin, flameLevel(fire, seconds)) * fire.thick;
}

/** The fire of a tank that was destroyed and has not blown up yet: it comes out of its hatches. */
const CAUGHT: Fire = { high: 9, full: 5, out: 6, smokes: 6, thick: 0.5 };

/** Where the tongues of a fire stand, from -0.5 to 0.5 of what burns, and how large each is. */
type Tongue = { at: number; size: number };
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
function drawFire(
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

/** How long a puff of the smoke of a wreck is seen, in seconds, how many there are at once, and how high they rise. */
const PUFF_LIFE = 4.2;
const PUFFS = 13;
const RISES = 62;
/** How far a wind of 100 leans the smoke at its top, in pixels of the field. */
const LEANS = 46;

/** The colour of the smoke of what burns: black, and a little lighter by day. */
export function sootColor(sky: Sky) {
  return [40, 37, 36].map((part, i) => Math.round(part * Math.min(1.35, LIGHT[sky][i]))) as Rgb;
}

/** Draws the smoke that rises from (x, y): each puff is as thick as the fire was when it left. */
function drawSoot(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  fire: Fire,
  seconds: number,
  id: number,
  wind: number,
  color: Rgb,
  soft: boolean
) {
  if (seconds > fire.smokes + PUFF_LIFE) return;
  const list = puffPictures(color);
  if (list.length === 0) return;
  context.imageSmoothingEnabled = true;
  const count = soft ? 5 : PUFFS;
  const life = soft ? PUFF_LIFE * 2 : PUFF_LIFE;
  for (let i = 0; i < count; i++) {
    const round = seconds / life + i / count;
    const u = round % 1;
    const left = seconds - u * life;
    const level = smokeLevel(fire, left);
    if (level <= 0) continue;
    const of = Math.floor(round) * count + i;
    const h = (salt: number) => chance(id + 1, of, salt, 991);
    const size = (2.6 + 8.5 * u ** 0.8) * (0.8 + 0.4 * h(1));
    const alpha = level * Math.min(1, u * 9) * (1 - u) ** 1.2;
    if (alpha <= 0.01) continue;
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
function fireNow(one: Dead, trial: WreckTrial, now: number) {
  if (one.cold || one.buried) return null;
  if (one.blew === null) return { fire: CAUGHT, seconds: (now - one.died) / 1000, caught: true };
  if (!trial.burn) return null;
  return { fire: FIRES[trial.burn], seconds: (now - one.blew) / 1000, caught: false };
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
  trial: WreckTrial,
  field: FieldState,
  now: number,
  wind: number,
  soft: boolean
) {
  const color = sootColor(field.scenery?.sky ?? "plain");
  for (const tank of tanks) {
    const one = dead.get(tank.id);
    const burning = one && fireNow(one, trial, now);
    if (!burning) continue;
    const { fire, seconds } = burning;
    drawSoot(context, tank.x, tank.y - TANK_HEIGHT * 0.8, fire, seconds, tank.id, wind, color, soft);
    const high = fire.high * flameLevel(fire, seconds);
    const wide = TANK_WIDTHS[typeOf(tank.id)] * 0.8;
    if (!burning.caught) drawFire(context, BEHIND, tank.x, tank.y - 3, wide, high + 3, tank.id, now, soft);
  }
}

/** Draws the wreck of a tank, where the tank is. */
export function drawDead(
  context: CanvasRenderingContext2D,
  tank: TankState,
  type: TankType,
  color: string,
  trial: WreckTrial,
  soft: boolean,
  allowance?: Allowance
) {
  // With less motion asked for the turret does not fly, and stays on the wreck
  drawWreck(context, type, tank.x, tank.y, color, tank.angle, trial.wreck, trial.blow !== "turret" || soft, allowance);
}

/** Draws what is over the tanks: what lies and flies around the wrecks, their flames, and the fire of one that blows up. */
export function drawWreckFires(
  context: CanvasRenderingContext2D,
  tanks: readonly TankState[],
  dead: ReadonlyMap<number, Dead>,
  typeOf: (id: number) => TankType,
  colorOf: (id: number) => string,
  trial: WreckTrial,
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
    const burning = fireNow(one, trial, now);
    if (burning) {
      const { fire, seconds, caught } = burning;
      const level = flameLevel(fire, seconds);
      if (level > 0) {
        const shake = soft ? 1 : 0.9 + 0.1 * Math.sin(now * 0.013 + tank.id * 2) * Math.sin(now * 0.0071 + tank.id);
        drawGlow(context, tank.x, tank.y - 7, 8 + fire.high, [255, 120, 36], 0.42 * level * shake);
        const [tongues, wide, foot] = caught ? [HATCH, 0.4, 0.72] : [OVER, 0.8, 0.5];
        const [x, y] = [tank.x, tank.y - TANK_HEIGHT * foot];
        drawFire(context, tongues, x, y, TANK_WIDTHS[type] * wide, fire.high * level, tank.id, now, soft);
      }
    }
    if (one.ball && one.blew !== null) {
      const ball = { x: tank.x, y: tank.y - TANK_HEIGHT / 2, radius: BALL, weapon: "missile", at: one.blew };
      drawBlast(context, ball, now, "normal", pixel, soft, false, tint);
    }
  }
  context.restore();
}
