/**
 * The cloud of a Plasma Blast (issue 385, our own look of what the original draws as a ball of red and black plasma):
 * a glowing gas of violet and pink that wells out of the tank that fires it, in wisps and veils that stream outwards,
 * brightest at the tank and thinning to a faint rim where it stops hurting. A knot of light gathers at the hull first,
 * and threads of light, as the lines of the lightning on a tank (electric.ts) but pink, wander from the tank through
 * the cloud and reach for each tank it hits. At its end it thins and comes apart, the edge first.
 *
 * Only how it looks: its radius as it grows, how long it is seen and what it does are those of the game
 * (shared/sim/shots.ts). Violet and pink, as plasma in air glows, so that it is told from the blue of the beam, of
 * lightning and of the arcs, and from the fire of the nukes. Everything is worked out from the explosion and the time
 * since it went off, so that every screen draws the same.
 */
import type { TankState } from "../../shared/protocol";
import { TANK_HEIGHT, widthOf } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import type { Explosion } from "./blasts";
import { type Arc, type ArcColors, drawArcs, drawLight } from "./electric";
import { clamp, rise } from "./fireFilm";
import { jagged } from "./storm";
import { hash } from "./stormCloud";

type Point = { x: number; y: number };

/** How much slower the gas streams, and the threads change, when less motion is asked for (prefers-reduced-motion). */
export const CALM = 6;

/** The share of its time in which the light gathers at the tank before the cloud is seen well. */
export const GATHER = 0.08;
/** From what share of its time the cloud thins and comes apart, the edge first. */
const THINS = 0.72;
/** How far past its radius the wisps of the cloud reach at most, of the radius: the gas itself ends at the radius. */
const OUTSIDE = 1.12;

// How strong each part is over the time, from 0 (it goes off) to 1 (it is gone)

/** How far the cloud has come apart, from 0 (whole) to 1 (gone). */
export const thinned = (t: number) => rise(t, THINS, 1);

/** How strongly the cloud is seen: faint while the light gathers, full, and gone at the end. */
export const cloudLevel = (t: number) => (t <= 0 || t >= 1 ? 0 : rise(t, 0.03, 0.14) * (1 - thinned(t) ** 1.5));

/** The light at the tank: it gathers first, then stays a little less while the cloud is out, and goes with it. */
export const heartLevel = (t: number) =>
  t <= 0 || t >= 1 ? 0 : rise(t, 0, GATHER) * (0.35 + 0.55 * (1 - rise(t, GATHER, 0.3))) * (1 - thinned(t));

/** How strongly the threads are seen: once the light has gathered, until the cloud begins to thin. */
export const threadLevel = (t: number) => rise(t, GATHER, GATHER + 0.06) * (1 - rise(t, 0.6, 0.85));

// The colours

/** The colour of the gas by how bright it is, from 0 to 1, and how solid: a clear deep violet, violet, pink and white. */
const GAS: [number, number, number, number, number][] = [
  [0, 70, 12, 120, 0],
  [0.2, 126, 34, 196, 0.34],
  [0.45, 206, 64, 222, 0.62],
  [0.7, 255, 122, 222, 0.82],
  [0.9, 255, 206, 242, 0.94],
  [1, 255, 250, 255, 1]
];

/** The colour of the gas, red, green, blue and how solid (0 to 1), by how bright it is. */
export function gasColor(value: number): [number, number, number, number] {
  const v = clamp(value);
  const above = Math.max(
    1,
    GAS.findIndex(([at]) => at >= v)
  );
  const [a, b] = [GAS[above - 1], GAS[above]];
  const t = clamp((v - a[0]) / (b[0] - a[0]));
  return [1, 2, 3, 4].map((part) => a[part] + (b[part] - a[part]) * t) as [number, number, number, number];
}

