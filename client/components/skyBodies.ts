/**
 * The bodies of the sky, our own (issues 276, 277 and 281): a sun of the Sunset sky that looks real, and on the Stars
 * sky a moon, shooting stars and an aurora. The sun and the moon stand still, so they are drawn into the sky layer
 * once for a round and a size of the screen (drawSun, drawMoon); the shooting stars and the aurora move, and are drawn
 * on every frame, cheaply (drawSkyMotion). Everything comes from the seed of the round and the clock, so every screen
 * sees the same. They are only drawn: nothing in the game changes.
 *
 * The looks of the aurora are still tried on the page #/skies: none is in the game until one is chosen.
 */
import type { FieldState } from "../../shared/protocol";
import type { Terrain } from "../../shared/sim/terrain";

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

const DAY = 86_400_000;
/** How long the moon takes from a new moon to the next, in days, and a new moon: that of 6 January 2000, 18:14 UTC. */
const MONTH = 29.530588853;
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
/** The thinnest crescent drawn: near a new moon, the real one is not seen at all. */
export const MOON_THINNEST = 0.1;

/**
 * The phase of the moon on the day (UTC) of a time: that of the real moon at the middle of the day. So it stays the
 * same through a game, every screen draws the same, and it changes from one day to the next as the real one does.
 */
export function moonPhaseOn(time: number): MoonPhase {
  const noon = Math.floor(time / DAY) * DAY + DAY / 2;
  const age = ((((noon - NEW_MOON) / DAY) % MONTH) + MONTH) % MONTH;
  const lit = (1 - Math.cos((2 * Math.PI * age) / MONTH)) / 2;
  return { lit: Math.max(MOON_THINNEST, lit), waxing: age < MONTH / 2 };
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

  const { pixels, size } = moonPixels(radius, phase);
  const picture = document.createElement("canvas");
  picture.width = picture.height = size;
  const drawing = picture.getContext("2d");
  if (!drawing) return;
  drawing.putImageData(new ImageData(pixels, size, size), 0, 0);
  context.drawImage(picture, x - size / 2, y - size / 2);
}

// --- What moves: shooting stars and the aurora -----------------------------------------------------------------------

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

/** Shooting stars fired at a time by hand, on the page #/skies: a few together. */
export function firedMeteors(time: number): Meteor[] {
  const random = numbers(time, 7);
  const first = meteor(random, time);
  return [first, meteor(random, time + 250 + 500 * random(), first), meteor(random, time + 900 * random(), first)];
}

/** The highest point of the land in a field, in its rows: shooting stars and the aurora stay above it. */
const highest = new WeakMap<Terrain, number>();
function landTop(terrain: Terrain, height: number) {
  let top = highest.get(terrain);
  if (top === undefined) {
    top = height;
    for (const column of terrain) if (column.length > 0) top = Math.min(top, column[0]);
    highest.set(terrain, top);
  }
  return top;
}

/** How many columns of the field a step of the outline of its sky takes. */
const SKY_STEP = 4;

/**
 * The sky over the land of a field down to a depth, as a shape to cut the aurora with, made once for its terrain: in
 * steps of a few columns, each as high as the highest land in it, so that the aurora never shows over the land.
 */
