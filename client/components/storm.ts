/**
 * The weather of the Stormy sky as it is drawn (issue 243), our own, chosen on a trial page among other looks:
 * flashes inside the cloud now and then, a drizzle in showers that leans with the wind, and a strike of lightning
 * that forks as real lightning does and lights the sky. All of it is only drawn, never simulated: where, when and
 * how hard lightning strikes is decided by the rules (shared/sim/weather.ts) and does not change here. What is drawn
 * comes from the seed of the round, the place of the strike and the clock, so it is the same on every screen whose
 * clock is right.
 */
import type { FieldState } from "../../shared/protocol";
import { createRandom } from "../../shared/sim/random";
import { cloudPicture } from "./Scenery";
import { FLASH_PLACES, hash, noise } from "./stormCloud";

type Point = { x: number; y: number };
type Beam = { x1: number; y1: number; x2: number; y2: number };

/** The rows of the original's 440 in the height of a field: the sizes below are in them, so that any field looks alike. */
const rows = (field: { height: number }) => field.height / 440;

/** A pulse of light at an age in milliseconds: up in rise, then fading by about two thirds every fade, gone by 4 fades. */
function pulse(age: number, rise: number, fade: number) {
  if (age < 0 || age > rise + 4 * fade) return 0;
  if (age < rise) return age / rise;
  return Math.max(0, (Math.exp(-(age - rise) / fade) - Math.exp(-4)) / (1 - Math.exp(-4)));
}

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

/**
 * Draws the light of a flash at one of the places of the cloud, added to it, in pixels of the field. offset is how
 * far a drifting cloud has drifted (StormFollow), or null for a still one.
 */
function drawCloudLight(
  context: CanvasRenderingContext2D,
  field: FieldState,
  scale: number,
  place: number,
  level: number,
  offset: number | null = null
) {
  if (level <= 0.003) return;
  const painted = cloudPicture(field.scenery?.seed ?? 0, field.width * scale, field.height * scale, offset !== null);
  const light = painted?.flashes[place];
  if (!light) return;
  context.save();
  context.globalCompositeOperation = "lighter";
  context.globalAlpha = Math.min(1, level);
  if (offset === null) context.drawImage(light, 0, 0, light.width / scale, light.height / scale);
  else drawWrapped(context, light, offset, scale);
  context.restore();
}

// The rain

/** How a kind of drop looks: how many fall in a square of 100 rows of the original, how long one is and how fast it falls, in rows, and how clear it is. */
export interface DropLook {
  drops: number;
  length: number;
  speed: number;
  alpha: number;
}

/**
 * The drops of the rain, in three kinds (issue 273): a drizzle of a few short, faint drops, and in a harder rain also
 * longer, faster and clearer ones. Light rain is the first kind alone, as the storm had it in 0.84; medium rain adds
 * the second, and heavy rain the third, so that the harder the rain, the more, the longer and the brighter its
 * streaks. Each kind keeps its speed, so that a drop never jumps when the rain grows or eases.
 */
export const DROPS: DropLook[] = [
  { drops: 5, length: 6, speed: 300, alpha: 0.2 },
  { drops: 5, length: 9, speed: 360, alpha: 0.24 },
  { drops: 10, length: 12, speed: 430, alpha: 0.28 }
];
/** The drizzle, the first kind of drop. */
export const RAIN = DROPS[0];

/** How hard it rains: light, medium or heavy (issue 273), as a strength of 0, 1 or 2 and anything between. */
export type RainStrength = "light" | "medium" | "heavy";
export const STRENGTHS: Record<RainStrength, number> = { light: 0, medium: 1, heavy: 2 };
/** How often a shower is light and medium; the rest are heavy, the rarest. */
export const SHOWER_CHANCES: [number, number] = [0.5, 0.35];

/** How far the rain leans for each point of wind, sideways for each row down, and how far it leans at most. */
export const RAIN_LEAN = 1 / 450;
export const RAIN_LEAN_MOST = 0.4;
/** How long a shower takes to come and go, in milliseconds: rain is seen about a third of the time. */
const SHOWER_TIME = 14000;

/** How far the rain leans in a wind: sideways for each row down, to the side the wind blows. */
export const rainLean = (wind: number, each = RAIN_LEAN, most = RAIN_LEAN_MOST) =>
  Math.max(-most, Math.min(most, wind * each));

