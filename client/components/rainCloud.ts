/**
 * A small rain cloud on a day sky now and then (issue 388), our own: in some rounds, from their seed, one small,
 * darker cumulus forms in the sky, drifts with the wind as the fair weather clouds do, lets down a grey veil of rain
 * that reaches the ground behind the land, and goes. Some of them bring a rainbow (rainbow.ts), which fades in slowly
 * while it rains, stands for a while and fades out before the cloud goes.
 *
 * When it is and where comes from the seed of the round, the clock and how far the wind has drifted the clouds
 * (followSkyWind), so every screen sees the same. It is only drawn: nothing in the game changes, and the dirt does not
 * get wet.
 */
import type { FieldState, Scenery, Sky } from "../../shared/protocol";
import { createRandom } from "../../shared/sim/random";
import { BowLook, BowPlace, drawRainbow } from "./rainbow";
import { hasSun } from "./Scenery";
import { SNOWY_MOUNTAINS } from "./snowfall";
import { rainLean } from "./storm";
import { fbm, hash } from "./stormCloud";
import { CloudLight, Cumulus, heap, paintCumulus } from "./thinClouds";

/** The weather of the cloud at a time, each from 0 to 1. */
export interface RainWeather {
  /** How much of the cloud there is: it forms and dissolves. */
  cloud: number;
  /** How much rain falls from it. */
  rain: number;
  /** How strong its rainbow is. */
  bow: number;
  /** Where the cloud is across the field, as a share of its width, before the wind drifts it. */
  x: number;
  /** The shape of the cloud, a seed. */
  shape: number;
}

export const NO_RAIN: RainWeather = { cloud: 0, rain: 0, bow: 0, x: 0, shape: 0 };

/**
 * The skies that a rain cloud comes on: the day skies with fair weather clouds. Under a Sunset the sun is seen in the
 * middle, and the rainbow is opposite it, so it comes only on a Sunset without its sun.
 */
export const RAIN_SKIES: readonly Sky[] = ["plain", "shaded", "sunset"];
/** How many of the rounds that can have a rain cloud do. */
export const RAIN_CHANCE = 0.2;
/** How many of the clouds bring a rainbow. */
export const RAINBOW_CHANCE = 0.5;

/** Whether a rain cloud comes now and then in a round, from its seed, so that it does on every screen. */
export function rainsIn(scenery: Scenery | undefined, chance = RAIN_CHANCE) {
  if (!scenery || !RAIN_SKIES.includes(scenery.sky)) return false;
  if (scenery.sky === "sunset" && hasSun(scenery.seed)) return false;
  // On a mountain of snow or ice it snows instead
  if (scenery.mountain && SNOWY_MOUNTAINS.includes(scenery.mountain)) return false;
  return hash(scenery.seed, 0, 3880) < chance;
}

/** A cloud may come in every slot of the clock of this many seconds, and does in most of them. */
export const PASS_SLOT = 200;
const PASS_CHANCE = 0.75;
/** How long a cloud is seen, in seconds, from when it begins to form until it is gone. */
export const PASS_LONG: [number, number] = [85, 125];
/** How long the cloud takes to form and to dissolve, and when the rain and the bow begin and grow. */
const FORMS = 16;
const RAIN_AFTER = 10;
const RAIN_GROWS = 12;
const BOW_AFTER = 24;
const BOW_GROWS = 16;
/** The bow is gone this long before the cloud, and the rain a little later. */
const BOW_BEFORE = 22;
const RAIN_BEFORE = 12;

const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** The cloud of a slot of the clock of a round, or null where none comes: when it begins, how long it is, whether it brings a bow. */
export function passOf(seed: number, slot: number, bowChance = RAINBOW_CHANCE) {
  if (hash(seed, slot, 3881) >= PASS_CHANCE) return null;
  const long = PASS_LONG[0] + (PASS_LONG[1] - PASS_LONG[0]) * hash(seed, slot, 3882);
  return {
    begins: slot * PASS_SLOT + (PASS_SLOT - long) * hash(seed, slot, 3883),
    long,
    bow: hash(seed, slot, 3886) < bowChance,
    x: hash(seed, slot, 3887),
    shape: Math.floor(hash(seed, slot, 3888) * 1e6)
  };
}

/** The weather so many seconds into a cloud that is seen so long. */
export function passAt(into: number, long: number, bow: boolean): Pick<RainWeather, "cloud" | "rain" | "bow"> {
  if (into <= 0 || into >= long) return { cloud: 0, rain: 0, bow: 0 };
  const cloud = Math.min(smooth(0, FORMS, into), 1 - smooth(long - FORMS, long, into));
  const rain = Math.min(
    smooth(RAIN_AFTER, RAIN_AFTER + RAIN_GROWS, into),
    1 - smooth(long - RAIN_BEFORE - RAIN_GROWS, long - RAIN_BEFORE, into)
  );
  const shown = bow
    ? Math.min(
        smooth(BOW_AFTER, BOW_AFTER + BOW_GROWS, into),
        1 - smooth(long - BOW_BEFORE - BOW_GROWS, long - BOW_BEFORE, into)
      )
    : 0;
  return { cloud, rain, bow: shown };
}

