/**
 * Trial of issue 302: grounds that go together with the skies and the tanks, for the hidden page #/ground. The ground of
 * the game is a picture at the pixels of the field, scaled up with hard edges, while everything else is drawn at the
 * pixels of the screen. Here it is drawn at the pixels of the screen too, from the same seed and places of the field:
 *
 * - a tile of fine detail (grains, blades, cushions) at the pixels of the screen, repeated over the field,
 * - patches lighter and darker over the whole field, which hide that the tile repeats, and the stones,
 * - and, if asked for, the light of the sky of the round on it.
 *
 * Only the picture: where there is ground is drawn as before (dirtOutline in Field.tsx).
 */
import type { Mountain, Scenery, Sky } from "../../shared/protocol";
import { DIRT_TEXTURES, dirtPalette, hash, mountainPixels } from "./dirtTexture";

export interface GroundLook {
  name: string;
  about: string;
}

/** The looks to choose from: the first is the ground as it is in the game. */
export const GROUND_LOOKS: GroundLook[] = [
  {
    name: "Now",
    about:
      "The ground as it is in the game, a picture at the pixels of the field. Each grain is a hard square of one and a half pixels of a Full HD screen and three of a 4K one. The light of the sky does not change it."
  },
  {
    name: "Fine",
    about:
      "The same grains, stones, tufts and moss, as strong as now, but drawn at the pixels of the screen with soft edges, as the stars and the clouds are."
  },
  {
    name: "Soft",
    about:
      "As Fine, and calmer: fewer and fainter grains, stones closer to the colour of the ground, and wide, soft patches of light and dark instead, so that the ground is no longer the busiest part of the picture."
  },
  {
    name: "Clods",
    about:
      "Soft lumps of earth lit from above, as the clouds and the tanks are, with few grains and stones. The grass and the moss lie over the same lumps, and the mountains get a finer face."
  }
];

/** How strongly the light of the sky falls on the ground: not at all, as given in SKY_LIGHT, or nearly twice that. */
export const GROUND_LIGHTS = [
  { name: "None", strength: 0 },
  { name: "A little", strength: 1 },
  { name: "More", strength: 1.8 }
];

/** What differs between the looks. Sizes are in pixels of the field. */
interface Recipe {
  /** How many pixels of the field in a hundred have a grain on them, and how much of its colour it has. */
  grains: number;
  grainCover: number;
  /** How much the colour differs from one pixel of the screen to the next. */
  noise: number;
  /** How often a square has a stone, and how much of its own colour a stone has. */
  stones: number;
  stoneCover: number;
  /** How much the small patches of the tile and the large ones of the field are lighter and darker. */
  mottle: number;
  patches: number;
  /** How high the lumps of earth are: how strongly the light from above shows them. */
  lumps: number;
  /** How much of its contrast the grass and the moss keep. */
  grass: number;
  /** How strong the fine detail of the mountains is. */
  mountain: number;
}

const RECIPES: Recipe[] = [
  {
    grains: 8,
    grainCover: 0.95,
    noise: 0.05,
    stones: 0.28,
    stoneCover: 1,
    mottle: 0.028,
    patches: 0.05,
    lumps: 0,
    grass: 1,
    mountain: 0.45
  },
  {
    grains: 4,
    grainCover: 0.42,
    noise: 0.025,
    stones: 0.16,
    stoneCover: 0.6,
    mottle: 0.035,
    patches: 0.08,
    lumps: 0,
    grass: 0.6,
    mountain: 0.25
  },
  {
    grains: 2.5,
    grainCover: 0.4,
    noise: 0.02,
    stones: 0.08,
    stoneCover: 0.6,
    mottle: 0.015,
    patches: 0.07,
    lumps: 1,
    grass: 0.6,
    mountain: 0.65
  }
];

/** The size of the tile of fine detail, in pixels of the field: half the large field each way. */
const TILE_WIDTH = 640;
const TILE_HEIGHT = 360;

type Rgb = [number, number, number];

const wrap = (at: number, size: number) => ((at % size) + size) % size;

