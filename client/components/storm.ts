/**
 * The weather of the Stormy sky as it is drawn (issue 243): flashes inside the cloud, rain now and then that leans
 * with the wind, and the look of a strike of lightning. All of it is only drawn, never simulated: where, when and
 * how hard lightning strikes is decided by the rules (shared/sim/weather.ts) and does not change here. What is drawn
 * comes from the seed of the round and the clock, so it is the same on every screen whose clock is right.
 *
 * The looks are tried on the page #/storm; the game draws the present ones ("now", no rain, no flashes) until
 * they are chosen.
 */
import type { FieldState } from "../../shared/protocol";
import { createRandom } from "../../shared/sim/random";
import { cloudPicture } from "./Scenery";
import { CloudLook, FLASH_PLACES, hash, noise } from "./stormCloud";

export type { CloudLook } from "./stormCloud";
export type RainLook = "none" | "drizzle" | "light" | "steady";
export type BoltLook = "now" | "branching" | "forked" | "yellow";

/** How the storm is drawn. soft is the calmer storm of prefers-reduced-motion, which the page can show without it. */
export interface StormLook {
  cloud: CloudLook;
  rain: RainLook;
  bolt: BoltLook;
  /** Whether lightning flickers inside the cloud now and then. */
  flashes: boolean;
  /** Whether the rain comes and goes in showers; without it, it rains all the time. */
  showers: boolean;
  soft?: boolean;
}

/** The storm as the game draws it now: the cloud and the bolt as before, no rain and no flashes. */
export const STORM_NOW: StormLook = { cloud: "now", rain: "none", bolt: "now", flashes: false, showers: true };

type Point = { x: number; y: number };

/** The rows of the original's 440 in the height of a field: the sizes below are in them, so that any field looks alike. */
const rows = (field: { height: number }) => field.height / 440;

// The flashes inside the cloud

/** The clock of the flashes is cut in slots of this many milliseconds, and a flash may begin in any of them. */
const FLASH_SLOT = 250;
/** The chance that a flash begins in a slot: one in about five seconds, and half as often when it is calmer. */
const FLASH_CHANCE = 0.05;
/** A flash does not begin within this many slots of another: at most two pulses in any second. */
const FLASH_REST = 6;

const begins = (seed: number, slot: number, chance: number) => {
  if (hash(seed, slot, 1) >= chance) return false;
  for (let back = 1; back <= FLASH_REST; back++) if (hash(seed, slot - back, 1) < chance) return false;
  return true;
};

/**
 * The flash inside the cloud at a time (milliseconds of Date.now(), so that every screen sees it at once): at which
 * of the cloud's FLASH_PLACES it is, and how bright, from 0 to 1. A flash is a pulse or two that fade in a third of a
 * second; with soft, one slow, dim glow, half as often.
 */
export function cloudFlash(seed: number, time: number, soft = false): { place: number; level: number } | null {
  const slot = Math.floor(time / FLASH_SLOT);
  const chance = soft ? FLASH_CHANCE / 2 : FLASH_CHANCE;
  for (let back = 0; back <= 3; back++) {
    const start = slot - back;
    if (!begins(seed, start, chance)) continue;
    const age = time - (start + hash(seed, start, 2) * 0.8) * FLASH_SLOT;
    if (age < 0) continue;
    const strength = 0.55 + 0.45 * hash(seed, start, 3);
    const place = Math.floor(hash(seed, start, 4) * FLASH_PLACES);
    if (soft) return { place, level: 0.3 * strength * pulse(age, 140, 260) };
    const twice = hash(seed, start, 5) < 0.5;
    const level = Math.max(pulse(age, 25, 90), twice ? 0.7 * pulse(age - 160, 25, 80) : 0);
    return { place, level: strength * level };
  }
  return null;
}

/** A pulse of light at an age in milliseconds: up in rise, then fading by about two thirds every fade, gone by 4 fades. */
function pulse(age: number, rise: number, fade: number) {
  if (age < 0 || age > rise + 4 * fade) return 0;
  if (age < rise) return age / rise;
  return Math.max(0, (Math.exp(-(age - rise) / fade) - Math.exp(-4)) / (1 - Math.exp(-4)));
}

