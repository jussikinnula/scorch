/**
 * The picture of the dirt (issue 275, chosen on a trial page as "Grains and stones"). The original paints dirt of the
 * flat colours in one colour (docs/ORIGINAL.md, "The dirt is of one flat colour"); SCORCH gives it a texture of its
 * own at the pixels of the field, in the colours of the original: most of the dirt keeps the measured colour of the
 * round, which wanders a little in patches and grains; a few pixels are of the other dirt colour that goes with it
 * and of the darker shades that Napalm darkens dirt to; and there are small stones. The greens were chosen on a
 * second trial page: the dark green is grass in tufts, the green is moss, and the light green is dithered as the
 * others. A scanned mountain is its picture (mountainPicture.ts) in smooth tones along its palette.
 *
 * The picture is fixed to the field: each pixel of it comes from where it is and from the seed of the round, the same
 * on every screen, and it does not move when the dirt is carved or falls.
 */
import type { Mountain } from "../../shared/protocol";
import { MOUNTAIN_PALETTES, mountainTones } from "./mountainPicture";

/** How the dirt of a colour is textured: single grains at random and stones, grass in tufts, or moss. */
export type DirtTexture = "dither" | "tufts" | "moss";

/**
 * The texture of each of the flat colours of the original (DIRT_COLORS in Scenery.ts), as chosen by comparing the
 * ways side by side: the dark green is grass in tufts, the green is moss, the others are dithered.
 */