/** Smooth noise from 0 to 1 for every pixel of a tile, of `across` by `down` cells, that goes on over its edges. */
function tileNoise(width: number, height: number, across: number, down: number, seed: number) {
  const corners = new Float32Array(across * down);
  for (let y = 0; y < down; y++) for (let x = 0; x < across; x++) corners[y * across + x] = hash(x, y, seed);
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [left, right, part] = [new Int32Array(width), new Int32Array(width), new Float32Array(width)];
  for (let x = 0; x < width; x++) {
    const at = (x * across) / width;
    left[x] = Math.floor(at);
    right[x] = (left[x] + 1) % across;
    part[x] = ease(at - left[x]);
  }
  const field = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const at = (y * down) / height;
    const row = Math.floor(at);
    const v = ease(at - row);
    const [top, bottom] = [row * across, ((row + 1) % down) * across];
    for (let x = 0; x < width; x++) {
      const u = part[x];
      const a = corners[top + left[x]] + (corners[top + right[x]] - corners[top + left[x]]) * u;
      const b = corners[bottom + left[x]] + (corners[bottom + right[x]] - corners[bottom + left[x]]) * u;
      field[y * width + x] = a + (b - a) * v;
    }
  }
  return field;
}

/** The grid the light on the lumps is worked out on: every other pixel of the field, as the lumps are soft. */
const LUMP_WIDTH = TILE_WIDTH / 2;
const LUMP_HEIGHT = TILE_HEIGHT / 2;

/**
 * The light on lumps of earth, from -1 to 1 for each point of its grid: round lumps of four sizes, each lit from above
 * and a little from the left. Each lump is a dome, so their hollows are narrow and their tops round.
 */
function lumpLight(seed: number) {
  const size = LUMP_WIDTH * LUMP_HEIGHT;
  const heights = new Float32Array(size);
  for (const [across, down, high, salt] of [
    [8, 5, 0.8, 0],
    [18, 10, 0.8, 1],
    [32, 20, 0.5, 2],
    [64, 40, 0.28, 3]
  ]) {
    const [wide, tall] = [LUMP_WIDTH / across, LUMP_HEIGHT / down];
    // A smooth maximum of the domes: the sixth root of the sum of their sixth powers
    const sums = new Float32Array(size);
    for (let cy = 0; cy < down; cy++) {
      for (let cx = 0; cx < across; cx++) {
        const px = (cx + hash(cx, cy, seed + 70 + salt)) * wide;
        const py = (cy + hash(cx, cy, seed + 80 + salt)) * tall;
        // Some of them are small, so that no pattern is seen
        const large = 0.5 + 0.5 * hash(cx, cy, seed + 90 + salt);
        const [rx, ry] = [wide * large, tall * large];
        for (let y = Math.ceil(py - ry); y <= py + ry; y++) {
          const row = wrap(y, LUMP_HEIGHT) * LUMP_WIDTH;
          const v = (y - py) / ry;
          for (let x = Math.ceil(px - rx); x <= px + rx; x++) {
            const u = (x - px) / rx;
            const value = (1 - u * u - v * v) * large;
            if (value > 0) sums[row + wrap(x, LUMP_WIDTH)] += (value * value * value) ** 2;
          }
        }
      }
    }
    for (let at = 0; at < size; at++) heights[at] += Math.sqrt(Math.cbrt(sums[at])) * high * tall;
  }
  const light = new Float32Array(size);
  let sum = 0;
  for (let y = 0; y < LUMP_HEIGHT; y++) {
    const row = y * LUMP_WIDTH;
    const [above, below] = [wrap(y - 1, LUMP_HEIGHT) * LUMP_WIDTH, wrap(y + 1, LUMP_HEIGHT) * LUMP_WIDTH];
    for (let x = 0; x < LUMP_WIDTH; x++) {
      const dx = (heights[row + wrap(x + 1, LUMP_WIDTH)] - heights[row + wrap(x - 1, LUMP_WIDTH)]) / 2;
      const dy = (heights[below + x] - heights[above + x]) / 2;
      const up = dy * 0.85 + dx * 0.35;
      light[row + x] = up / Math.sqrt(1 + up * up);
      sum += light[row + x];
    }
  }
  // As much lighter as darker in all, so that the ground keeps its measured colour
  return light.map((value) => value - sum / size);
}

