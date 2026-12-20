/**
 * Dust and flying dirt (issue 384), our own: the original draws no dirt in the air. Two parts that the weapons which
 * move dirt share, each with a size, a direction, a spread and a strength, so that a Riot Bomb throws its dirt up out
 * of its hole, a Riot Charge can throw a wedge, a Digger dust where its tunnels fall in, and falling dirt only a little dust:
 *
 * - **Flying dirt:** clods and crumbs thrown up, that turn, fall and land on the ground, where they settle into it.
 * - **Dust:** puffs that swell, hang and thin, and that the wind blows as it does the smoke (smoke.ts).
 *
 * Both are in the colours of the ground of the round, under the light of its sky (skyLight.ts), and everything comes
 * from the place of the explosion and the time since it, so every screen draws the same. Only the look: no dirt is
 * moved and no turn waits for it. The Riot Bomb and the Heavy Riot Bomb are the first to use them (sprayOf).
 */
import type { ExplosionScale, FieldState, Scenery, Sky } from "../../shared/protocol";
import { EXPLOSION_GROWTH } from "../../shared/sim/shots";
import { isDirt } from "../../shared/sim/terrain";
import { findWeapon } from "../../shared/weapons";
import { ballTime, Explosion, hash } from "./blasts";
import { dirtColor } from "./Scenery";
import { dirtPalette, dirtTextureOf, rgb, Rgb } from "./dirtTexture";
import { MOUNTAIN_PALETTES } from "./mountainPicture";
import { Gain, SKY_LIGHT } from "./skyLight";
import type { SkyWindFollow } from "./skyWind";
import { puffLevel, puffPictures } from "./smoke";

/** What throws dirt and dust: where, how large, which way and how strong. Sizes are in units of the field. */
export interface Spray {
  x: number;
  y: number;
  /** How large: the radius of what threw it. */
  size: number;
  /** Which way, in radians as on the canvas (y down): -PI/2 is straight up. */
  direction: number;
  /** How wide, as an angle to each side of the direction: PI is all around. */
  spread: number;
  /** How strong, from 0 (no flying dirt, a little dust) to 1 (a Riot Bomb), and more for a heavier one. */
  strength: number;
  /** How long after the spray begins the dirt flies, in seconds: the dust comes first, to cover the hole as it opens. */
  lag?: number;
  /**
   * How far from the middle the dirt and the dust start, in sizes: by default from within the hole. A ball of dirt
   * throws them from its edge (dirtWeapons.ts).
   */
  rim?: number;
  /** How much dust there is, as a share of the usual: fewer and fainter puffs below 1. */
  dust?: number;
  /** Another number for the chance of its pieces, for sprays that start at the same place one after another. */
  salt?: number;
  /**
   * How much of the flying dirt it throws, as a share of what its strength throws: the dust of dirt that has fallen
   * rises as strongly as that of a bomb, with only a few crumbs (dirtWeapons.ts). All of it by default.
   */
  pieces?: number;
}

/** How the parts are made. Our own values, chosen by eye beside the explosions of fire. */
export const DIRT = {
  /** How many clods and crumbs a spray of strength 1 and size 30 throws. */
  clods: 16,
  crumbs: 26,
  /** How fast the dirt falls, in rows of the original's 440 a second, a second. */
  gravity: 520,
  /** How high the strongest clod thrown straight up rises, in sizes of its spray. */
  reach: 1.5,
  /** How long a clod that has landed takes to settle into the ground, in seconds. */
  settle: 0.45,
  /** How long dirt is followed at most, in seconds. */
  flight: 3,
  /** How many puffs of dust a spray of strength 1 leaves, how long they hang, and how clear they are at most. */
  puffs: 6,
  linger: 3.2,
  alpha: 0.6,
  /** How fast the wind blows the dust in a wind of 100, in rows a second: a little slower than the smoke. */
  drift: 18
};

