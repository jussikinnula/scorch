/**
 * The bodies of the sky, our own (issues 276, 277 and 281): a sun of the Sunset sky that looks real, and on the Stars
 * sky a moon and shooting stars. The sun and the moon stand still, so they are drawn into the sky layer once for a
 * round and a size of the screen (drawSun, drawMoon); the shooting stars move, and are drawn on every frame, cheaply
 * (drawSkyMotion). Everything comes from the seed of the round and the clock, so every screen sees the same. They are
 * only drawn: nothing in the game changes.
 */
import type { FieldState } from "../../shared/protocol";
import type { Terrain } from "../../shared/sim/terrain";
import { ordered } from "./pictureJobs";

/** The height of the playing area of the original in 640x480, to which the sizes here are measured. */
const ORIGINAL_HEIGHT = 440;

/** A number from 0 to 1 for two whole numbers, the same for the same two. */
export function hash2(a: number, b: number) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A source of numbers from 0 to 1 for a seed and a number, the same for the same two. */
function numbers(seed: number, slot: number) {
  let at = 0;
  return () => hash2(hash2(seed, slot) * 4294967296, at++);
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const smoothstep = (low: number, high: number, value: number) => smooth(clamp((value - low) / (high - low)));

/** Smooth noise along a line, from 0 to 1. */
function noise1(x: number, seed: number) {
  const i = Math.floor(x);
  return hash2(i, seed) + (hash2(i + 1, seed) - hash2(i, seed)) * smooth(x - i);
}

/** Smooth noise in space, from 0 to 1. */
function noise3(x: number, y: number, z: number, seed: number) {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [smooth(x - i), smooth(y - j), smooth(z - k)];
  const at = (a: number, b: number, c: number) => hash2(hash2(a, b) * 4294967296 + c * 7919, seed);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  return lerp(
    lerp(lerp(at(i, j, k), at(i + 1, j, k), u), lerp(at(i, j + 1, k), at(i + 1, j + 1, k), u), v),
    lerp(lerp(at(i, j, k + 1), at(i + 1, j, k + 1), u), lerp(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), u), v),
    w
  );
}

function fbm3(x: number, y: number, z: number, seed: number, octaves: number) {
  let [sum, weight, total] = [0, 1, 0];
  for (let octave = 0; octave < octaves; octave++) {
    sum += weight * noise3(x, y, z, seed + octave);
    total += weight;
    weight /= 2;
    [x, y, z] = [x * 2.03, y * 2.03, z * 2.03];
  }
  return sum / total;
}

// --- The sun --------------------------------------------------------------------------------------------------------

/**
 * Draws the sun half set in the middle of the bottom of the field, where the original has it and as large (215 rows
 * of its 440): a bright white-gold core that darkens and reddens towards its edge, as a star does (limb darkening),
 * with a thin warm rim.
 */
export function drawSun(context: CanvasRenderingContext2D, left: number, top: number, width: number, height: number) {
  const unit = height / ORIGINAL_HEIGHT;
  const [x, y, radius] = [left + width / 2, top + height, 215 * unit];
  context.save();
  context.globalCompositeOperation = "screen";
  const edge = context.createRadialGradient(x, y, radius * 0.97, x, y, radius * 1.12);
  edge.addColorStop(0, "rgba(255, 200, 90, 0.55)");
  edge.addColorStop(1, "rgba(255, 170, 80, 0)");
  context.fillStyle = edge;
  context.fillRect(left, top, width, height);
  context.restore();

  const face = context.createRadialGradient(x, y, 0, x, y, radius);
  face.addColorStop(0, "#ffffff");
  face.addColorStop(0.55, "#fffad0");
  face.addColorStop(0.8, "#fff08a");
  face.addColorStop(0.92, "#ffd658");
  face.addColorStop(0.98, "#ffb640");
  face.addColorStop(1, "#ff9e30");
  context.fillStyle = face;
  context.beginPath();
  context.arc(x, y, radius, Math.PI, 2 * Math.PI);
  context.closePath();
  context.fill();
}

// --- The moon -------------------------------------------------------------------------------------------------------

/** How many of the Stars skies have a moon: our own value. */
export const MOON_CHANCE = 0.4;

/** Whether the Stars round of a seed has a moon. */
export const hasMoon = (seed: number) => numbers(seed, 2770)() < MOON_CHANCE;

/** The phase of the moon: how much of its disc is lit, from 0 to 1, and whether it is waxing (lit on the right). */
export interface MoonPhase {
  lit: number;
  waxing: boolean;
}

