/**
 * New snow on what is bare (issue 387), our own: while it snows, the craters and the wrecks on a snow mountain slowly
 * turn white again. It is only drawn, in the top of the dirt as it is: the land is as high as before, and what falls
 * or is blown open takes its snow with it.
 *
 * How much has fallen on a place is followed from when the dirt there last changed. A page that comes in later does not
 * know when that was, and sees craters that are still bare until it has snowed on them.
 */
import type { FieldState, Sky } from "../../shared/protocol";
import type { Terrain } from "../../shared/sim/terrain";
import type { NewSnowLook, SnowWeather } from "./snowfall";
import { hash } from "./stormCloud";

type Light = [number, number, number];

/** The snow on the ground under each sky: the lightest of the snow of the mountain in the light of that sky. */
export const SNOW_LIGHT: Record<Sky, Light> = {
  plain: [206, 213, 238],
  shaded: [238, 242, 252],
  stars: [132, 144, 182],
  storm: [168, 178, 206],
  sunset: [238, 206, 200],
  black: [168, 170, 182],
  cavern: [206, 213, 238]
};

/** How long it takes for a bare place to be white again, in seconds of full snow, by how hard it snows. */
export const WHITE_AFTER: [number, number, number, number] = [80, 50, 32, 22];
/** How thick the new snow is at the most, in rows of the original. */
const THICK = 4;
/**
 * The layers it is drawn in, from the deepest: how many times as deep as the snow each goes, and how clear it is. Over
 * each other they thin out into the rock, as snow in its cracks does.
 */
const LAYERS: [number, number][] = [
  [3.4, 0.1],
  [2.7, 0.13],
  [2.1, 0.18],
  [1.6, 0.26],
  [1.2, 0.4],
  [0.85, 0.75]
];
/** How much of the new snow falls in a second, from 0 to 1 of all of it. */
export function whitens({ fall, strength }: SnowWeather) {
  const low = Math.min(2, Math.max(0, Math.floor(strength)));
  const after = WHITE_AFTER[low] + (WHITE_AFTER[low + 1] - WHITE_AFTER[low]) * Math.min(1, Math.max(0, strength - low));
  return fall / after;
}

/** The new snow of a round: how much lies on each column of the field, from 0 to 1, or -1 where none is to lie. */
export interface NewSnow {
  seed: number;
  look: NewSnowLook;
  terrain: Terrain;
  tops: Float32Array;
  lies: Float32Array;
  /** How much lies on each wreck. */
  wrecks: Map<number, number>;
  at: number;
  /** How much has fallen on the round in all, or 0 while none lies anywhere. */
  fallen: number;
}

const topsOf = (field: Pick<FieldState, "terrain" | "height">) =>
  Float32Array.from(field.terrain, (column) => column[0] ?? field.height);

/** Moves the new snow on to a time in milliseconds: more where it snows, and none where the dirt has changed. */
export function followNewSnow(
  before: NewSnow | null,
  field: Pick<FieldState, "terrain" | "height" | "scenery">,
  look: NewSnowLook,
  weather: SnowWeather,
  bareWrecks: readonly number[],
  now: number,
  pace = 1
): NewSnow {
  const seed = field.scenery?.seed ?? 0;
  if (
    !before ||
    before.seed !== seed ||
    before.look !== look ||
    before.tops.length !== field.terrain.length ||
    now < before.at
  ) {
    const tops = topsOf(field);
    const lies = new Float32Array(tops.length).fill(look === "all" ? 0 : -1);
    return { seed, look, terrain: field.terrain, tops, lies, wrecks: new Map(), at: now, fallen: 0 };
  }
  if (field.terrain !== before.terrain) {
    const tops = topsOf(field);
    tops.forEach((top, x) => {
      if (Math.abs(top - before.tops[x]) > 0.5) before.lies[x] = 0;
    });
    before.tops = tops;
    before.terrain = field.terrain;
  }
  const more = (whitens(weather) * pace * (now - before.at)) / 1000;
  before.at = now;
  if (more > 0 && look !== "none") {
    if (before.lies.some((amount) => amount >= 0)) before.fallen += more;
    for (let x = 0; x < before.lies.length; x++)
      if (before.lies[x] >= 0) before.lies[x] = Math.min(1, before.lies[x] + more);
    if (look !== "craters")
      for (const id of bareWrecks) before.wrecks.set(id, Math.min(1, (before.wrecks.get(id) ?? 0) + more));
  }
  return before;
}

