/**
 * The pictures of the scanned mountains. The original paints the dirt of such a round with a photograph of a
 * mountain in 16 colours (docs/ORIGINAL.md, "Scanned mountains"). Its photographs are under copyright, so ours are
 * drawn: a face of a mountain lit from one side, made of ridges and gullies, with layers in the rock and snow where
 * the face is not steep, and put into 16 colours by spreading the error of each pixel to its neighbours, which gives
 * the grain of the pictures of the original.
 *
 * Only arithmetic and square roots are used, which every browser computes alike, so that the picture is the same on
 * every screen.
 */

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

/** The side the light of the picture of a mountain comes from, by the seed: -1 from the left, 1 from the right. */
export const mountainLightSide = (seed: number) => (hash(1, 2, seed) < 0.5 ? -1 : 1);

/**
 * The picture of a scanned mountain: for each pixel of the original (two of the field each way), row by row, the
 * index of its colour in the palette of its kind. The picture is fixed to the field, as in the original, where dirt
 * that falls takes the colour of the picture where it lands.
 */
export function mountainShades(kind: MountainKind, seed: number, columns: number, rows: number) {
  // The heights of the face of the mountain, a pixel more each way for the slopes at the edges
  const [width, height] = [columns + 1, rows + 1];
  const heights = new Float32Array(width * height);
  const warpSeed = seed + 1000;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // The faces are bent a little, so that the ridges are not straight
      const bend = (layered(x, y, warpSeed, 64, false) - 0.5) * 40;
      heights[y * width + x] = layered(x + bend, (y + bend) * TALL, seed, FACE_SIZE, true);
    }
  }
  // The light comes from the left or the right, by the seed
  const side = mountainLightSide(seed);
  const light = [side * Math.sqrt(1 - LIGHT_UP * LIGHT_UP - LIGHT_TOWARDS * LIGHT_TOWARDS), -LIGHT_UP, LIGHT_TOWARDS];
  const tones = new Float32Array(columns * rows);
  const covers = new Float32Array(columns * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const here = heights[y * width + x];
      const dx = (heights[y * width + x + 1] - here) * RELIEF * 8;
      const dy = (heights[(y + 1) * width + x] - here) * RELIEF * 8;
      // The face leans towards where it goes down: its normal, and how much of the light falls on it
      const length = Math.sqrt(dx * dx + dy * dy + 1);
      const lit = Math.max(0, (-dx * light[0] - dy * light[1] + light[2]) / length);
      const steep = 1 - 1 / length;
      // Darker deep in the gullies, lighter on the crests
      const crest = here - 0.5;
      // Large shadows over parts of the mountain, as of clouds or of other peaks
      const shade = layered(x, y, seed + 4000, 256, false);
      // and darker further down, where less of the sky lights it
      let tone = (0.1 + lit * 0.85 + crest * 0.5) * (0.55 + shade * 0.75) * (1 - (0.25 * y) / rows);
      if (kind === "rock") {
        // Layers of rock, slanting and bent, each a little lighter or darker than the next
        const at = (y + x * LAYER_SLANT + layered(x, y, seed + 2000, 96, false) * 30) / LAYER;
        const layer = hash(Math.floor(at), 7, seed);
        const edge = at - Math.floor(at);
        tone *= 0.72 + layer * 0.42 - (edge < 0.15 ? 0.12 : 0);
      } else if (kind === "snow") {
        // Snow lies where the face is not steep, and more of it higher up
        covers[y * columns + x] =
          crest * 1.5 +
          lit * 0.3 -
          steep * 0.5 +
          (0.5 - y / rows) * 0.4 +
          (layered(x, y, seed + 3000, 32, false) - 0.5) * 0.5;
      }
      tones[y * columns + x] = 0.5 + (tone - 0.5) * CONTRAST;
    }
  }
  // The snow lies on the snowiest part of the picture, as much of it as there is to be
  const snowy = new Uint8Array(columns * rows);
  if (kind === "snow") {
    const line = covers.slice().sort()[Math.floor(covers.length * (1 - SNOW_COVER))];
    for (let at = 0; at < covers.length; at++) snowy[at] = covers[at] >= line ? 1 : 0;
  }
  return dither(tones, snowy, kind, columns, rows);
}

/**
 * The tones put into the colours of the palette, from the darkest to the lightest, with the error of each pixel
 * spread to its neighbours (Floyd and Steinberg). Under snow the rock takes the darker colours and the snow the
 * lighter ones, so its shadows are blue-grey.
 */
function dither(tones: Float32Array, snowy: Uint8Array, kind: MountainKind, columns: number, rows: number) {
  const count = MOUNTAIN_PALETTES[kind].length;
  const shades = new Uint8Array(columns * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const at = y * columns + x;
      const [low, high] = kind !== "snow" ? [0, count - 1] : snowy[at] ? [5, count - 1] : [0, 10];
      const wanted = low + Math.min(1, Math.max(0, tones[at])) * (high - low);
      const shade = Math.min(high, Math.max(low, Math.round(wanted)));
      shades[at] = shade;
      const error = (wanted - shade) / (high - low);
      if (x + 1 < columns) tones[at + 1] += (error * 7) / 16;
      if (y + 1 < rows) {
        if (x > 0) tones[at + columns - 1] += (error * 3) / 16;
        tones[at + columns] += (error * 5) / 16;
        if (x + 1 < columns) tones[at + columns + 1] += error / 16;
      }
    }
  }
  return shades;
}
