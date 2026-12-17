/**
 * Snowfall on the snow mountain (issue 387), our own: clouds come over the field, snow begins to fall from them, grows,
 * thins out and ends. This file has the weather of it and the flakes; the clouds that bring it are in snowCloud.ts and
 * the new snow on the ground in newSnow.ts. All of it is only drawn: the shots, the tanks and the dirt are as before.
 *
 * Where a flake is comes from the seed of the round, the clock and how far the wind has blown (followSkyWind), so every
 * screen sees the same, nothing is kept from a frame to the next, and the flakes follow a change of the wind without a
 * jump.
 */
import type { FieldState, Sky } from "../../shared/protocol";
import { hash } from "./stormCloud";

/** How the flakes look: soft points, flakes that tumble, or drawn out along the way they are blown. */
export type FlakeLook = "fine" | "flakes" | "blown";
/** The clouds that bring the snow: one even grey lid, heaped billows, or torn banks with sky between them. */
export type SnowCloudLook = "even" | "heaped" | "torn";
/** What turns white while it snows: nothing, what was blown open, that and the wrecks, or all the ground. */
export type NewSnowLook = "none" | "craters" | "wrecks" | "all";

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

/** What is tried on the page of issue 387. */
export interface SnowTrial {
  flakes: FlakeLook;
  clouds: SnowCloudLook;
  ground: NewSnowLook;
  weather: WeatherAgo;
  /** How many times as fast as in a round the snow comes to lie. */
  pace?: number;
}

type Light = [number, number, number];

const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

// When it snows

/** A shower may come in every slot of the clock of this many seconds. */
export const SHOWER_SLOT = 130;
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
/** A wind as strong as this makes a snowstorm of a heavy shower. */
export const STORM_WIND = 60;

/** The weather so many seconds into a shower that is so long. */
export function showerAt(into: number, long: number, strength: number): SnowWeather {
  const cover = Math.min(smooth(0, CLOUDS_COME, into), 1 - smooth(long - CLOUDS_COME, long, into));
  const begins = smooth(SNOW_AFTER, SNOW_AFTER + SNOW_GROWS, into);
  const ends = 1 - smooth(long - SNOW_BEFORE - SNOW_GROWS, long - SNOW_BEFORE, into);
  return { cover, fall: Math.min(begins, ends), strength };
}

/** The shower of a slot of the clock of a round, or null where none comes: when it begins, in seconds, how long and how hard it is. */
export function showerOf(seed: number, slot: number, often = 0.8) {
  if (hash(seed, slot, 3870) >= often) return null;
  const long = SHOWER_LONG[0] + (SHOWER_LONG[1] - SHOWER_LONG[0]) * hash(seed, slot, 3871);
  const chance = hash(seed, slot, 3872);
  const strength = chance < SNOW_STRENGTHS[0] ? 0 : chance < SNOW_STRENGTHS[0] + SNOW_STRENGTHS[1] ? 1 : 2;
  return { begins: slot * SHOWER_SLOT + (SHOWER_SLOT - long) * hash(seed, slot, 3873), long, strength };
}