/** The colours of the gas as a table of 256 steps, each a pixel as one number, red in its lowest byte. */
const GAS_TABLE = (() => {
  const bytes = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i++) {
    const [red, green, blue, alpha] = gasColor(i / 255);
    bytes.set([red, green, blue, 255 * alpha], i * 4);
  }
  return new Uint32Array(bytes.buffer);
})();

/** The threads: a violet halo, a pink glow and a core of near white. */
const THREADS: ArcColors = { halo: "170, 60, 255", glow: "255, 140, 230", core: "255, 240, 252" };
/** The light of the tank in the middle of it, and of the cloud on what is around it. */
const HEART = "255, 196, 244";

// The gas

/** A block of noise of 256 by 256 that repeats both ways, of lumps of three sizes, from 0 to 1. */
const TILE = 256;
let tile: Float32Array | null = null;

function tiled(seed: number, x: number, y: number, period: number) {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - ix, y - iy];
  const [sx, sy] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  const wrap = (n: number) => ((n % period) + period) % period;
  const a = hash(wrap(ix), wrap(iy), seed);
  const b = hash(wrap(ix + 1), wrap(iy), seed);
  const c = hash(wrap(ix), wrap(iy + 1), seed);
  const d = hash(wrap(ix + 1), wrap(iy + 1), seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function noiseTile() {
  if (tile) return tile;
  const made = new Float32Array(TILE * TILE);
  for (let j = 0; j < TILE; j++)
    for (let i = 0; i < TILE; i++)
      made[j * TILE + i] =
        (tiled(41, i / 16, j / 16, 16) * 4 + tiled(42, i / 8, j / 8, 32) * 2 + tiled(43, i / 4, j / 4, 64)) / 7;
  tile = made;
  return made;
}

/** The noise of the block at a place, between its points, so that the gas has no steps where the block is stretched. */
function sample(block: Float32Array, x: number, y: number) {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - ix, y - iy];
  const [x0, x1, y0, y1] = [ix & 255, (ix + 1) & 255, (iy & 255) * TILE, ((iy + 1) & 255) * TILE];
  const top = block[y0 + x0] + (block[y0 + x1] - block[y0 + x0]) * fx;
  const bottom = block[y1 + x0] + (block[y1 + x1] - block[y1 + x0]) * fx;
  return top + (bottom - top) * fy;
}

/**
 * How dense the gas is at a place, from 0 up: thicker towards the middle as a glowing ball of gas is, in veils, with
 * a faint rim where it stops hurting, and less the more it has come apart, the edge first.
 *
 * @param r How far from the middle, of the radius.
 * @param cloud The noise of the gas there, from 0 to 1.
 * @param apart How far it has come apart, from 0 to 1.
 */
export function gasDensity(r: number, cloud: number, apart: number) {
  // Where the gas is thick its wisps reach a little past the radius, at most to the edge of its picture, and where it
  // is thin it ends before it
  const out = r + (0.5 - cloud) * 2 * (OUTSIDE - 1);
  if (out >= 1) return 0;
  const chord = Math.sqrt(1 - out * out);
  const veils = chord * Math.max(0, 0.15 + 1.5 * (cloud - 0.3));
  // The rim is uneven too, brighter where the gas is thick
  const rim = 0.45 * cloud * Math.exp(-(((out - 0.94) / 0.06) ** 2));
  return Math.max(0, veils * 0.85 + rim - apart * (0.15 + 0.7 * r)) * (1 - apart);
}

const SIZE = 192;
let painted: {
  canvas: HTMLCanvasElement;
  image: ImageData;
  pixels: Uint32Array;
  distances: Float32Array;
  angles: Float32Array;
} | null = null;