/** How much of the rain falls at a time, from 0 to 1: it comes and goes in showers. */
export function rainLevel(seed: number, time: number) {
  const level = noise(seed ^ 0x5a1d, time / SHOWER_TIME, 0.5);
  return Math.min(1, Math.max(0, (level - 0.5) / 0.2));
}

/**
 * How hard the shower at a time is, from 0 (light) to 2 (heavy): each shower is drawn light, medium or heavy by
 * chance (SHOWER_CHANCES) from the seed, at the same points of the clock as the showers themselves (rainLevel), and
 * eases from one to the next between them.
 */
export function showerStrength(seed: number, time: number) {
  const at = time / SHOWER_TIME;
  const step = Math.floor(at);
  const strength = (point: number) => {
    const chance = hash(seed ^ 0x5a1d, point, 21);
    return chance < SHOWER_CHANCES[0] ? 0 : chance < SHOWER_CHANCES[0] + SHOWER_CHANCES[1] ? 1 : 2;
  };
  const [from, to] = [strength(step), strength(step + 1)];
  const t = at - step;
  return from + (to - from) * t * t * (3 - 2 * t);
}

/** How many of each kind of drop fall at a strength from 0 (light) to 2 (heavy), as a share of all of that kind. */
export const dropShares = (strength: number) => [
  1,
  Math.min(1, Math.max(0, strength)),
  Math.min(1, Math.max(0, strength - 1))
];

/**
 * Where the drops of the rain are at a time: the lower end of each, in pixels of the field, from under the cloud
 * down to the dirt, leaning sideways by lean for each row down. Each drop is where the clock and the seed put it,
 * so nothing is kept from a frame to the next. level is how much of the rain falls (rainLevel) and strength how
 * hard it is (showerStrength); with soft, half the drops, falling slower. The drops are given by their kind.
 */
export function rainDrops(
  field: Pick<FieldState, "width" | "height" | "terrain" | "scenery">,
  time: number,
  wind: number,
  level: number,
  soft = false,
  strength = 0,
  lean = rainLean(wind)
) {
  const row = rows(field);
  const top = 30 * row;
  const seed = field.scenery?.seed ?? 0;
  const seconds = time / 1000;
  const shares = dropShares(strength);
  const kinds = DROPS.map((look, kind) => {
    const length = look.length * row;
    const speed = look.speed * row * (soft ? 0.6 : 1);
    const span = field.height - top + length;
    const wide = field.width + Math.abs(lean) * span;
    const shift = lean > 0 ? lean * span : 0;
    const count = Math.round(
      ((field.width * field.height) / (100 * row) ** 2) * look.drops * shares[kind] * level * (soft ? 0.5 : 1)
    );
    const drops: Point[] = [];
    for (let each = 0; each < count; each++) {
      const drop = each + kind * 100003;
      const fast = 0.85 + 0.3 * hash(seed, drop, 13);
      const fallen = (hash(seed, drop, 12) * span + speed * fast * seconds) % span;
      const head = top + fallen;
      const x = hash(seed, drop, 11) * wide - shift + lean * fallen;
      if (x < 0 || x >= field.width || fallen < length) continue;
      // A drop that has reached the dirt is gone
      if (head > (field.terrain[Math.floor(x)]?.[0] ?? field.height)) continue;
      drops.push({ x, y: head });
    }
    return { drops, length, alpha: look.alpha };
  });
  return { drops: kinds.flatMap((kind) => kind.drops), length: kinds[0].length, lean, kinds };
}

/**
 * Draws the rain: thin, pale streaks under the cloud, leaning with the wind (rainDrops), a path for each kind of
 * drop. Drawn under the tanks, the shots and the traces, and faint, so that it never hides them.
 */
function drawRain(
  context: CanvasRenderingContext2D,
  field: FieldState,
  time: number,
  lean: number,
  level: number,
  strength: number,
  scale: number,
  soft: boolean
) {
  if (level <= 0) return;
  const { kinds } = rainDrops(field, time, 0, level, soft, strength, lean);
  // A pixel of the screen wide, a little wider on a dense one
  context.lineWidth = Math.max(1, (typeof window === "undefined" ? 1 : window.devicePixelRatio || 1) * 0.6) / scale;
  context.lineCap = "butt";
  for (const { drops, length, alpha } of kinds) {
    if (drops.length === 0) continue;
    context.beginPath();
    for (const drop of drops) {
      context.moveTo(drop.x - lean * length, drop.y - length);
      context.lineTo(drop.x, drop.y);
    }
    context.strokeStyle = `rgba(185, 198, 235, ${alpha})`;
    context.stroke();
  }
}

