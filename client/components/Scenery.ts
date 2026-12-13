import { Scenery } from "../../shared/protocol";
import { createRandom } from "../../shared/sim/random";
import { dirtPalette, dirtShades } from "./dirtTexture";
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
 * How a sky is drawn (issue 234): as the original draws it, in bands of whole colours, or smoothed. The smoothed ways
 * are a trial on the page #/skies until one is chosen; the game draws the original's. Smoothed, the measured colours
 * stay at the places where they were measured: only the steps between them go.
 */
export interface SkyLook {
  /** The bands of Shaded, Sunset, Stormy and the Cavern: kept, a smooth gradient through them, or that gradient lightly dithered. */
  bands: "kept" | "smooth" | "dithered";
  /** The cloud of a storm: in steps of pixels of the original, or a smooth wave with a hard edge, a soft edge, or a soft and textured one. */
  cloud: "steps" | "hard" | "soft" | "textured";
}

/** The sky as the original draws it. */
export const ORIGINAL_LOOK: SkyLook = { bands: "kept", cloud: "steps" };

/** The red, green and blue of #rrggbb or rgb(r, g, b). */
function channels(color: string): number[] {
  if (color.startsWith("#")) return [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
  return color.match(/\d+/g)!.slice(0, 3).map(Number);
}

/**
 * The stops of a smooth gradient through bands: the colour of each band at its middle, in parts of the height of the
 * sky, and the first and the last colour also at the top and the bottom, so that the ends are as in the bands.
 */
export function bandStops(bands: [number, string][]): [number, string][] {
  const middles = bands.map(([row, color], i): [number, string] => {
    const end = i + 1 < bands.length ? bands[i + 1][0] : ORIGINAL_HEIGHT;
    return [(row + end) / 2 / ORIGINAL_HEIGHT, color];
  });
  return [[0, bands[0][1]], ...middles, [1, bands.at(-1)![1]]];
}

/** The colour of a gradient at a place (in parts of its height), as a red, a green and a blue that are not rounded. */
export function colorAt(stops: [number, string][], at: number): number[] {
  const next = stops.findIndex(([place]) => place > at);
  if (next <= 0) return channels(stops[next === 0 ? 0 : stops.length - 1][1]);
  const [[from, before], [to, after]] = [stops[next - 1], stops[next]];
  const [a, b] = [channels(before), channels(after)];
  return a.map((value, i) => value + ((b[i] - value) * (at - from)) / (to - from));
}

/** How many pixels of the screen a unit of the context is, across and down: what is drawn pixel by pixel needs it. */
function deviceScale(context: CanvasRenderingContext2D): [number, number] {
  const matrix = context.getTransform?.();
  return matrix ? [Math.hypot(matrix.a, matrix.b) || 1, Math.hypot(matrix.c, matrix.d) || 1] : [1, 1];
}

/** How wide the tile of a dithered gradient is, in pixels of the screen: it repeats across the sky. */
const DITHER_TILE = 256;

/**
 * Fills the sky with bands as the original, or with a smooth gradient through them. Dithered, each pixel is rounded
 * up or down by chance, as often as its colour is nearer to the one or the other of the 256 levels of a colour, so
 * that the colours between the levels are there on average and no band of a whole level shows on a large screen.
 */
function drawGradient(
  context: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  bands: [number, string][],
  look: SkyLook,
  seed: number
) {
  if (look.bands === "kept") return drawBands(context, left, top, width, height, bands);
  const stops = bandStops(bands);
  if (look.bands === "dithered" && typeof document !== "undefined") {
    const [across, down] = deviceScale(context);
    const tile = document.createElement("canvas");
    tile.width = Math.max(1, Math.min(DITHER_TILE, Math.ceil(width * across)));
    tile.height = Math.max(1, Math.ceil(height * down));
    const tileContext = tile.getContext("2d");
    if (tileContext) {
      const image = tileContext.createImageData(tile.width, tile.height);
      // A generator of its own, so that the dithering does not change the rest of the sky
      const random = createRandom(seed ^ 0xd17e);
      for (let y = 0; y < tile.height; y++) {
        const color = colorAt(stops, (y + 0.5) / tile.height);
        for (let x = 0; x < tile.width; x++) {
          const nudge = random();
          const at = (y * tile.width + x) * 4;
          for (let i = 0; i < 3; i++) image.data[at + i] = Math.min(255, Math.floor(color[i] + nudge));
          image.data[at + 3] = 255;
        }
      }
      tileContext.putImageData(image, 0, 0);
      const pattern = context.createPattern(tile, "repeat-x");
      if (pattern) {
        context.save();
        context.imageSmoothingEnabled = false;
        context.translate(left, top);
        context.scale(1 / across, 1 / down);
        context.fillStyle = pattern;
        context.fillRect(0, 0, Math.ceil(width * across), tile.height);
        context.restore();
        return;
      }
    }
  }
  const gradient = context.createLinearGradient(0, top, 0, top + height);
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  context.fillStyle = gradient;
  context.fillRect(left, top, width, height);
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

/** The knots of the edge of a storm cloud: how many rows deep it is at every CLOUD_WAVE columns of the original. */
function stormKnots(random: () => number, columns = ORIGINAL_WIDTH) {
  return Array.from({ length: Math.ceil(columns / CLOUD_WAVE) + 2 }, () => 17 + random() * 11);
}

/** How deep the edge of a storm cloud is at a column of the original (or between two), in rows of it, not rounded. */
export function stormDepth(knots: number[], x: number) {
  const at = Math.max(0, x) / CLOUD_WAVE;
  const i = Math.min(Math.floor(at), knots.length - 2);
  // Eased from one knot to the next, so that the edge is level at each of them
  const ease = (1 - Math.cos((at - i) * Math.PI)) / 2;
  return knots[i] + (knots[i + 1] - knots[i]) * ease;
}

/**
 * How many rows deep the cloud of a storm is at each column of the original's field. As measured from
 * the original, the edge is a gentle wave between 17 and 28 rows down, with a crest or a hollow every
 * 35 to 50 pixels, and it never steps more than a row from a column to the next.
 */
export function stormEdge(random: () => number, columns = ORIGINAL_WIDTH): number[] {
  const knots = stormKnots(random, columns);
  return Array.from({ length: columns }, (_, x) => Math.round(stormDepth(knots, x)));
}

/** The grey of the cloud of a storm at a row of the original: black at the top, 8 lighter every 2 rows, as measured. */
const CLOUD_LIGHTEST = 0x61;
/** How far the soft edge of the cloud fades, in rows of the original, half above the measured edge and half below. */
const CLOUD_SOFTNESS = 3;
/** How many layers the fade of the soft edge is made of: enough that no step shows at 4K. */
const CLOUD_FADE_LAYERS = 24;

/**
 * The texture of the edge of a cloud: a ripple smaller than the measured wave, of up to a row up or down, eased
 * between knots 8 to 14 columns of the original apart, which adds to the depth at each column. Drawn from a generator
 * of its own, so that the measured wave stays as it is.
 */
export function cloudLumps(seed: number, columns = ORIGINAL_WIDTH): number[] {
  const random = createRandom(seed ^ 0xc10d);
  const knots: [number, number][] = [];
  for (let x = -random() * 8; x < columns + 15; x += 8 + random() * 6) knots.push([x, random() * 2 - 1]);
  return Array.from({ length: columns + 1 }, (_, x) => {
    const i = knots.findIndex(([at]) => at > x);
    const [[from, before], [to, after]] = [knots[i - 1], knots[i]];
    const ease = (1 - Math.cos(((x - from) / (to - from)) * Math.PI)) / 2;
    return before + (after - before) * ease;
  });
}

/**
 * Draws the cloud of a storm smoothed: the measured wave as a curve, shaded from black at the top as the original,
 * with a hard edge, or one that fades over CLOUD_SOFTNESS rows, or that fades and has a light texture.
 */
function drawSmoothCloud(
  context: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  unit: number,
  knots: number[],
  look: SkyLook,
  seed: number
) {
  const column = width / ORIGINAL_WIDTH;
  const lumps = look.cloud === "textured" ? cloudLumps(seed) : null;
  const depth = (x: number) => stormDepth(knots, x) + (lumps ? lumps[x] : 0);
  /** The outline of the cloud, its edge moved down by a number of rows. */
  const outline = (target: CanvasRenderingContext2D, x0: number, y0: number, lower: number) => {
    target.beginPath();
    target.moveTo(x0, y0);
    for (let x = 0; x <= ORIGINAL_WIDTH; x++) target.lineTo(x0 + x * column, y0 + (depth(x) + lower) * unit);
    target.lineTo(x0 + width, y0);
    target.closePath();
  };
  const deepest = 32 + CLOUD_SOFTNESS;
  const shade = (target: CanvasRenderingContext2D, y0: number) => {
    // Through the grey of the middle of each band of 2 rows of the original: black down to its first row
    const gradient = target.createLinearGradient(0, y0, 0, y0 + deepest * unit);
    gradient.addColorStop(0, "#000");
    gradient.addColorStop(1 / deepest, "#000");
    gradient.addColorStop(
      Math.min(1, (1 + CLOUD_LIGHTEST / 4) / deepest),
      hex(CLOUD_LIGHTEST, CLOUD_LIGHTEST, CLOUD_LIGHTEST)
    );
    return gradient;
  };

  if (look.cloud === "hard" || typeof document === "undefined") {
    outline(context, left, top, 0);
    context.fillStyle = shade(context, top);
    context.fill();
    return;
  }
  // The soft edge is made on a canvas of its own in pixels of the screen: a fade of many layers of the outline, each
  // a little lower and adding as much to how much is cloud, which is then filled with the shade of the cloud
  const [across, down] = deviceScale(context);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width * across));
  canvas.height = Math.max(1, Math.ceil(deepest * unit * down));
  const cloud = canvas.getContext("2d");
  if (!cloud) return;
  cloud.scale(across, down);
  cloud.globalCompositeOperation = "lighter";
  cloud.fillStyle = `rgba(0, 0, 0, ${1 / CLOUD_FADE_LAYERS})`;
  for (let layer = 0; layer < CLOUD_FADE_LAYERS; layer++) {
    outline(cloud, 0, 0, ((layer + 0.5) / CLOUD_FADE_LAYERS - 0.5) * CLOUD_SOFTNESS);
    cloud.fill();
  }
  cloud.globalCompositeOperation = "source-in";
  cloud.fillStyle = shade(cloud, 0);
  cloud.fillRect(0, 0, width, deepest * unit);
  if (lumps) {
    // A light mottle, lighter and darker by a little, in patches of about 8 columns by 3 rows of the original
    const random = createRandom(seed ^ 0x3077);
    const mottle = document.createElement("canvas");
    mottle.width = Math.ceil(ORIGINAL_WIDTH / 8) + 1;
    mottle.height = Math.ceil(deepest / 3) + 1;
    const patches = mottle.getContext("2d");
    if (patches) {
      for (let y = 0; y < mottle.height; y++) {
        for (let x = 0; x < mottle.width; x++) {
          const light = random();
          patches.fillStyle =
            light < 0.5 ? `rgba(0, 0, 0, ${(0.5 - light) * 0.3})` : `rgba(255, 255, 255, ${(light - 0.5) * 0.16})`;
          patches.fillRect(x, y, 1, 1);
        }
      }
      cloud.globalCompositeOperation = "source-atop";
      cloud.imageSmoothingEnabled = true;
      cloud.imageSmoothingQuality = "high";
      cloud.drawImage(mottle, 0, 0, mottle.width * 8 * column, mottle.height * 3 * unit);
    }
  }
  context.save();
  context.translate(left, top);
  context.scale(1 / across, 1 / down);
  context.drawImage(canvas, 0, 0);
  context.restore();
}

