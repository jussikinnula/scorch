/**
 * The pictures of the scanned mountains. The original paints the dirt of such a round with a photograph of a
 * mountain in 16 colours (docs/ORIGINAL.md, "Scanned mountains"). Its photographs are under copyright, so ours are
 * drawn: a face of a mountain lit from one side, made of ridges and gullies, with layers in the rock and snow where
 * the face is not steep. It is in smooth tones along the 16 colours of its palette, so that it looks more like a
 * photograph than a picture of 16 colours (issue 275, chosen on a trial page as "Smooth"). The face is made at the
 * original's pixels and eased between them, and its fine relief is drawn at the pixels of the screen (issue 302).
 * The ice was chosen as it was before that, at the pixels of the field (icePicture).
 *
 * Only arithmetic and square roots are used, which every browser computes alike, so that the picture is the same on
 * every screen.
 */

import { hash as hashOf, Pixels, rgb, Rgb, tileNoise } from "./dirtTexture";

/** The kinds of the pictures: as `Mountain` in shared/protocol.ts. */
export type MountainKind = "rock" | "ice" | "snow";

/**
 * The 16 colours of each kind, from the darkest. Ice and snow are the colours of two pictures of the original that
 * were measured (the greenish ice of a round, and the grey rock under snow of another); rock is our own, after the
 * red-brown rock of the original's title screen.
 */
export const MOUNTAIN_PALETTES: Record<MountainKind, string[]> = {
  rock: [
    "#160a06",
    "#24120a",
    "#341c10",
    "#462616",
    "#56301c",
    "#663a22",
    "#76462a",
    "#865232",
    "#965e3a",
    "#a46a44",
    "#b0784e",
    "#bc865a",
    "#c69468",
    "#d0a478",
    "#dab48a",
    "#e6c8a2"
  ],
  ice: [
    "#082030",
    "#103041",
    "#204151",
    "#284959",
    "#385961",
    "#496169",
    "#516971",
    "#597179",
    "#617979",
    "#698686",
    "#718e86",
    "#869e96",
    "#96a6a6",
    "#9eae9e",
    "#c7d7be",
    "#dfe7cf"
  ],
  snow: [
    "#081028",
    "#102030",
    "#202838",
    "#303841",
    "#414149",
    "#515151",
    "#616161",
    "#716971",
    "#867979",
    "#968e8e",
    "#a69e9e",
    "#beaeb6",
    "#cfc7cf",
    "#dfd7df",
    "#efe7ef",
    "#f7f3f7"
  ]
};

/** A number from 0 to 1 for a point of a grid, the same for the same point and seed. */
function hash(x: number, y: number, seed: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The directions of the slopes of the noise at the points of its grid: eight, all as long. */
const DIRECTIONS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [Math.SQRT1_2, Math.SQRT1_2],
  [-Math.SQRT1_2, Math.SQRT1_2],
  [Math.SQRT1_2, -Math.SQRT1_2],
  [-Math.SQRT1_2, -Math.SQRT1_2]
];

/** The slope of the noise at a point of its grid, at a place near it. */
function slope(cx: number, cy: number, seed: number, x: number, y: number) {
  const direction = DIRECTIONS[(hash(cx, cy, seed) * 8) | 0];
  return direction[0] * (x - cx) + direction[1] * (y - cy);
}

/**
 * Smooth noise from 0 to 1, made of slopes at the points of a grid (gradient noise). Noise made of values at the
 * points instead is level along the lines of its grid, which the light shows as fine lines.
 */
function noise(x: number, y: number, seed: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = slope(ix, iy, seed, x, y);
  const b = slope(ix + 1, iy, seed, x, y);
  const c = slope(ix, iy + 1, seed, x, y);
  const d = slope(ix + 1, iy + 1, seed, x, y);
  const top = a + (b - a) * sx;
  return 0.5 + (top + (c + (d - c) * sx - top) * sy) * 0.7;
}

/** Below this size, in pixels of the original, noise is not made into ridges: small ridges look like hatching. */
const SMALLEST_RIDGE = 32;

/** Noise of many sizes, from `size` pixels down to four, each half as wide and less than half as strong. */
function layered(x: number, y: number, seed: number, size: number, ridged: boolean) {
  let sum = 0;
  let total = 0;
  let amplitude = 1;
  for (let scale = size, octave = 0; scale >= 4; scale /= 2, octave++) {
    let value = noise(x / scale, y / scale, seed + octave * 31);
    // A ridge where the noise is in the middle: sharp crests and gullies, as in rock
    if (ridged && scale >= SMALLEST_RIDGE) value = 1 - Math.abs(2 * value - 1);
    sum += value * amplitude;
    total += amplitude;
    amplitude *= 0.45;
  }
  return sum / total;
}