const skies = new WeakMap<Terrain, { depth: number; shape: Path2D }>();
function skyShape(terrain: Terrain, height: number, depth: number) {
  const made = skies.get(terrain);
  if (made && made.depth === depth) return made.shape;
  const shape = new Path2D();
  shape.moveTo(0, 0);
  for (let x = 0; x < terrain.length; x += SKY_STEP) {
    let top = height;
    for (let k = x; k < Math.min(terrain.length, x + SKY_STEP + 1); k++)
      if (terrain[k].length > 0) top = Math.min(top, terrain[k][0]);
    const y = Math.min(depth, top);
    shape.lineTo(x, y);
    shape.lineTo(Math.min(terrain.length, x + SKY_STEP), y);
  }
  shape.lineTo(terrain.length, 0);
  shape.closePath();
  skies.set(terrain, { depth, shape });
  return shape;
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

/** How the aurora looks, while its looks are tried. */
export type AuroraLook = "arc" | "pink" | "ribbons" | "mixed";

/** A colour of a band of the aurora at a height in it: from its base (0) to its top (1), and red, green and blue. */
type AuroraColor = [number, number, number, number];

/**
 * A band of the aurora: its colours; how bright it is; where its base is and how much it waves, in parts of the height
 * of the aurora; how tall it is; how much of the width it spans; how far its top leans to the side, in parts of the
 * width (a slanted ribbon); and how strong the rays in it are.
 */
interface AuroraBand {
  colors: AuroraColor[];
  level: number;
  base: number;
  swing: number;
  tall: number;
  span: number;
  slant: number;
  rays: number;
}

const GREEN: AuroraColor[] = [
  [0, 170, 255, 195],
  [0.1, 100, 255, 160],
  [0.45, 40, 205, 115],
  [1, 20, 110, 120]
];
const GREEN_BLUE: AuroraColor[] = [
  [0, 160, 255, 210],
  [0.2, 50, 215, 160],
  [0.6, 35, 120, 190],
  [1, 25, 60, 170]
];
const PINK: AuroraColor[] = [
  [0, 210, 140, 200],
  [0.2, 255, 90, 170],
  [0.6, 215, 50, 130],
  [1, 150, 30, 110]
];
const GREEN_PINK: AuroraColor[] = [
  [0, 170, 255, 195],
  [0.12, 100, 255, 160],
  [0.4, 70, 210, 125],
  [0.65, 220, 75, 150],
  [1, 160, 40, 125]
];
const TEAL: AuroraColor[] = [
  [0, 195, 255, 240],
  [0.15, 75, 245, 205],
  [0.5, 30, 175, 165],
  [1, 20, 100, 125]
];

/** The bands of each look of the aurora, after photographs of it. */
const AURORA_BANDS: Record<AuroraLook, AuroraBand[]> = {
  // A broad soft arc, whitish green at its base, with faint blue rays rising from it
  arc: [
    { colors: GREEN, level: 1, base: 0.62, swing: 0.1, tall: 0.42, span: 1, slant: 0, rays: 0.35 },
    { colors: GREEN_BLUE, level: 0.45, base: 0.5, swing: 0.08, tall: 0.5, span: 0.45, slant: 0, rays: 0.8 }
  ],
  // Green curtains with pink and red between them and over them
  pink: [
    { colors: GREEN, level: 1, base: 0.66, swing: 0.14, tall: 0.36, span: 0.55, slant: 0, rays: 0.6 },
    { colors: PINK, level: 0.75, base: 0.52, swing: 0.08, tall: 0.45, span: 0.45, slant: 0, rays: 0.7 },
    { colors: GREEN_PINK, level: 0.8, base: 0.58, swing: 0.12, tall: 0.5, span: 0.5, slant: 0, rays: 0.6 }
  ],
  // Broad turquoise ribbons that lean across the sky and swirl
  ribbons: [
    { colors: TEAL, level: 1, base: 0.85, swing: 0.06, tall: 0.75, span: 0.16, slant: 0.3, rays: 0.3 },
    { colors: TEAL, level: 0.55, base: 0.8, swing: 0.05, tall: 0.7, span: 0.2, slant: -0.25, rays: 0.3 },
    { colors: GREEN, level: 0.35, base: 0.75, swing: 0.05, tall: 0.6, span: 0.3, slant: 0.35, rays: 0.4 }
  ],
  // A green arc with pink tops, and a leaning ribbon beside it
  mixed: [
    { colors: GREEN_PINK, level: 1, base: 0.64, swing: 0.13, tall: 0.45, span: 0.7, slant: 0, rays: 0.6 },
    { colors: TEAL, level: 0.6, base: 0.8, swing: 0.05, tall: 0.7, span: 0.15, slant: 0.28, rays: 0.3 }
  ]
};

/** The columns and rows of the small picture the aurora is drawn into, before it is spread over the sky. */
const AURORA_COLUMNS = 200;
const AURORA_ROWS = 96;
/** How far down the field the aurora reaches, in parts of its height. */
const AURORA_DEPTH = 0.6;
/** How much slower the aurora moves when less motion is asked for. */
export const SOFT_AURORA = 0.12;
/** The rows of a column of a band above its base, and under it, where it fades softly out. */
const STRIP_ABOVE = 52;
const STRIP_BELOW = 14;

/** A column of a band, drawn once for each set of colours: from its faint top to its bright base, and soft under it. */
const strips = new Map<AuroraColor[], HTMLCanvasElement>();
function auroraStrip(colors: AuroraColor[]) {
  let strip = strips.get(colors);
  if (!strip) {
    strip = document.createElement("canvas");
    strip.width = 1;
    strip.height = STRIP_ABOVE + STRIP_BELOW;
    const context = strip.getContext("2d")!;
    const image = context.createImageData(1, strip.height);
    for (let row = 0; row < strip.height; row++) {
      // From 1 at the top to 0 at the base, and under the base how far down the soft edge it is
      const up = Math.max(0, (STRIP_ABOVE - row) / STRIP_ABOVE);
      const down = Math.max(0, (row - STRIP_ABOVE) / STRIP_BELOW);
      const k = colors.findIndex(([at]) => at >= up);
      const [a, b] = k <= 0 ? [colors[0], colors[0]] : [colors[k - 1], colors[k]];
      const mix = b[0] > a[0] ? (up - a[0]) / (b[0] - a[0]) : 0;
      const alpha = down > 0 ? (1 - smooth(down)) ** 1.5 : (1 - up) ** 1.4;
      image.data.set([1, 2, 3].map((c) => a[c] + (b[c] - a[c]) * mix).concat(255 * alpha), row * 4);
    }
    context.putImageData(image, 0, 0);
    strips.set(colors, strip);
  }
  return strip;
}

let auroraCanvas: HTMLCanvasElement | null = null;

/**
 * Draws the aurora of a round at a time (seconds): bands that wave slowly, with rays in them that brighten and fade,
 * and light that pulses along them. They are drawn into a small picture, faded out at its bottom so that no edge
 * shows, and spread over the top of the field behind the land, so that they are soft and cost little; the stars show
 * through them.
 */
function drawAurora(
  context: CanvasRenderingContext2D,
  field: FieldState,
  look: AuroraLook,
  seconds: number,
  seed: number
) {
  if (typeof document === "undefined") return;
  auroraCanvas ??= document.createElement("canvas");
  const canvas = auroraCanvas;
  if (canvas.width !== AURORA_COLUMNS || canvas.height !== AURORA_ROWS)
    [canvas.width, canvas.height] = [AURORA_COLUMNS, AURORA_ROWS];
  const small = canvas.getContext("2d");
  if (!small) return;
  small.setTransform(1, 0, 0, 1, 0, 0);
  small.globalCompositeOperation = "source-over";
  small.clearRect(0, 0, AURORA_COLUMNS, AURORA_ROWS);
  small.globalCompositeOperation = "lighter";
  const random = numbers(seed, 281);
  const t = seconds % 100000;
  // The whole of it breathes, slowly
  const breath = 0.7 + 0.3 * Math.sin(t * 0.45 + 6 * random());
  AURORA_BANDS[look].forEach((band, b) => {
    const strip = auroraStrip(band.colors);
    const phases = [0, 1, 2, 3, 4, 5].map(() => 2 * Math.PI * random());
    const middle = band.span >= 1 ? 0.5 : 0.15 + 0.7 * random();
    const lean = band.slant * (0.85 + 0.15 * Math.sin(t / 30 + phases[5]));
    const tall = band.tall * AURORA_ROWS;
    for (let column = 0; column < AURORA_COLUMNS; column++) {
      const x = column / AURORA_COLUMNS;
      // Where along the sky the band is, faded at its ends, and swirling slowly
      const from = Math.abs(x - middle - 0.06 * Math.sin(t / 25 + phases[4]));
      const along = band.span >= 1 ? 1 : 1 - smoothstep(band.span * 0.3, band.span * 0.5, from);
      if (along <= 0) continue;
      const base =
        AURORA_ROWS *
        (band.base +
          band.swing *
            (0.6 * Math.sin(2 * Math.PI * (1.1 * x + 0.012 * t) + phases[0]) +
              0.3 * Math.sin(2 * Math.PI * (2.7 * x - 0.02 * t) + phases[1]) +
              0.1 * Math.sin(2 * Math.PI * (6.3 * x + 0.05 * t) + phases[2])));
      // Rays that brighten and fade, and light that pulses along the band
      const rays =
        1 -
        band.rays +
        band.rays * (0.6 * noise1(x * 30 + t * 0.08, seed + b) + 0.4 * noise1(x * 90 - t * 0.2, seed + 9 + b));
      const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(2 * Math.PI * (2.2 * x - 0.16 * t) + phases[3])) ** 2;
      small.globalAlpha = clamp(band.level * along * rays * pulse * breath);
      // A leaning band: its column is sheared, so its top is further to the side than its base
      const shear = (-lean * AURORA_COLUMNS) / tall;
      small.setTransform(1, 0, shear, 1, column - shear * base, 0);
      small.drawImage(strip, 0, base - tall, 1, (tall * (STRIP_ABOVE + STRIP_BELOW)) / STRIP_ABOVE);
    }
  });
  small.setTransform(1, 0, 0, 1, 0, 0);
  small.globalAlpha = 1;
  // Faded out towards the bottom of the picture, so that no line shows where it ends
  small.globalCompositeOperation = "destination-in";
  const fade = small.createLinearGradient(0, 0, 0, AURORA_ROWS);
  fade.addColorStop(0, "rgba(0, 0, 0, 1)");
  fade.addColorStop(0.75, "rgba(0, 0, 0, 1)");
  fade.addColorStop(1, "rgba(0, 0, 0, 0)");
  small.fillStyle = fade;
  small.fillRect(0, 0, AURORA_COLUMNS, AURORA_ROWS);
  small.globalCompositeOperation = "source-over";

  // The land is in front of it: where a hill reaches up into it, the aurora is cut along the land
  const depth = AURORA_DEPTH * field.height;
  context.save();
  if (landTop(field.terrain, field.height) < depth) context.clip(skyShape(field.terrain, field.height, depth));
  context.globalCompositeOperation = "lighter";
  context.imageSmoothingEnabled = true;
  context.drawImage(canvas, 0, 0, field.width, depth);
  context.restore();
}

