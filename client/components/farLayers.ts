/**
 * Distant layers of land behind the playing field, for depth (issue 464): one to three silhouettes of hills, mountains
 * or forest, each farther one hazier, with more of the colour of the sky. The original has nothing behind its land:
 * this is our own (docs/ORIGINAL.md).
 *
 * They are drawn into the picture of the sky (skyLayer in Field.tsx), which is drawn once for a round and a size of
 * the screen, so they cost nothing in a frame. The dirt and everything that moves are drawn over them, and they
 * collide with nothing. So that they are never taken for land that can be played on, they are never in the colours
 * of the dirt, and their foot fades into the sky before the bottom of the field: a hole blown to the bottom shows
 * the sky, as it always has.
 */
import type { Scenery, Sky } from "../../shared/protocol";
import { createRandom, Random } from "../../shared/sim/random";
import { hasSun, skyStops, smoothStops } from "./Scenery";

export type FarForm = "hills" | "mountains" | "forest";

export interface FarLook {
  name: string;
  /** How many layers, from none to three. */
  layers: number;
  /** How high the highest peak of the farthest layer reaches at most, as a part of the field's height from the bottom. */
  tall: number;
  /** How much of the colour of the sky the farthest layer and the nearest one have: haze. */
  haze: readonly [number, number];
}

/** The looks of the trial page (#/far), the first of them none: the layers as the game had them before. */
export const FAR_LOOKS: readonly FarLook[] = [
  { name: "0 · Now", layers: 0, tall: 0, haze: [0, 0] },
  { name: "A · One low ridge", layers: 1, tall: 0.3, haze: [0.5, 0.5] },
  { name: "B · Two ranges", layers: 2, tall: 0.42, haze: [0.68, 0.42] },
  { name: "C · Three ranges", layers: 3, tall: 0.52, haze: [0.74, 0.34] },
  { name: "D · Three, bolder and taller", layers: 3, tall: 0.6, haze: [0.55, 0.18] }
];

/** The look of the game. */
export const FAR_LOOK = FAR_LOOKS[3];

/**
 * Where the foot of the layers starts to fade into the sky, and where it is gone, as parts of the field's height from
 * the top: below the deepest valley of a random land (0.93) only the sky is left. Our own values.
 */
export const FOOT_FADE: readonly [number, number] = [0.84, 0.97];

/** How low the lowest point of a layer's ridge is against its highest, as a part of how high that one reaches. */
const RIDGE_LOW = 0.45;
/** How much lower than the one behind it the highest point of each nearer layer is. */
const NEARER_LOWER = 0.25;
/** How many stops the gradient of a layer is drawn with, from its highest point to the bottom. */
const GRADIENT_STOPS = 14;

/** The colours of the land in the distance under a sky: the hills and mountains, the forest, and snow on the peaks. */
interface FarColors {
  land: number[];
  forest: number[];
  snow: number[];
  /** How much more (or less) haze than the look under this sky: a storm hides the distance, a clear night does not. */
  haze: number;
  /**
   * Where in the sky, as a part of the height from the top, the colour of the haze is taken, when not at the height of
   * each point: the orange glow low in a sunset would make the violet hills brown, as the dirt.
   */
  hazeAt?: number;
}

const COLORS: Record<Exclude<Sky, "cavern" | "black">, FarColors> = {
  // Blue-grey and blue-green, never the browns, beiges and greens of the dirt
  plain: { land: [10, 22, 50], forest: [8, 30, 44], snow: [176, 188, 232], haze: 0.75 },
  shaded: { land: [36, 48, 118], forest: [26, 60, 104], snow: [206, 214, 255], haze: 1 },
  // Dusky violet against the glow, hazy in the lilac of the sky above it, and the peaks pink in the last light
  sunset: { land: [58, 30, 74], forest: [40, 30, 66], snow: [248, 178, 196], haze: 0.7, hazeAt: 0.42 },
  // Darker than the night, so that they hide the stars behind them
  stars: { land: [5, 5, 12], forest: [4, 6, 12], snow: [58, 62, 92], haze: 0.45 },
  storm: { land: [12, 12, 74], forest: [10, 16, 70], snow: [104, 104, 168], haze: 1.15 }
};

/**
 * The valley in which the sun of a sunset sets, so that the ranges do not hide it: how low it is in the middle, as a
 * part of the height from the top, and how much higher the ridges may be at a distance from the middle (in heights of
 * the field), times its square. The sun is half the field high (drawSun).
 */
const SUN_VALLEY = 0.84;
const SUN_VALLEY_WIDENS = 1;

/**
 * Where the snow lies: above a line that is this part of how high the look reaches, the same for all the layers, so
 * that only the tallest peaks have it; and down from the ridge this part of the way to the line.
 */
const SNOW_LINE = 0.7;
const SNOW_DOWN = 0.7;

/** One layer: its form, its ridge as points from the left edge to the right (parts of the width and of the height from the top), its colours. */
export interface FarLayer {
  form: FarForm;
  ridge: [number, number][];
  /** The highest and the lowest point of the ridge, as parts of the height from the top. */
  peak: number;
  low: number;
  haze: number;
  /** Where the snow lies down to on the peaks, as a part of the height from the top, or null for none. */
  snowLine: number | null;
}