/** How much of the dirt of a spray is seen, by its strength and its size: a larger spray throws more. */
const amountOf = (spray: Spray) => Math.max(0, spray.strength) * Math.min(2, Math.max(0.5, spray.size / 30)) ** 0.7;

/** A clod or a crumb as it is drawn: its middle, its size (half its width), how far it has turned, and its colour. */
export interface Clod {
  x: number;
  y: number;
  size: number;
  turn: number;
  /** Which colour of the ground (GroundColors.dirt), or -1 for a green tuft. */
  color: number;
  /** Its seed, for its shape. */
  shape: number;
}

/** How often each colour of the dirt flies, added up: the first two the most, the accent of the ground the least. */
const SHARES = [0.4, 0.72, 0.92, 1.01];

/** A spray as it is followed: when it began (on the clock of the beams), how far the wind had blown then, and when each clod landed. */
export interface DirtSource {
  spray: Spray;
  start: number;
  blown: number | null;
  /** Whether it is the burst of a riot weapon, which has a shock through the air too. */
  shock: boolean;
  landed: Map<number, number>;
}

/** Where a piece is at a time after it was thrown, and how fast it is falling. */
function flight(x0: number, y0: number, vx: number, vy: number, g: number, t: number) {
  // A little drag across, so that the clods do not fly in perfect arcs
  const across = (1 - Math.exp(-0.7 * t)) / 0.7;
  return { x: x0 + vx * across, y: y0 + vy * t + 0.5 * g * t * t, falling: vy + g * t > 0 };
}

/**
 * The clods and crumbs of a spray at a time, in seconds since it began. Each is thrown from the edge of the hole,
 * within the spread of its direction, the most near the middle of it; it turns as it flies, and once it lands on the
 * dirt (solid) it lies there and settles into it. With soft (prefers-reduced-motion) there is no flying dirt, and
 * `particles` (the quality of the device) draws a share of it.
 *
 * @param row How many units of the field are one row of the original's 440.
 * @param solid Whether a point of the field is dirt.
 * @param landed When each piece landed, found once and kept, by its number.
 */
export function flyingDirt(
  spray: Spray,
  seconds: number,
  row: number,
  solid: (x: number, y: number) => boolean,
  landed: Map<number, number>,
  options: { soft?: boolean; particles?: number; tufts?: boolean; bottom?: number } = {}
): Clod[] {
  const { soft = false, particles = 1, tufts = false, bottom = Infinity } = options;
  const amount = amountOf(spray) * Math.max(0, spray.pieces ?? 1);
  if (soft || amount <= 0.05) return [];
  const clods = Math.round(DIRT.clods * amount * particles);
  const crumbs = Math.round(DIRT.crumbs * amount * particles);
  const seed = hash(Math.round(spray.x), Math.round(spray.y), spray.size, 384 + (spray.salt ?? 0));
  const g = DIRT.gravity * row;
  const pieces: Clod[] = [];
  for (let i = 0; i < clods + crumbs; i++) {
    const crumb = i >= clods;
    const h = (salt: number) => hash(seed, i, salt);
    const t = seconds - (spray.lag ?? 0) - h(5) * 0.06;
    if (t <= 0) continue;
    // Most of it near the middle of the spread, a little at its edges
    const angle = spray.direction + (h(1) + h(2) - 1) * spray.spread;
    const power = (0.35 + 0.65 * h(3)) * Math.sqrt(Math.min(2, spray.strength)) * (crumb ? 1.1 : 1);
    const speed = Math.sqrt(2 * g * spray.size * DIRT.reach) * power;
    const from = spray.size * ((spray.rim ?? 0.3) + 0.45 * h(4));
    const [x0, y0] = [spray.x + Math.cos(angle) * from, spray.y + Math.sin(angle) * from];
    const [vx, vy] = [Math.cos(angle) * speed, Math.sin(angle) * speed];
    const size =
      spray.size * (crumb ? 0.012 + 0.012 * h(8) : 0.025 + 0.035 * h(8)) * (0.8 + 0.2 * Math.min(1.5, power));
    const spin = (h(6) - 0.5) * (crumb ? 24 : 12);
    let at = landed.get(i);
    if (at === undefined) {
      const now = flight(x0, y0, vx, vy, g, t);
      if (now.falling && solid(now.x, now.y)) {
        // Found where it came down: between when it began to fall, or a little before now, and now
        let [lo, hi] = [Math.max(Math.min(t, -vy / g), t - 0.25, 0), t];
        for (let step = 0; step < 6; step++) {
          const mid = (lo + hi) / 2;
          const there = flight(x0, y0, vx, vy, g, mid);
          if (solid(there.x, there.y)) hi = mid;
          else lo = mid;
        }
        at = hi;
        landed.set(i, at);
      }
    }
    const flown = at === undefined ? t : at;
    const left = at === undefined ? 1 : 1 - (t - at) / DIRT.settle;
    if (left <= 0 || t > DIRT.flight) continue;
    const place = flight(x0, y0, vx, vy, g, flown);
    if (place.y > bottom) continue;
    const green = tufts && h(9) < 0.18;
    pieces.push({
      x: place.x,
      y: place.y,
      size: size * Math.sqrt(left),
      turn: h(7) * 2 * Math.PI + spin * flown,
      color: green ? -1 : SHARES.findIndex((share) => h(10) < share),
      shape: h(11)
    });
  }
  return pieces;
}