/** Draws the light of a flash at one of the places of the cloud, added to it, in pixels of the field. */
function drawCloudLight(
  context: CanvasRenderingContext2D,
  field: FieldState,
  look: CloudLook,
  scale: number,
  place: number,
  level: number
) {
  if (level <= 0.003) return;
  const painted = cloudPicture(field.scenery?.seed ?? 0, look, field.width * scale, field.height * scale);
  const light = painted?.flashes[place];
  if (!light) return;
  context.save();
  context.globalCompositeOperation = "lighter";
  context.globalAlpha = Math.min(1, level);
  context.drawImage(light, 0, 0, light.width / scale, light.height / scale);
  context.restore();
}

// The rain

/** How each rain looks: drops in a square of 100 rows, how long a drop is and how fast it falls, in rows, and how clear. */
export const RAINS: Record<
  Exclude<RainLook, "none">,
  { drops: number; length: number; speed: number; alpha: number }
> = {
  drizzle: { drops: 5, length: 6, speed: 300, alpha: 0.2 },
  light: { drops: 10, length: 9, speed: 360, alpha: 0.24 },
  steady: { drops: 20, length: 12, speed: 430, alpha: 0.28 }
};
/** How far the rain leans for each point of wind, sideways for each row down, and how far it leans at most. */
export const RAIN_LEAN = 1 / 450;
export const RAIN_LEAN_MOST = 0.4;
/** How long a shower takes to come and go, in milliseconds: rain is seen about a third of the time. */
const SHOWER_TIME = 14000;

/** How far the rain leans in a wind: sideways for each row down, to the side the wind blows. */
export const rainLean = (wind: number) => Math.max(-RAIN_LEAN_MOST, Math.min(RAIN_LEAN_MOST, wind * RAIN_LEAN));

/** How much of the rain falls at a time, from 0 to 1: in showers that come and go, or all of it. */
export function rainLevel(seed: number, time: number, showers: boolean) {
  if (!showers) return 1;
  const t = time / SHOWER_TIME;
  const level = noise(seed ^ 0x5a1d, t, 0.5);
  return Math.min(1, Math.max(0, (level - 0.5) / 0.2));
}

/**
 * Where the drops of the rain are at a time: the lower end of each, in pixels of the field, from under the cloud
 * down to the dirt, leaning with the wind. Each drop is where the clock and the seed put it, so nothing is kept from
 * a frame to the next. With soft, half the drops, falling slower.
 */
export function rainDrops(
  field: Pick<FieldState, "width" | "height" | "terrain" | "scenery">,
  look: Exclude<RainLook, "none">,
  time: number,
  wind: number,
  level: number,
  soft = false
) {
  const rain = RAINS[look];
  const row = rows(field);
  const lean = rainLean(wind);
  const top = 30 * row;
  const length = rain.length * row;
  const speed = rain.speed * row * (soft ? 0.6 : 1);
  const span = field.height - top + length;
  const wide = field.width + Math.abs(lean) * span;
  const shift = lean > 0 ? lean * span : 0;
  const count = Math.round(((field.width * field.height) / (100 * row) ** 2) * rain.drops * level * (soft ? 0.5 : 1));
  const seed = field.scenery?.seed ?? 0;
  const seconds = time / 1000;
  const drops: Point[] = [];
  for (let drop = 0; drop < count; drop++) {
    const fast = 0.85 + 0.3 * hash(seed, drop, 13);
    const fallen = (hash(seed, drop, 12) * span + speed * fast * seconds) % span;
    const head = top + fallen;
    const x = hash(seed, drop, 11) * wide - shift + lean * fallen;
    if (x < 0 || x >= field.width || fallen < length) continue;
    // A drop that has reached the dirt is gone
    if (head > (field.terrain[Math.floor(x)]?.[0] ?? field.height)) continue;
    drops.push({ x, y: head });
  }
  return { drops, length, lean };
}