/** The light on the lumps, eased between the points of its grid for a place in it. */
function eased(values: Float32Array, x: number, y: number) {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - ix, y - iy];
  const [left, right] = [ix % LUMP_WIDTH, (ix + 1) % LUMP_WIDTH];
  const [top, bottom] = [(iy % LUMP_HEIGHT) * LUMP_WIDTH, ((iy + 1) % LUMP_HEIGHT) * LUMP_WIDTH];
  const a = values[top + left] + (values[top + right] - values[top + left]) * u;
  const b = values[bottom + left] + (values[bottom + right] - values[bottom + left]) * u;
  return a + (b - a) * v;
}

/** A tile being drawn: its size in pixels of the screen, how large a pixel of the field is in it, and its colours. */
interface Tile {
  width: number;
  height: number;
  scale: number;
  r: Float32Array;
  g: Float32Array;
  b: Float32Array;
}

/** Lays a colour on a pixel of a tile, which goes on over the edges. */
function put(tile: Tile, x: number, y: number, red: number, green: number, blue: number, cover: number) {
  const at = wrap(y, tile.height) * tile.width + wrap(x, tile.width);
  tile.r[at] += (red - tile.r[at]) * cover;
  tile.g[at] += (green - tile.g[at]) * cover;
  tile.b[at] += (blue - tile.b[at]) * cover;
}

/** A soft round dot at a place and of a radius in pixels of the screen. */
function dot(tile: Tile, x: number, y: number, radius: number, color: number[], cover: number) {
  for (let py = Math.floor(y - radius); py <= y + radius; py++) {
    for (let px = Math.floor(x - radius); px <= x + radius; px++) {
      const away = Math.hypot(px + 0.5 - x, py + 0.5 - y);
      const in_ = Math.min(1, Math.max(0, radius + 0.5 - away));
      if (in_ > 0) put(tile, px, py, color[0], color[1], color[2], in_ * cover);
    }
  }
}

/** Grains and the small differences of the colour of bare dirt. */
function paintDirt(tile: Tile, palette: Rgb[], seed: number, recipe: Recipe) {
  const { width, height, scale } = tile;
  const base = palette[0];
  const small = tileNoise(width, height, 80, 45, seed + 12);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      const tone = 1 + (small[at] - 0.5) * 2 * recipe.mottle + (hash(x, y, seed + 13) - 0.5) * 2 * recipe.noise;
      tile.r[at] = base[0] * tone;
      tile.g[at] = base[1] * tone;
      tile.b[at] = base[2] * tone;
    }
  }
  // As many grains of each colour as in the game: five of eight of five sixths of the colour, two of the other colour
  // and one of four sixths; of different sizes about that of a pixel of the field
  const count = (TILE_WIDTH * TILE_HEIGHT * recipe.grains) / 100;
  for (let k = 0; k < count; k++) {
    const kind = hash(k, 3, seed + 30);
    const color = palette[kind < 0.625 ? 2 : kind < 0.875 ? 1 : 3];
    const radius = (0.3 + hash(k, 2, seed + 30) ** 2 * 0.55) * scale;
    const [x, y] = [hash(k, 0, seed + 30) * width, hash(k, 1, seed + 30) * height];
    dot(tile, x, y, radius, color, recipe.grainCover);
  }
}

/** A colour lighter or darker: towards black below one, towards white above it. */
function toned(color: Rgb, by: number): Rgb {
  if (by <= 1) return color.map((value) => value * Math.max(0, by)) as Rgb;
  const towards = Math.min(1, (by - 1) * 0.8);
  return color.map((value) => value + (255 - value) * towards) as Rgb;
}