// How the storm moves (issue 272)

/**
 * How the storm moves, while its looks are tried on the page #/storm: how fast the cloud drifts with the wind, in
 * rows of the original a second at a wind of 100 (0: still, painted with the sky, as in 0.84), how far the rain
 * leans with it (rainLean), and how hard it rains: in showers of drizzle as in 0.84 ("now"), always at one strength,
 * or in showers of each strength by chance. pace makes the showers come and go faster, to see them on the page.
 */
export interface StormMotion {
  drift: number;
  lean: number;
  leanMost: number;
  rain: "now" | RainStrength | "showers";
  pace?: number;
}

/** The storm as it moves in 0.84: a still cloud, a drizzle in showers, leaning a little. */
export const STORM_NOW: StormMotion = { drift: 0, lean: RAIN_LEAN, leanMost: RAIN_LEAN_MOST, rain: "now" };

/** The cloud drifts at most as fast as in this wind, so that a strong wind does not tear it across the sky. */
export const DRIFT_WIND_MOST = 250;
/** How slowly the drift and the lean follow a change of the wind: about two thirds of the way in this many seconds. */
const DRIFT_EASE = 1.5;
const LEAN_EASE = 0.6;
/** How much slower the cloud drifts when less motion is asked for. */
export const SOFT_DRIFT = 0.4;

/**
 * Where the drifting cloud is and how far the rain leans as they are shown, kept from a frame to the next so that
 * they follow a change of the wind smoothly. While the wind stays the same, the cloud is where the seed and the
 * clock put it, so every screen sees it in the same place.
 */
export interface StormFollow {
  seed: number;
  /** How far the cloud has drifted to the right, in pixels of the field, and how fast it drifts now. */
  offset: number;
  speed: number;
  lean: number;
  at: number;
}

/** How fast the cloud drifts in a wind, in pixels of the field a second, to the side the wind blows. */
export function driftSpeed(field: { height: number }, wind: number, drift: number, soft = false) {
  const blown = Math.max(-DRIFT_WIND_MOST, Math.min(DRIFT_WIND_MOST, wind));
  return (drift * rows(field) * blown * (soft ? SOFT_DRIFT : 1)) / 100;
}

/** Moves the cloud and the lean of the rain on to a time (Date.now()), towards how the wind now blows. */
export function followStorm(
  follow: StormFollow | null,
  field: Pick<FieldState, "width" | "height" | "scenery">,
  wind: number,
  motion: StormMotion,
  time: number,
  soft: boolean
): StormFollow {
  const seed = field.scenery?.seed ?? 0;
  const speed = driftSpeed(field, wind, motion.drift, soft);
  const lean = rainLean(wind, motion.lean, motion.leanMost);
  if (!follow || follow.seed !== seed) {
    const offset = hash(seed, 0, 31) * field.width + (speed * time) / 1000;
    return { seed, offset: ((offset % field.width) + field.width) % field.width, speed, lean, at: time };
  }
  const seconds = Math.max(0, (time - follow.at) / 1000);
  const eased = follow.speed + (speed - follow.speed) * (1 - Math.exp(-seconds / DRIFT_EASE));
  const offset = (follow.offset + ((follow.speed + eased) / 2) * seconds) % field.width;
  return {
    seed,
    offset: offset < 0 ? offset + field.width : offset,
    speed: eased,
    lean: follow.lean + (lean - follow.lean) * (1 - Math.exp(-seconds / LEAN_EASE)),
    at: time
  };
}

/** Draws a picture of the screen's pixels that wraps round across the field, moved offset pixels of the field to the right. */
function drawWrapped(context: CanvasRenderingContext2D, picture: HTMLCanvasElement, offset: number, scale: number) {
  // In whole pixels of the screen, a pixel of the picture to one of the screen, so that the two copies meet without
  // the sky showing through a seam between them
  const at = context.getTransform();
  const wide = picture.width;
  const shift = ((Math.round(offset * scale) % wide) + wide) % wide;
  const left = Math.round(at.e) + shift - wide;
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.drawImage(picture, left, Math.round(at.f));
  context.drawImage(picture, left + wide, Math.round(at.f));
  context.restore();
}

// The bolt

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

/** How many branches a bolt has, how far they reach, as a share of its height, and how jagged it is. */
const BRANCHES: [number, number] = [7, 11];
const REACH: [number, number] = [0.06, 0.22];
const ROUGH = 0.26;

