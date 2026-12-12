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
const LIGHTER_BY = 0.22;
const DARK_BY = 0.85;
const DARKER_BY = 0.7;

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

/** Earth: darker clods a few pixels across, with lighter pebbles and dark grains here and there. */
function earth(x: number, y: number, seed: number) {
  // The clods lie in a staggered grid, every other row of them shifted, so that they do not line up
  const row = Math.floor(y / 3);
  const clod = hash(Math.floor((x + (row & 1) * 2) / 4), row, seed + 1);
  const grain = hash(x, y, seed);
  if (clod < 0.22 && grain < 0.7) return DARK;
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

/**
 * A tuft of grass, from its top row down: the lighter tips of three blades that come together at the bottom. "L" is
 * lighter, "D" darker, "X" darkest, and "." leaves the colour of the grass.
 */
const TUFT = ["L.L.L", "D.D.D", ".DXD.", "..X.."];
/** How large the place of each tuft is, in pixels of the original: the tuft lies somewhere in it, or none does. */
const [TUFT_WIDTH, TUFT_HEIGHT] = [7, 6];

/** Grass: tufts of blades in a staggered grid, each at a place of its own in its cell, with a few dark grains. */
function grass(x: number, y: number, seed: number) {
  const cellX = Math.floor(x / TUFT_WIDTH);
  // Every other column of cells is lower by half a cell, so that the tufts do not lie in rows
  const lower = (cellX & 1) * (TUFT_HEIGHT >> 1);
  const cellY = Math.floor((y + lower) / TUFT_HEIGHT);
  const place = hash(cellX, cellY, seed + 4);
  const grain = hash(x, y, seed);
  if (place < 0.75) {
    // Where in its cell the tuft is: the cell leaves it two pixels to move in each direction
    const column = x - cellX * TUFT_WIDTH - Math.floor((place * 3) % 3);
    const row = y + lower - cellY * TUFT_HEIGHT - Math.floor((place * 9) % 3);
    const pixel = TUFT[row]?.[column];
    if (pixel === "L") return LIGHT;
    if (pixel === "D") return DARK;
    if (pixel === "X") return DARKER;
  }
  if (grain < 0.04) return DARKER;
  return BASE;
}

const PATTERNS: Record<DirtKind, (x: number, y: number, seed: number) => number> = { sand, earth, clay, grass };

/**
 * The shade of each pixel of the texture of a colour, row by row, as its place in dirtPalette, for a field of columns
 * and rows of the original's pixels.
 */
export function dirtShades(color: string, seed: number, columns: number, rows: number) {
  const pattern = PATTERNS[DIRT_KINDS[color] ?? "earth"];
  // The seed is in every pixel of the pattern, so that two rounds of the same colour differ
  const shades = new Uint8Array(columns * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) shades[y * columns + x] = pattern(x, y, seed | 0);
  }
  return shades;
}