/** A blade of grass from its root up, thinner towards its tip, drawn row by row with soft edges. */
function blade(tile: Tile, x: number, y: number, length: number, lean: number, bend: number, root: Rgb, tip: Rgb) {
  const { scale } = tile;
  const rows = Math.max(1, Math.round(length * scale));
  for (let row = 0; row <= rows; row++) {
    const part = row / rows;
    const along = part * length;
    const slant = lean + 2 * bend * part;
    const middle = (x + (lean + bend * part) * along) * scale;
    // As wide as a pixel of the field at its root; a slanting one is wider along its row
    const half = (0.52 - 0.34 * part) * scale * Math.sqrt(1 + slant * slant);
    const py = Math.round(y * scale - row);
    const cover = 0.6 + part * 0.35;
    for (let px = Math.floor(middle - half - 0.5); px <= middle + half + 0.5; px++) {
      const in_ = Math.min(1, half + 0.5 - Math.abs(px + 0.5 - middle));
      if (in_ <= 0) continue;
      const red = root[0] + (tip[0] - root[0]) * part;
      const green = root[1] + (tip[1] - root[1]) * part;
      const blue = root[2] + (tip[2] - root[2]) * part;
      put(tile, px, py, red, green, blue, in_ * Math.min(1, half * 2) * cover);
    }
  }
}

/** The ground under the grass, darker than its colour. */
function paintUnder(tile: Tile, base: Rgb, seed: number) {
  const small = tileNoise(tile.width, tile.height, 106, 60, seed + 12);
  for (let at = 0; at < small.length; at++) {
    const by = 0.58 + (small[at] - 0.5) * 0.15;
    tile.r[at] = base[0] * by;
    tile.g[at] = base[1] * by;
    tile.b[at] = base[2] * by;
  }
}

/** The dark green: a short lawn with tufts of longer, bent blades, as grassPixels in dirtTexture.ts. */
function paintTufts(tile: Tile, base: Rgb, seed: number) {
  paintUnder(tile, base, seed);
  const random = (x: number, y: number, n: number) => hash(x, y, seed + 40 + n);
  const grow = (x: number, y: number, length: number, lean: number, bend: number, tone: number, tint: number) => {
    const root = toned(base, 0.62 + (tone - 1) * 0.3);
    const tip = toned(base, 0.62 + 0.55 * tone + (tone - 1) * 0.3);
    for (const color of [root, tip]) {
      color[0] += tint * 18;
      color[2] -= tint * 10;
    }
    blade(tile, x, y, length, lean, bend, root, tip);
  };
  const [across, down] = [213, 120];
  for (let cy = 0; cy < down; cy++) {
    for (let cx = 0; cx < across; cx++) {
      const x = ((cx + random(cx, cy, 0)) * TILE_WIDTH) / across;
      const y = ((cy + random(cx, cy, 1)) * TILE_HEIGHT) / down;
      const length = 2 + random(cx, cy, 2) * 3;
      const lean = (random(cx, cy, 3) - 0.5) * 0.9;
      const bend = (random(cx, cy, 4) - 0.5) * 0.8;
      grow(x, y, length, lean, bend, 0.75 + random(cx, cy, 5) * 0.5, random(cx, cy, 6) - 0.5);
    }
  }
  const cell = 10;
  for (let cy = 0; cy * cell < TILE_HEIGHT; cy++) {
    for (let cx = 0; cx * cell < TILE_WIDTH; cx++) {
      if (random(cx, cy, 20) > 0.75) continue;
      const x = (cx + random(cx, cy, 21)) * cell;
      const y = (cy + random(cx, cy, 22)) * cell;
      // The shadow where it grows
      for (let k = 3; k >= 1; k--)
        dot(tile, x * tile.scale, y * tile.scale, k * 0.9 * tile.scale, toned(base, 0.45), 0.2);
      const blades = 5 + Math.floor(random(cx, cy, 23) * 4);
      const tone = 1 + random(cx, cy, 24) * 0.4;
      for (let k = 0; k < blades; k++) {
        const spread = (k / (blades - 1) - 0.5) * 1.5 + (random(cx, cy, 30 + k) - 0.5) * 0.3;
        const length = 4 + random(cx, cy, 40 + k) * 7 * (1 - Math.abs(spread) * 0.4);
        const from = x + (random(cx, cy, 50 + k) - 0.5) * 2;
        grow(from, y, length, spread * 0.8, spread * 0.6, tone, random(cx, cy, 25) - 0.5);
      }
    }
  }
}

