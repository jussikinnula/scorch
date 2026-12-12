import { Scenery } from "../../shared/protocol";
import { createRandom } from "../../shared/sim/random";
import { DIRT_VARIANT, dirtPalette, dirtShades, DirtVariant, hasSurface, hasTexture } from "./dirtTexture";
import { MOUNTAIN_PALETTES, mountainShades } from "./mountainPicture";

/** The height of the playing area of the original in 640x480, to which its skies were measured. */
const ORIGINAL_HEIGHT = 440;

/** The flat dirt colours of the original, one of which a round draws. */
export const DIRT_COLORS = ["#d7d7be", "#9a6545", "#51fb51", "#248e24", "#db9271", "#92db71"];

/**
 * The dirt colour of a round. The server draws one of five palettes, whose names are from before the
 * colours of the original were measured; the original has six colours, so the colour is drawn from
 * the seed of the round instead, the same on every screen, and the protocol stays as it was.
 */
export function dirtColor(scenery: Pick<Scenery, "seed">) {
  // A generator of its own, so that the details of the sky do not change the colour
  const random = createRandom(scenery.seed ^ 0x5eed);
  return DIRT_COLORS[Math.floor(random() * DIRT_COLORS.length)];
}

/** How many of the Sunset skies have a sun: our own value, as the original has it in some of them. */
export const SUN_CHANCE = 0.5;

/** The bands of the Sunset sky of the original, from the top: where each starts (in its 440 rows) and its colour. */
const SUNSET: [number, string][] = [
  [0, "#2c2c8a"],
  [1, "#343496"],
  [16, "#3838a2"],
  [32, "#4545ae"],
  [47, "#4d4dbe"],
  [63, "#5151cb"],
  [79, "#5959d7"],
  [94, "#6565e3"],
  [110, "#6d6def"],
  [126, "#7575ff"],
  [141, "#8271eb"],
  [157, "#8e6ddb"],
  [173, "#9e69cb"],
  [188, "#aa65b6"],
  [204, "#ba61a6"],
  [220, "#c75d96"],
  [235, "#d35982"],
  [251, "#e35571"],
  [266, "#ef5161"],
  [282, "#ff5151"],
  [298, "#ff6149"],
  [313, "#ff7141"],
  [329, "#fb8234"],
  [345, "#ff962c"],
  // The terrain covered the rest when it was measured: these go on as the bands above
  [360, "#ffa624"],
  [376, "#ffb21c"],
  [392, "#ffc314"],
  [407, "#ffd30c"],
  [423, "#ffe304"]
];

function hex(red: number, green: number, blue: number) {
  return `rgb(${Math.round(red)}, ${Math.round(green)}, ${Math.round(blue)})`;
}

/** Fills the sky with horizontal bands, each from its row (of the original's 440) to the next. */
function drawBands(
  context: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  bands: [number, string][]
) {
  const unit = height / ORIGINAL_HEIGHT;
  bands.forEach(([row, color], i) => {
    const from = Math.floor(top + row * unit);
    const to = i + 1 < bands.length ? Math.floor(top + bands[i + 1][0] * unit) : Math.ceil(top + height);
    context.fillStyle = color;
    context.fillRect(left, from, width, to - from);
  });
}

/**
 * The cave of the Cavern sky, as measured from the original: bands of the colour of the dirt, darkest in the middle of
 * the field, where they are 0.16 of it, and lighter by as much in each band towards the top and the bottom, where they
 * are about 0.82 of it. A band is about 7.7 rows of the original high.
 */
export const CAVE_BAND = ORIGINAL_HEIGHT / 57;
export const CAVE_DARKEST = 0.16;
export const CAVE_LIGHTEST = 0.82;

