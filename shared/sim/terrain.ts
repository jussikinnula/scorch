import { DEFAULT_BUMPINESS, DEFAULT_SLOPE, MAX_LAND, TerrainChange } from "../protocol";
import { Random, randomInteger } from "./random";

/**
 * The dirt of the playing field, column by column from the left. A column is a list of pairs of
 * y coordinates, from the top down: dirt from the first (inclusive) to the second (exclusive) of
 * each pair. y grows downwards, and the bottom of the field is at its height.
 *
 * A new column is plain ground, i.e. one pair, or under the ceiling of a cavern two: the ceiling from the top
 * of the field and the ground below it. The format has room for tunnels and for dirt in the air.
 */
export type Terrain = number[][];

/**
 * Whether a field has a ceiling of dirt: one under the Cavern sky. There the dirt that hangs from the top of the
 * field is the ceiling, which stays where it is when the rest of the dirt falls, and the ground is the dirt under it.
 */
export const hasCeiling = (field: { scenery?: { sky: string } }) => field.scenery?.sky === "cavern";

/** How many numbers of a column are its ceiling: the first pair when it hangs from the top of a field with a ceiling. */
export const ceilingOf = (column: number[], ceiling: boolean) =>
  ceiling && column.length >= 2 && column[0] === 0 ? 2 : 0;

/**
 * The shape of the ground is a sum of waves: wide ones for the hills and the valleys, narrower ones
 * on top of them for the knolls and the dips. The distance between the points each wave is drawn
 * through, in pixels, and how high the wave is compared to the widest, at the default bumpiness.
 */
const WAVES: [number, number][] = [
  [320, 1],
  [128, 0.5],
  [48, 0.12]
];
/**
 * The highest hill and the deepest valley of a terrain are somewhere between these, as parts of the
 * height of the field from the top, at the default slope: every terrain uses most of the height of the screen.
 */
const HIGHEST = [0.2, 0.34];
const LOWEST = [0.8, 0.93];
/**
 * How far from the top of the field the land stays at least, and how far down it goes at the most, as parts of its
 * height, however steep it is: room over the highest hill for a tank and its name, and valleys no deeper than at the
 * default slope.
 */
export const TOP_MARGIN = 0.1;
export const LOWEST_EVER = LOWEST[1];
/** The size of the small bumps on top of the hills, in pixels, at the default bumpiness. */
const BUMP_STEP = 12;
const BUMP_HEIGHT = 5;
/**
 * How steep the land is at the most with Flatten Peaks on: how many pixels it rises or falls from a column to the
 * next. Our own value: the original's Flatten Peaks did not change its land when it was measured (docs/ORIGINAL.md,
 * "The land").
 */
export const FLAT_STEEPNESS = 1;

/**
 * Where the land of a cavern is, as parts of the height of the field from the top: the ground from its highest
 * point to its lowest, and the lower edge of the ceiling from its highest point to its lowest. Measured from the
 * original, where the two were these in every round (docs/ORIGINAL.md, "The Cavern").
 */
export const CAVERN_GROUND: [number, number] = [0.59, 0.99];
export const CAVERN_CEILING: [number, number] = [0.09, 0.5];

/**
 * What the land of a round is made from (Bumpiness, Slope and Flatten Peaks of the original): the bumpiness and the
 * slope from 0 to MAX_LAND.
 */
export interface Land {
  bumpiness: number;
  slope: number;
  flattenPeaks: boolean;
}
export const DEFAULT_LAND: Land = { bumpiness: DEFAULT_BUMPINESS, slope: DEFAULT_SLOPE, flattenPeaks: false };

/**
 * The land of a round with Random Land: the bumpiness and the slope anything from 0 to MAX_LAND, and the peaks
 * flattened half of the time.
 */
export function drawLand(random: Random): Land {
  const bumpiness = Math.floor(random() * (MAX_LAND + 1));
  const slope = Math.floor(random() * (MAX_LAND + 1));
  return { bumpiness, slope, flattenPeaks: random() < 0.5 };
}

/** A value between a and b, with a smooth start and end as t goes from 0 to 1. */
const smooth = (a: number, b: number, t: number) => a + (b - a) * t * t * (3 - 2 * t);