/** Whether a round has the distant layers: not in the Cavern, whose cave is of the dirt, nor under the Black sky of the original. */
export const hasFarLayers = (sky: Sky) => sky !== "cavern" && sky !== "black";

/** Whether the distant peaks of a round are white: in a round of snow, or with a mountain of ice or snow. */
const snowyRound = (scenery: Pick<Scenery, "ground" | "mountain">) =>
  scenery.ground === "snow" || scenery.mountain === "snow" || scenery.mountain === "ice";

/** The forms of the layers of a round, from the farthest. */
function formsOf(scenery: Pick<Scenery, "mountain">, count: number, random: Random): FarForm[] {
  // Rocky ridges behind a mountain; otherwise mountains or hills far away, and hills or a forest nearest
  const farthest: FarForm = scenery.mountain || random() < 0.7 ? "mountains" : "hills";
  const nearest: FarForm = scenery.mountain ? "mountains" : random() < 0.5 ? "forest" : "hills";
  if (count === 1) return [random() < 0.5 ? farthest : nearest];
  if (count === 2) return [farthest, nearest];
  return [farthest, scenery.mountain ? "mountains" : "hills", nearest];
}

/** A wavy line from 0 to 1 over points from 0 to 1: a sum of smooth waves of random phases. */
function hillShape(points: number, aspect: number, random: Random): number[] {
  const waves = [0.9, 0.38, 0.14].map((length, i) => ({
    length: length * (0.75 + random() * 0.5),
    phase: random() * Math.PI * 2,
    size: [1, 0.45, 0.12][i]
  }));
  return Array.from({ length: points }, (_, k) => {
    const x = (k / (points - 1)) * aspect;
    return waves.reduce((sum, wave) => sum + wave.size * Math.sin((x / wave.length) * Math.PI * 2 + wave.phase), 0);
  });
}

/** A craggy line over points from 0 to 1, made by halving (as the scanned mountains of terrain.ts). */
function mountainShape(points: number, random: Random, roughness: number): number[] {
  let span = 1;
  while (span < points) span *= 2;
  const line = new Array<number>(span + 1).fill(0);
  line[0] = random() * 2 - 1;
  line[span] = random() * 2 - 1;
  let size = 1.4;
  for (let step = span; step > 1; step /= 2) {
    for (let i = step / 2; i < span; i += step)
      line[i] = (line[i - step / 2] + line[i + step / 2]) / 2 + (random() * 2 - 1) * size;
    size *= roughness;
  }
  return Array.from({ length: points }, (_, k) => line[Math.round((k / (points - 1)) * span)]);
}

/** The shape stretched from 0 at its lowest to 1 at its highest. */
function normal(shape: number[]) {
  const [low, high] = [Math.min(...shape), Math.max(...shape)];
  return shape.map((value) => (value - low) / Math.max(high - low, 1e-9));
}

/**
 * The layers of a round for a look, from the farthest: the same on every screen, from the seed of the round. The
 * aspect is the width of the field against its height, so that a hill is as wide on a wide field as on a narrow one.
 */
export function farLayers(scenery: Scenery, aspect: number, look: FarLook = FAR_LOOK): FarLayer[] {
  if (!hasFarLayers(scenery.sky) || look.layers <= 0) return [];
  // A generator of its own, so that the layers change nothing else drawn from the seed
  const random = createRandom(scenery.seed ^ 0xfa71a7);
  const count = Math.min(3, look.layers);
  const forms = formsOf(scenery, count, random);
  const snowy = snowyRound(scenery);
  const tint = COLORS[scenery.sky as keyof typeof COLORS].haze;
  const sunny = scenery.sky === "sunset" && hasSun(scenery.seed);
  const snowLine = 1 - look.tall * SNOW_LINE;
  return forms.map((form, i) => {
    const away = count === 1 ? 0 : i / (count - 1);
    // Each nearer layer reaches less high, and less far above the foot
    const reach = look.tall * (1 - NEARER_LOWER * away * (count - 1)) * (0.85 + random() * 0.15);
    const peak = 1 - reach;
    // The lowest of the ridge stays above where the foot starts to fade
    const low = Math.min(FOOT_FADE[0], 1 - reach * RIDGE_LOW);
    const points = form === "mountains" ? Math.ceil(aspect * 90) : Math.ceil(aspect * 48);
    let shape = normal(
      form === "mountains"
        ? mountainShape(points, random, scenery.mountain ? 0.62 : 0.55)
        : hillShape(points, aspect, random)
    );
    if (form === "forest") shape = shape.map((value) => 0.15 + value * 0.55);
    const valley = (x: number) => (sunny ? SUN_VALLEY - SUN_VALLEY_WIDENS * ((x - 0.5) * aspect) ** 2 : 0);
    const ridge: [number, number][] = shape.map((value, k) => {
      const x = k / (points - 1);
      return [x, Math.max(low - (low - peak) * value, valley(x))];
    });
    const haze = Math.min(0.92, (look.haze[0] + (look.haze[1] - look.haze[0]) * away) * tint);
    return {
      form,
      ridge: form === "forest" ? crowns(ridge, aspect, random) : ridge,
      peak,
      low,
      haze,
      snowLine: snowy && form === "mountains" && peak < snowLine ? snowLine : null
    };
  });
}