/**
 * The lines of a bolt from the top of the field down to where it strikes: a jagged channel, with many fine branches
 * that leave it downwards and end in the air, and some of them forking again. Made from the place of the strike, as
 * the bolt of the original is, so that it is the same on every frame and every screen.
 */
export function boltLines(beam: Beam): BoltLine[] {
  const random = createRandom(Math.round(beam.x2 * 7919 + beam.y2 * 104729) ^ 0xb017);
  const height = beam.y2 - beam.y1;
  const channel = jagged(random, { x: beam.x1, y: beam.y1 }, { x: beam.x2, y: beam.y2 }, ROUGH, 7);
  const lines: BoltLine[] = [{ points: channel, level: 0, width: 1 }];
  const count = BRANCHES[0] + Math.floor(random() * (BRANCHES[1] - BRANCHES[0] + 1));
  for (let branch = 0; branch < count; branch++) {
    const share = 0.06 + random() * 0.66;
    const start = channel[Math.min(channel.length - 2, Math.floor(share * channel.length))];
    const side = random() < 0.5 ? -1 : 1;
    const angle = (0.3 + random() * 0.6) * side;
    const length = height * (REACH[0] + random() * (REACH[1] - REACH[0])) * (1 - share * 0.5);
    const end = { x: start.x + Math.sin(angle) * length, y: start.y + Math.cos(angle) * length };
    const points = jagged(random, start, end, ROUGH * 1.2, 5);
    lines.push({ points, level: 1, width: 0.55 });
    if (random() < 0.6) {
      const from = points[Math.floor(points.length * (0.3 + random() * 0.4))];
      const turn = angle + (random() < 0.5 ? -1 : 1) * (0.3 + random() * 0.4);
      const far = length * (0.3 + random() * 0.3);
      const to = { x: from.x + Math.sin(turn) * far, y: from.y + Math.cos(turn) * far };
      lines.push({ points: jagged(random, from, to, ROUGH * 1.3, 4), level: 2, width: 0.35 });
    }
  }
  return lines;
}

/** How long the leader takes to reach the ground, in milliseconds, before the bright return stroke. */
export const LEADER = 100;

/** How many strokes a strike flickers with: two or three, from its place. */
const strokesOf = (beam: Beam) => 2 + Math.floor(hash(Math.round(beam.x2), Math.round(beam.y2), 7) * 2);

/**
 * How bright a bolt is at an age in milliseconds, from 0 to 1, for a strike shown for `time`: a faint leader that
 * creeps down, then a bright return stroke and one or two more as the channel flickers, gone by the end. With soft,
 * one stroke that fades, without flicker.
 */
export function boltLevel(age: number, time: number, strokes: number, soft = false) {
  if (age < 0 || age >= time) return 0;
  if (age < LEADER) return 0.35;
  const end = 1 - Math.min(1, Math.max(0, (age - 0.8 * time) / (0.2 * time)));
  const after = age - LEADER;
  if (soft) return pulse(after, 1, 140) * end;
  let level = 0.25 * Math.exp(-after / 200);
  for (let stroke = 0; stroke < strokes; stroke++) {
    level = Math.max(level, (1 - 0.25 * stroke) * pulse(after - stroke * 120, 1, 40));
  }
  return level * end;
}

/** The pale blue of the glow around the channel, and the near white of its core. */
const BOLT_GLOW = "175, 195, 255";
const BOLT_CORE = "235, 242, 255";

/**
 * Draws a bolt of lightning at an age in milliseconds: its lines from the top down as the leader reaches them, a glow
 * of a few wide, faint strokes and a bright core. The glow is drawn by stroking, not by the shadow of the canvas,
 * which costs much more on a large screen. pixel is a pixel of the screen in pixels of the field.
 */
export function drawBolt(
  context: CanvasRenderingContext2D,
  beam: Beam,
  age: number,
  time: number,
  pixel: number,
  field: { width: number; height: number },
  soft = false
) {
  const level = boltLevel(age, time, strokesOf(beam), soft);
  if (level <= 0) return;
  const lines = boltLines(beam);
  const reached = beam.y1 + (beam.y2 - beam.y1) * Math.min(1, age / LEADER);
  const core = Math.max(1.5 * pixel, 0.9 * rows(field));
  // The branches shine with the first stroke and then fade, while the channel flickers on
  const branchLevel = level * (age < LEADER + 90 ? 1 : 0.4);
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
  stroke((line) => line.level < 2, core * 4, BOLT_GLOW, 0.2);
  stroke(() => true, core * 1.8, BOLT_GLOW, 0.5);
  stroke(() => true, core * 0.8, BOLT_CORE, 1);
  context.restore();
}