/** Random values a step apart, joined smoothly: the value at each x from 0 to width - 1. */
function curve(width: number, step: number, next: (previous: number | null) => number) {
  const points: number[] = [];
  for (let i = 0; i <= Math.ceil(width / step); i++) points.push(next(points[i - 1] ?? null));

  const values: number[] = [];
  for (let x = 0; x < width; x++) {
    const i = Math.floor(x / step);
    values.push(smooth(points[i], points[i + 1], (x % step) / step));
  }
  return values;
}

/**
 * Keeps the land from rising or falling more than a number of pixels from a column to the next, by taking dirt
 * off the tops: a hill that is too steep is cut down to the steepest slope allowed.
 */
export function limitSteepness(tops: number[], steepness: number) {
  for (let x = 1; x < tops.length; x++) tops[x] = Math.max(tops[x], tops[x - 1] - steepness);
  for (let x = tops.length - 2; x >= 0; x--) tops[x] = Math.max(tops[x], tops[x + 1] - steepness);
}

/**
 * A terrain of hills and valleys. The shape is drawn first and then stretched from its highest point
 * to its lowest over the part of the height that this terrain uses: so there are always both high
 * hills and deep valleys, and no plateau where the shape would have gone past a limit.
 *
 * The bumpiness makes the narrow waves and the bumps higher against the wide ones, and the slope makes the hills
 * steeper: first higher, up to the height of the field, and then narrower. At the defaults the land is the one
 * SCORCH has always had; at 0 the land is smooth or flat. How much each does is our own (docs/ORIGINAL.md, "The land").
 */
export function generateTerrain(
  width: number,
  height: number,
  random: Random,
  land: Land = DEFAULT_LAND,
  /** Where the land goes from its highest point to its lowest at the default slope, if not where it is drawn: parts of the height. */
  band?: [number, number]
): Terrain {
  const bumpy = land.bumpiness / DEFAULT_BUMPINESS;
  const steep = land.slope / DEFAULT_SLOPE;
  // A steeper land is first stretched up to the margins of the field, and then made narrower for the rest. In a
  // band it already fills, it is only made narrower
  const highest = (HIGHEST[0] + HIGHEST[1]) / 2;
  const lowest = (LOWEST[0] + LOWEST[1]) / 2;
  const taller = Math.min(steep, band ? 1 : (LOWEST_EVER - TOP_MARGIN) / (lowest - highest));
  const narrower = taller > 0 ? Math.max(1, steep / taller) : 1;

  const waves = WAVES.map(([step, size], i) =>
    curve(width, Math.max(1, Math.round(step / narrower)), () => (random() * 2 - 1) * size * (i === 0 ? 1 : bumpy))
  );
  const shape = Array.from({ length: width }, (_, x) => waves.reduce((sum, wave) => sum + wave[x], 0));
  const [high, low] = [Math.min(...shape), Math.max(...shape)];
  // Drawn also in a band, so that the rest is drawn the same
  const drawn = [HIGHEST[0] + (HIGHEST[1] - HIGHEST[0]) * random(), LOWEST[0] + (LOWEST[1] - LOWEST[0]) * random()];
  const [drawnTop, drawnBottom] = band ?? drawn;
  const [least, most] = band ?? [TOP_MARGIN, LOWEST_EVER];
  // The middle of the land stays where it was drawn, and its height grows or shrinks around it (written so that at
  // the default slope the top and the bottom are exactly those drawn)
  const middle = (drawnTop + drawnBottom) / 2;
  const top = Math.max(least, drawnTop + (middle - drawnTop) * (1 - taller)) * height;
  const bottom = Math.min(most, drawnBottom - (drawnBottom - middle) * (1 - taller)) * height;
  const bumps = curve(width, BUMP_STEP, () => (random() * 2 - 1) * BUMP_HEIGHT * bumpy);

  const tops = shape.map((value, x) => {
    const y = top + ((value - high) / Math.max(low - high, 1e-9)) * (bottom - top);
    return Math.min(height - 1, Math.max(0, Math.round(y + bumps[x])));
  });
  if (land.flattenPeaks) limitSteepness(tops, FLAT_STEEPNESS);
  return tops.map((y) => [y, height]);
}

/**
 * The land of a cavern (the Cavern sky): a ground in the lower part of the field and a ceiling that hangs over it
 * from the top, which is a land of its own upside down. The cave between them is about in the middle of the field,
 * as in the original. The two never meet.
 */