/** The snow of a round at a time in seconds, from its seed: in a hard wind a heavy shower is a snowstorm. */
export function snowWeather(seed: number, seconds: number, wind = 0): SnowWeather {
  const shower = showerOf(seed, Math.floor(seconds / SHOWER_SLOT));
  if (!shower) return { cover: 0, fall: 0, strength: 0 };
  const hard = shower.strength === 2 && Math.abs(wind) >= STORM_WIND ? 3 : shower.strength;
  return showerAt(seconds - shower.begins, shower.long, hard);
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

/** The far, the middle and the near flakes: the nearer, the larger, the faster, the softer and the fewer. */
export const FLAKE_KINDS: FlakeKind[] = [
  { many: [12, 28, 46, 64], size: [0.34, 0.74], sinks: 25, blown: 66, alpha: 0.6, swing: 2.5 },
  { many: [3.4, 8, 13, 18], size: [0.85, 1.55], sinks: 39, blown: 102, alpha: 0.88, swing: 5 },
  { many: [0.5, 1.2, 2.1, 3.2], size: [2.1, 4.2], sinks: 60, blown: 158, alpha: 0.4, swing: 8 }
];

/** How many flakes of a kind there are in a square of 100 rows, for a strength between the four. */
export function flakesAt(kind: FlakeKind, strength: number) {
  const at = clamp(strength, 0, 3);
  const low = Math.min(2, Math.floor(at));
  return kind.many[low] + (kind.many[low + 1] - kind.many[low]) * (at - low);
}

/** The light of each sky on the flakes: white by day, dim and blue at night. */
export const FLAKE_LIGHT: Record<Sky, Light> = {
  plain: [232, 237, 250],
  shaded: [250, 252, 255],
  stars: [158, 174, 214],
  storm: [186, 196, 226],
  sunset: [255, 232, 222],
  black: [186, 190, 204],
  cavern: [232, 237, 250]
};

/** A flake now: where it is and its radius, in pixels of the field, how much of it is seen, and which of its kind it is. */
export interface Flake {
  x: number;
  y: number;
  r: number;
  alpha: number;
  own: number;
}

/** With less motion asked for, how many of the flakes there are and how fast they sink. */
const SOFT_MANY = 0.22;
const SOFT_SINKS = 0.4;
/** How far past the sides of the field the flakes go on, in rows, so that none is seen to come or go there. */
const ASIDE = 14;
/** How many parts of a second of the past the weather is asked for, and how far back: the longest way down. */
const PAST_STEP = 0.5;

/**
 * The flakes of each kind in the air now, with how fast each kind moves, in pixels of the field a second. A flake is in
 * the air when there was snow enough as it left the clouds, so a shower begins at the clouds and comes down, and no
 * flake appears or is gone in the middle of the air. Those of the far kinds that have come down to the land are gone.
 *
 * @param seconds The clock. @param blown How far the wind has blown, in seconds of a wind of 100. @param wind The wind now.
 * @param far How many of the far flakes there are, from 0 to 1: fewer on a small screen (farShare).
 */
export function flakesNow(
  field: Pick<FieldState, "width" | "height" | "terrain" | "scenery">,
  seconds: number,
  blown: number,
  wind: number,
  weather: WeatherAgo,
  soft = false,
  far = 1
) {
  const row = field.height / 440;
  const seed = field.scenery?.seed ?? 0;
  const wide = field.width / row + 2 * ASIDE;
  const squares = (wide * 440) / 10000;
  const past: SnowWeather[] = [];
  const before = (ago: number) =>
    (past[Math.round(ago / PAST_STEP)] ??= weather(Math.round(ago / PAST_STEP) * PAST_STEP));
  // Gusts: the snow heaves together, in waves that go over the field, the more the harder it is
  const now = weather(0);
  const gust = soft ? 0 : 3 + 4 * clamp(now.strength - 1, 0, 2);
  const most = FLAKE_KINDS.map((kind) => Math.ceil(kind.many[3] * squares * (soft ? SOFT_MANY : 1)));
  const own = chances(seed, most);
  return FLAKE_KINDS.map((kind, k) => {
    const of = own[k];
    const sinks = kind.sinks * (soft ? SOFT_SINKS : 1);
    const flakes: Flake[] = [];
    for (let each = 0; each < most[k]; each++) {
      const at = each * OF;
      const pace = 0.8 + 0.4 * of[at + 0];
      // Larger flakes of a kind sink faster, so size and pace go together
      const r = kind.size[0] + (kind.size[1] - kind.size[0]) * of[at + 1] ** 1.6;
      const top = 18 + 34 * of[at + 2];
      const span = 440 + 2 * r - top;
      const way = of[at + 3] * span + sinks * pace * seconds;
      const fallen = way % span;
      const then = before(fallen / (sinks * pace));
      // This flake is one of those that fall when so much snow does
      const dense = (flakesAt(kind, then.strength) / kind.many[3]) * then.fall;
      if (each + 0.5 > dense * most[k] * (k === 0 ? far : 1)) continue;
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
      const [fx, fy] = [x * row, y * row];
      // Over the land only the nearest go on, as they are in front of it
      const ground = field.terrain[clamp(Math.floor(fx), 0, field.terrain.length - 1)]?.[0] ?? field.height;
      if (k < 2 && fy > ground) continue;
      const low = k === 2 ? 1 - smooth(ground, ground + 90 * row, fy) : 1;
      const alpha = smooth(0, 16, fallen) * low * (0.65 + 0.35 * of[at + 7]);
      if (alpha > 0.02) flakes.push({ x: fx, y: fy, r: r * row, alpha, own: of[at + 8] });
    }
    const speed = { x: (kind.blown * wind * row) / 100, y: sinks * row };
    return { flakes, speed, alpha: kind.alpha };
  });
}

/** What each flake of a round is by chance, kept as they are the same in every frame: OF numbers for each. */
const OF = 9;
let drawn: { key: string; kinds: Float32Array[] } = { key: "", kinds: [] };

/** The numbers from 0 to 1 of the flakes of each kind of a round, `most` of them of each kind. */
function chances(seed: number, most: readonly number[]) {
  const key = `${seed} ${most}`;
  if (drawn.key !== key)
    drawn = {
      key,
      kinds: most.map((count, k) =>
        Float32Array.from({ length: count * OF }, (_, at) =>
          hash(seed, Math.floor(at / OF) + k * 100003, 41 + (at % OF))
        )
      )
    };
  return drawn.kinds;
}

/** How many different flakes are painted of a kind, and how many turns of each. */
const SHAPES = 5;
const TURNS = 6;
const pictures = new Map<string, HTMLCanvasElement>();

/** The way a flake is drawn out: in so many parts of a half turn, and how many pixels of the screen longer it is. */
interface Way {
  turn: number;
  long: number;
}
const WAYS = 48;

/**
 * The picture of a flake of a radius in pixels of the screen: a soft point, drawn out along its way if it has one, or a
 * small clump of crystals, uneven and denser in its middle. A near flake is out of focus, so it is softer.
 */
function flakePicture(light: Light, radius: number, near: boolean, shape: number | null, turn: number, way?: Way) {
  // Sizes are rounded to a few, so that few pictures are made
  const r = Math.max(0.6, Math.round(radius * 2) / 2);
  const key = [light, r, near, shape, turn, way?.turn, way?.long].join(" ");
  const made = pictures.get(key);
  if (made) return made;
  const size = Math.ceil(r * 2.8) + 2 + (way?.long ?? 0);
  const picture = document.createElement("canvas");
  picture.width = picture.height = size;
  const context = picture.getContext("2d");
  if (!context) return picture;
  const blob = (x: number, y: number, radius: number, alpha: number, hard: number) => {
    const glow = context.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, `rgba(${light}, ${alpha})`);
    glow.addColorStop(hard, `rgba(${light}, ${alpha * 0.85})`);
    glow.addColorStop(1, `rgba(${light}, 0)`);
    context.fillStyle = glow;
    context.fillRect(0, 0, size, size);
  };
  const middle = size / 2;
  if (way) {
    context.translate(middle, middle);
    context.rotate((way.turn / WAYS) * Math.PI);
    context.scale(1 + way.long / (2.7 * r), 1);
    context.translate(-middle, -middle);
  }
  if (shape === null) blob(middle, middle, r * 1.35, 1, near ? 0.1 : 0.35);
  else {
    // A few lumps around the middle, seen from a side that turns, so that the flake is now broad and now narrow
    const angle = (turn / TURNS) * Math.PI;
    const broad = 0.55 + 0.45 * Math.abs(Math.cos(angle));
    const lumps = 5 + Math.floor(hash(shape, 1, 387) * 3);
    context.translate(middle, middle);
    context.rotate(angle);
    context.scale(1, broad);
    context.translate(-middle, -middle);
    blob(middle, middle, r * (near ? 1.15 : 0.85), near ? 0.7 : 0.8, near ? 0.15 : 0.4);
    for (let lump = 0; lump < lumps; lump++) {
      const way = ((lump + 0.7 * hash(shape, lump, 388)) / lumps) * 2 * Math.PI;
      const out = r * (0.45 + 0.4 * hash(shape, lump, 389));
      blob(
        middle + Math.cos(way) * out,
        middle + Math.sin(way) * out,
        r * (0.35 + 0.3 * hash(shape, lump, 390)),
        near ? 0.4 : 0.75,
        near ? 0.05 : 0.45
      );
    }
  }
  if (pictures.size > 600) pictures.clear();
  pictures.set(key, picture);
  return picture;
}

