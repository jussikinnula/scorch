/**
 * The cloud of the Stormy sky (issue 243), our own: the original draws its storm cloud as a band of greys from black
 * down to a wavy edge (docs/ORIGINAL.md, "Stormy"). This one is generated from the seed of the round, so that it is
 * the same on every screen: great round billows, each bulging with smaller ones, under a dark top, lit from below,
 * the underside of a cumulonimbus. It is painted once for a round and the size of the screen, with the pictures of
 * the light that a flash inside it gives (storm.ts). It drifts with the wind (issue 272), so it is made to wrap round:
 * its billows, its top and its texture repeat across the width of the field, and its right edge goes on into its left.
 */
import { createRandom } from "../../shared/sim/random";

/** How many rows of the original's 440 the picture of the cloud covers from the top of the field, with its soft edges. */
export const CLOUD_BAND = 96;
/**
 * How much larger than its shape the cloud is drawn: the shape is made in rows of the original, and drawn half as
 * large again, so that the cloud has room for its billows. It reaches about 55 rows down, where the measured cloud
 * of the original reaches 17 to 28.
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

/** Smooth noise like noise, which repeats every `period` in x, a whole number. */
export function wrappedNoise(seed: number, x: number, y: number, period: number) {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - ix, y - iy];
  const [sx, sy] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  const [x0, x1] = [((ix % period) + period) % period, (((ix + 1) % period) + period) % period];
  const a = hash(x0, iy, seed);
  const b = hash(x1, iy, seed);
  const c = hash(x0, iy + 1, seed);
  const d = hash(x1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/**
 * Noise of several octaves like fbm, across a width that it repeats in: features about `size` wide in x (fitted so
 * that a whole number of them fill the width) and as many rows of y as y is given in.
 */
export function wrappedFbm(seed: number, x: number, y: number, width: number, size: number, octaves = 4) {
  const period = Math.max(1, Math.round(width / size));
  const u = (x * period) / width;
  let [sum, amplitude, frequency, total] = [0, 0.5, 1, 0];
  for (let octave = 0; octave < octaves; octave++) {
    sum += amplitude * wrappedNoise(seed + octave * 1013, u * frequency, y * frequency, period * frequency);
    total += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }
  return sum / total;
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

/** How deep the solid top of the cloud is, in rows of its shape, and over how many rows it thins out under that. */
const MASS = 19;
const MASS_WAVE = 4;
const THINS = 6;
/** How strongly the texture moves the edges of the billows, and how dark the thick parts are. */
const FLUFF = 0.28;
const ABSORB = 0.12;

/**
 * Billows in a row across the field, each with smaller ones bulging from its lower half and some of those with
 * smaller ones again: the cauliflower of a growing cloud. The great billows are spaced so that the row goes round:
 * the step from the last of them to the first, past the right edge, is as long as the others.
 */
export function billows(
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
  }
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
  const places = [0];
  for (;;) {
    const next = places[places.length - 1] + step[0] + random() * (step[1] - step[0]);
    if (next >= columns) {
      // Stretched or squeezed a little, so that the next one would be the first again
      const fit = columns / next;
      for (const x of places) {
        const puff = { x: x * fit, y: y[0] + random() * (y[1] - y[0]), r: r[0] + random() * (r[1] - r[0]), squash };
        puffs.push(puff);
        grow(puff, 1);
      }
      return puffs;
    }
    places.push(next);
  }
}

/** The billows of the cloud of a round across a number of columns (rows of its shape), and the depth of its top. */
export function cloudShape(seed: number, columns: number) {
  const random = createRandom(seed ^ 0x570a);
  return {
    mass: (x: number) => MASS + MASS_WAVE * (wrappedFbm(seed ^ 0x3a55, x, 0.5, columns, 50, 3) - 0.5) * 2,
    puffs: billows(random, columns, { step: [22, 34], y: [16, 22], r: [13, 19], children: [1, 3] })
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

/** The cloud, painted: the cloud and the pictures of the light of a flash at each of its places. */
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
 * The pixels of the cloud of a round for a field `fieldColumns` rows of the original wide, CLOUD_BAND rows high, on a
 * grid: its colours and how much it covers (RGBA), and the light of a flash at each of FLASH_PLACES places. How much
 * cloud there is at each point comes from its billows and a texture of noise; how light it is, from how much cloud
 * the light has gone through to reach it from below, so that the undersides of the billows are lit and the folds
 * between them dark. The grid is of half a row of the shape, about as fine as the eye can tell in a soft cloud.
 */
export function cloudPixels(seed: number, fieldColumns: number) {
  // In rows of the shape, which are CLOUD_SIZE rows of the field each
  const columns = fieldColumns / CLOUD_SIZE;
  const shape = cloudShape(seed, columns);
  // A whole number of points of the grid across the field, so that the cloud wraps round
  const across = Math.ceil(columns / Math.max(0.5, columns / 1400));
  const grid = columns / across;
  const down = Math.ceil(CLOUD_BAND / CLOUD_SIZE / grid) + 1;
  const wrap = (gx: number) => ((gx % across) + across) % across;
  // The billows that reach each column of the grid, also from over the edge
  const reach: Puff[][] = Array.from({ length: across }, () => []);
  for (const puff of shape.puffs) {
    for (const shift of [-columns, 0, columns]) {
      const from = Math.max(0, Math.floor((puff.x + shift - puff.r * 1.5) / grid));
      const to = Math.min(across - 1, Math.ceil((puff.x + shift + puff.r * 1.5) / grid));
      for (let gx = from; gx <= to; gx++) reach[gx].push({ ...puff, x: puff.x + shift });
    }
  }
  const texture = (of: number, x: number, size: number, y: number, octaves: number) =>
    wrappedFbm(of, x, y, columns, size, octaves);
  const masses = Array.from({ length: across }, (_, gx) => shape.mass(gx * grid));
  const [warp, fluff, grain] = [seed ^ 0x3a3a, seed ^ 0x7e57, seed ^ 0x6a1e];

  // How much cloud there is at each point of the grid, and its fine grain
  const density = new Float32Array(across * down);
  const insides = new Float32Array(across * down);
  const grains = new Float32Array(across * down);
  for (let gy = 0; gy < down; gy++) {
    const y = gy * grid;
    for (let gx = 0; gx < across; gx++) {
      const x = gx * grid;
      const wx = x + 7 * (texture(warp, x, 18, y / 9, 2) - 0.5);
      const wy = y + 4 * (texture(warp + 77, x, 18, y / 9, 2) - 0.5);
      let inside = (masses[gx] - wy) / THINS;
      for (const puff of reach[gx]) {
        const away = Math.hypot((wx - puff.x) / puff.r, (wy - puff.y) / (puff.r * puff.squash));
        inside = blend(inside, 1 - away);
      }
      const fine = texture(fluff, wx, 6, wy / 4, 4);
      // The shape without its fine texture tells which way the billow faces (with it, it would look like rock), and
      // the deep inside of the cloud faces nowhere
      insides[gy * across + gx] = Math.min(0.45, inside);
      inside += (fine - 0.5) * FLUFF;
      density[gy * across + gx] = smooth(-0.03, 0.2, inside);
      grains[gy * across + gx] = texture(grain, x, 3, y / 2, 2);
    }
  }

  const random = createRandom(seed ^ 0xf1a5);
  const places = Array.from({ length: FLASH_PLACES }, (_, k) => ({
    x: ((k + 0.2 + random() * 0.6) / FLASH_PLACES) * columns,
    y: 10 + random() * 12,
    wide: 26 + random() * 26,
    high: 14 + random() * 8
  }));
  const pixels = (): Uint8ClampedArray<ArrayBuffer> => new Uint8ClampedArray(across * down * 4);
  const image = { data: pixels() };
  const lights = places.map(() => ({ data: pixels() }));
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
        if (sy >= down) break;
        const row = sy * across;
        const [here, next] = [density[row + wrap(ix)], density[row + wrap(ix + 1)]];
        through += here + (next - here) * (sx - ix);
      }
      const lit = Math.exp(-ABSORB * through * LIGHT_STEP);
      // Which way the surface of the billow faces, from how fast the cloud thickens: the sides that face the light
      // below are lighter, so that each billow is round
      const [left, right] = [insides[gy * across + wrap(gx - 1)], insides[gy * across + wrap(gx + 1)]];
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
        // How far from the place, the shorter way round
        const away = Math.abs(x - place.x);
        const aside = Math.min(away, columns - away);
        const glow = glows * Math.exp(-((aside / place.wide) ** 2) - ((y - place.y) / place.high) ** 2) * 255;
        if (glow < 1) return;
        const light = lights[k].data;
        light[pixel] = glow * 0.86;
        light[pixel + 1] = glow * 0.84;
        light[pixel + 2] = glow;
        light[pixel + 3] = 255;
      });
    }
  }
  return { across, down, grid, image: image.data, lights: lights.map((light) => light.data) };
}

