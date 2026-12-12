/**
 * The texture of the dirt of the flat colours. The original paints such dirt in one flat colour (docs/ORIGINAL.md,
 * "The dirt is of one flat colour"); next to the tanks of SCORCH that looks bare, so the dirt is given a small pattern
 * of a few shades of its colour, in pixels of the original, which tells what it is: sand, earth, clay or grass. The
 * texture is our own. The colour that the pattern is mostly of is the measured one, so that a round is still "the
 * brown round" or "the green round".
 *
 * The pattern is fixed to the field: each pixel of it comes from where it is and from the seed of the round, the same
 * on every screen, and it does not move when the dirt is carved or falls. Only whole-number arithmetic is used, which
 * every browser computes alike.
 */

/** What each of the flat colours of the original is drawn as. */
export type DirtKind = "sand" | "earth" | "clay" | "grass";

/** The kind of each of the flat colours of the original (DIRT_COLORS in Scenery.ts). */
export const DIRT_KINDS: Record<string, DirtKind> = {
  "#d7d7be": "sand",
  "#9a6545": "earth",
  "#51fb51": "grass",
  "#248e24": "grass",
  "#db9271": "clay",
  "#92db71": "grass"
};

/** The shades of the texture, by their place in the palette: the measured colour first. */
export const BASE = 0;
const LIGHT = 1;
const DARK = 2;
const DARKER = 3;

/** How much lighter and darker the shades are than the measured colour: our own values. */
// They are close to it, so that the dirt stays calm at a glance and of its colour, as in the original
const LIGHTER_BY = 0.12;
const DARK_BY = 0.9;
const DARKER_BY = 0.8;

/** The four shades of the texture of a colour (#rrggbb), as [red, green, blue]: the colour itself, lighter, darker and darkest. */
export function dirtPalette(color: string): [number, number, number][] {
  const base = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
  const scaled = (by: number) => base.map((value) => Math.round(value * by)) as [number, number, number];
  return [
    base as [number, number, number],
    base.map((value) => Math.round(value + (255 - value) * LIGHTER_BY)) as [number, number, number],
    scaled(DARK_BY),
    scaled(DARKER_BY)
  ];
}

/** A number from 0 to 1 that looks random, for a pixel and the seed of the round. */
function hash(x: number, y: number, seed: number) {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(seed, 0x61c88647);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Sand: fine grains, a few lighter and darker ones in the pale sand. */
function sand(x: number, y: number, seed: number) {
  const grain = hash(x, y, seed);
  if (grain < 0.1) return LIGHT;
  if (grain < 0.19) return DARK;
  if (grain < 0.21) return DARKER;
  return BASE;
}

/** Earth: darker clods of uneven shapes, with lighter pebbles and dark grains here and there. */
function earth(x: number, y: number, seed: number) {
  // A clod is where a cell of either of two grids of different sizes and offsets is one: where they overlap, the
  // clods take shapes that are not rectangles and lie in no grid
  const first = hash(Math.floor(x / 4), Math.floor(y / 3), seed + 1);
  const second = hash(Math.floor((x + 2) / 3), Math.floor((y + 1) / 4), seed + 8);
  const grain = hash(x, y, seed);
  if ((first < 0.12 || second < 0.12) && grain < 0.75) return DARK;
  if (grain < 0.05) return LIGHT;
  if (grain < 0.1) return DARKER;
  return BASE;
}

/** Clay: thin layers lying a little askew, some lighter and some darker, with a few grains. */
function clay(x: number, y: number, seed: number) {
  // The layers rise and sink by a pixel or two over 16 columns, from heights at every 16th column
  const knot = Math.floor(x / 16);
  const [from, to] = [hash(knot, 0, seed + 2), hash(knot + 1, 0, seed + 2)];
  const along = x - knot * 16;
  const wave = Math.floor((from * (16 - along) + to * along) / 6);
  const layer = Math.floor((y + wave) / 3);
  const kind = hash(0, layer, seed + 3);
  const grain = hash(x, y, seed);
  // A layer is not of an even shade: some of its pixels keep the colour of the clay
  if (kind < 0.18 && grain < 0.75) return LIGHT;
  if (kind > 0.82 && grain < 0.75) return DARK;
  if (grain < 0.04) return DARKER;
  return BASE;
}

/** How tall the place of each blade of grass is, in pixels of the original: a blade lies somewhere in it, or none does. */
const BLADE_ROOM = 5;

/**
 * Blades of grass: short upright strokes of 1 to 3 pixels, darker than the grass, some with a lighter tip. Each column
 * of pixels has places for blades of its own, shifted up or down by a random amount, so that the blades of
 * neighbouring columns do not line up, and a blade lies in a place by chance, at a random height in it.
 */
function blades(x: number, y: number, seed: number, density: number, tips: number) {
  const shift = Math.floor(hash(x, 7, seed + 4) * BLADE_ROOM);
  const room = Math.floor((y + shift) / BLADE_ROOM);
  const chance = hash(x, room, seed + 5);
  if (chance >= density) return BASE;
  const length = 1 + Math.floor((chance / density) * 3);
  const start = Math.floor(hash(x, room, seed + 6) * (BLADE_ROOM - length + 1));
  const along = y + shift - room * BLADE_ROOM - start;
  if (along < 0 || along >= length) return BASE;
  return along === 0 && length > 1 && hash(x, room, seed + 7) < tips ? LIGHT : DARK;
}

/** Grass: a few blades here and there, quiet, all the way down. */
function grass(x: number, y: number, seed: number) {
  return blades(x, y, seed, 0.22, 0.3);
}

/** The grass just under the surface: blades close together, more of them with a lighter tip. */
function grassSurface(x: number, y: number, seed: number) {
  return blades(x, y, seed + 11, 0.9, 0.6);
}

type Pattern = (x: number, y: number, seed: number) => number;
const PATTERNS: Record<DirtKind, Pattern> = { sand, earth, clay, grass };
/** The kinds whose dirt is drawn otherwise in a band under its surface (SURFACE_DEPTH), and how. */
const SURFACE_PATTERNS: Partial<Record<DirtKind, Pattern>> = { grass: grassSurface };

/** How deep the band under the surface of the dirt is, in pixels of the original: our own value. */
export const SURFACE_DEPTH = 5;

/** Whether the dirt of a colour has a band of its own under its surface. */
export const hasSurface = (color: string) => SURFACE_PATTERNS[DIRT_KINDS[color]] !== undefined;

/**
 * The shade of each pixel of the texture of a colour, row by row, as its place in dirtPalette, for a field of columns
 * and rows of the original's pixels: of the body of the dirt, or of the band under its surface where it has one. The
 * band is fixed to the field too: only where it is shown follows the surface.
 */
export function dirtShades(color: string, seed: number, columns: number, rows: number, surface = false) {
  const kind = DIRT_KINDS[color] ?? "earth";
  const pattern = (surface && SURFACE_PATTERNS[kind]) || PATTERNS[kind];
  // The seed is in every pixel of the pattern, so that two rounds of the same colour differ
  const shades = new Uint8Array(columns * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) shades[y * columns + x] = pattern(x, y, seed | 0);
  }
  return shades;
}
