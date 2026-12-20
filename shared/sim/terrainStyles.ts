import { FieldState, Scenery } from "../protocol";
import { createField, placeTank } from "./field";
import { createRandom, Random } from "./random";
import { generateTerrain, Terrain } from "./terrain";

/**
 * A trial of other forms of the land (issue 467): profile styles that look more natural than the waves of
 * generateTerrain, to be compared with it on the page #/land and measured with tools/terrain/measure.ts.
 * Nothing of the game uses them: a round always has the land of generateTerrain. Like it they are drawn only from the
 * random generator that is passed in, so that the same seed gives the same land everywhere.
 *
 * All of the values here are our own: the original has one kind of profile (docs/ORIGINAL.md, "The land").
 */
export const TERRAIN_STYLES = ["now", "gentle", "rolling", "mesas", "dunes"] as const;
export type TerrainStyle = (typeof TERRAIN_STYLES)[number];

/** The dirts the game paints: stony soil, layered rock, sand and grass (client/components/materialDirt.ts). */
export type StyleGround = "soil" | "rock" | "sand" | "grass";

/** The name of each style, and the dirt it suits: Now has the dirt the seed draws, as in the game. */
export const STYLE_INFO: Record<TerrainStyle, { name: string; ground: StyleGround | null }> = {
  now: { name: "Now", ground: null },
  gentle: { name: "Gentle slopes", ground: "soil" },
  rolling: { name: "Rolling hills", ground: "grass" },
  mesas: { name: "Mesas", ground: "rock" },
  dunes: { name: "Dunes", ground: "sand" }
};

/**
 * Random values a step apart, joined with a Catmull-Rom curve: unlike the smoothstep of generateTerrain it does
 * not stop flat at each point, so a slope goes on through it, and a hill has no shelf on its side.
 */
function spline(width: number, step: number, random: Random, size = 1) {
  const count = Math.ceil(width / step) + 3;
  const points = Array.from({ length: count }, () => (random() * 2 - 1) * size);
  return Array.from({ length: width }, (_, x) => {
    const i = Math.floor(x / step) + 1;
    const t = (x % step) / step;
    const [p0, p1, p2, p3] = [points[i - 1], points[i], points[i + 1], points[i + 2]];
    return (
      0.5 *
      (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t)
    );
  });
}

/** Waves of halving width, each smaller than the last by gain: the widest step first. */
function octaves(width: number, step: number, count: number, gain: number, random: Random) {
  const sum = new Array<number>(width).fill(0);
  let size = 1;
  for (let i = 0; i < count; i++, step /= 2, size *= gain) {
    const wave = spline(width, Math.max(2, Math.round(step)), random, size);
    for (let x = 0; x < width; x++) sum[x] += wave[x];
  }
  return sum;
}

/** Stretches a shape from its highest point to its lowest between two y coordinates, as parts of the height. */
function stretch(shape: number[], height: number, top: number, bottom: number, detail?: number[]) {
  const [high, low] = [Math.min(...shape), Math.max(...shape)];
  return shape.map((value, x) => {
    const y = (top + ((value - high) / Math.max(low - high, 1e-9)) * (bottom - top)) * height + (detail?.[x] ?? 0);
    return [Math.min(height - 1, Math.max(0, Math.round(y))), height];
  });
}

const between = (random: Random, [a, b]: readonly [number, number]) => a + (b - a) * random();

/**
 * Gentle slopes: the same height as now, but the hills are a sum of four waves of halving width, each a third of the
 * last, joined without the shelves of smoothstep, and the slopes have a fine grain of a pixel or two instead of the
 * bumps of 12 pixels.
 */
function gentle(width: number, height: number, random: Random): Terrain {
  const shape = octaves(width, 360, 4, 0.33, random);
  const grain = spline(width, 6, random, 1);
  return stretch(shape, height, between(random, [0.2, 0.34]), between(random, [0.8, 0.93]), grain);
}

/** Rolling hills: fewer and rounder hills, lower than now, with broad valleys between them. */
function rolling(width: number, height: number, random: Random): Terrain {
  const hills = spline(width, Math.round(between(random, [190, 250])), random);
  const knolls = spline(width, 80, random, 0.2);
  // A hilltop is made rounder and a valley broader by bending the shape towards its middle
  const shape = hills.map((value, x) => Math.sign(value) * Math.abs(value) ** 0.8 + knolls[x]);
  const grain = spline(width, 8, random, 0.8);
  return stretch(shape, height, between(random, [0.34, 0.44]), between(random, [0.78, 0.88]), grain);
}

