/**
 * Snowfall on the mountains of snow and ice (issue 387), our own, chosen on a trial page among other looks: in some
 * rounds clouds come over the field, snow begins to fall from them, grows, thins out and ends. This file has the weather of it and the flakes; the clouds that bring it are in snowCloud.ts and
 * the new snow on the ground in newSnow.ts. All of it is only drawn: the shots, the tanks and the dirt are as before.
 *
 * Where a flake is comes from the seed of the round, the clock and how far the wind has blown (followSkyWind), so every
 * screen sees the same, nothing is kept from a frame to the next, and the flakes follow a change of the wind without a
 * jump.
 */
import { onPicturesLost } from "../lostPictures";
import type { FieldState, Mountain, Scenery, Sky } from "../../shared/protocol";
import { hash } from "./stormCloud";

/** The weather of the snow: how far the clouds have come over the field, how much of the snow falls and how hard it is. */
export interface SnowWeather {
  /** From 0, a clear sky, to 1, clouds all over it. */
  cover: number;
  /** From 0 to 1 as a shower comes and goes. */
  fall: number;
  /** From 0 (light) through 1 (medium) and 2 (heavy) to 3 (a snowstorm). */
  strength: number;
}

/** The weather of so many seconds ago. Snow in the air is that which fell from the clouds then. */
export type WeatherAgo = (seconds: number) => SnowWeather;

type Light = [number, number, number];

const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

// When it snows

/** How many of the rounds that can have snow do. */
export const SNOW_CHANCE = 1 / 3;
/** The mountains it snows on. */
export const SNOWY_MOUNTAINS: readonly Mountain[] = ["snow", "ice"];
/** The skies it snows from. Under the Stormy sky the snow is in the place of the rain. */
export const SNOWY_SKIES: readonly Sky[] = ["plain", "shaded", "stars", "storm"];

/** Whether it snows now and then in a round, from its seed, so that it does on every screen. */
export const snowsIn = (scenery: Scenery | undefined) =>
  !!scenery?.mountain &&
  SNOWY_MOUNTAINS.includes(scenery.mountain) &&
  SNOWY_SKIES.includes(scenery.sky) &&
  hash(scenery.seed, 0, 3869) < SNOW_CHANCE;

/** A shower may come in every slot of the clock of this many seconds, and does in most of them. */
export const SHOWER_SLOT = 130;
const SHOWER_CHANCE = 0.8;
/** How long a shower is with its clouds, in seconds, from when they begin to come until they are gone. */
export const SHOWER_LONG: [number, number] = [75, 115];
/** How long the clouds take to come and to go, and how long after them the snow begins. */
export const CLOUDS_COME = 14;
const SNOW_AFTER = 9;
const SNOW_GROWS = 14;
/** The last of it has left the clouds this long before they are gone, so that it is down by then. */
const SNOW_BEFORE = 22;
/** How often a shower is light and medium; the rest are heavy. */
export const SNOW_STRENGTHS: [number, number] = [0.4, 0.35];
/** A wind as strong as this makes a snowstorm of a heavy shower, and it begins to grow into one a little before. */
export const STORM_WIND = 60;
const STORM_GROWS = 8;

/** The weather so many seconds into a shower that is so long. */
export function showerAt(into: number, long: number, strength: number): SnowWeather {
  const cover = Math.min(smooth(0, CLOUDS_COME, into), 1 - smooth(long - CLOUDS_COME, long, into));
  const begins = smooth(SNOW_AFTER, SNOW_AFTER + SNOW_GROWS, into);
  const ends = 1 - smooth(long - SNOW_BEFORE - SNOW_GROWS, long - SNOW_BEFORE, into);
  return { cover, fall: Math.min(begins, ends), strength };
}

/** The shower of a slot of the clock of a round, or null where none comes: when it begins, in seconds, how long and how hard it is. */
export function showerOf(seed: number, slot: number) {
  if (hash(seed, slot, 3870) >= SHOWER_CHANCE) return null;
  const long = SHOWER_LONG[0] + (SHOWER_LONG[1] - SHOWER_LONG[0]) * hash(seed, slot, 3871);
  const chance = hash(seed, slot, 3872);
  const strength = chance < SNOW_STRENGTHS[0] ? 0 : chance < SNOW_STRENGTHS[0] + SNOW_STRENGTHS[1] ? 1 : 2;
  return { begins: slot * SHOWER_SLOT + (SHOWER_SLOT - long) * hash(seed, slot, 3873), long, strength };
}