/**
 * Draws the rain: thin, pale streaks under the cloud, leaning with the wind (rainDrops), as one path. Drawn under the
 * tanks, the shots and the traces, and faint, so that it never hides them.
 */
export function drawRain(
  context: CanvasRenderingContext2D,
  field: FieldState,
  look: RainLook,
  time: number,
  wind: number,
  scale: number,
  level: number,
  soft = false
) {
  if (look === "none" || level <= 0) return;
  const { drops, length, lean } = rainDrops(field, look, time, wind, level, soft);
  context.beginPath();
  for (const drop of drops) {
    context.moveTo(drop.x - lean * length, drop.y - length);
    context.lineTo(drop.x, drop.y);
  }
  context.strokeStyle = `rgba(185, 198, 235, ${RAINS[look].alpha})`;
  // A pixel of the screen wide, a little wider on a dense one
  context.lineWidth = Math.max(1, (typeof window === "undefined" ? 1 : window.devicePixelRatio || 1) * 0.6) / scale;
  context.lineCap = "butt";
  context.stroke();
}

// The bolt

type Beam = { x1: number; y1: number; x2: number; y2: number };

/** A line of a bolt: the channel itself (level 0), a branch of it (1) or a branch of a branch (2), and how wide. */
export interface BoltLine {
  points: Point[];
  level: number;
  width: number;
}

/** A jagged line from one point to another: each piece's middle moved aside by chance, again and again. */
function jagged(random: () => number, from: Point, to: Point, rough: number, depth: number): Point[] {
  let points = [from, to];
  for (let pass = 0; pass < depth; pass++) {
    const next: Point[] = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      const aside = (random() * 2 - 1) * length * rough;
      // Aside across the piece, so that a branch going sideways is as jagged as the channel going down
      const [nx, ny] = length > 0 ? [-(b.y - a.y) / length, (b.x - a.x) / length] : [1, 0];
      next.push({ x: (a.x + b.x) / 2 + nx * aside, y: (a.y + b.y) / 2 + ny * aside * 0.4 }, b);
    }
    points = next;
  }
  return points;
}

/** How many branches each look of a bolt has, and how far they reach, as a share of its height. */
const BRANCHING: Record<
  "branching" | "forked",
  { branches: [number, number]; reach: [number, number]; rough: number }
> = {
  branching: { branches: [4, 7], reach: [0.12, 0.32], rough: 0.2 },
  forked: { branches: [7, 11], reach: [0.06, 0.22], rough: 0.26 }
};

/**
 * The lines of a branching bolt from the top of the field down to where it strikes: a jagged channel, with branches
 * that leave it downwards and end in the air, and some of them branching again. Made from the place of the strike,
 * as the bolt of the original is, so that it is the same on every frame and every screen.
 */
export function boltLines(beam: Beam, look: "branching" | "forked"): BoltLine[] {
  const { branches, reach, rough } = BRANCHING[look];
  const random = createRandom(Math.round(beam.x2 * 7919 + beam.y2 * 104729) ^ 0xb017);
  const height = beam.y2 - beam.y1;
  const channel = jagged(random, { x: beam.x1, y: beam.y1 }, { x: beam.x2, y: beam.y2 }, rough, 7);
  const lines: BoltLine[] = [{ points: channel, level: 0, width: 1 }];
  const count = branches[0] + Math.floor(random() * (branches[1] - branches[0] + 1));
  for (let branch = 0; branch < count; branch++) {
    const share = 0.06 + random() * 0.66;
    const start = channel[Math.min(channel.length - 2, Math.floor(share * channel.length))];
    const side = random() < 0.5 ? -1 : 1;
    const angle = (0.3 + random() * 0.6) * side;
    const length = height * (reach[0] + random() * (reach[1] - reach[0])) * (1 - share * 0.5);
    const end = { x: start.x + Math.sin(angle) * length, y: start.y + Math.cos(angle) * length };
    const points = jagged(random, start, end, rough * 1.2, 5);
    lines.push({ points, level: 1, width: 0.55 });
    if (random() < 0.6) {
      const from = points[Math.floor(points.length * (0.3 + random() * 0.4))];
      const turn = angle + (random() < 0.5 ? -1 : 1) * (0.3 + random() * 0.4);
      const far = length * (0.3 + random() * 0.3);
      const to = { x: from.x + Math.sin(turn) * far, y: from.y + Math.cos(turn) * far };
      lines.push({ points: jagged(random, from, to, rough * 1.3, 4), level: 2, width: 0.35 });
    }
  }
  return lines;
}

