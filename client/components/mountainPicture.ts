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

/**
 * The picture of a scanned mountain: for each pixel of the original (two of the field each way), row by row, the
 * index of its colour in the palette of its kind. The picture is fixed to the field, as in the original, where dirt
 * that falls takes the colour of the picture where it lands.
 */
/** The heights of the face of a mountain, a pixel more each way than the picture for the slopes at its edges. */
function faceHeights(seed: number, columns: number, rows: number) {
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
  return heights;
}

export function mountainShades(kind: MountainKind, seed: number, columns: number, rows: number) {
  const width = columns + 1;
  const heights = faceHeights(seed, columns, rows);
  // The light comes from the left or the right, by the seed
  const side = hash(1, 2, seed) < 0.5 ? -1 : 1;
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

/** The mean of the values around each point of a grid, as far as `reach` each way (a box blur, both ways). */
function blur(values: Float32Array, width: number, height: number, reach: number) {
  const across = new Float32Array(values.length);
  const out = new Float32Array(values.length);
  const span = 2 * reach + 1;
  for (let y = 0; y < height; y++) {
    let sum = 0;
    for (let x = -reach; x <= reach; x++) sum += values[y * width + Math.min(width - 1, Math.max(0, x))];
    for (let x = 0; x < width; x++) {
      across[y * width + x] = sum / span;
      sum += values[y * width + Math.min(width - 1, x + reach + 1)] - values[y * width + Math.max(0, x - reach)];
    }
  }
  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let y = -reach; y <= reach; y++) sum += across[Math.min(height - 1, Math.max(0, y)) * width + x];
    for (let y = 0; y < height; y++) {
      out[y * width + x] = sum / span;
      sum += across[Math.min(height - 1, y + reach + 1) * width + x] - across[Math.max(0, y - reach) * width + x];
    }
  }
  return out;
}

/**
 * How much of each point of the face is in the shadow of the face itself, from 0 to 1: each row is swept from the side
 * of the light, keeping the height of the highest point so far as it sinks towards the point at the slant of the light.
 */
function castShadows(heights: Float32Array, width: number, height: number, side: number) {
  const shadow = new Float32Array(width * height);
  // How much the light sinks over a pixel, in heights of the face: its slant, over how steep the relief is drawn
  const sink = LIGHT_TOWARDS / Math.sqrt(1 - LIGHT_UP * LIGHT_UP - LIGHT_TOWARDS * LIGHT_TOWARDS) / (RELIEF * 8);
  for (let y = 0; y < height; y++) {
    let top = -Infinity;
    for (let k = 0; k < width; k++) {
      const x = side < 0 ? k : width - 1 - k;
      const here = heights[y * width + x];
      top = Math.max(top - sink, here);
      shadow[y * width + x] = Math.min(1, (top - here) / 0.02);
    }
  }
  return shadow;
}

/**
 * Trial of issue 275: the picture of a scanned mountain in tones from 0 to 1 instead of the 16 colours, at the pixels
 * of the field, with how much of each is snow. The face is the face of now, eased between the original's pixels and
 * given the fine relief `detail` (from 0 to 1 for each pixel of the field); its light is worked out at every pixel of
 * the field, so its folds stay sharp. Look 1 is the light of now; look 2 adds deeper gullies, cracks in the rock, snow
 * on the ledges and glints on the ice; look 3 adds the shadows that the ridges cast.
 */