/** The snow of a round at a time in seconds, from its seed: in a hard wind a heavy shower is a snowstorm. */
export function snowWeather(seed: number, seconds: number, wind = 0): SnowWeather {
  const shower = showerOf(seed, Math.floor(seconds / SHOWER_SLOT));
  if (!shower) return { cover: 0, fall: 0, strength: 0 };
  const storm = shower.strength === 2 ? smooth(STORM_WIND - STORM_GROWS, STORM_WIND, Math.abs(wind)) : 0;
  return showerAt(seconds - shower.begins, shower.long, shower.strength + storm);
}

// The flakes

/** A kind of flake, by how far from the eye it is: its size and speed in rows of the original (440 to the field), and how clear it is. */
interface FlakeKind {
  /** How many there are in a square of 100 rows at each strength, from light to a snowstorm. */
  many: [number, number, number, number];
  size: [number, number];
  sinks: number;
  /** How fast a wind of 100 takes it, in rows a second. */
  blown: number;
  alpha: number;
  /** How far it swings to each side. */
  swing: number;
}

/**
 * The far, the middle and the near flakes: the nearer, the larger, the faster, the softer and the fewer. Fine snow, but
 * not so fine or so thin that light snow at night could be taken for stars.
 */
export const FLAKE_KINDS: FlakeKind[] = [
  { many: [18, 31, 47, 64], size: [0.36, 0.72], sinks: 25, blown: 66, alpha: 0.6, swing: 2.5 },
  { many: [5.4, 9, 13.5, 18], size: [0.9, 1.6], sinks: 39, blown: 102, alpha: 0.88, swing: 5 },
  { many: [0.7, 1.3, 2.1, 3.2], size: [1.8, 3.6], sinks: 60, blown: 158, alpha: 0.4, swing: 8 }
];

/** How many flakes of a kind there are in a square of 100 rows, for a strength between the four. */
export function flakesAt(kind: FlakeKind, strength: number) {
  const at = clamp(strength, 0, 3);
  const low = Math.min(2, Math.floor(at));
  return kind.many[low] + (kind.many[low + 1] - kind.many[low]) * (at - low);
}

/** The light of each sky on the flakes: white by day, bluish at night. */
export const FLAKE_LIGHT: Record<Sky, Light> = {
  plain: [232, 237, 250],
  shaded: [250, 252, 255],
  stars: [204, 215, 242],
  storm: [186, 196, 226],
  sunset: [255, 232, 222],
  black: [186, 190, 204],
  cavern: [232, 237, 250]
};

