/**
 * The texture of the dirt of the flat colours. The original paints such dirt in one flat colour (docs/ORIGINAL.md,
 * "The dirt is of one flat colour"); next to the tanks of SCORCH that looks bare, so the dirt can be given a small
 * pattern in pixels of the original that tells what it is: sand, earth, clay or grass. The pattern is our own, but
 * its colours are the original's: the measured colour of the round, which most of the dirt keeps, and a few pixels of
 * the original's other dirt colours and of the darker shades that its Napalm darkens dirt to (five and four sixths of
 * the colour). No shade is made up.
 *
 * There are several ways of drawing it (DIRT_VARIANTS), so that they can be compared side by side on the page
 * #/ground; the game draws DIRT_VARIANT. When one has been chosen, the others are to be removed.
 *
 * The pattern is fixed to the field: each pixel of it comes from where it is and from the seed of the round, the same
 * on every screen, and it does not move when the dirt is carved or falls.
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

/** The ways of drawing the texture that can be compared on the page #/ground. */
export type DirtVariant = "flat" | "dither" | "strokes" | "surface";

/** The ways of drawing the texture, with the short name and the description that the page #/ground shows. */
export const DIRT_VARIANTS: { id: DirtVariant; name: string; about: string }[] = [
  { id: "flat", name: "A: flat", about: "The measured colour alone, as in the original." },
  {
    id: "dither",
    name: "B: dither",
    about: "Single pixels at random: 5/6 of the colour, and a few of the other dirt colour and of 4/6."
  },
  {
    id: "strokes",
    name: "C: strokes",
    about:
      "A pattern for each kind at low density: blades of grass, clods and pebbles of earth, layers of clay, grains of sand. In 5/6 and 4/6 of the colour and the other dirt colour."
  },
  {
    id: "surface",
    name: "D: surface",
    about: "As C, with the grass thicker in a band just under the surface, which follows craters."
  }
];

/** The way the game draws the texture, until one has been chosen on the page #/ground. */
export const DIRT_VARIANT: DirtVariant = "surface";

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

/** Any kind, B: single pixels at random, mostly of 5/6 of the colour. */
function dither(x: number, y: number, seed: number) {
  const grain = hash(x, y, seed);
  if (grain < 0.05) return DARK;
  if (grain < 0.07) return ACCENT;
  if (grain < 0.08) return DARKER;
  return BASE;
}

/** Sand: fine grains of 5/6 of the pale, and a few brown ones. */
function sand(x: number, y: number, seed: number) {
  const grain = hash(x, y, seed);
  if (grain < 0.07) return DARK;
  if (grain < 0.09) return ACCENT;
  return BASE;
}

/** Earth: clods of 5/6 of the brown of uneven shapes, with a few salmon pebbles and grains of 4/6. */
function earth(x: number, y: number, seed: number) {
  // A clod is where a cell of either of two grids of different sizes and offsets is one: where they overlap, the
  // clods take shapes that are not rectangles and lie in no grid
  const first = hash(Math.floor(x / 4), Math.floor(y / 3), seed + 1);
  const second = hash(Math.floor((x + 2) / 3), Math.floor((y + 1) / 4), seed + 8);
  const grain = hash(x, y, seed);
  if ((first < 0.1 || second < 0.1) && grain < 0.7) return DARK;
  if (grain < 0.03) return ACCENT;
  if (grain < 0.06) return DARKER;
  return BASE;
}

/** Clay: thin layers lying a little askew, some of 5/6 of the salmon and some speckled with the pale. */
function clay(x: number, y: number, seed: number) {
  // The layers rise and sink by a pixel or two over 16 columns, from heights at every 16th column
  const knot = Math.floor(x / 16);
  const [from, to] = [hash(knot, 0, seed + 2), hash(knot + 1, 0, seed + 2)];
  const along = x - knot * 16;
  const wave = Math.floor((from * (16 - along) + to * along) / 6);
  const layer = Math.floor((y + wave) / 3);
  const kind = hash(0, layer, seed + 3);
  const grain = hash(x, y, seed);
  // A layer is not of an even shade: many of its pixels keep the colour of the clay
  if (kind < 0.15 && grain < 0.4) return ACCENT;
  if (kind > 0.82 && grain < 0.6) return DARK;
  if (grain < 0.03) return DARKER;
  return BASE;
}

/** How tall the place of each blade of grass is, in pixels of the original: a blade lies somewhere in it, or none does. */
const BLADE_ROOM = 5;

/**
 * Blades of grass: short upright strokes of 1 to 3 pixels of 5/6 of the green, some with a tip of the other green.
 * Each column of pixels has places for blades of its own, shifted up or down by a random amount, so that the blades
 * of neighbouring columns do not line up, and a blade lies in a place by chance, at a random height in it.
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
  return along === 0 && length > 1 && hash(x, room, seed + 7) < tips ? ACCENT : DARK;
}

/** Grass: a few blades here and there, quiet, all the way down. */
function grass(x: number, y: number, seed: number) {
  return blades(x, y, seed, 0.2, 0.25);
}

/** The grass just under the surface: blades close together, more of them with a tip of the other green. */
function grassSurface(x: number, y: number, seed: number) {
  return blades(x, y, seed + 11, 0.85, 0.5);
}

type Pattern = (x: number, y: number, seed: number) => number;
const PATTERNS: Record<DirtKind, Pattern> = { sand, earth, clay, grass };
/** The kinds whose dirt is drawn otherwise in a band under its surface (SURFACE_DEPTH) in the variant D, and how. */
const SURFACE_PATTERNS: Partial<Record<DirtKind, Pattern>> = { grass: grassSurface };

/** How deep the band under the surface of the dirt is, in pixels of the original: our own value. */
export const SURFACE_DEPTH = 5;

/** Whether the dirt is drawn with a texture at all in a variant: the variant A is the flat colour. */
export const hasTexture = (variant: DirtVariant = DIRT_VARIANT) => variant !== "flat";

/** Whether the dirt of a colour has a band of its own under its surface in a variant. */
export const hasSurface = (color: string, variant: DirtVariant = DIRT_VARIANT) =>
  variant === "surface" && SURFACE_PATTERNS[DIRT_KINDS[color]] !== undefined;

/**
 * The shade of each pixel of the texture of a colour, row by row, as its place in dirtPalette, for a field of columns
 * and rows of the original's pixels: of the body of the dirt, or of the band under its surface where it has one. The
 * band is fixed to the field too: only where it is shown follows the surface.
 */
export function dirtShades(
  color: string,
  seed: number,
  columns: number,
  rows: number,
  surface = false,
  variant: DirtVariant = DIRT_VARIANT
) {
  const kind = DIRT_KINDS[color] ?? "earth";
  const pattern: Pattern =
    variant === "flat"
      ? () => BASE
      : variant === "dither"
        ? dither
        : (surface && hasSurface(color, variant) && SURFACE_PATTERNS[kind]) || PATTERNS[kind];
  // The seed is in every pixel of the pattern, so that two rounds of the same colour differ
  const shades = new Uint8Array(columns * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) shades[y * columns + x] = pattern(x, y, seed | 0);
  }
  return shades;
}