export function generateCavern(
  width: number,
  height: number,
  random: Random,
  land: Land = DEFAULT_LAND,
  /** Makes a land in a band of the height: the land of the form of the round (landForms.ts), else generateTerrain. */
  make: (band: [number, number]) => Terrain = (band) => generateTerrain(width, height, random, land, band)
): Terrain {
  const ground = make(CAVERN_GROUND);
  const ceiling = make([1 - CAVERN_CEILING[1], 1 - CAVERN_CEILING[0]]);
  return ground.map(([top], x) => {
    const edge = Math.max(1, Math.min(height - ceiling[x][0], top - 1));
    return [0, edge, top, height];
  });
}

/**
 * The outline of a scanned mountain: its highest point and its lowest are somewhere between these, as parts of the
 * height of the field from the top: as in three pictures of the original, whose highest points were at 0.47 to 0.6
 * and lowest at 0.91 to 0.95 (docs/ORIGINAL.md, "Scanned mountains").
 */
const MOUNTAIN_TOP = [0.45, 0.6];
const MOUNTAIN_BOTTOM = [0.88, 0.96];
/** How much smaller the crags are at each halving of their width: the more, the more craggy. Our own value. */
const MOUNTAIN_ROUGHNESS = 0.55;
/** How many cliffs a mountain has, at the least and at the most, and how high they are against the whole mountain. Our own values. */
const MOUNTAIN_CLIFFS = [1, 3];
const CLIFF_HEIGHT = [0.25, 0.6];
/** How wide a step of the outline is, in pixels: a pixel of the original, as the pictures are its pixels. */
const MOUNTAIN_STEP = 2;

/**
 * The land of a round with a scanned mountain. The original takes the outline of a photograph; ours is a craggy
 * ridge drawn from the random generator, with a few sheer cliffs, as in its pictures. The land settings do not
 * change it, as they do not change a picture.
 */
export function generateMountain(width: number, height: number, random: Random): Terrain {
  // The ridge is made by halving: each point between two is their mean, moved up or down by less at each halving
  const cells = Math.ceil(width / MOUNTAIN_STEP);
  let span = 1;
  while (span < cells) span *= 2;
  const ridge = new Array<number>(span + 1).fill(0);
  ridge[0] = random() * 2 - 1;
  ridge[span] = random() * 2 - 1;
  let size = 1;
  for (let step = span; step > 1; step /= 2) {
    for (let i = step / 2; i < span; i += step)
      ridge[i] = (ridge[i - step / 2] + ridge[i + step / 2]) / 2 + (random() * 2 - 1) * size;
    size *= MOUNTAIN_ROUGHNESS;
  }
  // The cliffs: the ridge drops at a place, and goes on lower from there
  const range = Math.max(...ridge) - Math.min(...ridge);
  const cliffs = randomInteger(random, MOUNTAIN_CLIFFS[0], MOUNTAIN_CLIFFS[1]);
  for (let i = 0; i < cliffs; i++) {
    const at = Math.floor(random() * cells);
    const drop = (CLIFF_HEIGHT[0] + (CLIFF_HEIGHT[1] - CLIFF_HEIGHT[0]) * random()) * range * (random() < 0.5 ? -1 : 1);
    for (let k = at; k <= span; k++) ridge[k] += drop;
  }
  const shape = ridge.slice(0, cells);
  const [high, low] = [Math.max(...shape), Math.min(...shape)];
  const top = (MOUNTAIN_TOP[0] + (MOUNTAIN_TOP[1] - MOUNTAIN_TOP[0]) * random()) * height;
  const bottom = (MOUNTAIN_BOTTOM[0] + (MOUNTAIN_BOTTOM[1] - MOUNTAIN_BOTTOM[0]) * random()) * height;
  return Array.from({ length: width }, (_, x) => {
    // The highest point of the ridge is the top of the mountain
    const value = shape[Math.floor(x / MOUNTAIN_STEP)];
    return [Math.round(top + ((high - value) / Math.max(high - low, 1e-9)) * (bottom - top)), height];
  });
}

/**
 * The y coordinate of the top of the highest dirt of a column: where something that falls from the sky lands. Under
 * a ceiling it is the top of the ground under the ceiling.
 */
export function groundAt(terrain: Terrain, x: number, height: number, ceiling = false) {
  const column = terrain[Math.min(terrain.length - 1, Math.max(0, Math.round(x)))];
  const from = ceilingOf(column, ceiling);
  return column.length > from ? column[from] : height;
}

/**
 * The y coordinate of what a tank whose bottom is at y stands on or falls to in a column: the top of
 * the first dirt that goes on below it. Dirt that hangs above the tank is not it. A tank inside dirt
 * stays where it is.
 */