/** How large the largest faces of a mountain are, in pixels of the original. Our own values. */
const FACE_SIZE = 256;
/** How much steeper the relief is lit than it is high: more makes stronger light and shadow. */
const RELIEF = 9;
/** How much shorter the faces are made than wide, as a part: less makes them taller, as gullies that run down. */
const TALL = 0.45;
/** The light: from the left or the right and above, towards the viewer. */
const LIGHT_UP = 0.45;
const LIGHT_TOWARDS = 0.55;
/** How thick the layers of the rock are, in pixels of the original, and how much they slant. */
const LAYER = 7;
const LAYER_SLANT = 0.18;
/** How much of a picture of snow is snow: the rest is the rock under it. Our own value, after a picture of the original. */
const SNOW_COVER = 0.4;
/** How much stronger the light and the shadow are made than the relief gives them. */
const CONTRAST = 1.25;

/** The heights of the face of a mountain, a pixel more each way than the picture for the slopes at its edges. */
function faceHeights(seed: number, columns: number, rows: number) {
  const [width, height] = [columns + 1, rows + 1];
  const heights = new Float32Array(width * height);
  // The faces are bent a little, so that the ridges are not straight
  const bends = sparse(columns, rows, (x, y) => (layered(x, y, seed + 1000, 64, false) - 0.5) * 40);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const bend = bends[y * width + x];
      heights[y * width + x] = layered(x + bend, (y + bend) * TALL, seed, FACE_SIZE, true);
    }
  }
  return heights;
}

/**
 * Smooth noise at every point of a grid of `columns` + 1 by `rows` + 1, worked out at every other point each way and
 * eased between them: a quarter of the work, for noise whose smallest waves are too faint to be missed.
 */
function sparse(columns: number, rows: number, value: (x: number, y: number) => number) {
  const [across, down] = [(columns >> 1) + 2, (rows >> 1) + 2];
  const coarse = new Float32Array(across * down);
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) coarse[j * across + i] = value(i * 2, j * 2);
  const grid = columns + 1;
  const values = new Float32Array(grid * (rows + 1));
  for (let y = 0; y <= rows; y++) {
    const [at, v] = [(y >> 1) * across, (y & 1) * 0.5];
    for (let x = 0; x <= columns; x++) {
      const [point, u] = [at + (x >> 1), (x & 1) * 0.5];
      const top = coarse[point] + (coarse[point + 1] - coarse[point]) * u;
      const bottom = coarse[point + across] + (coarse[point + across + 1] - coarse[point + across]) * u;
      values[y * grid + x] = top + (bottom - top) * v;
    }
  }
  return values;
}

/** The side the light comes from in a round: the left (-1) or the right (1), by the seed. */
const lightSide = (seed: number) => (hash(1, 2, seed) < 0.5 ? -1 : 1);

/** How high the fine relief of the ice is, in the heights of its face. */
const ICE_RELIEF = 0.005;

/** Values at the points of a grid of the original's pixels, eased to a grid of twice as many points each way. */
function doubled(values: Float32Array, grid: number, width: number, height: number) {
  const larger = new Float32Array((width + 1) * (height + 1));
  for (let y = 0; y <= height; y++) {
    const [row, down] = [(y >> 1) * grid, (y & 1) * grid];
    for (let x = 0; x <= width; x++) {
      const [at, right] = [row + (x >> 1), x & 1];
      larger[y * (width + 1) + x] =
        (values[at] + values[at + right] + values[at + down] + values[at + down + right]) / 4;
    }
  }
  return larger;
}

/**
 * The face of a scanned mountain, `width` by `height` pixels of the original: for each, row by row, its tone from 0
 * (the darkest colour of the palette) to 1 (the lightest), and for snow how much of it is snow, from 0 to 1. With a
 * fine relief `detail` (from 0 to 1 for each pixel) they are pixels of the field instead, two to one of the original,
 * and the light is worked out at each of them. The picture is fixed to the field, as in the original, where dirt that
 * falls takes the colour of the picture where it lands.
 */