/** The picture the gas is painted in, small as gas has no sharp edges, and how far and which way each pixel is. */
function picture() {
  if (painted) return painted;
  const canvas = Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE });
  const paint = canvas.getContext("2d");
  if (!paint) return null;
  const image = paint.createImageData(SIZE, SIZE);
  const distances = new Float32Array(SIZE * SIZE);
  const angles = new Float32Array(SIZE * SIZE);
  for (let j = 0; j < SIZE; j++) {
    for (let i = 0; i < SIZE; i++) {
      const [dx, dy] = [i + 0.5 - SIZE / 2, j + 0.5 - SIZE / 2];
      distances[j * SIZE + i] = Math.hypot(dx, dy);
      angles[j * SIZE + i] = (Math.atan2(dy, dx) / (2 * Math.PI) + 1) % 1;
    }
  }
  painted = { canvas, image, pixels: new Uint32Array(image.data.buffer), distances, angles };
  return painted;
}

/**
 * Paints the gas and lays it over the field. Its wisps stream outwards, the noise of the gas taken by the angle and by
 * how far out, and moving out with the time; around the tank it is clearer, so that the tank is seen in it.
 */
function drawGas(
  context: CanvasRenderingContext2D,
  middle: Point,
  radius: number,
  full: number,
  seconds: number,
  t: number
) {
  const made = picture();
  const level = cloudLevel(t);
  if (!made || radius <= 0.5 || level <= 0) return;
  const { canvas, image, pixels, distances, angles } = made;
  const noise = noiseTile();
  const apart = thinned(t);
  // The picture is as large as the full cloud and its wisps, so that it does not stretch as the cloud grows
  const side = 2 * full * OUTSIDE + 4;
  const inPicture = (radius / side) * SIZE;
  const fieldPixel = side / SIZE;
  const flow = seconds * 30;
  for (let index = 0; index < pixels.length; index++) {
    const r = distances[index] / inPicture;
    if (r >= OUTSIDE) {
      pixels[index] = 0;
      continue;
    }
    const around = angles[index] * TILE;
    const out = Math.sqrt(r) * 100 - flow;
    // The wisps bend a little, as gas does
    const bend = sample(noise, around + 128, out * 0.7 + 97);
    const across = around + (bend - 0.5) * 40;
    const lumps = 0.7 * sample(noise, across, out) + 0.3 * sample(noise, across * 2, out * 2.1);
    // Noise of lumps on lumps lies mostly about its middle: spread out, so that veils and gaps are seen
    const cloud = clamp((lumps - 0.5) * 2 + 0.5);
    // Hottest about the tank, over as much as a few tanks even when the cloud is large
    const near = distances[index] * fieldPixel;
    const hot = 0.35 * Math.exp(-((near / Math.min(0.3 * radius, 40)) ** 2)) * (1 - apart);
    const bright = (gasDensity(r, cloud, apart) + hot) * level;
    if (bright <= 0.004) {
      pixels[index] = 0;
      continue;
    }
    const color = GAS_TABLE[bright >= 1 ? 255 : (bright * 255) | 0];
    // Clearer over the tank, which is about 14 pixels of the field wide, so that it is seen in the middle
    const clear = 0.25 + 0.75 * rise(near, 6, 16);
    pixels[index] = ((((color >>> 24) * clear) << 24) | (color & 0xffffff)) >>> 0;
  }
  canvas.getContext("2d")?.putImageData(image, 0, 0);
  context.imageSmoothingEnabled = true;
  context.drawImage(canvas, middle.x - side / 2, middle.y - side / 2, side, side);
}

// The threads

/** A tank that a cloud hurts: its middle, and half its width, by which the cloud reaches it before its middle. */
export type Reached = Point & { half: number };

/** The tanks that a cloud hurts: those that it reaches, as the game has it (damageTo), but not the one that fired it. */
export function reachedBy(middle: Point, radius: number, tanks: readonly TankState[]): Reached[] {
  return tanks
    .map((tank) => ({ x: tank.x, y: tank.y - TANK_HEIGHT / 2, half: widthOf(tank) / 2 }))
    .filter(({ x, y, half }) => {
      const distance = Math.hypot(x - middle.x, y - middle.y);
      return distance > 3 && distance < radius + half;
    });
}

/** How long a thread lives before it is another, in milliseconds: as long as the arcs of lightning on a tank. */
const THREAD_LIFE = 110;