/** The picture of the light that a strike adds to the sky, a pixel wide: stretched over the field. */
let skyLight: HTMLCanvasElement | null = null;

/**
 * The light a strike adds to the sky, as the original's lightning adds it, by the share of the height of the field:
 * at the top of the sky #6161db for #20209a, and #3030aa for #10108a at row 200 of 440, 0.45 of the way down. Little
 * is added further down.
 */
export const STRIKE_LIGHT: [number, number][] = [
  [0, 0x41],
  [0.45, 0x20],
  [1, 6]
];

/**
 * Draws the light a strike gives the sky and the cloud for a moment (STRIKE_LIGHT), and the light of a flash inside
 * the cloud where the bolt leaves it.
 */
function drawStrikeLight(
  context: CanvasRenderingContext2D,
  field: FieldState,
  scale: number,
  x: number,
  level: number,
  offset: number | null
) {
  if (level <= 0.003 || typeof document === "undefined") return;
  if (!skyLight) {
    skyLight = document.createElement("canvas");
    skyLight.width = 1;
    skyLight.height = 128;
    const paint = skyLight.getContext("2d");
    if (paint) {
      const light = paint.createLinearGradient(0, 0, 0, 128);
      for (const [at, add] of STRIKE_LIGHT) light.addColorStop(at, `rgb(${add}, ${add}, ${add})`);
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
  // The place of the cloud over the strike, where it has drifted to
  const across = (((x - (offset ?? 0)) % field.width) + field.width) % field.width;
  const place = Math.min(FLASH_PLACES - 1, Math.max(0, Math.floor((across / field.width) * FLASH_PLACES)));
  drawCloudLight(context, field, scale, place, level, offset);
}

/** How strong the light of a strike is in the sky: a fifth of it when calmer, as the flash of a nuke is. */
export const SOFT_LIGHT = 0.2;

/**
 * Draws what moves in a storm under the tanks: the cloud as it drifts, the flashes inside it, the light of the
 * strikes, and the rain. time is Date.now(), so that every screen sees the same; now is performance.now(), the clock
 * of the beams. follow is where the cloud and the lean were in the frame before (followStorm), and the new one is
 * given back. With soft (prefers-reduced-motion) the cloud drifts slower, the flashes are dim and rare, the rain
 * sparse and slow, and the light of a strike a fifth as strong, without flicker.
 */
export function drawStorm(
  context: CanvasRenderingContext2D,
  field: FieldState,
  time: number,
  now: number,
  beams: readonly (Beam & { at: number; lightning?: boolean })[],
  strikeTime: number,
  wind: number,
  scale: number,
  soft: boolean,
  motion: StormMotion = STORM_NOW,
  follow: StormFollow | null = null
): StormFollow | null {
  if (field.scenery?.sky !== "storm") return null;
  const seed = field.scenery.seed;
  const moved = followStorm(follow, field, wind, motion, time, soft);
  const offset = motion.drift > 0 ? moved.offset : null;
  if (offset !== null) {
    const painted = cloudPicture(seed, field.width * scale, field.height * scale, true);
    if (painted) drawWrapped(context, painted.cloud, offset, scale);
  }
  const flash = cloudFlash(seed, time, soft);
  if (flash) drawCloudLight(context, field, scale, flash.place, flash.level, offset);
  for (const beam of beams) {
    // The sky is lit by the return stroke, not by the faint leader before it
    if (!beam.lightning || now - beam.at < LEADER) continue;
    const level = boltLevel(now - beam.at, strikeTime, strokesOf(beam), soft) * (soft ? SOFT_LIGHT : 0.9);
    drawStrikeLight(context, field, scale, beam.x1, level, offset);
  }
  const showers = time * (motion.pace ?? 1);
  const [level, strength] =
    motion.rain === "now"
      ? [rainLevel(seed, time), 0]
      : motion.rain === "showers"
        ? [rainLevel(seed, showers), showerStrength(seed, showers)]
        : [1, STRENGTHS[motion.rain]];
  drawRain(context, field, time, moved.lean, level, strength, scale, soft);
  return moved;
}