/** The thinnest crescent drawn: near a new moon, the real one is not seen at all. */
export const MOON_THINNEST = 0.1;
/** A moon lit at least this much is full to the eye. */
export const MOON_FULL = 0.95;
/**
 * How many of the moons are full: our own value, a little more than the one in seven that chance alone would give, as
 * a full moon is the finest.
 */
export const MOON_FULL_CHANCE = 0.2;

/** How far from full the moon has gone round, in radians, when a part of its disc is lit: 0 when full. */
const angleOf = (lit: number) => Math.acos(2 * lit - 1);

/**
 * The phase of the moon of a round, from its seed (issue 391), so that different nights have different moons and every
 * screen draws the same: full in MOON_FULL_CHANCE of them, and otherwise anywhere on its way round from a thin
 * crescent to nearly full, as likely waxing as waning.
 */
export function moonPhase(seed: number): MoonPhase {
  const random = numbers(seed, 2774);
  const [full, along, side] = [random() < MOON_FULL_CHANCE, random(), random()];
  // Evenly along its way round, as the real one goes, and not evenly by how much is lit
  const [from, to] = full ? [0, angleOf(MOON_FULL)] : [angleOf(MOON_FULL), angleOf(MOON_THINNEST)];
  const lit = (1 + Math.cos(from + (to - from) * along)) / 2;
  return { lit, waxing: side < 0.5 };
}

/** The radius of the moon in rows of the original. */
export const MOON_RADIUS = 15;

/**
 * Where the moon of a round is, from its seed, in parts of the width and the height of the field: high enough that no
 * land reaches it, and clear of the wind written in the top right corner.
 */
export function moonPlace(seed: number) {
  const random = numbers(seed, 2772);
  return { x: 0.12 + 0.52 * random(), y: 0.13 + 0.1 * random() };
}

/** The face of the moon is the same in every round, as the real one's is: only its phase and place change. */
const MOON_FACE = 277;

interface Crater {
  center: [number, number, number];
  radius: number;
  depth: number;
  bright: number;
  rays: boolean;
  across: [number, number, number];
  up: [number, number, number];
}

function makeCraters(): Crater[] {
  const random = numbers(MOON_FACE, 1);
  const craters: Crater[] = [];
  for (let k = 0; k < 90; k++) {
    // On the face towards us, spread evenly over the sphere
    const z = 0.05 + 0.95 * random();
    const angle = 2 * Math.PI * random();
    const ring = Math.sqrt(1 - z * z);
    const center: [number, number, number] = [ring * Math.cos(angle), ring * Math.sin(angle), z];
    // Many small and a few large
    const radius = 0.018 + 0.16 * random() ** 3.2;
    const rays = k < 2;
    const across = normalize(cross(center, [0, 1, 0.0001]));
    craters.push({
      center,
      radius: rays ? 0.035 : radius,
      depth: 0.5 + 0.5 * random(),
      bright: rays ? 0.25 : 0.12 * random() - 0.02,
      rays,
      across,
      up: cross(center, across)
    });
  }
  return craters;
}

