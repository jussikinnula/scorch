/**
 * The picture of the dirt (issue 275, chosen on a trial page as "Grains and stones"). The original paints dirt of the
 * flat colours in one colour (docs/ORIGINAL.md, "The dirt is of one flat colour"); SCORCH gives it a texture of its
 * own at the pixels of the field, in the colours of the original: most of the dirt keeps the measured colour of the
 * round, which wanders a little in patches and grains; a few pixels are of the other dirt colour that goes with it
 * and of the darker shades that Napalm darkens dirt to; there are small stones; and the greens are grass of many
 * blades. A scanned mountain keeps its picture (mountainPicture.ts), roughened a little in the same way.
 *
 * The picture is fixed to the field: each pixel of it comes from where it is and from the seed of the round, the same
 * on every screen, and it does not move when the dirt is carved or falls.
 */
import type { Mountain } from "../../shared/protocol";
import { MOUNTAIN_PALETTES, mountainShades } from "./mountainPicture";

/** How the dirt of a colour is textured: single grains at random, or blades of grass. */
export type DirtTexture = "dither" | "blades";

/**
 * The texture of each of the flat colours of the original (DIRT_COLORS in Scenery.ts), as chosen by comparing the
 * ways side by side: the green and the dark green are grass, the others are dithered.
 */
export const DIRT_TEXTURES: Record<string, DirtTexture> = {
  "#d7d7be": "dither",
  "#9a6545": "dither",
  "#51fb51": "blades",
  "#248e24": "blades",
  "#db9271": "dither",
  "#92db71": "dither"
};

/**
 * The other dirt colour of the original that goes with each colour, for a few pixels and stones of it: the greens
 * with each other, and the brown, the salmon and the pale with each other.
 */
export const DIRT_ACCENTS: Record<string, string> = {
  "#d7d7be": "#9a6545",
  "#9a6545": "#db9271",
  "#51fb51": "#92db71",
  "#248e24": "#51fb51",
  "#db9271": "#d7d7be",
  "#92db71": "#51fb51"
};

type Rgb = [number, number, number];

const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Rgb;

/**
 * The four colours of the texture of a colour (#rrggbb), as [red, green, blue]: the colour itself, the other dirt
 * colour that goes with it, and five and four sixths of the colour, the first two shades that Napalm darkens it to.
 */
export function dirtPalette(color: string): Rgb[] {
  const base = rgb(color);
  const sixths = (n: number) => base.map((value) => Math.round((value * n) / 6)) as Rgb;
  return [base, rgb(DIRT_ACCENTS[color] ?? color), sixths(5), sixths(4)];
}

/** How much the colour wanders over patches of two sizes and from pixel to pixel (a mountain half as much). */
export const MOTTLE = 0.07;
export const GRAIN = 0.05;
/** Stones: by chance one in a square of this many pixels of the field, this often, and how large at most. */
const STONE_CELL = 14;
export const STONE_CHANCE = 0.28;
const STONE_SIZE = 2.4;
/** The side the stones are lit from: the left. */
const STONE_LIGHT = -1;
/** Grass: each column has a place for a blade every this many pixels, which has one this often. */
const BLADE_ROOM = 7;
const BLADE_CHANCE = 0.42;

/** A whole number that looks random, for a point and a seed. */
function hash32(x: number, y: number, seed: number) {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(seed, 0x61c88647);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** A number from 0 to 1 that looks random, for a point and a seed. */
export const hash = (x: number, y: number, seed: number) => hash32(x, y, seed) / 4294967296;

/**
 * Smooth noise from 0 to 1 over cells of a size, for every pixel of a picture: the random values of the corners of the
 * cells are drawn once, and each pixel is eased between the four around it.
 */
function noiseField(width: number, height: number, cell: number, seed: number) {
  const [columns, rows] = [Math.floor((width - 1) / cell) + 2, Math.floor((height - 1) / cell) + 2];
  const corners = new Float32Array(columns * rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) corners[y * columns + x] = hash(x, y, seed);
  const ease = (t: number) => t * t * (3 - 2 * t);
  const across = new Float32Array(cell);
  for (let k = 0; k < cell; k++) across[k] = ease(k / cell);
  const field = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const [row, v] = [Math.floor(y / cell), across[y % cell]];
    for (let x = 0; x < width; x++) {
      const at = row * columns + Math.floor(x / cell);
      const u = across[x % cell];
      const top = corners[at] + (corners[at + 1] - corners[at]) * u;
      const bottom = corners[at + columns] + (corners[at + columns + 1] - corners[at + columns]) * u;
      field[y * width + x] = top + (bottom - top) * v;
    }
  }
  return field;
}

/**
 * Lets the colour of each pixel wander a little: over large and small patches, and from pixel to pixel. The noise of
 * the patches is drawn for the whole field, so the picture of a part of a field is that part of the whole picture.
 */
function roughen(pixels: Uint8ClampedArray, width: number, height: number, seed: number, amount: number) {
  const large = noiseField(width, height, 28, seed + 11);
  const small = noiseField(width, height, 7, seed + 12);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      const grain = (hash32(x, y, seed + 13) / 4294967296 - 0.5) * 2 * GRAIN * (amount / MOTTLE);
      const tone = 1 + amount * ((large[at] - 0.5) * 1.4 + (small[at] - 0.5) * 0.8) + grain;
      pixels[at * 4] *= tone;
      pixels[at * 4 + 1] *= tone;
      pixels[at * 4 + 2] *= tone;
    }
  }
}

/**
 * Grass of many blades: 1 to 6 pixels of the field long, in shades between five and three sixths of the green, some
 * with a tip of the other green and some leaning. Each column has places for blades, shifted by chance so that
 * neighbouring columns do not line up.
 */