/** The bands of the cave for the colour of the dirt (#rrggbb): where each starts (in the 440 rows of the original) and its colour. */
export function caveBands(dirt: string): [number, string][] {
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(dirt.slice(at, at + 2), 16));
  const middle = ORIGINAL_HEIGHT / 2;
  const bands: [number, string][] = [];
  for (let band = 0; band < Math.round(ORIGINAL_HEIGHT / CAVE_BAND); band++) {
    const row = band * CAVE_BAND;
    const away = Math.min(middle, Math.abs(row + CAVE_BAND / 2 - middle));
    const shade = CAVE_DARKEST + ((CAVE_LIGHTEST - CAVE_DARKEST) * away) / middle;
    bands.push([row, hex(red * shade, green * shade, blue * shade)]);
  }
  return bands;
}

/** How wide the field of the original is, in its pixels. */
const ORIGINAL_WIDTH = 635;
/** How far apart the crests and the hollows of the edge of the storm cloud are, in pixels of the original: 35 to 50 there. */
const CLOUD_WAVE = 42;

/**
 * How many rows deep the cloud of a storm is at each column of the original's field. As measured from
 * the original, the edge is a gentle wave between 17 and 28 rows down, with a crest or a hollow every
 * 35 to 50 pixels, and it never steps more than a row from a column to the next.
 */
export function stormEdge(random: () => number, columns = ORIGINAL_WIDTH): number[] {
  const knots = Array.from({ length: Math.ceil(columns / CLOUD_WAVE) + 2 }, () => 17 + random() * 11);
  return Array.from({ length: columns }, (_, x) => {
    const at = x / CLOUD_WAVE;
    const i = Math.floor(at);
    // Eased from one knot to the next, so that the edge is level at each of them
    const ease = (1 - Math.cos((at - i) * Math.PI)) / 2;
    return Math.round(knots[i] + (knots[i + 1] - knots[i]) * ease);
  });
}

/** Draws the sky of the round as the original does and returns the colour of its dirt. */
export function drawScenery(
  context: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  scenery: Scenery = { sky: "sunset", ground: "earth", seed: 0 }
) {
  const { sky, seed } = scenery;
  const random = createRandom(seed);
  const unit = height / ORIGINAL_HEIGHT;

  if (sky === "black") {
    // Everything is black, as in the original
    context.fillStyle = "#000";
    context.fillRect(left, top, width, height);
  } else if (sky === "plain") {
    context.fillStyle = "#24247d";
    context.fillRect(left, top, width, height);
  } else if (sky === "shaded") {
    // From pure blue, 4 lighter every 15.5 rows, to #7575ff at the bottom
    const bands: [number, string][] = [];
    for (let i = 0; i * 15.5 < ORIGINAL_HEIGHT; i++) bands.push([i * 15.5, hex(i * 4, i * 4, 255)]);
    drawBands(context, left, top, width, height, bands);
  } else if (sky === "stars") {
    context.fillStyle = "#141428";
    context.fillRect(left, top, width, height);
    // Grey points of any shade, as in the original: 35 in a thousand pixels at the top, and fewer down
    // to a quarter of that at the bottom
    const candidates = Math.round(((width * height) / unit ** 2) * 0.035);
    const size = Math.max(1, Math.round(unit));
    for (let i = 0; i < candidates; i++) {
      const x = Math.floor(left + random() * width);
      const depth = random();
      const brightness = random();
      if (random() > 1 - 0.75 * depth) continue;
      const grey = 0x1c + Math.floor(brightness * (0xd0 - 0x1c));
      context.fillStyle = hex(grey, grey, grey);
      context.fillRect(x, Math.floor(top + depth * height), size, size);
    }
  } else if (sky === "sunset") {
    drawBands(context, left, top, width, height, SUNSET);
    // A yellow sun half set in the middle of the bottom, as wide as half the field is high. The
    // original has it in some of its sunsets only: half of ours have it
    if (random() < SUN_CHANCE) {
      context.fillStyle = "#ffff00";
      context.beginPath();
      context.arc(left + width / 2, top + height, 215 * unit, Math.PI, 2 * Math.PI);
      context.fill();
    }
  } else if (sky === "cavern") {
    // The cave between the ceiling and the ground, in the colour of the dirt
    drawBands(context, left, top, width, height, caveBands(dirtColor(scenery)));
  } else {
    // Storm: from #20209a, 4 darker every 49 rows, to #000079
    const bands: [number, string][] = [];
    for (let i = 0; i * 49 < ORIGINAL_HEIGHT; i++) bands.push([i * 49, hex(32 - i * 4, 32 - i * 4, 154 - i * 4)]);
    drawBands(context, left, top, width, height, bands);
    // A band of cloud at the top, black at the edge of the field and lighter by 8 every 2 rows down to its
    // edge, which is a gentle wave in steps of a pixel of the original
    const edge = stormEdge(random);
    const column = width / edge.length;
    for (let row = 0; row < 28; row += 2) {
      const grey = Math.min(0x61, row * 4);
      context.fillStyle = hex(grey, grey, grey);
      context.beginPath();
      context.moveTo(left, Math.floor(top + row * unit));
      let before = -1;
      edge.forEach((depth, i) => {
        const y = Math.max(row, Math.min(depth, row + 2));
        if (y === before) return;
        // A step: across at the old depth, then down or up to the new one
        const x = Math.floor(left + i * column);
        if (before >= 0) context.lineTo(x, Math.floor(top + before * unit));
        context.lineTo(x, Math.floor(top + y * unit));
        before = y;
      });
      context.lineTo(left + width, Math.floor(top + before * unit));
      context.lineTo(left + width, Math.floor(top + row * unit));
      context.fill();
    }
  }
  return dirtColor(scenery);
}