/** Draws the sky of the round as the original does and returns the colour of its dirt. */
export function drawScenery(
  context: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  scenery: Scenery = { sky: "sunset", ground: "earth", seed: 0 },
  look: SkyLook = ORIGINAL_LOOK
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
    drawGradient(context, left, top, width, height, bands, look, seed);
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
    drawGradient(context, left, top, width, height, SUNSET, look, seed);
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
    drawGradient(context, left, top, width, height, caveBands(dirtColor(scenery)), look, seed);
  } else {
    // Storm: from #20209a, 4 darker every 49 rows, to #000079
    const bands: [number, string][] = [];
    for (let i = 0; i * 49 < ORIGINAL_HEIGHT; i++) bands.push([i * 49, hex(32 - i * 4, 32 - i * 4, 154 - i * 4)]);
    drawGradient(context, left, top, width, height, bands, look, seed);
    const knots = stormKnots(random);
    if (look.cloud !== "steps") {
      drawSmoothCloud(context, left, top, width, unit, knots, look, seed);
      return dirtColor(scenery);
    }
    // A band of cloud at the top, black at the edge of the field and lighter by 8 every 2 rows down to its
    // edge, which is a gentle wave in steps of a pixel of the original
    const edge = Array.from({ length: ORIGINAL_WIDTH }, (_, x) => Math.round(stormDepth(knots, x)));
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
 * the scanned mountain of the round, or else the texture of its flat colour. It is drawn where there is dirt.
 */
export function dirtPicture(scenery: Pick<Scenery, "mountain" | "seed">, width: number, height: number) {
  if (typeof document === "undefined") return null;
  const [columns, rows] = [Math.ceil(width / 2), Math.ceil(height / 2)];
  const { mountain, seed } = scenery;
  const color = mountain ? "" : dirtColor(scenery);
  const key = `${mountain ?? color} ${seed} ${columns} ${rows}`;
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
  const shades = mountain ? mountainShades(mountain, seed, columns, rows) : dirtShades(color, seed, columns, rows);
  const image = context.createImageData(columns, rows);
  for (let at = 0; at < shades.length; at++) image.data.set([...palette[shades[at]], 255], at * 4);
  context.putImageData(image, 0, 0);
  // Only the picture of the latest rounds is kept
  if (pictures.size > 4) pictures.delete(pictures.keys().next().value!);
  pictures.set(key, canvas);
  return canvas;
}