/**
 * The faint glow of an aurora over the whole sky, greenest low down near the land: it stands still, so it is drawn
 * into the sky layer.
 */
export function drawAuroraHaze(
  context: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  look: AuroraLook
) {
  const color = look === "ribbons" ? "30, 140, 130" : "30, 130, 90";
  const haze = context.createLinearGradient(0, top, 0, top + height);
  haze.addColorStop(0, `rgba(${color}, 0.04)`);
  haze.addColorStop(0.5, `rgba(${color}, 0.12)`);
  haze.addColorStop(1, `rgba(${color}, 0.2)`);
  context.save();
  context.globalCompositeOperation = "screen";
  context.fillStyle = haze;
  context.fillRect(left, top, width, height);
  context.restore();
}

/**
 * The aurora and the moon while they are tried on the page #/skies: the look of the aurora (none in the game until one
 * is chosen), whether the round has a moon (else as its seed says), and the times at which shooting stars were fired
 * by hand.
 */
export interface SkyTrial {
  aurora: AuroraLook | null;
  moon?: boolean;
  fired: number[];
}

/**
 * Draws what moves in the sky of a Stars round, in pixels of the field: the aurora and the shooting stars. With less
 * motion the aurora moves much slower and no shooting stars fly.
 */
export function drawSkyMotion(
  context: CanvasRenderingContext2D,
  field: FieldState,
  time: number,
  pixel: number,
  soft: boolean,
  trial?: SkyTrial
) {
  if (field.scenery?.sky !== "stars") return;
  const seed = field.scenery.seed;
  if (trial?.aurora) drawAurora(context, field, trial.aurora, (time / 1000) * (soft ? SOFT_AURORA : 1), seed);
  if (soft) return;
  for (const one of meteorsAt(seed, time)) drawMeteor(context, field, one, time, pixel);
  for (const at of trial?.fired ?? []) for (const one of firedMeteors(at)) drawMeteor(context, field, one, time, pixel);
}