/**
 * Paints the cloud of a round for a field width pixels wide on the screen, with unit pixels of the screen to a row of
 * the original. On a 4K screen it takes tens of milliseconds, once for a round.
 */
export function paintCloud(seed: number, width: number, unit: number): CloudPicture {
  const { across, down, grid, image, lights } = cloudPixels(seed, width / unit);
  const height = Math.ceil(CLOUD_BAND * unit);
  const picture = (data: Uint8ClampedArray<ArrayBuffer>) =>
    scaledUp(new ImageData(data, across, down), width, height, grid * unit * CLOUD_SIZE);
  return { cloud: picture(image), flashes: lights.map(picture) };
}

/**
 * A canvas of a size with a picture of the grid drawn on it, smoothly scaled up by a factor. The picture wraps round,
 * so it gets a column of the other edge at each side before it is scaled, and no seam shows where it meets itself.
 */
function scaledUp(image: ImageData, width: number, height: number, factor: number) {
  const small = document.createElement("canvas");
  small.width = image.width + 2;
  small.height = image.height;
  const paint = small.getContext("2d");
  paint?.putImageData(image, 1, 0);
  paint?.putImageData(image, 1 - image.width, 0);
  paint?.putImageData(image, 1 + image.width, 0);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, height);
  const context = canvas.getContext("2d");
  if (context) {
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(small, -factor, 0, small.width * factor, image.height * factor);
  }
  return canvas;
}