function cross(a: number[], b: number[]): [number, number, number] {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalize(v: [number, number, number]): [number, number, number] {
  const length = Math.hypot(...v) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

let craters: Crater[] | null = null;

/**
 * The picture of the moon, a disc of a radius in pixels of the screen, drawn from nothing: dark seas and bright
 * highlands, craters with rims that throw shadows near the line between day and night and none at full moon, bright
 * rays around two young craters, a soft edge to the night side and the faint earthshine on it. It is lit as the moon
 * is, almost evenly to its edge (after Lommel and Seeliger), so a full moon is a flat bright disc as the real one is.
 */
export function moonPixels(radius: number, phase: MoonPhase, tilt = -0.35) {
  craters ??= makeCraters();
  const size = Math.ceil(2 * radius) + 2;
  const middle = size / 2;
  const pixels = new Uint8ClampedArray(size * size * 4);
  // The direction of the sun: behind the moon at new moon, behind us at full
  const phaseAngle = Math.acos(clamp(2 * phase.lit - 1, -1, 1));
  const side = phase.waxing ? 1 : -1;
  const sideways = Math.sin(phaseAngle) * side;
  const light = [sideways * Math.cos(tilt), sideways * Math.sin(tilt), Math.cos(phaseAngle)];
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const nx = (column + 0.5 - middle) / radius;
      const ny = (row + 0.5 - middle) / radius;
      const away = Math.hypot(nx, ny);
      const cover = clamp((1 - away) * radius + 0.5);
      if (cover <= 0) continue;
      const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, away) ** 2));
      const n = [nx, -ny, nz];
      // The seas: dark, smooth, a little blue; and the grain of the highlands
      const sea = smoothstep(0.47, 0.6, fbm3(n[0] * 1.2 + 3, n[1] * 1.2 + 1, n[2] * 1.2, MOON_FACE, 3));
      const grain = fbm3(n[0] * 9, n[1] * 9, n[2] * 9, MOON_FACE + 9, 3);
      let albedo = 0.95 - 0.38 * sea + 0.14 * (grain - 0.5) * (1 - 0.6 * sea);
      let slope = 0;
      for (const crater of craters) {
        const v = [n[0] - crater.center[0], n[1] - crater.center[1], n[2] - crater.center[2]];
        const distance = Math.hypot(v[0], v[1], v[2]);
        const reach = crater.rays ? 7 : 1.3;
        const t = distance / crater.radius;
        if (t >= reach) continue;
        // Which way is out from the middle of the crater, and how the sun falls along it
        const out = distance > 1e-6 ? [v[0] / distance, v[1] / distance, v[2] / distance] : [0, 0, 0];
        const towards = out[0] * light[0] + out[1] * light[1] + out[2] * light[2];
        if (t < 1) {
          // The bowl: its wall facing the sun is lit, the other in shadow
          slope -= towards * crater.depth * 0.9 * t ** 1.5;
          albedo += crater.bright * (1 - t) * 0.6 - 0.04 * crater.depth * (1 - t);
        } else if (t < 1.3) {
          // The rim stands up and falls away outside
          const rim = 1 - (t - 1) / 0.3;
          slope += towards * crater.depth * 0.5 * rim;
          albedo += 0.07 * rim;
        }
        if (crater.rays && t > 0.8) {
          const a = Math.atan2(
            v[0] * crater.up[0] + v[1] * crater.up[1] + v[2] * crater.up[2],
            v[0] * crater.across[0] + v[1] * crater.across[1] + v[2] * crater.across[2]
          );
          const ray = noise1(((a + Math.PI) / (2 * Math.PI)) * 23, MOON_FACE + 5) ** 5;
          albedo += 0.5 * ray * (1 - t / reach) * (t < 1.4 ? (t - 0.8) / 0.6 : 1);
        }
      }
      // The relief shows only where the sun falls from the side: at full moon it casts no shadows
      const facing = n[0] * light[0] + n[1] * light[1] + n[2] * light[2] + slope * 0.5 * Math.sin(phaseAngle);
      // Lit almost evenly out to the edge, and fading to nothing at the line between day and night
      const lit = Math.max(0, facing);
      const shine = 0.85 * ((2 * lit) / (lit + nz + 0.004)) + 0.15 * lit;
      const day = smoothstep(0, 0.05, facing);
      // The night side shows the sky through it, and the faint light of the earth on it, most at a thin crescent
      const earthshine = 0.35 * (1 - phase.lit) ** 2;
      const level = clamp(albedo) * Math.min(1.05, shine) + 0.12 * earthshine * albedo * (1 - day);
      const at = (row * size + column) * 4;
      pixels[at] = 255 * Math.min(1, level * (1.02 - 0.03 * sea)) ** 0.75;
      pixels[at + 1] = 255 * Math.min(1, level * (1 - 0.01 * sea)) ** 0.75;
      pixels[at + 2] = 255 * Math.min(1, level * (0.95 + 0.05 * sea) + 0.02 * (1 - day)) ** 0.75;
      pixels[at + 3] = 255 * cover * (day + (1 - day) * earthshine);
    }
  }
  return { pixels, size };
}

/**
 * Draws the moon of a Stars round into its sky: first a darkening of the sky around it, which dims the stars near it as
 * a bright moon does, then its tight halo, then the moon itself.
 */
