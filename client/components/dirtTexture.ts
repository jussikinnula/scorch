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
import { MOUNTAIN_PALETTES, mountainShades, mountainTones } from "./mountainPicture";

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
export function dirtPixels(color: string, seed: number, width: number, height: number, look = 0) {
  const palette = dirtPalette(color);
  const grass = DIRT_TEXTURES[color] === "blades";
  if (grass && look > 0) return grassPixels(palette[0], seed, width, height, look);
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
export function mountainPixels(kind: Mountain, seed: number, width: number, height: number, look = 0) {
  const [columns, rows] = [Math.ceil(width / 2), Math.ceil(height / 2)];
  if (look > 0) return mountainTonePixels(kind, seed, width, height, look);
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

/** The colour of a tone from 0 to 1 along a palette, between its two nearest colours, from `low` to `high`, into `to`. */
function along(palette: Rgb[], tone: number, low: number, high: number, to: number[]) {
  const at = low + Math.min(1, Math.max(0, tone)) * (high - low);
  const below = Math.min(high - 1, Math.floor(at));
  const part = at - below;
  const [a, b] = [palette[below], palette[below + 1]];
  to[0] = a[0] + (b[0] - a[0]) * part;
  to[1] = a[1] + (b[1] - a[1]) * part;
  to[2] = a[2] + (b[2] - a[2]) * part;
}

/**
 * Trial of issue 275: a scanned mountain in smooth tones at the pixels of the field. The picture of the original's
 * pixels (mountainRelief) is eased between its pixels, given a fine relief of its own lit from the same side, and
 * coloured along the palette instead of in its 16 colours.
 */
function mountainTonePixels(kind: Mountain, seed: number, width: number, height: number, look: number) {
  // The fine relief: grains and small knobs of rock, a little of each
  const fine = noiseField(width, height, 2, seed + 14);
  const middle = noiseField(width, height, 7, seed + 15);
  const detail = new Float32Array(width * height);
  for (let at = 0; at < detail.length; at++) detail[at] = fine[at] * 0.4 + middle[at] * 0.6;
  const { tones, snow } = mountainTones(kind, seed, width, height, look, detail);
  const palette = MOUNTAIN_PALETTES[kind].map(rgb);
  const top = palette.length - 1;
  const pixels = new Uint8ClampedArray(width * height * 4);
  const [rock, cover] = [
    [0, 0, 0],
    [0, 0, 0]
  ];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      const tone = tones[at] + (hash32(x, y, seed + 13) / 4294967296 - 0.5) * 0.04;
      if (kind === "snow") {
        along(palette, tone, 0, 10, rock);
        along(palette, tone, 5, top, cover);
        const white = snow[at];
        for (let k = 0; k < 3; k++) pixels[at * 4 + k] = rock[k] + (cover[k] - rock[k]) * white;
      } else {
        along(palette, tone, 0, top, rock);
        for (let k = 0; k < 3; k++) pixels[at * 4 + k] = rock[k];
      }
      pixels[at * 4 + 3] = 255;
    }
  }
  return pixels;
}

/**
 * A colour lighter or darker by a factor, into `to`: darker towards black, lighter towards white, so that a bright
 * green can still lighten.
 */
function toned(color: Rgb, by: number, to: number[]) {
  if (by <= 1) {
    for (let k = 0; k < 3; k++) to[k] = color[k] * by;
    return;
  }
  const towards = Math.min(1, (by - 1) * 0.8);
  for (let k = 0; k < 3; k++) to[k] = color[k] + (255 - color[k]) * towards;
}

/**
 * Trial of issue 275: grass without the dashes and the stones of now. Look 1 is a dense lawn of short fine blades;
 * look 2 is tufts of longer, bent blades over a short lawn; look 3 is a soft moss of small clumps. Each is drawn over
 * a darker ground of the colour, lit at the tips, and its mean is brought back to the measured colour.
 */