/** The tops of the trees of a forest along a ridge: small pointed crowns, close together. */
function crowns(ridge: [number, number][], aspect: number, random: Random): [number, number][] {
  const at = (x: number) => {
    const k = Math.min(ridge.length - 2, Math.floor(x * (ridge.length - 1)));
    const t = x * (ridge.length - 1) - k;
    return ridge[k][1] + (ridge[k + 1][1] - ridge[k][1]) * t;
  };
  // A tree is about a sixtieth of the height wide
  const wide = 1 / 60 / aspect;
  const points: [number, number][] = [[0, at(0)]];
  for (let x = 0; x < 1;) {
    const step = wide * (0.7 + random() * 0.6);
    const tip = Math.min(1, x + step / 2);
    const end = Math.min(1, x + step);
    points.push([tip, at(tip) - 0.012 - random() * 0.022]);
    points.push([end, at(end)]);
    x = end;
  }
  return points;
}

/** The colour of the sky without what is in it at a part of the height from the top, as red, green and blue. */
function skyColorAt(stops: [number, number[]][], at: number): number[] {
  if (at <= stops[0][0]) return stops[0][1];
  for (let k = 1; k < stops.length; k++) {
    if (at > stops[k][0]) continue;
    const [[a, from], [b, to]] = [stops[k - 1], stops[k]];
    const t = b > a ? (at - a) / (b - a) : 1;
    return from.map((value, c) => value + (to[c] - value) * t);
  }
  return stops.at(-1)![1];
}

const mix = (a: number[], b: number[], t: number) => a.map((value, c) => value + (b[c] - value) * t);
const rgba = ([red, green, blue]: number[], alpha: number) =>
  `rgba(${Math.round(red)}, ${Math.round(green)}, ${Math.round(blue)}, ${Math.round(alpha * 1000) / 1000})`;

/** How much of a layer is seen at a part of the height from the top: all of it above its foot, none at the bottom. */
export function footAlpha(at: number) {
  const t = Math.min(1, Math.max(0, (at - FOOT_FADE[0]) / (FOOT_FADE[1] - FOOT_FADE[0])));
  return 1 - t * t * (3 - 2 * t);
}

/** The colour of a layer at a part of the height from the top: its own, with its haze of the sky there. */
export function layerColor(scenery: Scenery, layer: FarLayer, at: number, snow = false): number[] {
  const colors = COLORS[scenery.sky as keyof typeof COLORS];
  const own = snow ? colors.snow : layer.form === "forest" ? colors.forest : colors.land;
  return mix(own, skyColorAt(smoothStops(skyStops(scenery)), colors.hazeAt ?? at), layer.haze);
}

/**
 * Draws the distant layers of a round on the sky of the field, which is at left, top and width, height on the
 * canvas. Each is filled from its ridge down with its colour in the haze of the sky at each height, and fades into
 * the sky at its foot.
 */
export function drawFarLayers(
  context: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  scenery: Scenery,
  look: FarLook = FAR_LOOK
) {
  const layers = farLayers(scenery, width / height, look);
  if (layers.length === 0) return;
  const sky = smoothStops(skyStops(scenery));
  const colors = COLORS[scenery.sky as keyof typeof COLORS];
  for (const layer of layers) {
    context.beginPath();
    context.moveTo(left, top + height);
    for (const [x, y] of layer.ridge) context.lineTo(left + x * width, top + y * height);
    context.lineTo(left + width, top + height);
    context.closePath();
    const own = layer.form === "forest" ? colors.forest : colors.land;
    const gradient = context.createLinearGradient(0, top + layer.peak * height, 0, top + height);
    for (let k = 0; k <= GRADIENT_STOPS; k++) {
      const at = layer.peak + ((1 - layer.peak) * k) / GRADIENT_STOPS;
      const haze = skyColorAt(sky, colors.hazeAt ?? at);
      gradient.addColorStop(k / GRADIENT_STOPS, rgba(mix(own, haze, layer.haze), footAlpha(at)));
    }
    context.fillStyle = gradient;
    context.fill();
    const line = layer.snowLine;
    if (line === null) continue;
    // Snow on the peaks above the snow line, deepest on the highest of them
    context.beginPath();
    context.moveTo(left, top + layer.ridge[0][1] * height);
    for (const [x, y] of layer.ridge) context.lineTo(left + x * width, top + y * height);
    for (let k = layer.ridge.length - 1; k >= 0; k--) {
      const [x, y] = layer.ridge[k];
      const depth = Math.max(0, line - y) * SNOW_DOWN;
      context.lineTo(left + x * width, top + (y + depth) * height);
    }
    context.closePath();
    context.fillStyle = rgba(mix(colors.snow, skyColorAt(sky, colors.hazeAt ?? layer.peak), layer.haze), 0.85);
    context.fill();
  }
}