/** A puff of dust as it is drawn: its middle, how wide and high, and how clear. */
export interface DustPuff {
  x: number;
  y: number;
  wide: number;
  high: number;
  alpha: number;
  picture: number;
}

/**
 * The puffs of dust of a spray at a time, in seconds since it began: they burst out within its spread at once, thick
 * enough to hide the hole as it opens, swell, rise a little and thin, and the wind blows them as far as it has blown
 * since (blown, in seconds of a wind of 100). With soft (prefers-reduced-motion), fewer that neither burst out nor rise.
 */
export function dustPuffs(spray: Spray, seconds: number, blown: number, row: number, soft = false): DustPuff[] {
  if (seconds <= 0) return [];
  const strength = Math.max(0, spray.strength);
  const full = Math.min(1, strength);
  const dust = Math.max(0, spray.dust ?? 1);
  const count = Math.max(1, Math.round((2 + (DIRT.puffs - 2) * full) * (soft ? 0.5 : 1) * Math.min(1, dust)));
  const seed = hash(Math.round(spray.x), Math.round(spray.y), spray.size, 385 + (spray.salt ?? 0));
  const r = spray.size;
  const puffs: DustPuff[] = [];
  for (let each = 0; each < count; each++) {
    const h = (salt: number) => hash(seed, each, salt);
    const life = DIRT.linger * (0.7 + 0.6 * h(1)) * (0.5 + 0.5 * full);
    if (seconds >= life) continue;
    const t = seconds / life;
    const angle = spray.direction + (h(2) + h(3) - 1) * spray.spread * 0.8;
    const rim = spray.rim === undefined ? 0 : r * spray.rim;
    const out = rim + (soft ? 0 : r * (0.25 + 0.85 * h(4)) * Math.sqrt(full) * (1 - Math.exp(-seconds / 0.3)));
    const up = soft ? 0 : r * (0.2 + 0.4 * h(5)) * (1 - Math.exp(-seconds / 1.4));
    const x = spray.x + Math.cos(angle) * out + blown * DIRT.drift * row * (0.6 + 0.4 * h(6));
    const y = spray.y + Math.sin(angle) * out - up;
    const swell = soft ? 1 + 0.2 * t : 0.6 + 0.9 * (1 - Math.exp(-seconds / 0.5));
    const size = r * (0.3 + 0.2 * h(7)) * (0.55 + 0.45 * full) * swell;
    // Thick at once, to cover the hole as it opens, then thinning as the smoke does
    const alpha =
      DIRT.alpha *
      Math.min(1, seconds / 0.1) *
      (puffLevel(Math.max(t, 0.13)) / puffLevel(0.13)) *
      (0.5 + 0.5 * full) *
      Math.min(1, dust);
    if (alpha <= 0.005) continue;
    puffs.push({
      x,
      y,
      wide: size * 1.15,
      high: size,
      alpha: Math.min(DIRT.alpha, alpha),
      picture: Math.floor(h(8) * 3)
    });
  }
  return puffs;
}