export const DIRT_TEXTURES: Record<string, DirtTexture> = {
  "#d7d7be": "dither",
  "#9a6545": "dither",
  "#51fb51": "moss",
  "#248e24": "tufts",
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

/** How much the colour of dithered dirt wanders over patches of two sizes and from pixel to pixel. */
export const MOTTLE = 0.07;
export const GRAIN = 0.05;
/** Stones: by chance one in a square of this many pixels of the field, this often, and how large at most. */
const STONE_CELL = 14;
export const STONE_CHANCE = 0.28;
const STONE_SIZE = 2.4;
/** The side the stones are lit from: the left. */
const STONE_LIGHT = -1;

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

/** The noise of noiseField at a point, also outside a picture: for things that grow there into the picture. */
function noiseAt(x: number, y: number, cell: number, seed: number) {
  const [column, row] = [Math.floor(x / cell), Math.floor(y / cell)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [u, v] = [ease(x / cell - column), ease(y / cell - row)];
  const top = hash(column, row, seed) + (hash(column + 1, row, seed) - hash(column, row, seed)) * u;
  const bottom = hash(column, row + 1, seed) + (hash(column + 1, row + 1, seed) - hash(column, row + 1, seed)) * u;
  return top + (bottom - top) * v;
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
 * five sixths of the colour, 2 of the other colour and 1 of four sixths; the dark green and the green are grass and
 * moss instead (grassPixels).
 */
export function dirtPixels(color: string, seed: number, width: number, height: number) {
  const palette = dirtPalette(color);
  const texture = DIRT_TEXTURES[color] ?? "dither";
  if (texture !== "dither") return grassPixels(palette[0], seed, width, height, texture === "moss");
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const grain = hash32(x, y, seed) / 4294967296;
      const [r, g, b] = palette[grain < 0.05 ? 2 : grain < 0.07 ? 1 : grain < 0.08 ? 3 : 0];
      const at = (y * width + x) * 4;
      pixels[at] = r;
      pixels[at + 1] = g;
      pixels[at + 2] = b;
      pixels[at + 3] = 255;
    }
  }
  roughen(pixels, width, height, seed, MOTTLE);
  paintStones(pixels, width, height, palette, seed, STONE_LIGHT);
  return pixels;
}

/** How many steps from 0 to 1 the tones of a mountain are coloured in: too many to be seen apart. */
const TONE_STEPS = 1024;

/**
 * The colours of the tones from 0 to 1 along a palette, from its colour `low` to its colour `high`, each between its
 * two nearest colours: red, green and blue for each of TONE_STEPS + 1 steps.
 */
function alongPalette(palette: Rgb[], low: number, high: number) {
  const colors = new Float32Array((TONE_STEPS + 1) * 3);
  for (let step = 0; step <= TONE_STEPS; step++) {
    const at = low + (step / TONE_STEPS) * (high - low);
    const below = Math.min(high - 1, Math.floor(at));
    const part = at - below;
    for (let k = 0; k < 3; k++)
      colors[step * 3 + k] = palette[below][k] + (palette[below + 1][k] - palette[below][k]) * part;
  }
  return colors;
}

/**
 * The picture of a scanned mountain for a field of a size, a pixel of it to one of the field (chosen on the trial page
 * of issue 275 as "Smooth"): the face of the mountain (mountainTones), with a fine relief of grains and small knobs,
 * coloured along its palette between its 16 colours, as a photograph rather than a picture of 16 colours.
 */
export function mountainPixels(kind: Mountain, seed: number, width: number, height: number, grain = 0.04) {
  // The fine relief: grains and small knobs of rock, a little of each
  const fine = noiseField(width, height, 2, seed + 14);
  const middle = noiseField(width, height, 7, seed + 15);
  for (let at = 0; at < fine.length; at++) fine[at] = grain ? fine[at] * 0.4 + middle[at] * 0.6 : 0.5;
  const { tones, snow } = mountainTones(kind, seed, width, height, fine);
  const palette = MOUNTAIN_PALETTES[kind].map(rgb);
  const top = palette.length - 1;
  // Under snow the rock takes the darker colours and the snow the lighter ones, so its shadows are blue-grey
  const rock = alongPalette(palette, 0, kind === "snow" ? 10 : top);
  const cover = alongPalette(palette, 5, top);
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      const tone = tones[at] + (hash32(x, y, seed + 13) / 4294967296 - 0.5) * grain;
      const step = Math.round(Math.min(1, Math.max(0, tone)) * TONE_STEPS) * 3;
      // Rock, snow, or between the two at the edge of the snow
      const white = kind === "snow" ? snow[at] : 0;
      for (let k = 0; k < 3; k++)
        pixels[at * 4 + k] =
          white <= 0
            ? rock[step + k]
            : white >= 1
              ? cover[step + k]
              : rock[step + k] + (cover[step + k] - rock[step + k]) * white;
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

/** How far the colours of grass are moved so that it is of its measured colour as a whole, by its colour and kind. */
const grassShifts = new Map<string, number[]>();

/**
 * The picture of grass of a colour, chosen on the trial page of issue 275: of the dark green, a short lawn with tufts
 * of longer, bent blades; of the green, moss of small round cushions. Either is lighter and darker in large patches,
 * and lit from the upper left and at the tips. Its colours are then moved so that its mean is the measured colour:
 * by as much as the mean of a small picture of it is off, the same for every field, so that the picture of a part of
 * a field is that part of the picture of the whole.
 */
function grassPixels(base: Rgb, seed: number, width: number, height: number, moss: boolean) {
  const key = `${base} ${moss}`;
  let shift = grassShifts.get(key);
  if (!shift) {
    const [r, g, b] = grassColors(base, 0, 160, 90, moss);
    const mean = [0, 0, 0];
    for (let at = 0; at < r.length; at++) {
      mean[0] += r[at];
      mean[1] += g[at];
      mean[2] += b[at];
    }
    shift = mean.map((sum, k) => base[k] - sum / r.length);
    grassShifts.set(key, shift);
  }
  const [r, g, b] = grassColors(base, seed, width, height, moss);
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let at = 0; at < r.length; at++) {
    pixels[at * 4] = r[at] + shift[0];
    pixels[at * 4 + 1] = g[at] + shift[1];
    pixels[at * 4 + 2] = b[at] + shift[2];
    pixels[at * 4 + 3] = 255;
  }
  return pixels;
}

/** The colours of grass (grassPixels) before they are moved to the measured colour: red, green and blue. */
function grassColors(base: Rgb, seed: number, width: number, height: number, moss: boolean) {
  const size = width * height;
  const [r, g, b] = [new Float32Array(size), new Float32Array(size), new Float32Array(size)];
  const patches = noiseField(width, height, 26, seed + 11);
  // The ground under the blades or between the cushions: darker, and wandering in patches (small ones too under
  // the blades; between the cushions it is too little seen for them)
  const small = moss ? null : noiseField(width, height, 6, seed + 12);
  for (let at = 0; at < size; at++) {
    // Always darker than the colour, so only towards black
    const by = 0.58 + (patches[at] - 0.5) * 0.25 + (small ? (small[at] - 0.5) * 0.15 : 0);
    r[at] = base[0] * by;
    g[at] = base[1] * by;
    b[at] = base[2] * by;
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
  // The patch where a blade or a cushion grows from, which may be outside the picture
  const patchAt = (x: number, y: number) => noiseAt(x, y, 26, seed + 11);
  if (!moss) {
    // A lawn of short blades, one for every few pixels, row by row from the top, so that the lower ones cover the
    // roots of those above
    const room = 3;
    for (let cy = -2; cy * room < height + 6; cy++) {
      for (let cx = -2; cx * room < width + 2; cx++) {
        const x = cx * room + random(cx, cy, 0) * room;
        const y = cy * room + random(cx, cy, 1) * room;
        const patch = patchAt(x, y);
        const length = 1.5 + random(cx, cy, 2) * 2.5 + patch * 1.5;
        const lean = (random(cx, cy, 3) - 0.5) * 0.9;
        const bend = (random(cx, cy, 4) - 0.5) * 0.8;
        const tone = 0.75 + random(cx, cy, 5) * 0.5 + (patch - 0.5) * 0.4;
        blade(x, y, length, lean, bend, tone, random(cx, cy, 6) - 0.5);
      }
    }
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
  } else {
    // Moss: small round cushions close together, row by row from the top, each lit from the upper left and darker
    // where it meets the next, with a few bright tips
    const cell = 3;
    for (let cy = -2; cy * cell < height + 4; cy++) {
      for (let cx = -2; cx * cell < width + 4; cx++) {
        const mx = cx * cell + random(cx, cy, 60) * cell;
        const my = cy * cell + random(cx, cy, 61) * cell;
        const radius = 1.4 + random(cx, cy, 62) * 1.8;
        const patch = patchAt(mx, my);
        const tone = 0.8 + random(cx, cy, 63) * 0.35 + (patch - 0.5) * 0.4;
        const tint = random(cx, cy, 64) - 0.5;
        const top = Math.max(0, Math.floor(my - radius));
        const bottom = Math.min(height - 1, Math.floor(my + radius));
        for (let y = top; y <= bottom; y++) {
          const v = (y + 0.5 - my) / radius;
          // Only the pixels of the row inside the cushion
          const half = Math.sqrt(Math.max(0, 1 - v * v)) * radius;
          const left = Math.max(0, Math.ceil(mx - half - 0.5));
          const right = Math.min(width - 1, Math.floor(mx + half - 0.5));
          for (let x = left; x <= right; x++) {
            const u = (x + 0.5 - mx) / radius;
            const inside = u * u + v * v;
            if (inside > 1) continue;
            const lit = 1 + (-u * 0.5 - v * 0.6) * 0.35 - inside * 0.3;
            // One number for the grain and for whether this is a bright tip
            const roll = hash32(x, y, seed + 17);
            const by = tone * lit + ((roll & 0xffff) / 65536 - 0.5) * 0.1 + (roll >>> 16 < 0.02 * 65536 ? 0.3 : 0);
            const at = y * width + x;
            // Lit and darkened by a part (as toned): towards black below one, towards white above it
            if (by <= 1) {
              r[at] += (base[0] * by + tint * 16 - r[at]) * 0.9;
              g[at] += (base[1] * by - g[at]) * 0.9;
              b[at] += (base[2] * by - tint * 8 - b[at]) * 0.9;
            } else {
              const towards = Math.min(1, (by - 1) * 0.8);
              r[at] += (base[0] + (255 - base[0]) * towards + tint * 16 - r[at]) * 0.9;
              g[at] += (base[1] + (255 - base[1]) * towards - g[at]) * 0.9;
              b[at] += (base[2] + (255 - base[2]) * towards - tint * 8 - b[at]) * 0.9;
            }
          }
        }
      }
    }
  }
  return [r, g, b];
}
