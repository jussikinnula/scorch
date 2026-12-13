import { Scenery } from "../../shared/protocol";
import { createRandom } from "../../shared/sim/random";
import { dirtPalette, dirtShades } from "./dirtTexture";
import { MOUNTAIN_PALETTES, mountainShades } from "./mountainPicture";
import { CLOUD_BAND, CloudLook, CloudPicture, FLASH_PLACES, paintCloud } from "./stormCloud";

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

/** The red, green and blue of #rrggbb or rgb(r, g, b). */
function channels(color: string): number[] {
  if (color.startsWith("#")) return [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
  return color.match(/\d+/g)!.slice(0, 3).map(Number);
}

/**
 * The stops of the gradient of a sky that the original draws in bands: the colour of each band at its middle, in
 * parts of the height of the sky, and the first and the last colour also at the top and the bottom, so that the ends
 * are as in the bands. The measured colours stay at their places: only the steps between them go (issue 234).
 */
export function bandStops(bands: [number, string][]): [number, string][] {
  const middles = bands.map(([row, color], i): [number, string] => {
    const end = i + 1 < bands.length ? bands[i + 1][0] : ORIGINAL_HEIGHT;
    return [(row + end) / 2 / ORIGINAL_HEIGHT, color];
  });
  return [[0, bands[0][1]], ...middles, [1, bands.at(-1)![1]]];
}

/** How many stops of the canvas each piece of a gradient between two measured colours is drawn with. */
const GRADIENT_STEPS = 8;

/**
 * A smooth curve through the stops of a gradient: for each of red, green and blue a curve that goes through every
 * stop, never overshoots it, and turns without a corner. A gradient straight from stop to stop has a corner where the
 * colours turn back, as in the darkest middle of the cave, and the eye sees a corner as a line; this curve is straight
 * where the stops are, and rounds the corners (a monotone cubic, after Fritsch and Carlson). Each piece between two
 * stops is given as GRADIENT_STEPS stops of the canvas, which draws them straight between.
 */
export function smoothStops(stops: [number, string][]): [number, number[]][] {
  const places = stops.map(([at]) => at);
  const colors = stops.map(([, color]) => channels(color));
  const curves = [0, 1, 2].map((channel) => {
    const values = colors.map((color) => color[channel]);
    const secants = values.slice(1).map((value, k) => {
      const wide = places[k + 1] - places[k];
      return wide > 0 ? (value - values[k]) / wide : 0;
    });
    const slopes = values.map((_, k) => {
      if (k === 0) return secants[0];
      if (k === values.length - 1) return secants[k - 1];
      return secants[k - 1] * secants[k] <= 0 ? 0 : (secants[k - 1] + secants[k]) / 2;
    });
    // So that the curve never goes past the stops on either side of it
    secants.forEach((secant, k) => {
      if (secant === 0) {
        slopes[k] = slopes[k + 1] = 0;
        return;
      }
      const [a, b] = [slopes[k] / secant, slopes[k + 1] / secant];
      const length = Math.hypot(a, b);
      if (length > 3) [slopes[k], slopes[k + 1]] = [(3 * a * secant) / length, (3 * b * secant) / length];
    });
    return { values, slopes };
  });
  const result: [number, number[]][] = [];
  for (let k = 0; k + 1 < stops.length; k++) {
    const wide = places[k + 1] - places[k];
    for (let step = 0; step < (wide > 0 ? GRADIENT_STEPS : 1); step++) {
      const t = step / GRADIENT_STEPS;
      result.push([
        places[k] + t * wide,
        curves.map(({ values, slopes }) => {
          const [h00, h10, h01, h11] = [
            2 * t ** 3 - 3 * t ** 2 + 1,
            t ** 3 - 2 * t ** 2 + t,
            -2 * t ** 3 + 3 * t ** 2,
            t ** 3 - t ** 2
          ];
          return h00 * values[k] + h10 * wide * slopes[k] + h01 * values[k + 1] + h11 * wide * slopes[k + 1];
        })
      ]);
    }
  }
  result.push([places.at(-1)!, colors.at(-1)!]);
  return result;
}

/** How many pixels of the screen a unit of the context is, across and down: what is drawn pixel by pixel needs it. */
function deviceScale(context: CanvasRenderingContext2D): [number, number] {
  const matrix = context.getTransform?.();
  return matrix ? [Math.hypot(matrix.a, matrix.b) || 1, Math.hypot(matrix.c, matrix.d) || 1] : [1, 1];
}

/** Fills the sky with a smooth gradient through stops of the colours of the bands of the original (see bandStops). */
function drawGradient(
  context: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  stops: [number, string][]
) {
  const gradient = context.createLinearGradient(0, top, 0, top + height);
  for (const [at, [red, green, blue]] of smoothStops(stops)) gradient.addColorStop(at, hex(red, green, blue));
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

/**
 * The stops of the gradient of the cave (see bandStops), but for the two bands beside the darkest one in the middle.
 * The cave darkens in a straight line to its middle and lightens in one from there, and where the two meet the eye
 * sees a seam; with the two bands left to the curve (smoothStops) it turns over twice the height. Their colours, which
 * the curve does not go through, are less than a level of a colour from what was measured.
 */
export function caveStops(dirt: string): [number, string][] {
  const middle = Math.round(ORIGINAL_HEIGHT / CAVE_BAND / 2) - 1;
  return bandStops(caveBands(dirt)).filter((_, i) => i !== middle && i !== middle + 2);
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
 * Draws the cloud of a storm: the measured wave as a curve with a light ripple (cloudLumps), shaded from black at the
 * top through the measured greys, with an edge that fades over CLOUD_SOFTNESS rows and a light mottle. The original
 * draws it in steps of whole pixels and greys: smoothing it is our own (issue 234).
 */
function drawCloud(
  context: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  unit: number,
  knots: number[],
  seed: number
) {
  const column = width / ORIGINAL_WIDTH;
  const lumps = cloudLumps(seed);
  const depth = (x: number) => stormDepth(knots, x) + lumps[x];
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

  // The soft edge is made on a canvas of its own in pixels of the screen: a fade of many layers of the outline, each
  // a little lower and adding as much to how much is cloud, which is then filled with the shade of the cloud. Where
  // there is no such canvas (in the tests), the edge is hard
  const [across, down] = deviceScale(context);
  const canvas = typeof document === "undefined" ? null : document.createElement("canvas");
  const cloud = canvas?.getContext("2d");
  if (!canvas || !cloud) {
    outline(context, left, top, 0);
    context.fillStyle = shade(context, top);
    context.fill();
    return;
  }
  canvas.width = Math.max(1, Math.ceil(width * across));
  canvas.height = Math.max(1, Math.ceil(deepest * unit * down));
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
  context.save();
  context.translate(left, top);
  context.scale(1 / across, 1 / down);
  context.drawImage(canvas, 0, 0);
  context.restore();
}

/**
 * Draws the sky of the round in the colours of the original, smoothed (see bandStops and drawCloud), and returns the
 * colour of its dirt.
 */
export function drawScenery(
  context: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  scenery: Scenery = { sky: "sunset", ground: "earth", seed: 0 },
  cloud: CloudLook = "now"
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
    drawGradient(context, left, top, width, height, bandStops(bands));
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
    drawGradient(context, left, top, width, height, bandStops(SUNSET));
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
    const dirt = dirtColor(scenery);
    drawGradient(context, left, top, width, height, caveStops(dirt));
  } else {
    // Storm: from #20209a, 4 darker every 49 rows, to #000079
    const bands: [number, string][] = [];
    for (let i = 0; i * 49 < ORIGINAL_HEIGHT; i++) bands.push([i * 49, hex(32 - i * 4, 32 - i * 4, 154 - i * 4)]);
    drawGradient(context, left, top, width, height, bandStops(bands));
    // A band of cloud at the top, black at the edge of the field and lighter down to its edge, a gentle wave; or a
    // generative cloud of our own (issue 243)
    const [across, down] = deviceScale(context);
    const painted = cloud === "now" ? null : cloudPicture(seed, cloud, width * across, height * down);
    if (painted) {
      context.save();
      context.translate(left, top);
      context.scale(1 / across, 1 / down);
      context.drawImage(painted.cloud, 0, 0);
      context.restore();
    } else drawCloud(context, left, top, width, unit, stormKnots(random), seed);
  }
  return dirtColor(scenery);
}

/** The clouds that were painted, by their seed, look and size: a cloud is painted once for a round. */
const clouds = new Map<string, CloudPicture>();

/**
 * The picture of the cloud of a storm for a field of a size in pixels of the screen, and of the light of a flash
 * inside it at each of FLASH_PLACES places, or null where there is no canvas. Painted once for a round and size: the
 * sky and the flashes of the field share it.
 */
export function cloudPicture(seed: number, look: CloudLook, width: number, height: number): CloudPicture | null {
  if (typeof document === "undefined" || typeof ImageData === "undefined") return null;
  const [wide, high] = [Math.round(width), Math.round(height)];
  const key = `${seed} ${look} ${wide} ${high}`;
  const made = clouds.get(key);
  if (made) return made;
  const unit = high / ORIGINAL_HEIGHT;
  let painted: CloudPicture;
  if (look === "now") {
    // The measured cloud, with the light of a flash made from its shape
    const cloud = document.createElement("canvas");
    cloud.width = Math.max(1, wide);
    cloud.height = Math.max(1, Math.ceil(CLOUD_BAND * unit));
    const context = cloud.getContext("2d");
    if (!context) return null;
    drawCloud(context, 0, 0, wide, unit, stormKnots(createRandom(seed)), seed);
    const random = createRandom(seed ^ 0xf1a5);
    const flashes = Array.from({ length: FLASH_PLACES }, (_, k) => {
      const light = document.createElement("canvas");
      light.width = cloud.width;
      light.height = cloud.height;
      const paint = light.getContext("2d")!;
      paint.drawImage(cloud, 0, 0);
      paint.globalCompositeOperation = "source-in";
      const [x, y] = [((k + 0.2 + random() * 0.6) / FLASH_PLACES) * wide, (8 + random() * 10) * unit];
      const glow = paint.createRadialGradient(x, y, 0, x, y, 45 * unit);
      glow.addColorStop(0, "rgb(220, 215, 255)");
      glow.addColorStop(0.45, "rgba(170, 165, 230, 0.45)");
      glow.addColorStop(1, "rgba(120, 120, 200, 0)");
      paint.fillStyle = glow;
      paint.fillRect(0, 0, light.width, light.height);
      return light;
    });
    painted = { cloud, flashes };
  } else painted = paintCloud(look, seed, wide, unit);
  if (clouds.size > 6) clouds.delete(clouds.keys().next().value!);
  clouds.set(key, painted);
  return painted;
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