export function groundBelow(terrain: Terrain, x: number, y: number, height: number) {
  const column = terrain[Math.min(terrain.length - 1, Math.max(0, Math.round(x)))];
  for (let i = 0; i + 1 < column.length; i += 2) if (column[i + 1] > y) return Math.max(y, column[i]);
  return Math.max(y, height);
}

/**
 * The y coordinate of what a tank as wide as twice halfWidth, whose middle is at x and bottom at y,
 * stands on or falls to: the highest ground below it of the columns under it. As in the original, a
 * tank rests on any of them (docs/ORIGINAL.md, "Moving with fuel"), and falls only when the ground
 * goes from under all of them.
 */
export function standBelow(terrain: Terrain, x: number, halfWidth: number, y: number, height: number) {
  const from = Math.max(0, Math.round(x - halfWidth));
  const to = Math.min(terrain.length - 1, Math.round(x + halfWidth));
  let top = height;
  for (let column = from; column <= to; column++) top = Math.min(top, groundBelow(terrain, column, y, height));
  return Math.max(y, top);
}

/** Makes the ground level from x - halfWidth to x + halfWidth, at the height it has at x. A ceiling stays as it is. */
export function flatten(terrain: Terrain, x: number, halfWidth: number, height: number, ceiling = false) {
  const top = groundAt(terrain, x, height, ceiling);
  const from = Math.max(0, Math.round(x - halfWidth));
  const to = Math.min(terrain.length - 1, Math.round(x + halfWidth));
  for (let column = from; column <= to; column++) {
    const hangs = ceilingOf(terrain[column], ceiling) ? Math.min(terrain[column][1], top) : 0;
    terrain[column] = hangs > 0 && hangs < top ? [0, hangs, top, height] : [hangs > 0 ? 0 : top, height];
  }
}

/** Whether there is dirt at a point. Outside the field there is none. */
export function isDirt(terrain: Terrain, x: number, y: number) {
  const column = terrain[Math.floor(x)];
  if (!column) return false;
  for (let i = 0; i + 1 < column.length; i += 2) if (y >= column[i] && y < column[i + 1]) return true;
  return false;
}

/**
 * A change to the dirt. The server makes the changes and tells them to those who show the field,
 * who make the same changes to their own copy of the terrain: the result must be the same
 * everywhere, so the changes use only whole numbers.
 */
export type TerrainOp = TerrainChange;

/** Removes the dirt of a column from one y (inclusive) to another (exclusive). */
function cutColumn(column: number[], from: number, to: number) {
  const cut: number[] = [];
  for (let i = 0; i + 1 < column.length; i += 2) {
    const [top, bottom] = [column[i], column[i + 1]];
    if (top < from) cut.push(top, Math.min(bottom, from));
    if (bottom > to) cut.push(Math.max(top, to), bottom);
  }
  return cut;
}

/** Destroys the dirt inside a circle. What was above it is left hanging until the terrain is settled. */
export function carve(terrain: Terrain, x: number, y: number, r: number) {
  for (let dx = -r; dx <= r; dx++) {
    const column = terrain[x + dx];
    if (!column) continue;
    const half = Math.floor(Math.sqrt(r * r - dx * dx));
    terrain[x + dx] = cutColumn(column, y - half, y + half + 1);
  }
}

/** Adds dirt to a column from one y (inclusive) to another (exclusive), joining it with what it touches. */
function fillColumn(column: number[], from: number, to: number) {
  const filled: number[] = [];
  let [top, bottom] = [from, to];
  let placed = false;
  for (let i = 0; i + 1 < column.length; i += 2) {
    const [runTop, runBottom] = [column[i], column[i + 1]];
    if (runBottom < top) filled.push(runTop, runBottom);
    else if (runTop > bottom) {
      if (!placed) filled.push(top, bottom);
      placed = true;
      filled.push(runTop, runBottom);
    } else {
      top = Math.min(top, runTop);
      bottom = Math.max(bottom, runBottom);
    }
  }
  if (!placed) filled.push(top, bottom);
  return filled;
}

/** Makes a ball of dirt. It hangs where it was made until the terrain is settled. */
export function fill(terrain: Terrain, x: number, y: number, r: number, height: number) {
  for (let dx = -r; dx <= r; dx++) {
    const column = terrain[x + dx];
    if (!column) continue;
    const half = Math.floor(Math.sqrt(r * r - dx * dx));
    const [from, to] = [Math.max(0, y - half), Math.min(height, y + half + 1)];
    if (from < to) terrain[x + dx] = fillColumn(column, from, to);
  }
}

