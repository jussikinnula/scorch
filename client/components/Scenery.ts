import { Mountain, Scenery } from "../../shared/protocol";
import { createRandom } from "../../shared/sim/random";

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

/**
 * The shades of the pictures of the scanned mountains, from the darkest: eight for each kind, as the pictures of the
 * original have sixteen colours. Our own colours, after its rock (browns and greys in layers), its ice (pale blues)
 * and its rock under snow (greys and white).
 */
export const MOUNTAIN_PALETTES: Record<Mountain, string[]> = {
  rock: ["#2e2620", "#4a3d33", "#5f5044", "#75655a", "#8a7a6c", "#a39383", "#bdae9d", "#d6cab8"],
  ice: ["#2f4f5a", "#4a6e78", "#658b93", "#82a6ab", "#9fbfc2", "#bcd6d6", "#d6e8e6", "#eef8f6"],
  snow: ["#2c2c30", "#45454a", "#5e5e63", "#78787c", "#939397", "#c8ccd4", "#e2e6ec", "#ffffff"]
};

/** A number from 0 to 1 for a point of a grid, the same for the same point and seed. */
function hash(x: number, y: number, seed: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth noise from 0 to 1: values at the points of a grid, joined smoothly. */
function noise(x: number, y: number, seed: number) {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - ix, y - iy];
  const [sx, sy] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  const top = hash(ix, iy, seed) + (hash(ix + 1, iy, seed) - hash(ix, iy, seed)) * sx;
  const bottom = hash(ix, iy + 1, seed) + (hash(ix + 1, iy + 1, seed) - hash(ix, iy + 1, seed)) * sx;
  return top + (bottom - top) * sy;
}

/** Noise with detail: three layers, each half as wide and half as strong as the one before. */
function detailed(x: number, y: number, seed: number) {
  return (noise(x, y, seed) * 4 + noise(x * 2, y * 2, seed + 1) * 2 + noise(x * 4, y * 4, seed + 2)) / 7;
}

/**
 * The shade of a pixel of the original (two of the field each way) of the picture of a scanned mountain: an index
 * of its palette. The picture is fixed to the field, as in the original, where dirt that falls takes the colour of
 * the picture where it lands (docs/ORIGINAL.md, "Scanned mountains"). It is the same on every screen.
 *
 * @param rows How many pixels of the original the field is high: the snow lies thicker higher up.
 */
export function mountainShade(kind: Mountain, seed: number, x: number, y: number, rows: number) {
  const base = detailed(x / 40, y / 40, seed);
  // Streaks down the faces of the rock, which are narrow and tall
  const streaks = noise(x / 3, y / 50, seed + 7) - 0.5;
  let value: number;
  if (kind === "rock") {
    // Layers of rock, bent a little
    const layers = Math.sin((y + 40 * noise(x / 90, 0.5, seed + 11)) / 4.5) * 0.18;
    value = base + layers + streaks * 0.35;
  } else if (kind === "ice") {
    value = 0.2 + detailed(x / 70, y / 70, seed + 3) * 0.9 + streaks * 0.3;
  } else {
    // Grey rock, under snow that lies thicker higher up
    const snow = detailed(x / 25, y / 25, seed + 5) + 0.9 * (1 - y / rows) - 0.75;
    value = snow > 0 ? 0.72 + snow * 1.2 : base * 0.75 + streaks * 0.4;
  }
  const shades = MOUNTAIN_PALETTES[kind].length;
  return Math.min(shades - 1, Math.max(0, Math.floor(value * shades)));
}

/** The pictures of the mountains that were made, by their kind, seed and size: a picture is made once for a round. */
const pictures = new Map<string, HTMLCanvasElement>();

/**
 * The picture of the dirt of a round with a scanned mountain, a pixel of the original to two of the field, or null
 * where it cannot be drawn. It is drawn where there is dirt.
 */
export function mountainPicture(scenery: Pick<Scenery, "mountain" | "seed">, width: number, height: number) {
  if (!scenery.mountain || typeof document === "undefined") return null;
  const [columns, rows] = [Math.ceil(width / 2), Math.ceil(height / 2)];
  const key = `${scenery.mountain} ${scenery.seed} ${columns} ${rows}`;
  const made = pictures.get(key);
  if (made) return made;
  const canvas = document.createElement("canvas");
  canvas.width = columns;
  canvas.height = rows;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const palette = MOUNTAIN_PALETTES[scenery.mountain].map((color) =>
    [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16))
  );
  const image = context.createImageData(columns, rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const [red, green, blue] = palette[mountainShade(scenery.mountain, scenery.seed, x, y, rows)];
      const at = (y * columns + x) * 4;
      image.data.set([red, green, blue, 255], at);
    }
  }
  context.putImageData(image, 0, 0);
  // Only the picture of the latest rounds is kept
  if (pictures.size > 4) pictures.delete(pictures.keys().next().value!);
  pictures.set(key, canvas);
  return canvas;
}