/**
 * The threads of light at a moment: a few that wander out from the tank into the cloud, each another every tenth of a
 * second, and one to each tank that the cloud has reached. With soft, they stay the same and only drift slowly.
 *
 * @param reached The middles of the tanks that the cloud reaches at its full size.
 */
export function threadsOf(
  explosion: Pick<Explosion, "x" | "y" | "radius">,
  radius: number,
  time: number,
  lasts: number,
  reached: readonly Reached[],
  soft: boolean
): Arc[] {
  const on = threadLevel(time / lasts);
  if (on <= 0 || radius < 4) return [];
  const seed = Math.round(explosion.x) * 7919 + Math.round(explosion.y) * 104729 + Math.round(explosion.radius);
  const slot = soft ? 0 : Math.floor(time / THREAD_LIFE);
  const random = createRandom(Math.floor(hash(seed, slot, 5) * 4294967296));
  const seconds = time / 1000 / (soft ? CALM : 1);
  const { x, y } = explosion;
  // From the hull, not its middle, so that the tank is seen among them
  const from = (angle: number) => ({ x: x + Math.cos(angle) * 9, y: y + Math.sin(angle) * 9 });
  const arcs: Arc[] = [];
  const wanderers = 3 + Math.floor(hash(seed, 1, 2) * 3);
  for (let i = 0; i < wanderers; i++) {
    const angle = 2 * Math.PI * (i / wanderers + 0.3 * hash(seed, i, 3)) + 0.6 * Math.sin(seconds * 0.9 + i * 2.1);
    const length = radius * (0.5 + 0.4 * random());
    const to = { x: x + Math.cos(angle) * length, y: y + Math.sin(angle) * length };
    const flicker = soft ? 0.7 : 0.45 + 0.45 * random();
    arcs.push({ points: jagged(random, from(angle), to, 0.22, 4), level: on * flicker, width: 0.6 + 0.3 * random() });
  }
  for (const tank of reached) {
    // Only once the growing cloud has come to it
    if (Math.hypot(tank.x - x, tank.y - y) >= radius + tank.half) continue;
    const angle = Math.atan2(tank.y - y, tank.x - x);
    const flicker = soft ? 0.85 : 0.75 + 0.25 * random();
    arcs.push({ points: jagged(random, from(angle), tank, 0.18, 4), level: on * flicker, width: 1 });
  }
  return arcs;
}

/**
 * Draws a Plasma Blast: the light gathering at the tank, the gas, and the threads in it.
 *
 * @param radius How large it is now, as the game has it grow.
 * @param time How long ago it went off, in milliseconds.
 * @param lasts How long it is seen, in milliseconds.
 * @param pixel A pixel of the screen, in pixels of the field.
 * @param tanks The tanks on the field, for the threads that reach for those it hurts.
 */
export function drawPlasmaCloud(
  context: CanvasRenderingContext2D,
  explosion: Explosion,
  radius: number,
  time: number,
  lasts: number,
  pixel: number,
  soft: boolean,
  tanks: readonly TankState[]
) {
  const t = time / lasts;
  if (t < 0 || t >= 1) return;
  const middle = { x: explosion.x, y: explosion.y };
  const seconds = time / 1000 / (soft ? CALM : 1);
  drawGas(context, middle, radius, explosion.radius, seconds, t);
  // The light at the tank is added, so that the tank is seen lit in the middle of the cloud
  // Larger while it gathers, and settled to the tank once the cloud is out
  const heart = Math.min(28, Math.max(12, explosion.radius * 0.14)) * (1 + 0.8 * (1 - rise(t, GATHER, 0.25)));
  drawLight(context, middle.x, middle.y, heart, HEART, (soft ? 0.7 : 1) * heartLevel(t));
  const reached = reachedBy(middle, explosion.radius, tanks);
  drawArcs(context, threadsOf(explosion, radius, time, lasts, reached, soft), Math.max(1.1 * pixel, 0.62), THREADS);
}
