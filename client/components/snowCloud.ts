/**
 * The clouds that bring the snow (issue 387), our own: they come over the sky from the side the wind blows from, close
 * over the field, and go the same way. With them the sky behind the land turns grey, as it does when it snows.
 *
 * The clouds are made from the seed of the round, at about a pixel to a row of the original, and drawn larger, so they
 * are soft. They drift as the other clouds do (followSkyWind) on a picture that wraps round. Where they have not come
 * yet only their thickest parts are seen, so they grow out of wisps and do not slide in as a sheet.
 */
import type { FieldState, Sky } from "../../shared/protocol";
import type { SnowCloudLook, SnowWeather } from "./snowfall";
import { drawWrapped } from "./storm";
import { CLOUD_BAND, cloudPixels, wrappedFbm } from "./stormCloud";

type Light = [number, number, number];

/** The light of each sky on the clouds that snow, where they are lit and where not, and what the sky behind them turns to and how much. */
interface SnowSky {
  lit: Light;
  shade: Light;
  haze: Light;
  hazy: number;
}
export const SNOW_SKIES: Partial<Record<Sky, SnowSky>> = {
  plain: { lit: [140, 146, 162], shade: [78, 84, 102], haze: [90, 96, 114], hazy: 0.95 },
  shaded: { lit: [182, 189, 204], shade: [112, 120, 140], haze: [128, 136, 155], hazy: 0.95 },
  stars: { lit: [58, 65, 88], shade: [26, 30, 44], haze: [35, 40, 57], hazy: 0.96 },
  sunset: { lit: [206, 168, 160], shade: [116, 94, 112], haze: [160, 130, 138], hazy: 0.84 },
  black: { lit: [56, 58, 66], shade: [18, 19, 23], haze: [32, 33, 39], hazy: 0.86 }
};

/** Whether snow clouds are drawn on a sky: the Stormy sky has a cloud of its own. */
export const hasSnowClouds = (sky: Sky | undefined) => !!sky && !!SNOW_SKIES[sky];

/** How far down the clouds reach, in rows of the original. */
export const SNOW_CLOUD_DEPTH = 118;
/** How clear the clouds are where they are thickest: a little of the sky is seen through them. */
const CLOUD_ALPHA = 0.93;

const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** The shape of the clouds of a round: how thick they are at each point, from 0 to 1, and how much light is on it. */
interface CloudShape {
  across: number;
  down: number;
  thick: Float32Array;
  light: Float32Array;
}

/** The clouds of a round, `across` points wide to go round the field, and a point to a row high. */
export function snowCloudShape(look: SnowCloudLook, seed: number, across: number): CloudShape {
  const down = SNOW_CLOUD_DEPTH;
  const thick = new Float32Array(across * down);
  const light = new Float32Array(across * down);
  if (look === "heaped") {
    // The billows of the cloud of a storm, in paler light
    const made = cloudPixels(seed ^ 0x387, across);
    const stretch = SNOW_CLOUD_DEPTH / CLOUD_BAND;
    const step = made.down / (CLOUD_BAND * stretch);
    for (let y = 0; y < down; y++) {
      const row = Math.min(made.down - 1, Math.floor(y * step));
      for (let x = 0; x < across; x++) {
        const at = (row * made.across + Math.floor((x * made.across) / across)) * 4;
        thick[y * across + x] = made.image[at + 3] / 255;
        light[y * across + x] = clamp((made.image[at] - 8) / 120) ** 0.8;
      }
    }
    return { across, down, thick, light };
  }
  for (let y = 0; y < down; y++) {
    for (let x = 0; x < across; x++) {
      const at = y * across + x;
      // Bent by a slow noise, so that nothing in it is straight
      const bend = (wrappedFbm(seed + 5, x, y / 60, across, 90, 2) - 0.5) * 26;
      const wide = wrappedFbm(seed + 1, x, (y + bend) / 34, across, look === "even" ? 170 : 120, 4);
      const fine = wrappedFbm(seed + 2, x, (y + bend) / 13, across, 38, 4);
      if (look === "even") {
        // A lid, thinning out unevenly towards its lower edge, with a faint roll of lighter and darker bands
        const edge = 66 + 60 * (wide - 0.5) + 26 * (fine - 0.5);
        thick[at] = 1 - smooth(edge - 34, edge + 26, y);
        light[at] = clamp(0.5 + 1.1 * (wide - 0.5) + 0.5 * (fine - 0.5) + 0.22 * (y / down));
      } else {
        // Banks with gaps between them, and torn rags under them
        const bank = wide * 0.72 + fine * 0.28;
        const high = 1 - smooth(46, down - 6, y);
        thick[at] = smooth(0.42, 0.62, bank + 0.16 * (high - 0.5)) * (0.15 + 0.85 * high);
        // The thinner, the more light comes through; the thick middle is dark
        light[at] = clamp(0.95 - 0.75 * smooth(0.45, 0.72, bank) + 0.5 * (fine - 0.5));
      }
    }
  }
  return { across, down, thick, light };
}

/** How far the clouds have come over a place of the field, from 0 at the side they come from to 1 at the other. */
export function coverAt(along: number, cover: number) {
  // The front is as wide as half the field, and passes it whole
  const wide = 0.55;
  return clamp((cover * (1 + wide) - along) / wide);
}