/** The colours of the dirt that flies (the most common first), of its green tufts, and of its dust. */
export interface GroundColors {
  dirt: [Rgb, Rgb, Rgb, Rgb];
  tuft: Rgb;
  dust: Rgb;
  /** Whether green tufts fly with the dirt: under grass and moss. */
  tufts: boolean;
}

/** The brown earth under grass and moss: our own colours, after the soil of the brown dirt. */
const UNDER_GRASS: [Rgb, Rgb, Rgb, Rgb] = [
  [122, 86, 56],
  [104, 72, 46],
  [140, 102, 68],
  [84, 58, 38]
];

const shade = (color: Rgb, by: number) => color.map((value) => Math.round(value * by)) as Rgb;
const mix = (a: Rgb, b: Rgb, t: number) => a.map((value, c) => value + (b[c] - value) * t) as Rgb;

/**
 * The colours of what flies from the ground of a round: the dirt of its colour (limestone, stony earth, sand, the
 * light green), brown earth with green tufts under grass and moss, and the rock, ice and snow of the mountains. The
 * dust is the dirt, paler.
 */
export function groundColors(scenery: Pick<Scenery, "seed" | "mountain"> | undefined): GroundColors {
  if (scenery?.mountain) {
    const tones = MOUNTAIN_PALETTES[scenery.mountain].map(rgb);
    const pick = { rock: [8, 6, 10, 4], ice: [11, 9, 13, 7], snow: [13, 11, 15, 6] }[scenery.mountain];
    const dirt = pick.map((at) => tones[at]) as [Rgb, Rgb, Rgb, Rgb];
    const dust = scenery.mountain === "rock" ? tones[12] : tones[14];
    return { dirt, tuft: dirt[0], dust, tufts: false };
  }
  const color = dirtColor(scenery ?? { seed: 0 });
  const texture = dirtTextureOf(color);
  if (texture !== "grains") {
    const tuft = rgb(color);
    return { dirt: UNDER_GRASS, tuft, dust: mix(UNDER_GRASS[0], [220, 206, 186], 0.45), tufts: true };
  }
  // A clod in the air is in its own shadow: darker than the ground lit from above
  const [base, accent] = dirtPalette(color);
  const dirt: [Rgb, Rgb, Rgb, Rgb] = [shade(base, 0.8), shade(base, 0.62), shade(base, 0.95), shade(accent, 0.75)];
  return { dirt, tuft: base, dust: mix(base, [226, 218, 204], 0.45), tufts: false };
}

/** The light of a sky at a height of the field, from 0 (the top) to 1 (the bottom), as it falls on the ground. */
export function lightAt(sky: Sky, depth: number): Gain {
  const [top, middle, bottom] = SKY_LIGHT[sky];
  const t = Math.min(1, Math.max(0, depth)) * 2;
  const [from, to, u] = t <= 1 ? [top, middle, t] : [middle, bottom, t - 1];
  return from.map((value, c) => value + (to[c] - value) * u) as Gain;
}

export const shine = (color: Rgb, gain: Gain) =>
  color.map((value, c) => Math.min(255, Math.round(value * gain[c]))) as Rgb;

/**
 * How much less light dust in the air catches than the ground under a sky: at night and in the dark it would shine
 * against the sky. Our own values.
 */
const DUST_DIM: Partial<Record<Sky, number>> = { stars: 0.62, black: 0.75, cavern: 0.85, storm: 0.85 };