/** Over how many columns liquid dirt rises by a pixel when it has set: how runny it is. Our own value. */
export const POUR_REACH = 8;

/**
 * Lets something liquid flow over a surface. It is poured a pixel at a time at a column: each pixel
 * flows downhill for as long as the surface goes down somewhere within the reach, and stays where it
 * does not. So the liquid fills the holes it finds and lies nearly level, rising by a pixel over as
 * many columns as the reach. What flows past a side of the surface is gone.
 *
 * Only whole numbers are used, so that the result is the same everywhere.
 *
 * @param tops The y of the top of the surface at each column; y grows downwards. They are changed: what is poured lies on top.
 * @param reach How runny the liquid is: the more, the thinner and the wider it lies.
 * @param sticks For a liquid that sticks to what it flows over: the surface under it, and how thick a
 *   film of it stays on each column it passes, in pixels. Such a liquid coats a slope on its way down.
 */
export function flow(
  tops: number[],
  x: number,
  amount: number,
  reach: number,
  sticks?: { under: number[]; film: number }
) {
  const start = Math.min(tops.length - 1, Math.max(0, Math.round(x)));
  // Whether the surface goes down that way within the reach, with nothing higher than this column before that
  const down = (from: number, way: number) => {
    for (let k = 1; k <= reach; k++) {
      const next = from + way * k;
      if (next < 0 || next >= tops.length) return true;
      if (tops[next] < tops[from]) return false;
      if (tops[next] > tops[from]) return true;
    }
    return false;
  };
  for (let pixel = 0; pixel < amount; pixel++) {
    let at = start;
    // The first way is the one that goes down; when both do, every other pixel goes each way
    let way = pixel % 2 === 0 ? 1 : -1;
    let gone = false;
    for (let steps = 0; steps < 2 * tops.length; steps++) {
      // What sticks stays where there is not yet a film of it
      if (sticks && sticks.under[at] - tops[at] < sticks.film) break;
      if (!down(at, way)) {
        if (!down(at, -way)) break;
        way = -way;
      }
      at += way;
      if (at < 0 || at >= tops.length) {
        gone = true;
        break;
      }
    }
    if (!gone && tops[at] > 0) tops[at] -= 1;
  }
}

/** Pours liquid dirt on the ground at a column: it flows, fills holes and becomes dirt where it stays. */
export function pour(terrain: Terrain, x: number, amount: number, height: number, ceiling = false) {
  const before = terrain.map((_, column) => groundAt(terrain, column, height, ceiling));
  const tops = [...before];
  flow(tops, x, amount, POUR_REACH);
  tops.forEach((top, column) => {
    if (top < before[column]) terrain[column] = fillColumn(terrain[column], top, before[column]);
  });
}

/** What of a range of y, from (inclusive) to (exclusive), is in the dirt of a column: as pairs, from the top down. */
function inDirt(column: number[], from: number, to: number) {
  const inside: number[] = [];
  for (let i = 0; i + 1 < column.length; i += 2) {
    const [top, bottom] = [Math.max(from, column[i]), Math.min(to, column[i + 1])];
    if (top < bottom) inside.push(top, bottom);
  }
  return inside;
}

/**
 * How far from Napalm the dirt is blackened, in pixels: 3 pixels of the original. The original leaves a speckled
 * band a few of its pixels deep along the ground it burned on, the whole side of a steep slope and a thin line at
 * the bottom of a pool (docs/ORIGINAL.md, "Napalm"). Our own value, from what was seen.
 */
export const SCORCH_REACH = 6;

/**
 * Blackens the dirt that burning Napalm lies on: every pixel of dirt within the reach of a pixel of it, also
 * beside and under it. The marks are kept in burnt, in the form of the terrain, and are only ever in the dirt.
 *
 * @param depths How deep the Napalm lies on each column from x to the right, on the ground of the terrain.
 */
