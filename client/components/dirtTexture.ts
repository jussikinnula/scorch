/**
 * The texture of the dirt of the flat colours. The original paints such dirt in one flat colour (docs/ORIGINAL.md,
 * "The dirt is of one flat colour"); next to the tanks of SCORCH that looks bare, so the dirt is given a few pixels of
 * other colours. The pattern is our own, but its colours are the original's: the measured colour of the round, which
 * most of the dirt keeps, and a few pixels of the original's other dirt colours and of the darker shades that its
 * Napalm darkens dirt to (five and four sixths of the colour). No shade is made up.
 *
 * The pattern is fixed to the field: each pixel of it comes from where it is and from the seed of the round, the same
 * on every screen, and it does not move when the dirt is carved or falls.
 */

/** How the dirt of a colour is textured: single pixels at random, or upright blades of grass. */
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
 * The other dirt colour of the original that goes with each colour, for a few pixels of it: the greens with each
 * other, and the brown, the salmon and the pale with each other.
 */
export const DIRT_ACCENTS: Record<string, string> = {
  "#d7d7be": "#9a6545",
  "#9a6545": "#db9271",
  "#51fb51": "#92db71",
  "#248e24": "#51fb51",
  "#db9271": "#d7d7be",
  "#92db71": "#51fb51"
};

/** The shades of the texture, by their place in the palette: the measured colour first. */
export const BASE = 0;
const ACCENT = 1;
const DARK = 2;
const DARKER = 3;

/**
 * The four shades of the texture of a colour (#rrggbb), as [red, green, blue]: the colour itself, the other dirt
 * colour that goes with it, and five and four sixths of the colour, the first two shades that Napalm darkens it to.
 */
export function dirtPalette(color: string): [number, number, number][] {
  const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];
  const base = rgb(color);
  const sixths = (n: number) => base.map((value) => Math.round((value * n) / 6)) as [number, number, number];
  return [base, rgb(DIRT_ACCENTS[color] ?? color), sixths(5), sixths(4)];
}

/** A number from 0 to 1 that looks random, for a pixel and the seed of the round. */
function hash(x: number, y: number, seed: number) {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(seed, 0x61c88647);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Single pixels at random: mostly of 5/6 of the colour, a few of the other dirt colour and of 4/6. */
function dither(x: number, y: number, seed: number) {
  const grain = hash(x, y, seed);
  if (grain < 0.05) return DARK;
  if (grain < 0.07) return ACCENT;
  if (grain < 0.08) return DARKER;
  return BASE;
}

/** How tall the place of each blade of grass is, in pixels of the original: a blade lies somewhere in it, or none does. */
const BLADE_ROOM = 5;

/**
 * Grass: short upright blades of 1 to 3 pixels of 5/6 of the green, some with a tip of the other green. Each column of
 * pixels has places for blades of its own, shifted up or down by a random amount, so that the blades of neighbouring
 * columns do not line up, and a blade lies in a place by chance, at a random height in it.
 */
function blades(x: number, y: number, seed: number) {
  const shift = Math.floor(hash(x, 7, seed + 4) * BLADE_ROOM);
  const room = Math.floor((y + shift) / BLADE_ROOM);
  const chance = hash(x, room, seed + 5);
  if (chance >= 0.2) return BASE;
  const length = 1 + Math.floor((chance / 0.2) * 3);
  const start = Math.floor(hash(x, room, seed + 6) * (BLADE_ROOM - length + 1));
  const along = y + shift - room * BLADE_ROOM - start;
  if (along < 0 || along >= length) return BASE;
  return along === 0 && length > 1 && hash(x, room, seed + 7) < 0.25 ? ACCENT : DARK;
}

const PATTERNS: Record<DirtTexture, (x: number, y: number, seed: number) => number> = { dither, blades };

/**
 * The shade of each pixel of the texture of a colour, row by row, as its place in dirtPalette, for a field of columns
 * and rows of the original's pixels.
 */
export function dirtShades(color: string, seed: number, columns: number, rows: number) {
  const pattern = PATTERNS[DIRT_TEXTURES[color] ?? "dither"];
  // The seed is in every pixel of the pattern, so that two rounds of the same colour differ
  const shades = new Uint8Array(columns * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) shades[y * columns + x] = pattern(x, y, seed | 0);
  }
  return shades;
}