export function drawMoon(
  context: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  phase: MoonPhase,
  seed: number,
  sky = "#141428"
) {
  if (typeof document === "undefined") return;
  const unit = height / ORIGINAL_HEIGHT;
  const radius = MOON_RADIUS * unit;
  const place = moonPlace(seed);
  const [x, y] = [left + place.x * width, top + place.y * height];
  const bright = 0.35 + 0.65 * phase.lit;
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(sky.slice(at, at + 2), 16));

  // The stars near a bright moon fade into its light
  const dim = context.createRadialGradient(x, y, radius, x, y, radius * 5);
  dim.addColorStop(0, `rgba(${red}, ${green}, ${blue}, ${0.95 * bright})`);
  dim.addColorStop(0.5, `rgba(${red}, ${green}, ${blue}, ${0.5 * bright})`);
  dim.addColorStop(1, `rgba(${red}, ${green}, ${blue}, 0)`);
  context.fillStyle = dim;
  context.fillRect(x - radius * 5, y - radius * 5, radius * 10, radius * 10);

  context.save();
  context.globalCompositeOperation = "screen";
  const glow = context.createRadialGradient(x, y, radius * 0.95, x, y, radius * 2.2);
  glow.addColorStop(0, `rgba(185, 195, 225, ${0.35 * bright})`);
  glow.addColorStop(0.3, `rgba(150, 160, 205, ${0.35 * bright * 0.35})`);
  glow.addColorStop(1, "rgba(120, 130, 190, 0)");
  context.fillStyle = glow;
  context.fillRect(x - radius * 2.2, y - radius * 2.2, radius * 4.4, radius * 4.4);
  context.restore();

  // The night side of the moon hides the stars and some of the glow behind it, and is a little darker than the sky
  const disc = context.createRadialGradient(x, y, radius * 0.9, x, y, radius * 1.02);
  disc.addColorStop(0, `rgba(${red}, ${green}, ${blue}, 0.5)`);
  disc.addColorStop(1, `rgba(${red}, ${green}, ${blue}, 0)`);
  context.fillStyle = disc;
  context.beginPath();
  context.arc(x, y, radius * 1.02, 0, 2 * Math.PI);
  context.fill();

  // The face of the moon takes long to work out: where the sky may wait for it, it is made beside the page, and the
  // sky has only the glow of the moon until then (issue 508)
  const made = ordered(`moon ${radius} ${phase.lit} ${phase.waxing}`, { t: "moon", radius, phase }, () =>
    moonPixels(radius, phase)
  );
  if (!made) return;
  const { pixels, size } = made;
  const picture = document.createElement("canvas");
  picture.width = picture.height = size;
  const drawing = picture.getContext("2d");
  if (!drawing) return;
  drawing.putImageData(new ImageData(pixels, size, size), 0, 0);
  context.drawImage(picture, x - size / 2, y - size / 2);
}

// --- What moves: the shooting stars -----------------------------------------------------------------------------------

/** The shooting stars are looked for in slots of the clock of this many milliseconds. */
const METEOR_SLOT = 8000;
/** How likely a slot is to have shooting stars: about once in 27 seconds. */
export const METEOR_CHANCE = 0.3;
/** The most shooting stars that fly together, and how long after one the next of them may come at most, in ms. */
export const METEORS_MOST = 5;
const METEOR_GAP = 1200;
/** How long a shooting star takes, in milliseconds, at the least and the most. */
export const METEOR_TIME: [number, number] = [550, 1300];
/** How long its path is, in parts of the width of the field, at the least and the most. */
export const METEOR_LENGTH: [number, number] = [0.05, 0.38];

/** A shooting star: when it starts (ms of the clock), how long it takes, and where it goes in parts of the field. */
export interface Meteor {
  start: number;
  time: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  bright: number;
}

function meteor(random: () => number, start: number, from?: Meteor): Meteor {
  // Those that fly together come from the same point of the sky, so they fly almost the same way; each falls at a slant
  const leftward = from ? from.dx < 0 : random() < 0.5;
  const slope = from ? Math.atan2(from.dy, Math.abs(from.dx)) + (random() - 0.5) * 0.3 : 0.25 + 0.6 * random();
  // Mostly short, now and then long
  const length = METEOR_LENGTH[0] + (METEOR_LENGTH[1] - METEOR_LENGTH[0]) * random() ** 1.6;
  return {
    start,
    time: METEOR_TIME[0] + (METEOR_TIME[1] - METEOR_TIME[0]) * random(),
    x: from
      ? clamp(from.x + (random() - 0.5) * 0.3, 0.05, 0.95)
      : leftward
        ? 0.3 + 0.65 * random()
        : 0.05 + 0.65 * random(),
    y: from ? clamp(from.y + (random() - 0.5) * 0.1, 0.02, 0.25) : 0.03 + 0.18 * random(),
    dx: (leftward ? -1 : 1) * Math.cos(slope) * length,
    dy: Math.sin(slope) * length,
    bright: 0.6 + 0.4 * random()
  };
}