/** The rain cloud of a round at a time in seconds, from its seed. */
export function rainWeather(seed: number, seconds: number, bowChance = RAINBOW_CHANCE): RainWeather {
  const pass = passOf(seed, Math.floor(seconds / PASS_SLOT), bowChance);
  if (!pass) return NO_RAIN;
  const weather = passAt(seconds - pass.begins, pass.long, pass.bow);
  return weather.cloud > 0 ? { ...weather, x: pass.x, shape: pass.shape } : NO_RAIN;
}

// The cloud and its rain

/** The light of the rain cloud on each sky: darker than the fair weather clouds, and grey under. */
const LIGHTS: Partial<Record<Sky, CloudLight>> = {
  plain: { lit: [168, 170, 196], shade: [58, 60, 92], alpha: 0.97, below: false },
  shaded: { lit: [212, 216, 232], shade: [92, 98, 128], alpha: 1, below: false },
  sunset: { lit: [236, 170, 150], shade: [84, 56, 96], alpha: 0.97, below: true }
};
/** The colour of the veil of rain on each sky. */
const VEILS: Partial<Record<Sky, [number, number, number]>> = {
  plain: [112, 118, 150],
  shaded: [138, 146, 174],
  sunset: [134, 96, 126]
};
/** How clear the veil is where it is thickest. */
const VEIL_ALPHA = 0.5;

/** How high the base of the cloud is, how wide it is and how wide the veil under it, in rows of the original. */
export const RAIN_BASE = 104;
const CLOUD_WIDE = 66;
const VEIL_WIDE = 46;

/** The cloud of a shape, its base at RAIN_BASE and its middle at 0. */
export function rainCumulus(shape: number): Cumulus {
  const random = createRandom(shape ^ 0x3a1d);
  const wide = CLOUD_WIDE * (0.9 + 0.2 * random());
  return {
    x: 0,
    base: RAIN_BASE,
    billows: heap(random, 0, RAIN_BASE, wide, 1.05, 1.2),
    ragged: 0.35,
    alpha: 1,
    seed: shape
  };
}

/** A painted picture and where its top left corner is, in rows of the original from the middle of the cloud and the top. */
interface Painted {
  picture: HTMLCanvasElement;
  left: number;
  top: number;
  unit: number;
}

const painted = new Map<string, Painted | null>();
const keep = <T>(memo: Map<string, T>, key: string, make: () => T) => {
  if (memo.has(key)) return memo.get(key)!;
  const made = make();
  if (memo.size > 3) memo.delete(memo.keys().next().value!);
  memo.set(key, made);
  return made;
};

/** The picture of the cloud of a shape on a sky, unit pixels to a row. */
function cloudPicture(shape: number, sky: Sky, unit: number) {
  return keep(painted, `cloud ${shape} ${sky} ${unit}`, () => {
    const light = LIGHTS[sky];
    if (!light) return null;
    const made = paintCumulus(rainCumulus(shape), unit, light);
    return made && { ...made, unit };
  });
}

/**
 * The picture of the veil of rain of a shape on a sky, a pixel to a row (drawn larger, it is soft): grey, thickest in
 * its middle, with ragged sides and faint streaks down it, growing out of the base of the cloud down to the bottom of
 * the field.
 */
function veilPicture(shape: number, sky: Sky) {
  return keep(painted, `veil ${shape} ${sky}`, () => {
    const colour = VEILS[sky];
    if (!colour || typeof document === "undefined") return null;
    const [margin, top] = [10, RAIN_BASE - 8];
    const [wide, high] = [VEIL_WIDE + 2 * margin, 440 - top];
    const picture = Object.assign(document.createElement("canvas"), { width: wide, height: high });
    const context = picture.getContext("2d");
    if (!context) return null;
    const image = context.createImageData(wide, high);
    for (let y = 0; y < high; y++) {
      // It grows out of the base of the cloud, and is a little thinner at the ground
      const down = smooth(0, 14, y) * (1 - 0.3 * smooth(80, high, y));
      const half = VEIL_WIDE / 2 + (fbm(shape + 3, y / 40, 0.5, 3) - 0.5) * 16;
      const shift = (fbm(shape + 5, y / 70, 3.5, 2) - 0.5) * 10;
      for (let x = 0; x < wide; x++) {
        const from = Math.abs(x + 0.5 - wide / 2 - shift);
        const across = 1 - smooth(half * 0.35, half + 2, from);
        const streaks = 0.7 + 0.3 * fbm(shape + 7, x / 1.6, y / 36, 3);
        const at = (y * wide + x) * 4;
        image.data.set(colour, at);
        image.data[at + 3] = Math.round(255 * VEIL_ALPHA * down * across * streaks);
      }
    }
    context.putImageData(image, 0, 0);
    return { picture, left: -wide / 2, top, unit: 1 };
  });
}

/** How many drops are seen in the veil at most, how fast they fall in rows a second, and how long they are. */
const DROPS = 26;
const DROP_SPEED = 330;
const DROP_LENGTH = 9;