/** The pictures of the dirt that were made, by their mountain or colour, seed and size: a picture is made once for a round. */
const pictures = new Map<string, HTMLCanvasElement>();

/**
 * The picture of the dirt of a round, a pixel of the original to two of the field, or null where it cannot be drawn:
 * the scanned mountain of the round, or else the texture of its flat colour. It is drawn where there is dirt. With
 * `surface`, the picture of the band under the surface of the dirt, or null where the dirt has none (SURFACE_DEPTH).
 * The texture is drawn as `variant` (DIRT_VARIANTS); there is no picture of the flat colour, which is filled instead.
 */
export function dirtPicture(
  scenery: Pick<Scenery, "mountain" | "seed">,
  width: number,
  height: number,
  surface = false,
  variant: DirtVariant = DIRT_VARIANT
) {
  if (typeof document === "undefined") return null;
  const [columns, rows] = [Math.ceil(width / 2), Math.ceil(height / 2)];
  const { mountain, seed } = scenery;
  const color = mountain ? "" : dirtColor(scenery);
  if (!mountain && !hasTexture(variant)) return null;
  if (surface && (mountain || !hasSurface(color, variant))) return null;
  const key = `${mountain ?? `${color} ${variant}`} ${seed} ${columns} ${rows}${surface ? " surface" : ""}`;
  const made = pictures.get(key);
  if (made) return made;
  const canvas = document.createElement("canvas");
  canvas.width = columns;
  canvas.height = rows;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const palette = mountain
    ? MOUNTAIN_PALETTES[mountain].map((color) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16)))
    : dirtPalette(color);
  const shades = mountain
    ? mountainShades(mountain, seed, columns, rows)
    : dirtShades(color, seed, columns, rows, surface, variant);
  const image = context.createImageData(columns, rows);
  for (let at = 0; at < shades.length; at++) image.data.set([...palette[shades[at]], 255], at * 4);
  context.putImageData(image, 0, 0);
  // Only the pictures of the latest rounds are kept, and those of the page #/ground
  if (pictures.size > 64) pictures.delete(pictures.keys().next().value!);
  pictures.set(key, canvas);
  return canvas;
}
