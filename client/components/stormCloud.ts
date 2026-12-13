/**
 * The generative clouds of the Stormy sky (issue 243), our own: the original draws its storm cloud as a band of
 * greys from black down to a wavy edge (docs/ORIGINAL.md, "Stormy"), which Scenery.ts draws as "now". These draw a
 * cloud of soft, lit billows instead, from the seed of the round, so that it is the same on every screen. A cloud is
 * painted once for a round and the size of the screen, with the pictures of the light that a flash inside it gives.
 */
import { createRandom } from "../../shared/sim/random";

/** The looks of the cloud to choose from: "now" is the present cloud, measured from the original. */
export type CloudLook = "now" | "billows" | "shelf" | "mammatus" | "veil";

/** How many rows of the original's 440 the picture of a cloud covers from the top of the field, with its soft edges. */
export const CLOUD_BAND = 96;
/**
 * How much larger than its shape a generative cloud is drawn: the shapes are made in rows of the original, and drawn
 * half as large again, so that the cloud has room for its billows. It reaches about 55 rows down, where the measured
 * cloud of the original reaches 17 to 28.
 */
export const CLOUD_SIZE = 1.5;
/** How many places a flash inside the cloud can light, each a picture of its own. */
export const FLASH_PLACES = 4;

/** A number from 0 up to 1 for whole numbers, always the same for the same ones. */
export function hash(a: number, b: number, c = 0) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Smooth noise of two dimensions from 0 to 1: values at whole numbers, eased between. */
export function noise(seed: number, x: number, y: number) {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - ix, y - iy];
  const [sx, sy] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  const a = hash(ix, iy, seed);
  const b = hash(ix + 1, iy, seed);
  const c = hash(ix, iy + 1, seed);
  const d = hash(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Noise of several octaves, each finer and fainter than the one before: the texture of a cloud. */
export function fbm(seed: number, x: number, y: number, octaves = 4) {
  let [sum, amplitude, frequency, total] = [0, 0.5, 1, 0];
  for (let octave = 0; octave < octaves; octave++) {
    sum += amplitude * noise(seed + octave * 1013, x * frequency, y * frequency);
    total += amplitude;
    amplitude *= 0.5;
    frequency *= 2.03;
  }
  return sum / total;
}

/** The larger of two, rounded where they meet, so that billows grow into each other without a crease. */
const blend = (a: number, b: number, k = 0.22) => {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.max(a, b) + (h * h * k) / 4;
};

const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** A billow of a cloud: a round lump, its middle and radius in rows of the original, squashed down by squash. */
interface Puff {
  x: number;
  y: number;
  r: number;
  squash: number;
}

/** The shape of a look. */
interface Shape {
  /** How deep the solid top of the cloud is at a column, in rows, and over how many rows it thins out there. */
  mass: (x: number) => number;
  thins: number;
  puffs: Puff[];
  /** Anything else that is cloud: how far inside it a point is, above 0 inside. */
  more?: (x: number, y: number) => number;
  /** How strongly the texture moves the edges, how much it streaks sideways, and how dark the thick parts are. */
  fluff: number;
  streak: number;
  absorb: number;
  /** How softly the billows grow into each other. */
  soft?: number;
}

/**
 * Billows in a row across the field, each with smaller ones bulging from its lower half and some of those with
 * smaller ones again: the cauliflower of a growing cloud.
 */
function billows(
  random: () => number,
  columns: number,
  {
    step,
    y,
    r,
    squash = 0.85,
    children = [2, 5]
  }: {
    step: [number, number];
    y: [number, number];
    r: [number, number];
    squash?: number;
    children?: [number, number];
  },
  keep: (x: number) => boolean = () => true
) {
  const puffs: Puff[] = [];
  const grow = (parent: Puff, depth: number) => {
    const count = children[0] + Math.floor(random() * (children[1] - children[0] + 1));
    for (let child = 0; child < count; child++) {
      // Out to the sides and a little down: billows bulge sideways more than they hang
      const side = random() < 0.5 ? 0 : 1;
      const angle = Math.PI * (side + (side ? -1 : 1) * (0.02 + random() * 0.38));
      const size = parent.r * (0.4 + random() * 0.25);
      const reach = parent.r * (0.6 + random() * 0.25);
      const puff = {
        x: parent.x + Math.cos(angle) * reach,
        y: parent.y + Math.sin(angle) * reach * parent.squash,
        r: size,
        squash: parent.squash
      };
      puffs.push(puff);
      if (depth > 0 && random() < 0.6) grow(puff, depth - 1);
    }
  };
  for (let x = -step[1] * random(); x < columns + step[1]; x += step[0] + random() * (step[1] - step[0])) {
    const puff = { x, y: y[0] + random() * (y[1] - y[0]), r: r[0] + random() * (r[1] - r[0]), squash };
    if (!keep(x)) continue;
    puffs.push(puff);
    grow(puff, 1);
  }
  return puffs;
}

function shapeOf(look: Exclude<CloudLook, "now">, seed: number, columns: number): Shape {
  const random = createRandom(seed ^ 0x570a);
  const wave =
    (base: number, deep: number, wide: number, salt = 0x3a55) =>
    (x: number) =>
      base + deep * (fbm(seed ^ salt, x / wide, 0.5, 3) - 0.5) * 2;
  if (look === "billows") {
    // Great round billows, each bulging with smaller ones, under a dark top: the underside of a cumulonimbus
    return {
      mass: wave(19, 4, 50),
      thins: 6,
      fluff: 0.28,
      streak: 0,
      absorb: 0.12,
      puffs: billows(random, columns, { step: [22, 34], y: [16, 22], r: [13, 19], children: [1, 3] })
    };
  }
  if (look === "shelf") {
    // A dark, streaky layer, and under it a long roll with a lit underside, the shelf before a storm
    const roll = wave(31, 7, 80, 0x5e1f);
    const thick = wave(6, 3.5, 30, 0x7c1c);
    return {
      mass: wave(17, 3, 60),
      thins: 7,
      fluff: 0.24,
      streak: 1,
      absorb: 0.11,
      puffs: billows(random, columns, { step: [26, 40], y: [12, 16], r: [9, 13], squash: 0.6, children: [1, 3] }),
      more: (x, y) => 1 - Math.abs(y - roll(x)) / thick(x)
    };
  }
  if (look === "mammatus") {
    // A heavy, flat base with patches of round pouches hanging under it
    const patches = (x: number) => fbm(seed ^ 0x77aa, x / 34, 1.5, 2) > 0.36;
    const pouches: Puff[] = [];
    for (const [offset, y] of [
      [0, 25],
      [0.5, 29]
    ] as const) {
      for (let x = -10 + offset * 13; x < columns + 10; x += 11 + random() * 4) {
        if (!patches(x) || random() < 0.15) continue;
        pouches.push({ x: x + random() * 3, y: y + random() * 2, r: 6 + random() * 3, squash: 0.85 });
      }
    }
    return { mass: wave(24, 3, 60), thins: 4, fluff: 0.14, streak: 0.3, absorb: 0.06, puffs: pouches, soft: 0.45 };
  }
  // A veil: a streaky layer with a ragged, torn underside
  const deep = wave(26, 8, 45);
  return {
    mass: (x: number) => deep(x) + 6 * (fbm(seed ^ 0x1f1f, x / 8, 0.5, 3) - 0.5),
    thins: 7,
    fluff: 0.4,
    streak: 1,
    absorb: 0.1,
    puffs: []
  };
}

/** The colour of a lightness of the cloud from 0 to 1: from near black through a cool grey to a pale one. */
function cloudColor(tone: number): [number, number, number] {
  const t = Math.min(1, Math.max(0, tone));
  if (t < 0.45) {
    const k = t / 0.45;
    return [3 + 50 * k, 3 + 50 * k, 9 + 60 * k];
  }
  const k = (t - 0.45) / 0.55;
  return [53 + 92 * k, 53 + 95 * k, 69 + 106 * k];
}

/** A generative cloud, painted: the cloud and the pictures of the light of a flash at each of its places. */
export interface CloudPicture {
  cloud: HTMLCanvasElement;
  flashes: HTMLCanvasElement[];
}

/** How the light comes into the cloud, for each step towards it: from below, and a little from the left. */
const LIGHT_STEPS = 16;
const LIGHT_STEP = 0.8;
const LIGHT_SLANT = -0.35;
const [LIGHT_X, LIGHT_Y] = [LIGHT_SLANT / Math.hypot(LIGHT_SLANT, 1), 1 / Math.hypot(LIGHT_SLANT, 1)];

/**
 * Paints a generative cloud for a field width pixels wide on the screen, with unit pixels of the screen to a row of
 * the original, CLOUD_BAND rows high. How much cloud there is at each point comes from its billows and a texture of
 * noise; how light it is, from how much cloud the light has gone through to reach it from below, so that the
 * undersides of the billows are lit and the folds between them dark. It is worked out on a grid of half a row, about
 * as fine as the eye can tell in a soft cloud, and scaled up smoothly: on a 4K screen it takes tens of milliseconds,
 * once for a round.
 */
export function paintCloud(look: Exclude<CloudLook, "now">, seed: number, width: number, unit: number): CloudPicture {
  // In rows of the shape, which are CLOUD_SIZE rows of the field each
  const columns = width / unit / CLOUD_SIZE;
  const shape = shapeOf(look, seed, columns);
  const grid = Math.max(0.5, columns / 1400);
  const across = Math.ceil(columns / grid) + 1;
  const down = Math.ceil(CLOUD_BAND / CLOUD_SIZE / grid) + 1;
  // The billows that reach each column of the grid
  const reach: Puff[][] = Array.from({ length: across }, () => []);
  for (const puff of shape.puffs) {
    const from = Math.max(0, Math.floor((puff.x - puff.r * 1.5) / grid));
    const to = Math.min(across - 1, Math.ceil((puff.x + puff.r * 1.5) / grid));
    for (let gx = from; gx <= to; gx++) reach[gx].push(puff);
  }
  const masses = Array.from({ length: across }, (_, gx) => shape.mass(gx * grid));
  const [warp, texture, grain] = [seed ^ 0x3a3a, seed ^ 0x7e57, seed ^ 0x6a1e];

  // How much cloud there is at each point of the grid, and its fine grain
  const density = new Float32Array(across * down);
  const insides = new Float32Array(across * down);
  const grains = new Float32Array(across * down);
  for (let gy = 0; gy < down; gy++) {
    const y = gy * grid;
    for (let gx = 0; gx < across; gx++) {
      const x = gx * grid;
      const wx = x + 7 * (fbm(warp, x / 18, y / 9, 2) - 0.5);
      const wy = y + 4 * (fbm(warp + 77, x / 18, y / 9, 2) - 0.5);
      let inside = (masses[gx] - wy) / shape.thins;
      for (const puff of reach[gx]) {
        const away = Math.hypot((wx - puff.x) / puff.r, (wy - puff.y) / (puff.r * puff.squash));
        inside = blend(inside, 1 - away, shape.soft);
      }
      if (shape.more) inside = blend(inside, shape.more(wx, wy));
      const fine = fbm(texture, wx / (6 + 22 * shape.streak), wy / 4, 4);
      // The shape without its fine texture tells which way the billow faces: with it, it would look like rock
      // the deep inside of the cloud faces nowhere
      insides[gy * across + gx] = Math.min(0.45, inside);
      inside += (fine - 0.5) * shape.fluff;
      density[gy * across + gx] = smooth(-0.03, 0.2, inside);
      grains[gy * across + gx] = fbm(grain, x / 3, y / 2, 2);
    }
  }

  const random = createRandom(seed ^ 0xf1a5);
  const places = Array.from({ length: FLASH_PLACES }, (_, k) => ({
    x: ((k + 0.2 + random() * 0.6) / FLASH_PLACES) * columns,
    y: 10 + random() * 12,
    wide: 26 + random() * 26,
    high: 14 + random() * 8
  }));
  const image = new ImageData(across, down);
  const lights = places.map(() => new ImageData(across, down));
  const step = LIGHT_STEP / grid;
  for (let gy = 0; gy < down; gy++) {
    const y = gy * grid;
    for (let gx = 0; gx < across; gx++) {
      const at = gy * across + gx;
      const alpha = density[at];
      if (alpha <= 0.004) continue;
      // How much cloud is between the point and the light below it
      let through = 0;
      for (let k = 1; k <= LIGHT_STEPS; k++) {
        const sx = gx + LIGHT_SLANT * k * step;
        const sy = Math.round(gy + k * step);
        const ix = Math.floor(sx);
        if (sy >= down || ix < 0 || ix + 1 >= across) break;
        const row = sy * across;
        through += density[row + ix] + (density[row + ix + 1] - density[row + ix]) * (sx - ix);
      }
      const lit = Math.exp(-shape.absorb * through * LIGHT_STEP);
      // Which way the surface of the billow faces, from how fast the cloud thickens: the sides that face the light
      // below are lighter, so that each billow is round
      const [left, right] = [insides[at - (gx > 0 ? 1 : 0)], insides[at + (gx < across - 1 ? 1 : 0)]];
      const [up, below] = [insides[at - (gy > 0 ? across : 0)], insides[at + (gy < down - 1 ? across : 0)]];
      const [nx, ny] = [left - right, up - below];
      const length = Math.hypot(nx, ny);
      const facing = length > 1e-6 ? Math.max(0, (nx * LIGHT_X + ny * LIGHT_Y) / length) : 0.5;
      const bottom = masses[gx] + 14;
      const x = gx * grid;
      // Black at the very top, as the original's cloud is, and a fine mottle all over
      const shade =
        (0.12 + 0.88 * lit ** 0.7 * (0.6 + 0.4 * facing)) *
        (0.15 + 0.85 * smooth(0, bottom, y)) *
        (0.85 + 0.3 * grains[at]);
      const [red, green, blue] = cloudColor(shade);
      const pixel = at * 4;
      image.data[pixel] = red;
      image.data[pixel + 1] = green;
      image.data[pixel + 2] = blue;
      image.data[pixel + 3] = alpha * 255;
      // The light of a flash shows most where the cloud is thin, near its lit undersides
      const glows = alpha * (0.35 + 0.65 * lit) * (0.7 + 0.6 * grains[at]);
      places.forEach((place, k) => {
        const glow = glows * Math.exp(-(((x - place.x) / place.wide) ** 2) - ((y - place.y) / place.high) ** 2) * 255;
        if (glow < 1) return;
        const light = lights[k].data;
        light[pixel] = glow * 0.86;
        light[pixel + 1] = glow * 0.84;
        light[pixel + 2] = glow;
        light[pixel + 3] = 255;
      });
    }
  }
  const height = Math.ceil(CLOUD_BAND * unit);
  return {
    cloud: scaledUp(image, width, height, grid * unit * CLOUD_SIZE),
    flashes: lights.map((light) => scaledUp(light, width, height, grid * unit * CLOUD_SIZE))
  };
}

/** A canvas of a size with a picture of the grid drawn on it, smoothly scaled up by a factor. */
function scaledUp(image: ImageData, width: number, height: number, factor: number) {
  const small = document.createElement("canvas");
  small.width = image.width;
  small.height = image.height;
  small.getContext("2d")?.putImageData(image, 0, 0);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, height);
  const context = canvas.getContext("2d");
  if (context) {
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(small, 0, 0, image.width * factor, image.height * factor);
  }
  return canvas;
}