/** How many of the far flakes are seen on a field so many pixels of the page high: on a phone they would be a mist of dots. */
export const farShare = (height: number) => clamp(height / 900, 0.4, 1);

/** For how long the eye, or a camera, takes in a flake that is drawn out along its way, in seconds. */
const EXPOSURE = 0.05;
/**
 * Draws the flakes in the air, in pixels of the field, under the tanks and the shots.
 *
 * @param pixel A pixel of the screen in pixels of the field. @param dense How many pixels of the screen there are to one
 * of the page: no flake is smaller than one of the page, or it would be lost on a phone.
 */
export function drawFlakes(
  context: CanvasRenderingContext2D,
  field: FieldState,
  look: FlakeLook,
  seconds: number,
  blown: number,
  wind: number,
  weather: WeatherAgo,
  pixel: number,
  dense: number,
  soft: boolean
) {
  const light = FLAKE_LIGHT[field.scenery?.sky ?? "plain"];
  const least = 0.62 * dense * pixel;
  const far = farShare(field.height / pixel / dense);
  const at = context.getTransform();
  context.save();
  // Each is copied to whole pixels of the screen as it is, neither turned nor scaled, which costs the least
  context.setTransform(1, 0, 0, 1, 0, 0);
  flakesNow(field, seconds, blown, wind, weather, soft, far).forEach(({ flakes, speed, alpha }, k) => {
    const near = k === 2;
    const drawn = Math.hypot(speed.x, speed.y) * EXPOSURE;
    const turned = Math.round((Math.atan2(speed.y, speed.x) / Math.PI) * WAYS);
    const way = look === "blown" ? { turn: turned % WAYS, long: Math.round(drawn / pixel) } : undefined;
    for (const one of flakes) {
      const r = Math.max(least, look === "fine" ? one.r * 0.85 : look === "flakes" ? one.r * 1.15 : one.r);
      // A small one is too small for its shape to be seen
      const clump = look === "flakes" && r / pixel >= 1.2;
      const turn = clump && !soft ? Math.floor(((seconds * (0.35 + 0.5 * one.own) + one.own * 7) % 1) * TURNS) : 0;
      const picture = flakePicture(
        light,
        r / pixel,
        near,
        clump ? Math.floor(one.own * 997) % SHAPES : null,
        turn,
        way
      );
      // Drawn out it is spread over a longer way, so it is fainter
      const spread = way ? 0.35 + (0.65 * 2 * r) / (2 * r + drawn) : 1;
      const half = picture.width / 2;
      context.globalAlpha = Math.min(1, alpha * one.alpha * spread);
      context.drawImage(picture, Math.round(at.a * one.x + at.e - half), Math.round(at.d * one.y + at.f - half));
    }
  });
  context.restore();
}