export function mountainTones(kind: MountainKind, seed: number, width: number, height: number, detail?: Float32Array) {
  const finer = detail ? 2 : 1;
  const [columns, rows] = detail ? [Math.ceil(width / 2) + 1, Math.ceil(height / 2) + 1] : [width, height];
  // The face, and what changes slowly over it: how much each point is lit apart from its own slope (large shadows over
  // parts of the mountain, as of clouds or of other peaks, and the layers of the rock), and for snow how much its
  // drifts add to the snow
  let heights = faceHeights(seed, columns, rows);
  let factors = sparse(columns, rows, (x, y) => 0.55 + layered(x, y, seed + 4000, 256, false) * 0.75);
  let drifts =
    kind === "snow" ? sparse(columns, rows, (x, y) => (layered(x, y, seed + 3000, 32, false) - 0.5) * 0.5) : null;
  if (kind === "rock") {
    // Layers of rock, slanting and bent, each a little lighter or darker than the next
    const bends = sparse(columns, rows, (x, y) => layered(x, y, seed + 2000, 96, false) * 30);
    for (let y = 0; y <= rows; y++) {
      for (let x = 0; x <= columns; x++) {
        const at = y * (columns + 1) + x;
        const layerAt = (y + x * LAYER_SLANT + bends[at]) / LAYER;
        const edge = layerAt - Math.floor(layerAt);
        factors[at] *= 0.72 + hash(Math.floor(layerAt), 7, seed) * 0.42 - (edge < 0.15 ? 0.12 : 0);
      }
    }
  }
  const grid = width + 1;
  if (detail) {
    heights = doubled(heights, columns + 1, width, height);
    factors = doubled(factors, columns + 1, width, height);
    drifts = drifts && doubled(drifts, columns + 1, width, height);
    for (let y = 0; y <= height; y++)
      for (let x = 0; x <= width; x++)
        heights[y * grid + x] += (detail[Math.min(height - 1, y) * width + Math.min(width - 1, x)] - 0.5) * ICE_RELIEF;
  }
  const across = lightSide(seed) * Math.sqrt(1 - LIGHT_UP * LIGHT_UP - LIGHT_TOWARDS * LIGHT_TOWARDS);
  const tones = new Float32Array(width * height);
  const covers = drifts ? new Float32Array(width * height) : null;
  // The smaller the step from one pixel to the next, the steeper its slope is drawn
  const relief = RELIEF * 8 * finer;
  for (let y = 0; y < height; y++) {
    // Darker further down, where less of the sky lights it
    const below = 1 - (0.25 * y) / height;
    for (let x = 0; x < width; x++) {
      const at = y * grid + x;
      const here = heights[at];
      const dx = (heights[at + 1] - here) * relief;
      const dy = (heights[at + grid] - here) * relief;
      // The face leans towards where it goes down: its normal, and how much of the light falls on it
      const length = Math.sqrt(dx * dx + dy * dy + 1);
      const lit = Math.max(0, (-dx * across + dy * LIGHT_UP + LIGHT_TOWARDS) / length);
      // Darker deep in the gullies, lighter on the crests
      const crest = here - 0.5;
      const tone = (0.1 + lit * 0.85 + crest * 0.5) * factors[at] * below;
      // Snow lies where the face is not steep, and more of it higher up
      if (covers && drifts)
        covers[y * width + x] =
          crest * 1.5 + lit * 0.3 - (1 - 1 / length) * 0.5 + (0.5 - y / height) * 0.4 + drifts[at];
      tones[y * width + x] = 0.5 + (tone - 0.5) * CONTRAST;
    }
  }
  const snow = new Float32Array(covers ? width * height : 0);
  if (covers) {
    // The snow lies on the snowiest part of the picture, as much of it as there is to be (the line found from every
    // 7th pixel), with a soft edge
    const sample = new Float32Array(Math.ceil(covers.length / 7));
    for (let k = 0; k < sample.length; k++) sample[k] = covers[k * 7];
    const line = sample.sort()[Math.floor(sample.length * (1 - SNOW_COVER))];
    for (let at = 0; at < covers.length; at++) snow[at] = Math.min(1, Math.max(0, (covers[at] - line) / 0.05 + 0.5));
  }
  return { tones, snow };
}

/** A colour along a palette, from its colour `low` to its colour `high`, for a tone from 0 to 1. */
function alongPalette(palette: Rgb[], low: number, high: number, tone: number, to: number[]) {
  const at = low + Math.min(1, Math.max(0, tone)) * (high - low);
  const below = Math.min(high - 1, Math.floor(at));
  const part = at - below;
  for (let k = 0; k < 3; k++) to[k] = palette[below][k] + (palette[below + 1][k] - palette[below][k]) * part;
}

/**
 * The picture of the face of a scanned mountain, `width` by `height` pixels of the original, in smooth tones between
 * the 16 colours of its palette. It is drawn larger with soft steps, and its fine relief (mountainRelief) over it.
 */
export function mountainFace(kind: MountainKind, seed: number, width: number, height: number): Pixels {
  return inPalette(kind, width, height, mountainTones(kind, seed, width, height));
}