function grassPixels(base: Rgb, seed: number, width: number, height: number, look: number) {
  const size = width * height;
  const [r, g, b] = [new Float32Array(size), new Float32Array(size), new Float32Array(size)];
  const patches = noiseField(width, height, 26, seed + 11);
  const small = noiseField(width, height, 6, seed + 12);
  // The ground under the blades: darker, and wandering in patches
  const color = [0, 0, 0];
  for (let at = 0; at < size; at++) {
    toned(base, 0.58 + (patches[at] - 0.5) * 0.25 + (small[at] - 0.5) * 0.15, color);
    [r[at], g[at], b[at]] = color;
  }
  const put = (x: number, y: number, red: number, green: number, blue: number, cover: number) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const at = y * width + x;
    r[at] += (red - r[at]) * cover;
    g[at] += (green - g[at]) * cover;
    b[at] += (blue - b[at]) * cover;
  };
  const [root, tip] = [
    [0, 0, 0],
    [0, 0, 0]
  ];
  /** A blade from its root up, bending as it goes; its colour from dark at the root to lit at the tip. */
  const blade = (x: number, y: number, length: number, lean: number, bend: number, tone: number, tint: number) => {
    toned(base, 0.62 + (tone - 1) * 0.3, root);
    toned(base, 0.62 + 0.55 * tone + (tone - 1) * 0.3, tip);
    // Some blades are a little yellower, some a little bluer
    root[0] += tint * 18;
    tip[0] += tint * 18;
    root[2] -= tint * 10;
    tip[2] -= tint * 10;
    const steps = Math.ceil(length * 1.4);
    for (let step = 0; step <= steps; step++) {
      const part = step / steps;
      // The blade bends further from upright as it goes; small angles, so their sine is near the angle itself
      const along = part * length;
      put(
        Math.round(x + (lean + bend * part) * along),
        Math.round(y - along),
        root[0] + (tip[0] - root[0]) * part,
        root[1] + (tip[1] - root[1]) * part,
        root[2] + (tip[2] - root[2]) * part,
        0.55 + part * 0.35
      );
    }
  };
  const random = (x: number, y: number, n: number) => hash(x, y, seed + 40 + n);
  if (look === 1 || look === 2) {
    // A lawn of short blades: two or three of them for every few pixels, row by row from the top, so that the lower
    // ones cover the roots of those above
    const [cellX, cellY, many] = look === 1 ? [2, 3, 2] : [3, 3, 1];
    for (let cy = -2; cy * cellY < height + 6; cy++) {
      for (let cx = -2; cx * cellX < width + 2; cx++) {
        for (let k = 0; k < many; k++) {
          const n = k * 8;
          const x = cx * cellX + random(cx, cy, n) * cellX;
          const y = cy * cellY + random(cx, cy, n + 1) * cellY;
          const patch =
            patches[
              Math.min(height - 1, Math.max(0, Math.round(y))) * width + Math.min(width - 1, Math.max(0, Math.round(x)))
            ];
          const length = (look === 1 ? 2 : 1.5) + random(cx, cy, n + 2) * (look === 1 ? 3.5 : 2.5) + patch * 1.5;
          const lean = (random(cx, cy, n + 3) - 0.5) * 0.9;
          const bend = (random(cx, cy, n + 4) - 0.5) * 0.8;
          const tone = 0.75 + random(cx, cy, n + 5) * 0.5 + (patch - 0.5) * 0.4;
          blade(x, y, length, lean, bend, tone, random(cx, cy, n + 6) - 0.5);
        }
      }
    }
  }
  if (look === 2) {
    // Tufts: a few longer blades fanning out of one root, over a shadow where they grow
    const cell = 10;
    for (let cy = -1; cy * cell < height + 12; cy++) {
      for (let cx = -1; cx * cell < width + 2; cx++) {
        if (random(cx, cy, 20) > 0.75) continue;
        const x = cx * cell + random(cx, cy, 21) * cell;
        const y = cy * cell + random(cx, cy, 22) * cell;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -3; dx <= 3; dx++) {
            const cover = 0.4 * (1 - Math.abs(dx) / 4) * (dy ? 0.5 : 1);
            put(Math.round(x + dx), Math.round(y + dy), base[0] * 0.45, base[1] * 0.45, base[2] * 0.45, cover);
          }
        const blades = 5 + Math.floor(random(cx, cy, 23) * 4);
        const tone = 1.0 + random(cx, cy, 24) * 0.4;
        for (let k = 0; k < blades; k++) {
          const spread = (k / (blades - 1) - 0.5) * 1.5 + (random(cx, cy, 30 + k) - 0.5) * 0.3;
          const length = 4 + random(cx, cy, 40 + k) * 7 * (1 - Math.abs(spread) * 0.4);
          blade(
            x + (random(cx, cy, 50 + k) - 0.5) * 2,
            y,
            length,
            spread * 0.8,
            spread * 0.6,
            tone,
            random(cx, cy, 25) - 0.5
          );
        }
      }
    }
  }
  if (look === 3) {
    // Moss: small round cushions close together, row by row from the top, each lit from the upper left and darker
    // where it meets the next, with a few bright tips
    const cell = 3;
    for (let cy = -2; cy * cell < height + 4; cy++) {
      for (let cx = -2; cx * cell < width + 4; cx++) {
        const mx = cx * cell + random(cx, cy, 60) * cell;
        const my = cy * cell + random(cx, cy, 61) * cell;
        const radius = 1.4 + random(cx, cy, 62) * 1.8;
        const patch =
          patches[
            Math.min(height - 1, Math.max(0, Math.round(my))) * width + Math.min(width - 1, Math.max(0, Math.round(mx)))
          ];
        const tone = 0.8 + random(cx, cy, 63) * 0.35 + (patch - 0.5) * 0.4;
        const tint = random(cx, cy, 64) - 0.5;
        for (let y = Math.floor(my - radius); y <= my + radius; y++) {
          for (let x = Math.floor(mx - radius); x <= mx + radius; x++) {
            const [u, v] = [(x + 0.5 - mx) / radius, (y + 0.5 - my) / radius];
            const inside = u * u + v * v;
            if (inside > 1) continue;
            const lit = 1 + (-u * 0.5 - v * 0.6) * 0.35 - inside * 0.3;
            // One number for the grain and for whether this is a bright tip
            const roll = hash32(x, y, seed + 17);
            const bright = roll >>> 16 < 0.02 * 65536 ? 0.3 : 0;
            toned(base, tone * lit + ((roll & 0xffff) / 65536 - 0.5) * 0.1 + bright, color);
            put(x, y, color[0] + tint * 16, color[1], color[2] - tint * 8, 0.9);
          }
        }
      }
    }
  }
  // The mean back to the measured colour, so that the round is still of that colour
  const mean = [r, g, b].map((channel) => channel.reduce((sum, value) => sum + value, 0) / size);
  const pixels = new Uint8ClampedArray(size * 4);
  for (let at = 0; at < size; at++) {
    pixels[at * 4] = r[at] + base[0] - mean[0];
    pixels[at * 4 + 1] = g[at] + base[1] - mean[1];
    pixels[at * 4 + 2] = b[at] + base[2] - mean[2];
    pixels[at * 4 + 3] = 255;
  }
  return pixels;
}
