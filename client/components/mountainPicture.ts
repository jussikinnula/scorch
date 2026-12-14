/**
 * The pictures of the scanned mountains. The original paints the dirt of such a round with a photograph of a
 * mountain in 16 colours (docs/ORIGINAL.md, "Scanned mountains"). Its photographs are under copyright, so ours are
 * drawn: a face of a mountain lit from one side, made of ridges and gullies, with layers in the rock and snow where
 * the face is not steep. The face is made at the original's pixels and lit at every pixel of the field, in smooth
 * tones along the 16 colours of its palette, so that it looks more like a photograph than a picture of 16 colours
 * (issue 275, chosen on a trial page as "Smooth").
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

/** How high the fine relief of the face is, in its heights. */
const FINE_RELIEF = 0.005;

/**
 * The picture of a scanned mountain for a field of a size: for each pixel of the field, row by row, its tone from
 * 0 (the darkest colour of the palette) to 1 (the lightest), and for snow how much of it is snow, from 0 to 1. The
 * face is made at the original's pixels (two of the field each way), eased between them and given the fine relief
 * `detail` (from 0 to 1 for each pixel of the field); its light is worked out at every pixel of the field, so its
 * folds stay sharp. The picture is fixed to the field, as in the original, where dirt that falls takes the colour of
 * the picture where it lands.
 */
export function mountainTones(kind: MountainKind, seed: number, width: number, height: number, detail: Float32Array) {
  const [columns, rows] = [Math.ceil(width / 2) + 1, Math.ceil(height / 2) + 1];
  // The face, and what changes slowly over it, at the original's pixels: how much each point is lit apart from its
  // own slope (large shadows over parts of the mountain, as of clouds or of other peaks, and the layers of the rock),
  // and for snow how much its drifts add to the snow
  const heights = faceHeights(seed, columns, rows);
  const grid = columns + 1;
  const factors = sparse(columns, rows, (x, y) => 0.55 + layered(x, y, seed + 4000, 256, false) * 0.75);
  const drifts =
    kind === "snow"
      ? sparse(columns, rows, (x, y) => (layered(x, y, seed + 3000, 32, false) - 0.5) * 0.5)
      : new Float32Array(grid * (rows + 1));
  if (kind === "rock") {
    // Layers of rock, slanting and bent, each a little lighter or darker than the next
    const bends = sparse(columns, rows, (x, y) => layered(x, y, seed + 2000, 96, false) * 30);
    for (let y = 0; y <= rows; y++) {
      for (let x = 0; x <= columns; x++) {
        const at = y * grid + x;
        const layerAt = (y + x * LAYER_SLANT + bends[at]) / LAYER;
        const edge = layerAt - Math.floor(layerAt);
        factors[at] *= 0.72 + hash(Math.floor(layerAt), 7, seed) * 0.42 - (edge < 0.15 ? 0.12 : 0);
      }
    }
  }
  // The light comes from the left or the right, by the seed
  const side = hash(1, 2, seed) < 0.5 ? -1 : 1;
  const light = [side * Math.sqrt(1 - LIGHT_UP * LIGHT_UP - LIGHT_TOWARDS * LIGHT_TOWARDS), -LIGHT_UP, LIGHT_TOWARDS];
  // The face at the pixels of the field: eased between the original's pixels, with its fine relief, and one more
  // each way for the slopes. A pixel of the field is half one of the original's, so it is at a point or half-way.
  const stride = width + 1;
  const face = new Float32Array(stride * (height + 1));
  for (let y = 0; y <= height; y++) {
    const [row, down] = [(y >> 1) * grid, (y & 1) * grid];
    const fineRow = Math.min(height - 1, y) * width;
    for (let x = 0; x <= width; x++) {
      const at = row + (x >> 1);
      const right = x & 1;
      const top = right ? (heights[at] + heights[at + 1]) * 0.5 : heights[at];
      const bottom = down ? (right ? (heights[at + grid] + heights[at + grid + 1]) * 0.5 : heights[at + grid]) : top;
      face[y * stride + x] = (top + bottom) * 0.5 + (detail[fineRow + Math.min(width - 1, x)] - 0.5) * FINE_RELIEF;
    }
  }
  const tones = new Float32Array(width * height);
  const covers = kind === "snow" ? new Float32Array(width * height) : null;
  // A step of a pixel of the field is half one of the original's, so its slope is drawn twice as steep
  const relief = RELIEF * 16;
  for (let y = 0; y < height; y++) {
    const [row, down] = [(y >> 1) * grid, (y & 1) * grid];
    // Darker further down, where less of the sky lights it
    const below = 1 - (0.25 * y) / height;
    for (let x = 0; x < width; x++) {
      const at = y * stride + x;
      const here = face[at];
      const dx = (face[at + 1] - here) * relief;
      const dy = (face[at + stride] - here) * relief;
      // The face leans towards where it goes down: its normal, and how much of the light falls on it
      const length = Math.sqrt(dx * dx + dy * dy + 1);
      const lit = Math.max(0, (-dx * light[0] - dy * light[1] + light[2]) / length);
      // Darker deep in the gullies, lighter on the crests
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
      const tone = (0.1 + lit * 0.85 + crest * 0.5) * (top + bottom) * 0.5 * below;
      // Snow lies where the face is not steep, and more of it higher up
      if (covers)
        covers[y * width + x] =
          crest * 1.5 + lit * 0.3 - (1 - 1 / length) * 0.5 + (0.5 - y / height) * 0.4 + drifts[point];
      tones[y * width + x] = 0.5 + (tone - 0.5) * CONTRAST;
    }
  }
  const snow = new Float32Array(covers ? width * height : 0);
  if (covers) {
    // The snow lies on the snowiest part of the picture, as much of it as there is to be (the line found from every
    // 29th pixel), with an edge a pixel or two soft
    const sample = new Float32Array(Math.ceil(covers.length / 29));
    for (let k = 0; k < sample.length; k++) sample[k] = covers[k * 29];
    const line = sample.sort()[Math.floor(sample.length * (1 - SNOW_COVER))];
    for (let at = 0; at < covers.length; at++) snow[at] = Math.min(1, Math.max(0, (covers[at] - line) / 0.05 + 0.5));
  }
  return { tones, snow };
}