/** Smooth noise from 0 to 1 for every pixel of a picture, of cells of a size. */
function noiseOver(width: number, height: number, cell: number, seed: number) {
  const [across, down] = [Math.ceil(width / cell) + 1, Math.ceil(height / cell) + 1];
  const wide = across * cell;
  const noise = tileNoise(wide, down * cell, across, down, seed);
  return (x: number, y: number) => noise[y * wide + x];
}

/**
 * The picture of a mountain of ice, `width` by `height` pixels of the field: its face and its fine relief in one, at
 * the pixels of the field, as all the mountains were before issue 302. It was chosen as it was.
 */
export function icePicture(seed: number, width: number, height: number): Pixels {
  // Grains and small knobs, a little of each
  const [fine, middle] = [noiseOver(width, height, 2, seed + 14), noiseOver(width, height, 7, seed + 15)];
  const detail = new Float32Array(width * height);
  for (let y = 0, at = 0; y < height; y++)
    for (let x = 0; x < width; x++, at++) detail[at] = fine(x, y) * 0.4 + middle(x, y) * 0.6;
  const { tones, snow } = mountainTones("ice", seed, width, height, detail);
  for (let y = 0, at = 0; y < height; y++)
    for (let x = 0; x < width; x++, at++) tones[at] += (hashOf(x, y, seed + 13) - 0.5) * 0.04;
  return inPalette("ice", width, height, { tones, snow });
}

/** Tones and snow (mountainTones) in the colours of the palette of a mountain. */
function inPalette(
  kind: MountainKind,
  width: number,
  height: number,
  { tones, snow }: { tones: Float32Array; snow: Float32Array }
): Pixels {
  const palette = MOUNTAIN_PALETTES[kind].map(rgb);
  const top = palette.length - 1;
  const data = new Uint8ClampedArray(width * height * 4);
  const [rock, cover] = [
    [0, 0, 0],
    [0, 0, 0]
  ];
  for (let at = 0; at < tones.length; at++) {
    // Under snow the rock takes the darker colours and the snow the lighter ones, so its shadows are blue-grey
    alongPalette(palette, 0, kind === "snow" ? 10 : top, tones[at], rock);
    const white = kind === "snow" ? snow[at] : 0;
    if (white > 0) alongPalette(palette, 5, top, tones[at], cover);
    for (let k = 0; k < 3; k++) data[at * 4 + k] = rock[k] + (cover[k] - rock[k]) * white;
    data[at * 4 + 3] = 255;
  }
  return { width, height, data };
}

/** How strong the fine relief of a mountain is: our own value. */
const FINE_RELIEF = 0.45;

/**
 * The fine relief of a mountain at the pixels of the screen, as light (white) and shadow (black) to lay over its face:
 * knobs of three sizes and grains of stone, lit from the side the face is, and rougher in some places than in others.
 * A tile for a part of the field of a size, at `scale` pixels of the screen to one of the field, that goes on over its
 * edges.
 */
export function mountainRelief(seed: number, scale: number, fieldWidth: number, fieldHeight: number): Pixels {
  const [width, height] = [Math.max(1, Math.round(fieldWidth * scale)), Math.max(1, Math.round(fieldHeight * scale))];
  const noiseOf = (size: number, salt: number) =>
    tileNoise(
      width,
      height,
      Math.max(1, Math.round(fieldWidth / size)),
      Math.max(1, Math.round(fieldHeight / size)),
      seed + salt
    );
  const large = noiseOf(9, 16);
  // The small ones each of two grids that do not meet, or the squares of a grid would be seen on a large screen
  const small = [noiseOf(4, 14), noiseOf(5.05, 64)];
  const fine = [noiseOf(1.7, 15), noiseOf(2.1, 65)];
  const step = Math.max(1, Math.round(scale));
  const side = lightSide(seed) * step;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const above = ((y - step + height * step) % height) * width;
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      // Lit by how much it is higher than what is above it towards the light
      const from = above + ((x + side + width * step) % width);
      const rough = 0.25 + large[at] * 0.77;
      const lit =
        (large[at] - large[from]) * 0.9 +
        ((small[0][at] - small[0][from] + small[1][at] - small[1][from]) * 0.4 +
          (fine[0][at] - fine[0][from] + fine[1][at] - fine[1][from]) * 0.2) *
          rough;
      const tone = (lit + (hashOf(x, y, seed + 13) - 0.5) * 0.06) * FINE_RELIEF * 255;
      if (tone > 0) data[at * 4] = data[at * 4 + 1] = data[at * 4 + 2] = 255;
      data[at * 4 + 3] = Math.abs(tone);
    }
  }
  return { width, height, data };
}