/** How long the leader takes to reach the ground, in milliseconds, before the bright return stroke. */
const LEADER: Record<Exclude<BoltLook, "now">, number> = { branching: 50, forked: 100, yellow: 40 };

/**
 * How bright a bolt is at an age in milliseconds, from 0 to 1, for a strike shown for `time`: a faint leader that
 * creeps down, then a bright return stroke and one or two more as the channel flickers, gone by the end. With soft,
 * one stroke that fades, without flicker.
 */
export function boltLevel(age: number, time: number, look: Exclude<BoltLook, "now">, strokes: number, soft = false) {
  const leader = LEADER[look];
  if (age < 0 || age >= time) return 0;
  if (age < leader) return 0.35;
  const end = 1 - Math.min(1, Math.max(0, (age - 0.8 * time) / (0.2 * time)));
  if (soft) return pulse(age - leader, 1, 140) * end;
  const after = age - leader;
  let level = 0.25 * Math.exp(-after / 200);
  for (let stroke = 0; stroke < strokes; stroke++)
    level = Math.max(level, (1 - 0.25 * stroke) * pulse(after - stroke * 120, 1, 40));
  return level * end;
}

/** The colours of each look: the glow around the channel, and its core. */
const BOLT_COLORS: Record<Exclude<BoltLook, "now">, { glow: string; core: string; halo: boolean }> = {
  branching: { glow: "150, 140, 255", core: "255, 255, 255", halo: true },
  forked: { glow: "175, 195, 255", core: "235, 242, 255", halo: false },
  yellow: { glow: "255, 220, 60", core: "255, 255, 40", halo: true }
};

/**
 * Draws a bolt of lightning at an age in milliseconds: its lines from the top down as the leader reaches them, a glow
 * of a few wide, faint strokes and a bright core. The glow is drawn by stroking, not by the shadow of the canvas,
 * which costs much more on a large screen. yellow is the bolt of the original, its strands as before, with a glow.
 */
export function drawBolt(
  context: CanvasRenderingContext2D,
  beam: Beam,
  age: number,
  time: number,
  look: Exclude<BoltLook, "now">,
  lines: BoltLine[],
  pixel: number,
  field: { width: number; height: number },
  soft = false
) {
  const strokes = 2 + Math.floor(hash(Math.round(beam.x2), Math.round(beam.y2), 7) * 2);
  const level = boltLevel(age, time, look, strokes, soft);
  if (level <= 0) return;
  const height = beam.y2 - beam.y1;
  const reached = beam.y1 + height * Math.min(1, age / LEADER[look]);
  const row = rows(field);
  const core = Math.max(1.5 * pixel, 0.9 * row);
  const { glow, core: white, halo } = BOLT_COLORS[look];
  // The branches shine with the first stroke and then fade, while the channel flickers on
  const branchLevel = level * (age < LEADER[look] + 90 ? 1 : 0.4);
  context.save();
  context.beginPath();
  context.rect(0, 0, field.width, reached + core);
  context.clip();
  context.globalCompositeOperation = "lighter";
  context.lineCap = "round";
  context.lineJoin = "round";
  const stroke = (filter: (line: BoltLine) => boolean, width: number, color: string, alpha: number) => {
    for (const line of lines.filter(filter)) {
      context.beginPath();
      line.points.forEach((point, index) =>
        index === 0 ? context.moveTo(point.x, point.y) : context.lineTo(point.x, point.y)
      );
      context.strokeStyle = `rgba(${color}, ${Math.min(1, alpha * (line.level === 0 ? level : branchLevel))})`;
      context.lineWidth = width * Math.max(line.width, line.level === 0 ? 1 : 0.5);
      context.stroke();
    }
  };
  if (halo) stroke((line) => line.level < 2, core * 9, glow, 0.08);
  stroke((line) => line.level < 2, core * 4, glow, 0.2);
  stroke(() => true, core * 1.8, glow, 0.5);
  stroke(() => true, core * (look === "forked" ? 0.8 : 1), white, 1);
  context.restore();
}