/** Draws a few pale streaks of rain falling in the veil, from the seed and the clock, leaning by lean for each row down. */
function drawDrops(
  context: CanvasRenderingContext2D,
  field: Pick<FieldState, "height">,
  x: number,
  shape: number,
  rain: number,
  lean: number,
  time: number,
  soft: boolean,
  scale: number
) {
  const row = field.height / 440;
  const count = Math.round(DROPS * rain * (soft ? 0.5 : 1));
  if (count <= 0) return;
  const span = 440 - RAIN_BASE;
  const speed = DROP_SPEED * (soft ? 0.6 : 1);
  context.beginPath();
  for (let drop = 0; drop < count; drop++) {
    const fallen = (hash(shape, drop, 13) * span + speed * (0.85 + 0.3 * hash(shape, drop, 14)) * (time / 1000)) % span;
    if (fallen < DROP_LENGTH + 6) continue;
    const across = (hash(shape, drop, 15) - 0.5) * VEIL_WIDE * 0.8;
    const [dx, dy] = [x + (across + lean * fallen) * row, (RAIN_BASE + fallen) * row];
    context.moveTo(dx - lean * DROP_LENGTH * row, dy - DROP_LENGTH * row);
    context.lineTo(dx, dy);
  }
  context.lineWidth = Math.max(1, (typeof window === "undefined" ? 1 : window.devicePixelRatio || 1) * 0.6) / scale;
  context.strokeStyle = `rgba(200, 208, 235, ${0.22 * rain})`;
  context.stroke();
}

/** What a trial page sets in place of what the game does (issue 388). */
export interface RainTrial {
  look: BowLook;
  place: BowPlace;
  /** The weather at a time in seconds (Date.now() / 1000), in place of that of the round. */
  weather?: (seconds: number) => RainWeather;
}

/** The look and the place of the rainbow in the game. */
export const RAIN_LOOK: RainTrial = { look: "natural", place: "rain" };

/**
 * Draws the rain cloud of a round as it is at a time (Date.now()), with its veil of rain and its rainbow, in pixels
 * of the field: over the sky and the fair weather clouds and under the land, which is drawn after them. Gives back
 * how far down it reaches, in pixels of the field, or 0 where nothing is drawn.
 *
 * @param offset How far the clouds have drifted to the right, in pixels of the field (followSkyWind). @param scale How
 * many pixels of the screen there are to one of the field.
 */
export function drawRainCloud(
  context: CanvasRenderingContext2D,
  field: FieldState,
  weather: RainWeather,
  offset: number,
  wind: number,
  time: number,
  scale: number,
  soft: boolean,
  trial: RainTrial = RAIN_LOOK
) {
  const sky = field.scenery?.sky;
  if (!sky || !LIGHTS[sky] || weather.cloud <= 0) return 0;
  const row = field.height / 440;
  const unit = Math.min(2, scale * row);
  const cloud = cloudPicture(weather.shape, sky, unit);
  const veil = veilPicture(weather.shape, sky);
  const middle = (((weather.x * field.width + offset) % field.width) + field.width) % field.width;
  // The veil leans a little with the wind, less than the rain of the storm, as it is far
  const lean = rainLean(wind) * 0.5;
  // Where it is near an edge, it is drawn again past the other, as the clouds wrap round
  const places = [middle - field.width, middle, middle + field.width].filter(
    (x) => x + CLOUD_WIDE * row > 0 && x - CLOUD_WIDE * row < field.width
  );
  context.save();
  for (const x of places) {
    if (veil && weather.rain > 0) {
      context.save();
      context.globalAlpha = weather.rain * weather.cloud;
      // Leaning from the base of the cloud
      context.transform(1, 0, lean, 1, -lean * veil.top * row, 0);
      context.drawImage(
        veil.picture,
        x + veil.left * row,
        veil.top * row,
        veil.picture.width * row,
        veil.picture.height * row
      );
      context.restore();
      drawDrops(context, field, x, weather.shape, weather.rain, lean, time, soft, scale);
    }
    if (cloud) {
      context.globalAlpha = weather.cloud;
      const { picture, left, top } = cloud;
      context.drawImage(
        picture,
        x + left * row,
        top * row,
        (picture.width / unit) * row,
        (picture.height / unit) * row
      );
      context.globalAlpha = 1;
    }
  }
  if (weather.bow > 0) {
    // The bow is seen in the rain: where the veil is now, the copy of it that is most on the field
    const x = places.reduce(
      (best, each) => (Math.abs(each - field.width / 2) < Math.abs(best - field.width / 2) ? each : best),
      middle
    );
    const half = (VEIL_WIDE / 2) * row;
    const rain = {
      left: x - half,
      right: x + half + Math.max(0, lean) * 300 * row,
      top: (RAIN_BASE + 6) * row,
      soft: 12 * row
    };
    if (lean < 0) rain.left += lean * 300 * row;
    drawRainbow(context, field, trial.look, trial.place, weather.bow * weather.rain, rain, scale);
  }
  context.restore();
  return weather.rain > 0 ? field.height : (RAIN_BASE + 4) * row;
}