/** How many levels a land of mesas has, at the least and at the most. */
const MESA_LEVELS: [number, number] = [3, 4];
/** How sharp the step between two levels is: at 1 a plain slope, the more, the more of a cliff. */
const MESA_SHARPNESS = 5;

/**
 * Mesas: broad flat tops at a few levels, with sides between them nearly as steep as cliffs, and a little rubble on
 * the tops. A tank does not drive up a side, and dirt that falls on a top stays there.
 */
function mesas(width: number, height: number, random: Random): Terrain {
  const shape = octaves(width, 300, 3, 0.45, random);
  const [high, low] = [Math.min(...shape), Math.max(...shape)];
  const levels = MESA_LEVELS[0] + Math.floor(random() * (MESA_LEVELS[1] - MESA_LEVELS[0] + 1));
  const terraced = shape.map((value) => {
    const t = ((value - high) / Math.max(low - high, 1e-9)) * levels;
    const level = Math.min(levels - 1, Math.floor(t));
    const part = Math.min(1, Math.max(0, (t - level - 0.5) * MESA_SHARPNESS + 0.5));
    return level + part * part * (3 - 2 * part);
  });
  const rubble = spline(width, 5, random, 1);
  return stretch(terraced, height, between(random, [0.24, 0.34]), between(random, [0.82, 0.93]), rubble);
}

/** How wide a dune is, in pixels, how much of it is its steep lee side, and how high it is against its width. */
const DUNE_WIDTH: [number, number] = [150, 280];
const LEE_SIDE = 0.35;
const DUNE_HEIGHT: [number, number] = [0.12, 0.24];
/** How far the slow swell of the sand under the dunes rises and falls, as a part of the height of the field. */
const SWELL = 0.16;

/**
 * Dunes: a row of dunes that the wind has built, each with a long gentle side towards the wind and a short steep
 * one away from it, about as steep as dry sand lies, on a slow swell of the sand, with small ripples. Lower than
 * the other lands: the height is in the swell, not in the dunes.
 */
function dunes(width: number, height: number, random: Random): Terrain {
  const leeward = random() < 0.5 ? 1 : -1;
  const dune = new Array<number>(width).fill(0);
  let x = -Math.floor(random() * DUNE_WIDTH[1]);
  while (x < width) {
    const span = Math.round(between(random, DUNE_WIDTH));
    const tall = span * between(random, DUNE_HEIGHT);
    const crest = Math.round(span * (1 - LEE_SIDE));
    for (let i = 0; i < span; i++) {
      // Up the windward side, and down the lee side faster
      const t = i < crest ? i / crest : 1 - (i - crest) / (span - crest);
      const at = leeward === 1 ? x + i : width - 1 - (x + i);
      if (at >= 0 && at < width) dune[at] = tall * t * t * (3 - 2 * t);
    }
    x += span;
  }
  const swell = spline(width, 520, random, SWELL * height);
  const ripples = spline(width, 10, random, 0.8);
  const base = between(random, [0.6, 0.7]) * height;
  return dune.map((up, i) => {
    const y = base + swell[i] - up + ripples[i];
    return [Math.round(Math.min(0.93 * height, Math.max(0.1 * height, y))), height];
  });
}

/** The land of a style, at the default land (the trial does not change it with the bumpiness or the slope). */
export function generateStyled(style: TerrainStyle, width: number, height: number, random: Random): Terrain {
  if (style === "gentle") return gentle(width, height, random);
  if (style === "rolling") return rolling(width, height, random);
  if (style === "mesas") return mesas(width, height, random);
  if (style === "dunes") return dunes(width, height, random);
  return generateTerrain(width, height, random);
}

/**
 * The field of a seed in a style: the tanks at the same places as in the field of the game of that seed, each on a
 * level spot made for it in the land of the style. For "now" it is the field of the game.
 */
export function styledField(
  style: TerrainStyle,
  players: number[],
  seed: number,
  widths: Record<number, number> = {},
  maxWind = 0,
  scenery?: Scenery
): FieldState {
  const field = createField(players, createRandom(seed), maxWind, "none", widths, "large", undefined, scenery);
  if (style === "now") return field;
  const places = field.tanks.map(({ id, x, width }) => ({ id, x, width }));
  field.terrain = generateStyled(style, field.width, field.height, createRandom(seed));
  field.tanks = [];
  for (const { id, x, width } of places) placeTank(field, id, x, width);
  return field;
}