/** The colour of the dust of a round under its sky: one for the whole field, the light of its middle. */
export function dustColor(scenery: Pick<Scenery, "seed" | "mountain" | "sky"> | undefined) {
  const sky = scenery?.sky ?? "plain";
  const dim = DUST_DIM[sky] ?? 1;
  return shine(groundColors(scenery).dust, lightAt(sky, 0.5).map((part) => part * dim) as Gain);
}

/** Makes the pictures of the dust of a round before the first spray. */
export function prepareDust(scenery: Pick<Scenery, "seed" | "mountain" | "sky"> | undefined) {
  if (typeof document !== "undefined") puffPictures(dustColor(scenery));
}

/** The weapons whose explosion is drawn as a spray of dirt and dust: for now the Riot Bomb and the Heavy Riot Bomb. */
export const spraysDirt = (weapon: string) => findWeapon(weapon)?.kind === "riot";

/**
 * The spray of a riot bomb: it destroys a ball of dirt, which bursts up out of the hole as dust and flying dirt.
 * The dust begins with the explosion and the dirt flies as the hole opens. Null for the other explosions.
 */
export function sprayOf(explosion: Explosion, scale: ExplosionScale = "normal"): Spray | null {
  if (!spraysDirt(explosion.weapon)) return null;
  return {
    x: explosion.x,
    y: explosion.y,
    size: explosion.radius,
    direction: -Math.PI / 2,
    spread: 1.25,
    strength: Math.min(1.5, explosion.radius / 30),
    lag: (ballTime(explosion, scale) * EXPLOSION_GROWTH) / 1000
  };
}

/** How long a spray is followed, in milliseconds. */
const FOLLOWED = Math.max(DIRT.flight, DIRT.linger * 1.3) * 1000;

/**
 * Takes the sprays of the new explosions of an action into those that are followed, and lets go of those that are
 * over. now is performance.now(), the clock of the beams.
 *
 * @param more The dirt of the other explosions that throw it, of the weapons that move dirt (dirtWeapons.ts).
 */
export function followDirt<E extends Explosion>(
  sources: DirtSource[],
  seen: WeakSet<object>,
  explosions: readonly E[],
  scale: ExplosionScale,
  follow: Pick<SkyWindFollow, "blown">,
  now: number,
  more?: (explosion: E) => readonly DirtSource[]
): DirtSource[] {
  const kept = sources.filter((source) => now < source.start + FOLLOWED);
  for (const explosion of explosions) {
    if (seen.has(explosion)) continue;
    seen.add(explosion);
    const spray = sprayOf(explosion, scale);
    if (spray) kept.push({ spray, start: explosion.at, blown: null, shock: true, landed: new Map() });
    else if (more) kept.push(...more(explosion));
  }
  for (const source of kept) if (source.blown === null && now >= source.start) source.blown = follow.blown;
  return kept;
}

/** How many puffs of dust and pieces of dirt are drawn at most, at the full quality. */
export const DUST_MOST = 36;
export const DIRT_MOST = 360;

/** How long the shock of a riot bomb runs out through the air, in milliseconds. Our own value. */
export const AIR_SHOCK_TIME = 300;
/** How clear that ring is at first: fainter than the shock of a nuke, as the riot bomb has no fire behind it. */
const AIR_SHOCK_ALPHA = 0.22;

/** The faint ring of air that a riot bomb pushes out as it goes off: no fire, as it burns nothing. */
function drawAirShock(context: CanvasRenderingContext2D, spray: Spray, time: number, pixel: number) {
  if (time < 0 || time >= AIR_SHOCK_TIME) return;
  const t = time / AIR_SHOCK_TIME;
  const radius = spray.size * (0.5 + 1.1 * (1 - (1 - t) ** 3));
  context.strokeStyle = `rgba(255, 252, 240, ${AIR_SHOCK_ALPHA * (1 - t) ** 1.5})`;
  context.lineWidth = Math.max(pixel * 1.2, spray.size * 0.03);
  context.beginPath();
  context.arc(spray.x, spray.y, radius, 0, 2 * Math.PI);
  context.stroke();
}