/** The shooting stars of a slot of the clock: none, or one, or a few that fly together. */
function meteorsOf(seed: number, slot: number): Meteor[] {
  const random = numbers(seed, slot);
  if (random() >= METEOR_CHANCE) return [];
  const count = random() < 0.5 ? 1 : 2 + Math.floor(random() * random() * (METEORS_MOST - 1));
  const found = [meteor(random, slot * METEOR_SLOT + random() * METEOR_SLOT)];
  while (found.length < count) found.push(meteor(random, found.at(-1)!.start + METEOR_GAP * random(), found[0]));
  return found;
}

/** The shooting stars of a round that may be in the sky at a time, from the seed and the clock. */
export function meteorsAt(seed: number, time: number): Meteor[] {
  const slot = Math.floor(time / METEOR_SLOT);
  const found: Meteor[] = [];
  for (let k = slot - 2; k <= slot; k++) found.push(...meteorsOf(seed, k));
  return found.filter((one) => time >= one.start && time <= one.start + one.time);
}

/** The highest point of the land in a field, in its rows: shooting stars stay above it. */
const highest = new WeakMap<Terrain, number>();
export function landTop(terrain: Terrain, height: number) {
  let top = highest.get(terrain);
  if (top === undefined) {
    top = height;
    for (const column of terrain) if (column.length > 0) top = Math.min(top, column[0]);
    highest.set(terrain, top);
  }
  return top;
}

/**
 * Draws a shooting star of the field at a time, if it is in the sky then, staying above the highest land: a thin
 * streak with a tail that fades behind it, a glowing blue-white head and a faint warm glow along the tail.
 */
function drawMeteor(context: CanvasRenderingContext2D, field: FieldState, one: Meteor, time: number, pixel: number) {
  const age = time - one.start;
  if (age < 0 || age > one.time) return;
  const [w, h] = [field.width, field.height];
  // Never down to the tanks: it burns out over the highest land, and is not seen at all if the land is too high
  const floor = Math.min(0.42 * h, landTop(field.terrain, h) - 50);
  const [x0, y0] = [one.x * w, one.y * h];
  if (y0 > floor - 20) return;
  let [dx, dy] = [one.dx * w, one.dy * h];
  if (y0 + dy > floor) [dx, dy] = [(dx * (floor - y0)) / dy, floor - y0];
  const t = age / one.time;
  const [hx, hy] = [x0 + dx * t, y0 + dy * t];
  // It flares up and burns out
  const level = one.bright * Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 0.6;
  if (level <= 0.01) return;
  const tail = Math.min(t, 0.45);
  const [tx, ty] = [x0 + dx * (t - tail), y0 + dy * (t - tail)];

  context.save();
  context.globalCompositeOperation = "lighter";
  context.lineCap = "round";
  const outer = context.createLinearGradient(tx, ty, hx, hy);
  outer.addColorStop(0, "rgba(255, 190, 120, 0)");
  outer.addColorStop(1, `rgba(255, 220, 180, ${0.3 * level})`);
  context.strokeStyle = outer;
  context.lineWidth = Math.max(3 * pixel, 2.5);
  context.beginPath();
  context.moveTo(tx, ty);
  context.lineTo(hx, hy);
  context.stroke();
  const core = context.createLinearGradient(tx, ty, hx, hy);
  core.addColorStop(0, "rgba(255, 255, 255, 0)");
  core.addColorStop(0.7, `rgba(235, 240, 255, ${0.45 * level})`);
  core.addColorStop(1, `rgba(255, 255, 255, ${level})`);
  context.strokeStyle = core;
  context.lineWidth = Math.max(1.2 * pixel, 0.9);
  context.beginPath();
  context.moveTo(tx, ty);
  context.lineTo(hx, hy);
  context.stroke();
  const reach = Math.max(6 * pixel, 4);
  const head = context.createRadialGradient(hx, hy, 0, hx, hy, reach);
  head.addColorStop(0, `rgba(235, 245, 255, ${0.9 * level})`);
  head.addColorStop(0.3, `rgba(170, 220, 255, ${0.35 * level})`);
  head.addColorStop(1, "rgba(150, 200, 255, 0)");
  context.fillStyle = head;
  context.fillRect(hx - reach, hy - reach, reach * 2, reach * 2);
  context.restore();
}

/** Draws what moves in the sky of a Stars round, in pixels of the field: its shooting stars, none when less motion is asked for. */
export function drawSkyMotion(
  context: CanvasRenderingContext2D,
  field: FieldState,
  time: number,
  pixel: number,
  soft: boolean
) {
  if (field.scenery?.sky !== "stars" || soft) return;
  for (const one of meteorsAt(field.scenery.seed, time)) drawMeteor(context, field, one, time, pixel);
}