export function scorch(terrain: Terrain, burnt: Terrain, x: number, depths: number[], ceiling = false) {
  const top = (column: number) => terrain[column]?.[ceilingOf(terrain[column], ceiling)];
  for (let column = x - SCORCH_REACH; column < x + depths.length + SCORCH_REACH; column++) {
    if (!terrain[column] || terrain[column].length === 0) continue;
    let marked = burnt[column] ?? [];
    for (let lies = column - SCORCH_REACH; lies <= column + SCORCH_REACH; lies++) {
      const depth = depths[lies - x] ?? 0;
      const ground = top(lies);
      if (depth <= 0 || ground === undefined) continue;
      const inside = inDirt(terrain[column], ground - depth - SCORCH_REACH, ground + SCORCH_REACH);
      for (let i = 0; i + 1 < inside.length; i += 2) marked = fillColumn(marked, inside[i], inside[i + 1]);
    }
    burnt[column] = marked;
  }
}

/**
 * Moves the marks of the burnt dirt of each column down with the dirt they are in, as the terrain is settled:
 * to be called with the terrain before it is settled.
 */
function settleBurnt(terrain: Terrain, burnt: Terrain, height: number, ceiling: boolean) {
  burnt.forEach((marks, x) => {
    const whole = terrain[x] ?? [];
    if (!marks || marks.length === 0) return;
    // The marks in a ceiling stay where they are, with it
    const hung = whole.slice(0, ceilingOf(whole, ceiling));
    const column = whole.slice(hung.length);
    // A pixel of dirt lands as high over the bottom as there is dirt at it and under it
    const under = (y: number) => {
      let dirt = 0;
      for (let i = 0; i + 1 < column.length; i += 2) dirt += Math.max(0, column[i + 1] - Math.max(y, column[i]));
      return dirt;
    };
    let moved: number[] = [];
    for (let i = 0; hung.length > 0 && i + 1 < marks.length; i += 2) {
      const inside = inDirt(hung, marks[i], marks[i + 1]);
      for (let k = 0; k + 1 < inside.length; k += 2) moved = fillColumn(moved, inside[k], inside[k + 1]);
    }
    for (let i = 0; i + 1 < marks.length; i += 2) {
      const inside = inDirt(column, marks[i], marks[i + 1]);
      for (let k = 0; k + 1 < inside.length; k += 2) {
        const from = height - under(inside[k]);
        moved = fillColumn(moved, from, from + inside[k + 1] - inside[k]);
      }
    }
    burnt[x] = moved;
  });
}

/**
 * Lets the dirt fall: after it each column is one pile on the bottom of the field, of all its dirt. Under a ceiling
 * the dirt that hangs from the top of the field stays, and the rest falls under it.
 */
export function settle(terrain: Terrain, height: number, ceiling = false) {
  terrain.forEach((whole, x) => {
    const hung = whole.slice(0, ceilingOf(whole, ceiling));
    const column = whole.slice(hung.length);
    if (column.length <= 2 && (column.length === 0 || column[1] === height)) return;
    let dirt = 0;
    for (let i = 0; i + 1 < column.length; i += 2) dirt += column[i + 1] - column[i];
    const pile = dirt > 0 ? [height - dirt, height] : [];
    // A pile that reaches the ceiling joins it
    terrain[x] = hung.length > 0 && pile.length > 0 && pile[0] <= hung[1] ? [0, height] : [...hung, ...pile];
  });
}

/**
 * Makes a change to the terrain, and to the marks of the dirt that Napalm has burnt, which go with the dirt: they
 * are blown away with it and fall with it. Without the marks a change that would make some leaves them out.
 */
export function applyTerrainOp(terrain: Terrain, op: TerrainOp, height: number, burnt?: Terrain, ceiling = false) {
  if (op.op === "carve") {
    carve(terrain, op.x, op.y, op.r);
    if (burnt) carve(burnt, op.x, op.y, op.r);
  } else if (op.op === "fill") fill(terrain, op.x, op.y, op.r, height);
  else if (op.op === "pour") pour(terrain, op.x, op.amount, height, ceiling);
  else if (op.op === "scorch") {
    if (burnt) scorch(terrain, burnt, op.x, op.depths, ceiling);
  } else {
    if (burnt) settleBurnt(terrain, burnt, height, ceiling);
    settle(terrain, height, ceiling);
  }
}

/**
 * Makes a change to the dirt of a field: to its terrain, and to the marks of its burnt dirt, which it gets with
 * the first of them.
 */
export function changeTerrain(
  field: { terrain: Terrain; height: number; burnt?: Terrain; scenery?: { sky: string } },
  op: TerrainOp
) {
  if (op.op === "scorch" && !field.burnt) field.burnt = field.terrain.map(() => []);
  applyTerrainOp(field.terrain, op, field.height, field.burnt, hasCeiling(field));
}