/** The clouds as they were last painted, kept for a field from a frame to the next. */
export interface SnowClouds {
  key: string;
  shape: CloudShape;
  picture: HTMLCanvasElement;
  /** The same as large as it is on the screen, so that a frame only copies it. */
  large: HTMLCanvasElement;
  /** The cover they were painted for, and when, in milliseconds. */
  cover: number;
  at: number;
  /** The side they come from, or go away to: kept while they do, also when the wind turns. */
  from: number;
  coming: boolean;
}

/** The clouds are painted anew for their cover at most this often, in milliseconds. */
const REPAINT = 180;

/** Paints the clouds as far as they have come, at where they have drifted. */
function paint(clouds: SnowClouds, sky: SnowSky, offset: number) {
  const { shape, picture, cover, from, coming } = clouds;
  const { across, down, thick, light } = shape;
  const context = picture.getContext("2d");
  if (!context) return;
  const image = context.createImageData(across, down);
  const covers = Float32Array.from({ length: across }, (_, x) => {
    const place = ((((x + offset) % across) + across) % across) / across;
    const along = from < 0 ? place : 1 - place;
    // They go the way they came: the side they came from clears first
    return coverAt(coming ? along : 1 - along, cover);
  });
  for (let y = 0, at = 0; y < down; y++) {
    for (let x = 0; x < across; x++, at++) {
      // The front is ragged: where the clouds are lighter it is behind, and where they are darker before
      const even = 1 - covers[x];
      const left = even + (light[at] - 0.5) * 1.6 * even * (1 - even);
      const alpha = left >= 1 ? 0 : smooth(left, left + 0.35 + 0.65 * (1 - left), thick[at]);
      if (alpha <= 0) continue;
      for (let c = 0; c < 3; c++) image.data[at * 4 + c] = sky.shade[c] + (sky.lit[c] - sky.shade[c]) * light[at];
      image.data[at * 4 + 3] = 255 * alpha * CLOUD_ALPHA;
    }
  }
  context.putImageData(image, 0, 0);
}

/** The grey that a sky turns to as far as the clouds have come, from the top of the field down: a gradient to fill it with. */
export function skyHaze(context: CanvasRenderingContext2D, sky: Sky, cover: number, top: number, height: number) {
  const of = SNOW_SKIES[sky];
  if (!of) return null;
  const hazy = of.hazy * smooth(0, 1, cover);
  const haze = context.createLinearGradient(0, top, 0, top + height);
  haze.addColorStop(0, `rgba(${of.haze}, ${hazy})`);
  haze.addColorStop(0.45, `rgba(${of.haze}, ${hazy})`);
  haze.addColorStop(1, `rgba(${of.haze}, ${hazy * 0.96})`);
  return haze;
}

/**
 * Draws the clouds that snow, in pixels of the field, cut along the land where it reaches into them (by the caller).
 * Gives back the clouds as they are now, for the next frame.
 *
 * @param offset How far the clouds have drifted to the right, in pixels of the field. @param scale How many pixels of
 * the screen there are to one of the field. @param now The clock of what is drawn, in milliseconds.
 */
export function drawSnowClouds(
  context: CanvasRenderingContext2D,
  field: FieldState,
  look: SnowCloudLook,
  weather: SnowWeather,
  wind: number,
  offset: number,
  scale: number,
  now: number,
  before: SnowClouds | null
): SnowClouds | null {
  const sky = field.scenery && SNOW_SKIES[field.scenery.sky];
  if (!sky || !field.scenery || weather.cover <= 0) return before;
  const row = field.height / 440;
  const across = Math.round(field.width / row);
  const [wide, high] = [Math.round(field.width * scale), Math.round(SNOW_CLOUD_DEPTH * row * scale)];
  const key = `${look} ${field.scenery.seed} ${field.scenery.sky} ${across} ${wide} ${high}`;
  let clouds = before;
  if (!clouds || clouds.key !== key) {
    const canvas = (width: number, height: number) =>
      Object.assign(document.createElement("canvas"), { width: Math.max(1, width), height: Math.max(1, height) });
    const shape = snowCloudShape(look, field.scenery.seed, across);
    const [picture, large] = [canvas(across, SNOW_CLOUD_DEPTH), canvas(wide, high)];
    clouds = { key, shape, picture, large, cover: -1, at: -Infinity, from: 0, coming: true };
  }
  const moved = Math.abs(weather.cover - clouds.cover) > 0.004;
  if (moved && (now - clouds.at >= REPAINT || now < clouds.at)) {
    if (clouds.from === 0 || clouds.cover >= 1 || clouds.cover <= 0.02) clouds.from = wind < 0 ? 1 : -1;
    if (clouds.cover >= 0) clouds.coming = weather.cover > clouds.cover;
    clouds.cover = weather.cover;
    clouds.at = now;
    paint(clouds, sky, offset / row);
    const large = clouds.large.getContext("2d");
    if (large) {
      large.clearRect(0, 0, wide, high);
      large.imageSmoothingQuality = "high";
      large.drawImage(clouds.picture, 0, 0, wide, high);
    }
  }
  drawWrapped(context, clouds.large, offset, scale);
  return clouds;
}