/** The picture of the light that a strike adds to the sky, a pixel wide: stretched over the field. */
let skyLight: HTMLCanvasElement | null = null;

/**
 * Draws the light a strike gives the sky and the cloud for a moment, as the original's does: added most at the top,
 * where it measured #6161db for #20209a, half of that two fifths of the way down, and little lower. The light of a
 * flash inside the cloud is added at the top of the bolt.
 */
export function drawStrikeLight(
  context: CanvasRenderingContext2D,
  field: FieldState,
  cloud: CloudLook,
  scale: number,
  x: number,
  level: number
) {
  if (level <= 0.003 || typeof document === "undefined") return;
  if (!skyLight) {
    skyLight = document.createElement("canvas");
    skyLight.width = 1;
    skyLight.height = 128;
    const paint = skyLight.getContext("2d");
    if (paint) {
      const light = paint.createLinearGradient(0, 0, 0, 128);
      light.addColorStop(0, "rgb(65, 65, 65)");
      light.addColorStop(0.45, "rgb(32, 32, 32)");
      light.addColorStop(1, "rgb(6, 6, 6)");
      paint.fillStyle = light;
      paint.fillRect(0, 0, 1, 128);
    }
  }
  context.save();
  context.globalCompositeOperation = "lighter";
  context.globalAlpha = Math.min(1, level);
  context.imageSmoothingEnabled = true;
  context.drawImage(skyLight, 0, 0, field.width, field.height);
  context.restore();
  const place = Math.min(FLASH_PLACES - 1, Math.max(0, Math.floor((x / field.width) * FLASH_PLACES)));
  drawCloudLight(context, field, cloud, scale, place, level);
}

/** How strong the light of a strike is in the sky: a fifth of it when calmer, as the flash of a nuke is. */
export const SOFT_LIGHT = 0.2;

/**
 * Draws what moves in the storm under the tanks: the flashes inside the cloud, the light of the strikes, and the
 * rain. time is Date.now(), so that every screen sees the same; now is performance.now(), the clock of the beams.
 */
export function drawStorm(
  context: CanvasRenderingContext2D,
  field: FieldState,
  look: StormLook,
  time: number,
  now: number,
  beams: readonly (Beam & { at: number; lightning?: boolean })[],
  strikeTime: number,
  wind: number,
  scale: number,
  soft: boolean
) {
  if (field.scenery?.sky !== "storm") return;
  const seed = field.scenery.seed;
  if (look.flashes) {
    const flash = cloudFlash(seed, time, soft);
    if (flash) drawCloudLight(context, field, look.cloud, scale, flash.place, flash.level);
  }
  if (look.bolt !== "now") {
    for (const beam of beams) {
      if (!beam.lightning) continue;
      // The sky is lit by the return stroke, not by the faint leader before it
      if (now - beam.at < LEADER[look.bolt]) continue;
      const strokes = 2 + Math.floor(hash(Math.round(beam.x2), Math.round(beam.y2), 7) * 2);
      const level = boltLevel(now - beam.at, strikeTime, look.bolt, strokes, soft) * (soft ? SOFT_LIGHT : 0.9);
      drawStrikeLight(context, field, look.cloud, scale, beam.x1, level);
    }
  }
  drawRain(context, field, look.rain, time, wind, scale, rainLevel(seed, time, look.showers), soft);
}