/** How thick the snow is on each column, in rows of the original: less on a steep place, uneven, and even with its neighbours. */
export function snowDepths({ lies, tops, seed }: Pick<NewSnow, "lies" | "tops" | "seed">) {
  const raw = Float32Array.from(lies, (amount, x) => {
    if (amount <= 0) return 0;
    const steep = (tops[Math.min(tops.length - 1, x + 3)] - tops[Math.max(0, x - 3)]) / 6;
    const at = x / 11;
    const [i, t] = [Math.floor(at), at % 1];
    const uneven = hash(i, seed, 387) * (1 - t) + hash(i + 1, seed, 387) * t;
    const fine = hash(x >> 1, seed, 388);
    // It begins in patches, where most comes to lie, and they grow together
    const here = Math.min(1, Math.max(0, amount * 1.6 - uneven * 0.6));
    return (THICK * here * (0.65 + 0.5 * uneven + 0.25 * fine)) / (1 + 0.5 * steep * steep);
  });
  return raw.map((_, x) => {
    let [sum, of] = [0, 0];
    for (let d = -2; d <= 2; d++) if (raw[x + d] !== undefined) [sum, of] = [sum + raw[x + d], of + 1];
    return sum / of;
  });
}

/** The heights of the top of a piece of dirt at the edges of its column, as the dirt is drawn (Field.tsx). */
export type Surface = (terrain: Terrain, x: number, top: number, bottom: number) => [number, number];

/**
 * Draws the new snow in the top of the dirt of some of the columns, in pixels of the field: white at the top, and
 * thinning out under that. depths is how thick it is on every column (snowDepths).
 */
export function drawNewSnow(
  context: CanvasRenderingContext2D,
  field: Pick<FieldState, "terrain" | "height" | "scenery">,
  seed: number,
  depths: Float32Array,
  surface: Surface,
  from: number,
  to: number
) {
  const row = field.height / 440;
  const light = SNOW_LIGHT[field.scenery?.sky ?? "plain"];
  const [first, last] = [Math.max(0, Math.floor(from)), Math.min(field.terrain.length - 1, Math.ceil(to))];
  LAYERS.forEach(([times, clear], layer) => {
    // The lower edge of each layer is uneven in its own way
    const deep = (x: number) => depths[x] * row * times * (0.7 + 0.6 * hash(x >> 1, seed, 390 + layer));
    context.beginPath();
    for (let x = first; x <= last; x++) {
      const column = field.terrain[x];
      if (!(depths[x] > 0.05) || column.length < 2) continue;
      const [left, right] = surface(field.terrain, x, column[0], column[1]);
      context.moveTo(x, left);
      context.lineTo(x + 1, right);
      context.lineTo(x + 1, Math.min(column[1], right + (depths[x + 1] > 0 ? deep(x + 1) : 0)));
      context.lineTo(x, Math.min(column[1], left + deep(x)));
      context.closePath();
    }
    context.fillStyle = `rgba(${light}, ${clear})`;
    context.fill();
  });
}

/** How many steps the snow on a wreck grows in, each a picture of its own. */
const WRECK_STEPS = 12;
const caps = new Map<string, HTMLCanvasElement>();

/**
 * Draws the snow on a wreck: white on every edge of it that faces up, as thick as has fallen on it. It is made from the
 * wreck as it is drawn (by `draw`, with its middle bottom where the tank is): the wreck, less the wreck moved down.
 *
 * @param key What tells this wreck from the others, and from itself in another shape or size.
 */
export function drawWreckSnow(
  context: CanvasRenderingContext2D,
  tank: { x: number; y: number },
  key: string,
  lies: number,
  sky: Sky,
  draw: (context: CanvasRenderingContext2D) => void
) {
  const step = Math.round(Math.min(1, lies) * WRECK_STEPS);
  if (step <= 0) return;
  const at = context.getTransform();
  const scale = at.a;
  const [wide, high] = [Math.ceil(56 * scale), Math.ceil(34 * scale)];
  const named = [key, step, sky, scale].join("|");
  let cap = caps.get(named);
  // Where the corner of the picture is on the canvas, on whole pixels as the wreck itself is
  const [left, top] = [Math.round(at.a * tank.x + at.e - wide / 2), Math.round(at.d * (tank.y + 3) + at.f) - high];
  if (!cap) {
    cap = document.createElement("canvas");
    [cap.width, cap.height] = [wide, high];
    const own = cap.getContext("2d");
    const shape = document.createElement("canvas");
    [shape.width, shape.height] = [wide, high];
    const under = shape.getContext("2d");
    if (!own || !under) return;
    under.setTransform(scale, 0, 0, scale, at.e - left, at.f - top);
    draw(under);
    own.drawImage(shape, 0, 0);
    // Away with what is under the top few pixels of it, softly
    own.globalCompositeOperation = "destination-out";
    const thick = (step / WRECK_STEPS) * 3.4 * scale;
    for (const part of [0.6, 0.8, 1]) {
      own.globalAlpha = part === 1 ? 1 : 0.35;
      own.drawImage(shape, 0, Math.max(1, thick * part));
    }
    own.globalAlpha = 1;
    own.globalCompositeOperation = "source-in";
    own.fillStyle = `rgba(${SNOW_LIGHT[sky]}, ${0.55 + (0.4 * step) / WRECK_STEPS})`;
    own.fillRect(0, 0, wide, high);
    if (caps.size > 60) caps.clear();
    caps.set(named, cap);
  }
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.drawImage(cap, left, top);
  context.setTransform(at);
}