/** The green: moss of small round cushions close together, as grassPixels in dirtTexture.ts. */
function paintMoss(tile: Tile, base: Rgb, seed: number) {
  paintUnder(tile, base, seed);
  const { scale } = tile;
  const random = (x: number, y: number, n: number) => hash(x, y, seed + 40 + n);
  const [across, down] = [213, 120];
  for (let cy = 0; cy < down; cy++) {
    for (let cx = 0; cx < across; cx++) {
      const mx = ((cx + random(cx, cy, 60)) * TILE_WIDTH * scale) / across;
      const my = ((cy + random(cx, cy, 61)) * TILE_HEIGHT * scale) / down;
      const radius = (1.4 + random(cx, cy, 62) * 1.8) * scale;
      const tone = 0.8 + random(cx, cy, 63) * 0.35;
      const tint = random(cx, cy, 64) - 0.5;
      for (let y = Math.floor(my - radius); y <= my + radius; y++) {
        for (let x = Math.floor(mx - radius); x <= mx + radius; x++) {
          const [u, v] = [(x + 0.5 - mx) / radius, (y + 0.5 - my) / radius];
          const away = Math.sqrt(u * u + v * v);
          // A soft edge, so that the cushions grow into each other
          const in_ = Math.min(1, ((1 - away) * radius + 0.5) / Math.max(1, radius * 0.45));
          if (in_ <= 0) continue;
          const lit = 1 + (-u * 0.5 - v * 0.6) * 0.35 - away * away * 0.3;
          const by = tone * lit + (hash(x, y, seed + 17) - 0.5) * 0.08;
          const towards = by <= 1 ? 0 : Math.min(1, (by - 1) * 0.8);
          const dark = Math.min(1, by);
          put(
            tile,
            x,
            y,
            base[0] * dark + (255 - base[0]) * towards + tint * 16,
            base[1] * dark + (255 - base[1]) * towards,
            base[2] * dark + (255 - base[2]) * towards - tint * 8,
            0.9 * in_
          );
        }
      }
    }
  }
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** How strongly the light shows the lumps of earth, as a part of the colour. */
const LUMP_LIGHT = 0.14;

/** The tile of the fine detail of a dirt colour, its mean the measured colour. */
function dirtTile(color: string, seed: number, scale: number, recipe: Recipe) {
  const [width, height] = [Math.round(TILE_WIDTH * scale), Math.round(TILE_HEIGHT * scale)];
  const size = width * height;
  const tile = {
    width,
    height,
    scale,
    r: new Float32Array(size),
    g: new Float32Array(size),
    b: new Float32Array(size)
  };
  const palette = dirtPalette(color);
  const texture = DIRT_TEXTURES[color] ?? "dither";
  if (texture === "dither") paintDirt(tile, palette, seed, recipe);
  else (texture === "moss" ? paintMoss : paintTufts)(tile, palette[0], seed);
  const keep = texture === "dither" ? 1 : recipe.grass;
  const planes = [tile.r, tile.g, tile.b];
  const means = planes.map((plane) => plane.reduce((sum, value) => sum + value, 0) / size);
  const lumps = recipe.lumps ? lumpLight(seed) : null;
  const canvas = canvasOf(width, height);
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  const image = context.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      const by = lumps ? 1 + eased(lumps, x / scale / 2, y / scale / 2) * LUMP_LIGHT * recipe.lumps : 1;
      for (let k = 0; k < 3; k++) image.data[at * 4 + k] = (palette[0][k] + (planes[k][at] - means[k]) * keep) * by;
      image.data[at * 4 + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

/** The fine detail of a mountain as light and shadow to lay over its picture: knobs and grains of stone. */
function mountainTile(seed: number, scale: number, recipe: Recipe) {
  const [width, height] = [Math.round(TILE_WIDTH * scale), Math.round(TILE_HEIGHT * scale)];
  const canvas = canvasOf(width, height);
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  // Three sizes of knobs, lit by how much each is higher than what is above and to the left of it
  // The small ones each of two grids that do not meet, or the squares of a grid would be seen on a large screen
  const both = (across: number, down: number, salt: number) => {
    const noise = tileNoise(width, height, across, down, seed + salt);
    const other = tileNoise(width, height, Math.round(across * 0.79), Math.round(down * 0.83), seed + salt + 50);
    return noise.map((value, at) => (value + other[at]) * 0.7);
  };
  const coarse = both(160, 90, 14);
  const fine = both(380, 214, 15);
  const large = tileNoise(width, height, 71, 40, seed + 16);
  const step = Math.max(1, Math.round(scale));
  const image = context.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    const above = wrap(y - step, height) * width;
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      const from = above + wrap(x - step, width);
      // Rougher in some places than in others
      const rough = 0.35 + large[at] * 1.1;
      const lit =
        (large[at] - large[from]) * 0.9 + ((coarse[at] - coarse[from]) * 0.4 + (fine[at] - fine[from]) * 0.2) * rough;
      const tone = (lit + (hash(x, y, seed + 13) - 0.5) * 0.06) * recipe.mountain;
      image.data.fill(tone > 0 ? 255 : 0, at * 4, at * 4 + 3);
      image.data[at * 4 + 3] = Math.min(255, Math.abs(tone) * 255);
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

/** Soft patches of light and shadow over the whole field, to lay over the tile: small ones, and for calm looks wide ones. */
function patchLayer(base: Rgb, width: number, height: number, seed: number, amount: number) {
  const cell = 8;
  const [across, down] = [Math.ceil(width / cell) + 1, Math.ceil(height / cell) + 1];
  const canvas = canvasOf(across, down);
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  const noiseAt = (x: number, y: number, size: number, salt: number) => {
    const [ix, iy] = [Math.floor(x / size), Math.floor(y / size)];
    const ease = (t: number) => t * t * (3 - 2 * t);
    const [u, v] = [ease(x / size - ix), ease(y / size - iy)];
    const corner = (i: number, j: number) => hash(ix + i, iy + j, seed + salt);
    const top = corner(0, 0) + (corner(1, 0) - corner(0, 0)) * u;
    const bottom = corner(0, 1) + (corner(1, 1) - corner(0, 1)) * u;
    return top + (bottom - top) * v - 0.5;
  };
  const image = context.createImageData(across, down);
  // Lighter towards a lighter shade of the colour itself: towards white, the patches would look like mist
  const lighter = base.map((value) => Math.min(255, value * 1.6 + 25));
  for (let y = 0; y < down; y++) {
    for (let x = 0; x < across; x++) {
      const [fx, fy] = [x * cell, y * cell];
      const tone = (noiseAt(fx, fy, 28, 11) + noiseAt(fx, fy, 75, 18) + noiseAt(fx, fy, 170, 19)) * amount * 1.2;
      const at = (y * across + x) * 4;
      if (tone > 0) image.data.set(lighter, at);
      image.data[at + 3] = Math.round((tone > 0 ? Math.min(1, tone / 0.6) : -tone) * 255);
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

/** How many different stones are drawn, and the squares of the field that may have one, as in dirtTexture.ts. */
const STONES = 24;
const STONE_CELL = 14;

/** Pictures of small round stones at the pixels of the screen, lit from the upper left, with a soft shadow under them. */
function stonePictures(palette: Rgb[], seed: number, scale: number, cover: number) {
  return Array.from({ length: STONES }, (_, k) => {
    const h = (n: number) => hash(k, n, seed + 100);
    const radius = (0.9 + h(0) * 1.6) * scale;
    const [rx, ry] = [radius * 1.25, radius];
    const side = Math.ceil(rx * 2 + 2 * scale + 2);
    const canvas = canvasOf(side, side);
    const context = canvas.getContext("2d");
    if (!context) return canvas;
    const of = palette[h(1) < 0.5 ? 1 : 2].map(
      (value, c) => (palette[0][c] + (value - palette[0][c]) * cover) * (0.85 + h(2) * 0.3)
    );
    const image = context.createImageData(side, side);
    const [bump, turn] = [0.05 + h(3) * 0.08, h(4) * 6.28];
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        const at = (y * side + x) * 4;
        const [u, v] = [(x + 0.5 - side / 2) / rx, (y + 0.5 - side / 2) / ry];
        const away = Math.hypot(u, v) * (1 + bump * Math.sin(Math.atan2(v, u) * 3 + turn));
        const in_ = Math.min(1, Math.max(0, (1 - away) * radius + 0.5));
        // The shadow: below and to the right of the stone, and a little around it
        const fall = Math.hypot(u - 0.2, v - 0.3);
        const shadow = Math.max(0, 1 - Math.max(0, fall - 0.75) / 0.6) * 0.3 * cover * (fall < 1.35 ? 1 : 0);
        const high = Math.sqrt(Math.max(0, 1 - away * away));
        const lit = 0.88 + 0.3 * (-u * 0.45 - v * 0.75 + high * 0.55);
        const alpha = in_ + shadow * (1 - in_);
        for (let c = 0; c < 3; c++) image.data[at + c] = alpha > 0 ? (of[c] * lit * in_) / alpha : 0;
        image.data[at + 3] = alpha * 255;
      }
    }
    context.putImageData(image, 0, 0);
    return canvas;
  });
}

type Gain = [number, number, number];
/**
 * How the light of each sky falls on the ground, our own: how much of each of red, green and blue of the ground is seen,
 * at the top, the middle and the bottom of the field. Warm from the low sun at sunset, a little blue from a blue sky,
 * dim and blue at night. In the Cavern the light is least in the middle, as in the cave itself.
 */
export const SKY_LIGHT: Record<Sky, [Gain, Gain, Gain]> = {
  shaded: [
    [0.93, 0.97, 1.08],
    [0.97, 0.99, 1.04],
    [1.02, 1.01, 1]
  ],
  plain: [
    [0.82, 0.86, 1.06],
    [0.84, 0.87, 1.04],
    [0.87, 0.89, 1]
  ],
  sunset: [
    [0.9, 0.83, 1],
    [1, 0.89, 0.91],
    [1.1, 0.94, 0.8]
  ],
  stars: [
    [0.7, 0.75, 0.92],
    [0.65, 0.7, 0.86],
    [0.6, 0.64, 0.8]
  ],
  black: [
    [0.76, 0.77, 0.82],
    [0.71, 0.72, 0.77],
    [0.66, 0.67, 0.72]
  ],
  storm: [
    [0.7, 0.75, 0.9],
    [0.72, 0.76, 0.89],
    [0.74, 0.77, 0.88]
  ],
  cavern: [
    [1, 1, 1],
    [0.74, 0.74, 0.77],
    [1, 1, 1]
  ]
};

/** Lays the light of a sky over the whole picture: first what it takes away, then what it adds. */
function lightUp(context: CanvasRenderingContext2D, width: number, height: number, sky: Sky, strength: number) {
  const lay = (mode: GlobalCompositeOperation, part: (gain: number) => number) => {
    const gradient = context.createLinearGradient(0, 0, 0, height);
    SKY_LIGHT[sky].forEach((gains, i) => {
      const color = gains.map((gain) => Math.round(255 * part(gain ** strength)));
      gradient.addColorStop(i / 2, `rgb(${color.join(", ")})`);
    });
    context.globalCompositeOperation = mode;
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  };
  lay("multiply", (gain) => Math.min(1, gain));
  // Dodging with 1 - 1/g makes a colour g times as light
  lay("color-dodge", (gain) => 1 - 1 / Math.max(1, gain));
  context.globalCompositeOperation = "source-over";
}

const mountains = new Map<string, HTMLCanvasElement>();

/** The picture of a mountain at the pixels of the field, without its grain, kept for the latest rounds. */
function mountainBase(mountain: Mountain, seed: number, width: number, height: number) {
  const key = `${mountain} ${seed} ${width} ${height}`;
  const made = mountains.get(key);
  if (made) return made;
  const canvas = canvasOf(width, height);
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  const image = context.createImageData(width, height);
  image.data.set(mountainPixels(mountain, seed, width, height, 0));
  context.putImageData(image, 0, 0);
  // Halved and doubled again when it is drawn: the steps between the pixels of the field go, the face stays
  const half = canvasOf(Math.ceil(width / 2), Math.ceil(height / 2));
  const halved = half.getContext("2d");
  if (halved) {
    halved.imageSmoothingQuality = "high";
    halved.drawImage(canvas, 0, 0, width / 2, height / 2);
  }
  if (mountains.size > 2) mountains.delete(mountains.keys().next().value!);
  mountains.set(key, half);
  return half;
}

const pictures = new Map<string, HTMLCanvasElement>();

/**
 * The picture of the ground of a round in a look (1 and up), at the pixels of the screen: `scale` of them to one of the
 * field. Made once for a round and a size.
 */
export function groundPicture(
  scenery: Scenery,
  color: string,
  fieldWidth: number,
  fieldHeight: number,
  scale: number,
  look: number,
  light: number
) {
  const { mountain, seed, sky } = scenery;
  const [width, height] = [Math.ceil(fieldWidth * scale) + 1, Math.ceil(fieldHeight * scale) + 1];
  const key = `${mountain ?? color} ${seed} ${sky} ${width} ${height} ${scale} ${look} ${light}`;
  const made = pictures.get(key);
  if (made) return made;
  const recipe = RECIPES[look - 1];
  const canvas = canvasOf(width, height);
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  if (mountain) {
    const base = mountainBase(mountain, seed, Math.ceil(fieldWidth), Math.ceil(fieldHeight));
    context.imageSmoothingQuality = "high";
    context.drawImage(base, 0, 0, base.width * 2 * scale, base.height * 2 * scale);
    context.fillStyle = context.createPattern(mountainTile(seed, scale, recipe), "repeat")!;
    context.fillRect(0, 0, width, height);
  } else {
    context.fillStyle = context.createPattern(dirtTile(color, seed, scale, recipe), "repeat")!;
    context.fillRect(0, 0, width, height);
    const bare = (DIRT_TEXTURES[color] ?? "dither") === "dither";
    // The patches of the grass and the moss are stronger, as in the game
    const amount = recipe.patches * (bare ? 1 : 1.7);
    const patches = patchLayer(dirtPalette(color)[0], fieldWidth, fieldHeight, seed, amount);
    context.imageSmoothingQuality = "high";
    context.drawImage(patches, 0, 0, patches.width * 8 * scale, patches.height * 8 * scale);
    if (bare) {
      const stones = stonePictures(dirtPalette(color), seed, scale, recipe.stoneCover);
      for (let cy = 0; cy * STONE_CELL < fieldHeight; cy++) {
        for (let cx = 0; cx * STONE_CELL < fieldWidth; cx++) {
          if (hash(cx, cy, seed + 20) >= recipe.stones) continue;
          const stone = stones[Math.floor(hash(cx, cy, seed + 21) * STONES)];
          const x = (cx + 0.15 + 0.7 * hash(cx, cy, seed + 22)) * STONE_CELL * scale;
          const y = (cy + 0.15 + 0.7 * hash(cx, cy, seed + 23)) * STONE_CELL * scale;
          context.drawImage(stone, Math.round(x - stone.width / 2), Math.round(y - stone.height / 2));
        }
      }
    }
  }
  if (GROUND_LIGHTS[light].strength > 0) lightUp(context, width, height, sky, GROUND_LIGHTS[light].strength);
  // Only as many as three 4K screens are kept: each is as large as its field on the screen
  pictures.set(key, canvas);
  let pixels = [...pictures.values()].reduce((sum, each) => sum + each.width * each.height, 0);
  for (const [oldest, each] of pictures) {
    if (pixels <= 3 * 3840 * 2160 || oldest === key) break;
    pixels -= each.width * each.height;
    pictures.delete(oldest);
  }
  return canvas;
}

/**
 * The shadow of burnt dirt at the pixels of the field, to be laid over the ground with smooth edges: how dark each
 * pixel is comes from `shade` (burntShade in Field.tsx), from 0 (as it was) to 1. Each mark goes on a little over its
 * top, so that it is as dark at the surface when it is smoothed.
 */
export function burntLayer(
  burnt: number[][],
  width: number,
  height: number,
  shade: (x: number, y: number, depth: number) => number
) {
  const canvas = canvasOf(width, height);
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  const image = context.createImageData(width, height);
  burnt.forEach((marks, x) => {
    for (let i = 0; i + 1 < marks.length; i += 2) {
      for (let y = Math.max(0, marks[i] - 2); y < marks[i + 1]; y++) {
        const at = Math.max(y, marks[i]);
        image.data[(y * width + x) * 4 + 3] = shade(x, at, at - marks[i]) * 255;
      }
    }
  });
  context.putImageData(image, 0, 0);
  return canvas;
}