/** A flake now: where it is and its radius, in pixels of the field, and how much of it is seen. */
export interface Flake {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

/** With less motion asked for, how many of the flakes there are and how fast they sink. */
const SOFT_MANY = 0.22;
const SOFT_SINKS = 0.4;
/** This part of the flakes is fading in or out, so that none jumps when a growing wind makes the snow heavier in the air. */
const FADING = 0.1;
/** How far past the sides of the field the flakes go on, in rows, so that none is seen to come or go there. */
const ASIDE = 14;
/** How many parts of a second of the past the weather is asked for, and how far back: the longest way down. */
const PAST_STEP = 0.5;

/**
 * Tells each flake that is in the air now: its kind, where it is and its radius, in pixels of the field, and how much
 * of it is seen. A snowstorm has some thousands of them in every frame, so they are told and not kept (issue 508).
 */
function eachFlake(
  field: Pick<FieldState, "width" | "height" | "terrain" | "scenery">,
  seconds: number,
  blown: number,
  weather: WeatherAgo,
  soft: boolean,
  far: number,
  tell: (kind: number, x: number, y: number, r: number, alpha: number) => void
) {
  const row = field.height / 440;
  const seed = field.scenery?.seed ?? 0;
  const wide = field.width / row + 2 * ASIDE;
  const squares = (wide * 440) / 10000;
  const past: SnowWeather[] = [];
  // Gusts: the snow heaves together, in waves that go over the field, the more the harder it is
  const now = weather(0);
  // The last of the flakes are gone with the clouds, also the slow ones of less motion
  const lasts = smooth(0, 0.3, now.cover);
  const gust = soft ? 0 : 3 + 4 * clamp(now.strength - 1, 0, 2);
  const most = FLAKE_KINDS.map((kind) => Math.ceil(kind.many[3] * squares * (soft ? SOFT_MANY : 1)));
  const own = chances(seed, most);
  FLAKE_KINDS.forEach((kind, k) => {
    const of = own.kinds[k];
    const radius = own.radii[k];
    const sinks = kind.sinks * (soft ? SOFT_SINKS : 1);
    // How many of the kind fall when so much snow does as left the clouds at a time of the past: the same for all
    // the flakes that left then, and there are thousands of flakes for a few dozen of such times
    const fell: number[] = [];
    for (let each = 0; each < most[k]; each++) {
      const at = each * OF;
      const pace = 0.8 + 0.4 * of[at + 0];
      // Larger flakes of a kind sink faster, so size and pace go together
      const r = radius[each];
      const top = 18 + 34 * of[at + 2];
      const span = 440 + 2 * r - top;
      const way = of[at + 3] * span + sinks * pace * seconds;
      const fallen = way % span;
      const slot = Math.round(fallen / (sinks * pace) / PAST_STEP);
      let many = fell[slot];
      if (many === undefined) {
        const then = (past[slot] ??= weather(slot * PAST_STEP));
        // This flake is one of those that fall when so much snow does
        const dense = (flakesAt(kind, then.strength) / kind.many[3]) * then.fall;
        many = fell[slot] = dense * most[k] * (k === 0 ? far : 1);
      }
      if (each + 0.5 > many) continue;
      const y = top + fallen;
      const start = of[at + 4];
      const phase = of[at + 5] * 2 * Math.PI;
      let x = start * wide + kind.blown * pace * blown;
      if (!soft) {
        const slow = 0.9 + 0.9 * of[at + 6];
        x +=
          kind.swing * Math.sin(seconds * slow + phase) + kind.swing * 0.4 * Math.sin(seconds * slow * 2.3 + 2 * phase);
        x += gust * Math.sin(seconds * 0.7 + start * 9 + y * 0.011);
      }
      x = (((x % wide) + wide) % wide) - ASIDE;
      const fx = x * row;
      const fy = y * row;
      // Over the land only the nearest go on, as they are in front of it
      const ground = field.terrain[clamp(Math.floor(fx), 0, field.terrain.length - 1)]?.[0] ?? field.height;
      if (k < 2 && fy > ground) continue;
      const low = k === 2 ? 1 - smooth(ground, ground + 90 * row, fy) : 1;
      const here = Math.min(1, (many - each) / (FADING * many));
      const alpha = smooth(0, 16, fallen) * low * here * lasts * (0.65 + 0.35 * of[at + 7]);
      if (alpha > 0.02) tell(k, fx, fy, r * row, alpha);
    }
  });
}

/**
 * The flakes of each kind in the air now, in pixels of the field. A flake is in the air when there was snow enough as it
 * left the clouds, so a shower begins at the clouds and comes down, and no flake appears or is gone in the middle of the
 * air. Those of the far kinds that have come down to the land are gone.
 *
 * @param seconds The clock. @param blown How far the wind has blown, in seconds of a wind of 100.
 * @param far How many of the far flakes there are, from 0 to 1: fewer on a small screen (farShare).
 */
export function flakesNow(
  field: Pick<FieldState, "width" | "height" | "terrain" | "scenery">,
  seconds: number,
  blown: number,
  weather: WeatherAgo,
  soft = false,
  far = 1
) {
  const flakes: Flake[][] = FLAKE_KINDS.map(() => []);
  eachFlake(field, seconds, blown, weather, soft, far, (k, x, y, r, alpha) => flakes[k].push({ x, y, r, alpha }));
  return flakes;
}

/** What each flake of a round is by chance, kept as they are the same in every frame: OF numbers for each. */
const OF = 8;
let drawn: { key: string; kinds: Float32Array[]; radii: Float64Array[] } = { key: "", kinds: [], radii: [] };

/**
 * The numbers from 0 to 1 of the flakes of each kind of a round, `most` of them of each kind, and the radius of each
 * flake in rows, which comes from one of them and is the same in every frame too.
 */
function chances(seed: number, most: readonly number[]) {
  const key = `${seed} ${most}`;
  if (drawn.key !== key) {
    const kinds = most.map((count, k) =>
      Float32Array.from({ length: count * OF }, (_, at) => hash(seed, Math.floor(at / OF) + k * 100003, 41 + (at % OF)))
    );
    const radii = kinds.map((of, k) => {
      const [least, largest] = FLAKE_KINDS[k].size;
      return Float64Array.from({ length: most[k] }, (_, each) => least + (largest - least) * of[each * OF + 1] ** 1.6);
    });
    drawn = { key, kinds, radii };
  }
  return drawn;
}

/** The pictures of the flakes in a light, near or not, by four times their radius: looked up for every flake of every frame. */
const pictures = new Map<string, Map<number, HTMLCanvasElement>>();
let kept = 0;
onPicturesLost(() => {
  pictures.forEach((each) => each.clear());
  kept = 0;
});

/** The pictures of the flakes in a light, near (out of focus) or not. */
function flakePictures(light: Light, near: boolean) {
  const key = [light, near].join(" ");
  let made = pictures.get(key);
  if (!made) pictures.set(key, (made = new Map()));
  return made;
}

/** The picture of a flake of a radius in pixels of the screen: a soft point. A near one is out of focus, so it is softer. */
function flakePicture(of: Map<number, HTMLCanvasElement>, light: Light, radius: number, near: boolean) {
  // Sizes are rounded to a few, so that few pictures are made
  const r = Math.max(0.6, Math.round(radius * 4) / 4);
  const made = of.get(r * 4);
  if (made) return made;
  const size = Math.ceil(r * 2.8) + 2;
  const picture = document.createElement("canvas");
  picture.width = picture.height = size;
  const context = picture.getContext("2d");
  if (!context) return picture;
  const middle = size / 2;
  const glow = context.createRadialGradient(middle, middle, 0, middle, middle, r * 1.35);
  glow.addColorStop(0, `rgba(${light}, 1)`);
  glow.addColorStop(near ? 0.1 : 0.35, `rgba(${light}, 0.85)`);
  glow.addColorStop(1, `rgba(${light}, 0)`);
  context.fillStyle = glow;
  context.fillRect(0, 0, size, size);
  // All are let go when there are many, of this light and of the others
  if (++kept > 300) {
    pictures.forEach((each) => each.clear());
    kept = 1;
  }
  of.set(r * 4, picture);
  return picture;
}

/** How many of the far flakes are seen on a field so many pixels of the page high: on a phone they would be a mist of dots. */
export const farShare = (height: number) => clamp(height / 900, 0.4, 1);

/**
 * How many of the far flakes are drawn on a field so many pixels of the canvas high: all of them up to 1300, and
 * half on a 4K screen. Each flake is a picture drawn in every frame, some 2500 far ones in a snowstorm, and that
 * number was a third of the script of a frame on a large screen with a slow processor, a TV (issue 508): the time is
 * in how many they are, not in what one costs. A large canvas is where they are the smallest part of the look, as
 * the nearer flakes are larger there too.
 */
export const largeShare = (pixels: number) => 1 - 0.5 * clamp((pixels - 1300) / 700);

/** The smallest radius of a flake, in pixels of the page: a smaller one would be lost on a phone. */
const LEAST = 0.75;

/**
 * Draws the flakes in the air, in pixels of the field, under the tanks and the shots.
 *
 * @param pixel A pixel of the screen in pixels of the field. @param dense How many pixels of the screen there are to one
 * of the page. @param particles How much of the far flakes the quality of the device draws, from 0 to 1.
 */
export function drawFlakes(
  context: CanvasRenderingContext2D,
  field: FieldState,
  seconds: number,
  blown: number,
  weather: WeatherAgo,
  pixel: number,
  dense: number,
  soft: boolean,
  particles = 1
) {
  if (weather(0).cover <= 0) return;
  const light = FLAKE_LIGHT[field.scenery?.sky ?? "plain"];
  const least = LEAST * dense * pixel;
  // A lower quality has fewer of the far flakes, which are the most of them, and so has a large canvas; the nearer
  // ones stay (issues 413 and 508)
  const far = farShare(field.height / pixel / dense) * largeShare(field.height / pixel) * particles;
  const at = context.getTransform();
  context.save();
  // Each is copied to whole pixels of the screen as it is, neither turned nor scaled, which costs the least
  context.setTransform(1, 0, 0, 1, 0, 0);
  const kinds = FLAKE_KINDS.map((kind, k) => ({ alpha: kind.alpha, pictures: flakePictures(light, k === 2) }));
  eachFlake(field, seconds, blown, weather, soft, far, (k, x, y, r, alpha) => {
    const picture = flakePicture(kinds[k].pictures, light, Math.max(least, r) / pixel, k === 2);
    const half = picture.width / 2;
    context.globalAlpha = kinds[k].alpha * alpha;
    context.drawImage(picture, Math.round(at.a * x + at.e - half), Math.round(at.d * y + at.f - half));
  });
  context.restore();
}