/** A clod as an uneven four-cornered stone, turned, added to the path. */
export function addClod(context: CanvasRenderingContext2D, clod: Clod, least: number) {
  const size = Math.max(least, clod.size);
  for (let corner = 0; corner < 5; corner++) {
    const angle = clod.turn + (corner * 2 * Math.PI) / 5 + (hash(clod.shape, corner, 1) - 0.5) * 0.6;
    const reach = size * (0.75 + 0.5 * hash(clod.shape, corner, 2));
    const [x, y] = [clod.x + Math.cos(angle) * reach, clod.y + Math.sin(angle) * reach];
    if (corner === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.closePath();
}

const css = ([red, green, blue]: Rgb) => `rgb(${red}, ${green}, ${blue})`;

/**
 * Draws the dust and the flying dirt that are followed, in pixels of the field: the dust first and the dirt over it.
 * Each colour of the dirt is one path, and at most DUST_MOST puffs and DIRT_MOST pieces are drawn, a share of them at
 * a lower quality (`particles`), so that many sprays at once cost little where the canvas is drawn without a GPU.
 *
 * @param pixel A pixel of the screen, in pixels of the field: no piece is drawn smaller than that.
 */
export function drawDirt(
  context: CanvasRenderingContext2D,
  field: Pick<FieldState, "width" | "height" | "terrain" | "scenery">,
  sources: readonly DirtSource[],
  follow: Pick<SkyWindFollow, "blown">,
  now: number,
  pixel: number,
  soft: boolean,
  particles = 1
) {
  if (sources.length === 0 || typeof document === "undefined") return;
  const row = field.height / 440;
  const sky = field.scenery?.sky ?? "plain";
  const colors = groundColors(field.scenery);
  const solid = (x: number, y: number) => isDirt(field.terrain, x, y);
  const live = sources.filter((source) => source.blown !== null && now >= source.start);
  if (live.length === 0) return;
  context.save();

  for (const source of live) if (source.shock && !soft) drawAirShock(context, source.spray, now - source.start, pixel);

  const puffs = live
    .flatMap((source) =>
      dustPuffs(source.spray, (now - source.start) / 1000, follow.blown - (source.blown ?? 0), row, soft)
    )
    .sort((a, b) => b.alpha - a.alpha)
    .slice(0, Math.round(DUST_MOST * particles));
  const pictures = puffs.length > 0 ? puffPictures(dustColor(field.scenery)) : [];
  if (pictures.length > 0) {
    context.imageSmoothingEnabled = true;
    for (const puff of puffs) {
      context.globalAlpha = puff.alpha;
      context.drawImage(
        pictures[puff.picture % pictures.length],
        puff.x - puff.wide,
        puff.y - puff.high,
        2 * puff.wide,
        2 * puff.high
      );
    }
    context.globalAlpha = 1;
  }

  // The pieces of each spray in its own light, by colour: one path for each
  let left = Math.round(DIRT_MOST * particles);
  for (const source of live) {
    if (left <= 0) break;
    const pieces = flyingDirt(source.spray, (now - source.start) / 1000, row, solid, source.landed, {
      soft,
      particles,
      tufts: colors.tufts,
      bottom: field.height
    }).slice(0, left);
    left -= pieces.length;
    const gain = lightAt(sky, source.spray.y / field.height);
    for (let color = -1; color < 4; color++) {
      const these = pieces.filter((piece) => piece.color === color);
      if (these.length === 0) continue;
      context.fillStyle = css(shine(color < 0 ? colors.tuft : colors.dirt[color], gain));
      context.beginPath();
      for (const piece of these) addClod(context, piece, pixel * 0.6);
      context.fill();
    }
  }
  context.restore();
}