function paintGrass(pixels: Uint8ClampedArray, width: number, height: number, palette: Rgb[], seed: number) {
  const put = (x: number, y: number, color: Rgb) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const at = (y * width + x) * 4;
    for (let k = 0; k < 3; k++) pixels[at + k] = pixels[at + k] * 0.15 + color[k] * 0.85;
  };
  const [base, accent] = palette;
  for (let x = -1; x <= width; x++) {
    const shift = Math.floor(hash(x, 7, seed + 4) * BLADE_ROOM);
    for (let room = -1; room * BLADE_ROOM < height + BLADE_ROOM; room++) {
      const roll = hash(x, room, seed + 5);
      if (roll >= BLADE_CHANCE) continue;
      const length = 1 + Math.floor((roll / BLADE_CHANCE) * 6);
      const start = room * BLADE_ROOM - shift + Math.floor(hash(x, room, seed + 6) * (BLADE_ROOM - 1));
      const darkness = 1 / 6 + hash(x, room, seed + 8) * (2 / 6);
      const dark = base.map((value) => value * (1 - darkness)) as Rgb;
      const lean = hash(x, room, seed + 9) < 0.3 ? (hash(x, room, seed + 10) < 0.5 ? -1 : 1) : 0;
      const tipped = length > 1 && hash(x, room, seed + 7) < 0.3;
      for (let along = 0; along < length; along++) {
        // The tip is at the top; a leaning blade bends over in its upper half
        const bend = lean !== 0 && along < length / 2 ? lean : 0;
        put(x + bend, start + along, along === 0 && tipped ? accent : dark);
      }
    }
  }
}

/**
 * Small stones, by chance one in a square of pixels: round, a little wider than tall, of the other dirt colour or of
 * five sixths of the colour, lit on the side of the light and on top, with a soft dark rim where they sit in the dirt.
 */
function paintStones(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  palette: Rgb[],
  seed: number,
  side: number
) {
  for (let cx = 0; cx * STONE_CELL < width; cx++) {
    for (let cy = 0; cy * STONE_CELL < height; cy++) {
      if (hash(cx, cy, seed + 20) >= STONE_CHANCE) continue;
      const radius = 0.9 + hash(cx, cy, seed + 21) * (STONE_SIZE - 0.9);
      const [rx, ry] = [radius * 1.25, radius];
      const mx = cx * STONE_CELL + rx + hash(cx, cy, seed + 22) * (STONE_CELL - 2 * rx);
      const my = cy * STONE_CELL + ry + hash(cx, cy, seed + 23) * (STONE_CELL - 2 * ry);
      const of = palette[hash(cx, cy, seed + 24) < 0.5 ? 1 : 2];
      const tone = 0.85 + hash(cx, cy, seed + 25) * 0.3;
      for (let y = Math.floor(my - ry - 1); y <= my + ry + 1; y++) {
        for (let x = Math.floor(mx - rx - 1); x <= mx + rx + 1; x++) {
          if (x < 0 || x >= width || y < 0 || y >= height) continue;
          const [u, v] = [(x + 0.5 - mx) / rx, (y + 0.5 - my) / ry];
          const inside = u * u + v * v;
          const at = (y * width + x) * 4;
          if (inside > 1.6) continue;
          if (inside > 1) {
            if (v > 0 || u * side < 0) for (let k = 0; k < 3; k++) pixels[at + k] *= 0.82;
            continue;
          }
          const lit = 1 + 0.22 * (-v * 0.8 + u * side * 0.6) * (1 - inside * 0.3);
          for (let k = 0; k < 3; k++) pixels[at + k] = of[k] * tone * lit;
        }
      }
    }
  }
}

/**
 * The picture of the dirt of a flat colour (#rrggbb) for a field of a size, a pixel of it to one of the field, as
 * red, green, blue and alpha, row by row. Grains of the other colours are single pixels at random: 5 in a hundred of
 * five sixths of the colour, 2 of the other colour and 1 of four sixths; the greens are grass instead.
 */
export function dirtPixels(color: string, seed: number, width: number, height: number) {
  const palette = dirtPalette(color);
  const grass = DIRT_TEXTURES[color] === "blades";
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const grain = grass ? 1 : hash32(x, y, seed) / 4294967296;
      const [r, g, b] = palette[grain < 0.05 ? 2 : grain < 0.07 ? 1 : grain < 0.08 ? 3 : 0];
      const at = (y * width + x) * 4;
      pixels[at] = r;
      pixels[at + 1] = g;
      pixels[at + 2] = b;
      pixels[at + 3] = 255;
    }
  }
  roughen(pixels, width, height, seed, MOTTLE);
  if (grass) paintGrass(pixels, width, height, palette, seed);
  paintStones(pixels, width, height, palette, seed, STONE_LIGHT);
  return pixels;
}

/**
 * The picture of a scanned mountain for a field of a size, a pixel of it to one of the field: the picture of the
 * original's pixels (mountainShades), two of the field each way, its colour wandering half as much as dirt's.
 */
export function mountainPixels(kind: Mountain, seed: number, width: number, height: number) {
  const [columns, rows] = [Math.ceil(width / 2), Math.ceil(height / 2)];
  const shades = mountainShades(kind, seed, columns, rows);
  const palette = MOUNTAIN_PALETTES[kind].map(rgb);
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = palette[shades[(y >> 1) * columns + (x >> 1)]];
      const at = (y * width + x) * 4;
      pixels[at] = r;
      pixels[at + 1] = g;
      pixels[at + 2] = b;
      pixels[at + 3] = 255;
    }
  }
  roughen(pixels, width, height, seed, MOTTLE / 2);
  return pixels;
}