export function mountainTones(
  kind: MountainKind,
  seed: number,
  width: number,
  height: number,
  look: number,
  detail: Float32Array
) {
  const [columns, rows] = [Math.ceil(width / 2) + 1, Math.ceil(height / 2) + 1];
  // The face, and what changes slowly over it, at the original's pixels: how much each point is lit apart from its
  // own slope (its large shadows, its layer of rock, its gully, the shadow cast on it, its cracks), and for snow how
  // much the drifts add to its snow
  const heights = faceHeights(seed, columns, rows);
  const grid = columns + 1;
  const weathered = look >= 2;
  const side = hash(1, 2, seed) < 0.5 ? -1 : 1;
  const around = weathered ? blur(heights, grid, rows + 1, 8) : null;
  const shadows = look >= 3 ? castShadows(heights, grid, rows + 1, side) : null;
  const factors = new Float32Array(grid * (rows + 1));
  const drifts = new Float32Array(grid * (rows + 1));
  for (let y = 0; y <= rows; y++) {
    for (let x = 0; x <= columns; x++) {
      const at = y * grid + x;
      let factor = 0.55 + layered(x, y, seed + 4000, 256, false) * 0.75;
      if (kind === "rock") {
        const layerAt = (y + x * LAYER_SLANT + layered(x, y, seed + 2000, 96, false) * 30) / LAYER;
        const edge = layerAt - Math.floor(layerAt);
        factor *= 0.72 + hash(Math.floor(layerAt), 7, seed) * 0.42 - (edge < 0.15 ? 0.12 : 0);
      } else if (kind === "snow") drifts[at] = (layered(x, y, seed + 3000, 32, false) - 0.5) * 0.5;
      if (shadows) factor *= 1 - 0.55 * shadows[at];
      if (around) {
        // Darker deep in the gullies, where less of the sky reaches
        factor *= 1 - Math.min(0.45, Math.max(0, (around[at] - heights[at]) * 3.5));
        // Thin cracks, more of them where the face is steep (two noises together, so that the cracks do not run
        // through the points of the grid of either)
        const crack =
          1 - Math.abs(noise(x / 20, y / 6, seed + 5000) + noise(x / 15.5 + 0.5, y / 8.5 + 0.5, seed + 5001) - 1);
        const dx = (heights[at + (x < columns ? 1 : 0)] - heights[at]) * RELIEF * 8;
        const steep = 1 - 1 / Math.sqrt(dx * dx + 1);
        factor *= 1 - 0.4 * Math.max(0, (crack - 0.92) / 0.08) ** 2 * (0.4 + steep);
      }
      factors[at] = factor;
    }
  }
  const light = [side * Math.sqrt(1 - LIGHT_UP * LIGHT_UP - LIGHT_TOWARDS * LIGHT_TOWARDS), -LIGHT_UP, LIGHT_TOWARDS];
  const half = [light[0], light[1], light[2] + 1];
  const halfLength = Math.hypot(half[0], half[1], half[2]);
  // The face at the pixels of the field: eased between the original's pixels, with its fine relief, and one more
  // each way for the slopes. A pixel of the field is half one of the original's, so it is at a point or half-way.
  const stride = width + 1;
  const face = new Float32Array(stride * (height + 1));
  const fineness = weathered ? 0.008 : 0.005;
  for (let y = 0; y <= height; y++) {
    const [row, down] = [(y >> 1) * grid, (y & 1) * grid];
    const fineRow = Math.min(height - 1, y) * width;
    for (let x = 0; x <= width; x++) {
      const at = row + (x >> 1);
      const right = x & 1;
      const top = right ? (heights[at] + heights[at + 1]) * 0.5 : heights[at];
      const bottom = down ? (right ? (heights[at + grid] + heights[at + grid + 1]) * 0.5 : heights[at + grid]) : top;
      face[y * stride + x] = (top + bottom) * 0.5 + (detail[fineRow + Math.min(width - 1, x)] - 0.5) * fineness;
    }
  }
  const tones = new Float32Array(width * height);
  const covers = kind === "snow" ? new Float32Array(width * height) : null;
  // A step of a pixel of the field is half one of the original's, so its slope is drawn twice as steep
  const relief = RELIEF * 16;
  const contrast = CONTRAST * (look >= 3 ? 1.1 : 1);
  for (let y = 0; y < height; y++) {
    const [row, down] = [(y >> 1) * grid, (y & 1) * grid];
    const below = 1 - (0.25 * y) / height;
    for (let x = 0; x < width; x++) {
      const at = y * stride + x;
      const here = face[at];
      const dx = (face[at + 1] - here) * relief;
      const dy = (face[at + stride] - here) * relief;
      const length = Math.sqrt(dx * dx + dy * dy + 1);
      const lit = Math.max(0, (-dx * light[0] - dy * light[1] + light[2]) / length);
      const crest = here - 0.5;
      // The slow factors, eased the same way as the face
      const point = row + (x >> 1);
      const right = x & 1;
      const top = right ? (factors[point] + factors[point + 1]) * 0.5 : factors[point];
      const bottom = down
        ? right
          ? (factors[point + grid] + factors[point + grid + 1]) * 0.5
          : factors[point + grid]
        : top;
      let tone = (0.1 + lit * 0.85 + crest * 0.5) * (top + bottom) * 0.5 * below;
      if (covers) {
        covers[y * width + x] =
          crest * 1.5 +
          lit * 0.3 -
          (1 - 1 / length) * 0.5 +
          (0.5 - y / height) * 0.4 +
          drifts[point] +
          // On the ledges, the faces turned up, more snow lies
          (weathered ? Math.max(0, dy / length) * 0.35 : 0);
      } else if (kind === "ice" && weathered) {
        const facing = Math.max(0, (-dx * half[0] - dy * half[1] + half[2]) / (length * halfLength));
        tone += facing ** 40 * 0.6;
      }
      tones[y * width + x] = 0.5 + (tone - 0.5) * contrast;
    }
  }
  const snow = new Float32Array(covers ? width * height : 0);
  if (covers) {
    // As much snow as now, on the snowiest part, with an edge a pixel or two soft
    const sample = new Float32Array(Math.ceil(covers.length / 7));
    for (let k = 0; k < sample.length; k++) sample[k] = covers[k * 7];
    const line = sample.sort()[Math.floor(sample.length * (1 - SNOW_COVER))];
    for (let at = 0; at < covers.length; at++) snow[at] = Math.min(1, Math.max(0, (covers[at] - line) / 0.05 + 0.5));
  }
  return { tones, snow };
}
