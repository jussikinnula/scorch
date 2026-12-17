/**
 * The trial of the blue beam that a destroyed tank goes up in (issue 376, the hidden page #/electric): a column of
 * plasma in place of three flat stripes. Its body, the spiral that winds around it and the sparks at its sides are
 * chosen apart. It comes down from the top, burns, thins and goes out, and the dirt it has burnt through glows for a
 * moment after it. Only how it looks: how wide its shaft is, how long it burns and what it does are decided in
 * shared/sim/shots.ts. It is worked out from its place and its age, so that every screen shows the same.
 */
import { DEATH_BEAM, DEATH_BEAM_TIME } from "../../shared/sim/shots";
import type { Terrain } from "../../shared/sim/terrain";
import { createRandom } from "../../shared/sim/random";
import { Arc, drawArcs, drawLight } from "./electric";
import { billow, billows, clamp, fireColor, rise } from "./fireFilm";
import { jagged } from "./storm";
import { hash, noise, wrappedNoise } from "./stormCloud";

export type BodyLook = "soft" | "plasma" | "tube";
export type SpiralLook = "none" | "pair" | "frayed" | "coil";
export type SparkLook = "none" | "mouth" | "walls" | "both";
export interface BeamLook {
  body: BodyLook;
  spiral: SpiralLook;
  sparks: SparkLook;
}

/** How long the edges of the shaft glow, and the last sparks fly, after the beam is gone, in milliseconds. */
export const BEAM_LINGER = 1300;
/** How long the beam takes to come down, and how long before its end it starts to thin, in milliseconds. */
const COMES = 120;
const THINS = 420;

/** How wide the pictures of the body are, in pixels of the field: the glow reaches past the shaft on both sides. */
const WIDE = 56;

// The colours of plasma

/** The colour of plasma by how bright it is, from 0 to 1: a clear deep blue, blue, pale blue and white. */
const PLASMA: [number, number, number, number, number][] = [
  [0, 46, 70, 235, 0],
  [0.22, 58, 98, 255, 0.4],
  [0.46, 104, 156, 255, 0.78],
  [0.72, 196, 220, 255, 0.96],
  [1, 255, 255, 255, 1]
];

/** The colours of plasma as a table of 256 steps, the bytes of each in the order of a picture. */
const table = (() => {
  const bytes = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i++) {
    const value = i / 255;
    const above = Math.max(
      1,
      PLASMA.findIndex(([at]) => at >= value)
    );
    const [a, b] = [PLASMA[above - 1], PLASMA[above]];
    const t = clamp((value - a[0]) / (b[0] - a[0]));
    for (let part = 0; part < 3; part++) bytes[i * 4 + part] = a[part + 1] + (b[part + 1] - a[part + 1]) * t;
    bytes[i * 4 + 3] = 255 * (a[4] + (b[4] - a[4]) * t);
  }
  return new Uint32Array(bytes.buffer);
})();

const plasmaStep = (value: number) => table[value <= 0 ? 0 : value >= 1 ? 255 : (value * 255) | 0];

// The body and its spiral, painted as one light

/** How bright a curve of light is at so many of its widths from its middle, as a table: it is asked for at every point. */
const BELLS = Float32Array.from({ length: 1025 }, (_, i) => Math.exp(-((i / 256) ** 2)));
const bell = (x: number, wide: number) => {
  const at = Math.abs(x / wide) * 256;
  return at >= 1024 ? 0 : BELLS[at | 0];
};

/** A strand that winds around the beam. */
interface Strand {
  radius: number;
  /** How far down a turn of it goes, in pixels of the field, and which way it turns. */
  pitch: number;
  turn: number;
  phase: number;
  /** How many turns a second it spins, how far it strays, in pixels, and how wide it is. */
  spin: number;
  stray: number;
  width: number;
}

const STRANDS: Record<SpiralLook, Strand[]> = {
  none: [],
  // Two that wind around each other
  pair: [0, 0.5].map((phase) => ({ radius: 10, pitch: 128, turn: 1, phase, spin: 1, stray: 4.5, width: 1.5 })),
  // Thin ones of unlike size and steepness, which shiver as arcs do
  frayed: [
    { radius: 9, pitch: 170, turn: 1, phase: 0, spin: 0.8, stray: 5, width: 0.75 },
    { radius: 12, pitch: 120, turn: 1, phase: 0.36, spin: 1.1, stray: 6, width: 0.65 },
    { radius: 13, pitch: 210, turn: -1, phase: 0.1, spin: 0.7, stray: 7, width: 0.55 },
    { radius: 10, pitch: 145, turn: -1, phase: 0.7, spin: 0.9, stray: 5, width: 0.65 }
  ],
  // One thick band wound closely, as a spring
  coil: [{ radius: 11, pitch: 52, turn: 1, phase: 0, spin: 1.3, stray: 2, width: 2.3 }]
};

/** How near the beam its strands wind at a height, from 1 in the air to less in the dirt, where the shaft holds them in. */
type Held = (y: number) => number;
const IN_SHAFT = 0.6;

/** Where a strand is at a height: how far aside, and how far before the beam (1) or behind it (-1). */
function strandAt(strand: Strand, index: number, y: number, seconds: number, seed: number, held: Held) {
  const drift = strand.pitch < 60 ? 0 : 0.34 * (noise(seed + index, y / 140 - seconds * 0.7, 0.5) - 0.5);
  const angle = 2 * Math.PI * (strand.phase + drift + strand.turn * (y / strand.pitch - seconds * strand.spin));
  const out = strand.radius + strand.stray * (noise(seed + index + 7, y / 46 - seconds * 1.3, 0.5) - 0.5);
  return { x: Math.cos(angle) * out * held(y), near: Math.sin(angle) };
}

/** How many points a picture has down the beam at most, and at how many of them the billows are worked out anew. */
const ROWS = 480;
const BILLOW_STEP = 3;
let painted: { canvas: HTMLCanvasElement; pixels: ImageData; colors: Uint32Array; light: Float32Array } | null = null;

/**
 * Paints the beam at a moment, in seconds, a point across for each pixel of the field: its core, the plasma around it
 * and the strands that wind around both, each as so much light, which then gives the colour. So a strand that goes
 * behind the core is lost in it, and one before the blue shines white. The picture is small, as plasma has no sharp edges.
 */
function paintBeam(look: BeamLook, seconds: number, high: number, rows: number, seed: number, held: Held) {
  if (!painted) {
    const canvas = Object.assign(document.createElement("canvas"), { width: WIDE, height: ROWS });
    const pixels = new ImageData(WIDE, ROWS);
    const colors = new Uint32Array(pixels.data.buffer);
    painted = { canvas, pixels, colors, light: new Float32Array(WIDE * ROWS) };
  }
  const { canvas, pixels, colors, light } = painted;
  const block = look.body === "plasma" ? billows() : null;
  const from = hash(seed, 1, 9);
  const tall = high / rows;
  const halves = WIDE / 2 - 0.5;
  for (let row = 0; row < rows; row += block ? BILLOW_STEP : 1) {
    const y = (row + 0.5) * tall;
    const at = row * WIDE;
    if (block) {
      const flow = y / 190 - seconds * 1.5;
      const swell = billow(block, 0.2 + from, flow * 0.8, seconds * 0.13);
      const middle = (billow(block, 0.7 + from, flow * 1.3, seconds * 0.21) - 0.5) * 6;
      const reach = 5.5 + 7 * swell;
      for (let column = 0; column < WIDE; column++) {
        const x = column - halves - middle;
        const far = 0.09 * bell(x + middle, 14);
        const out = x / reach;
        if (out > 2.4 || out < -2.4) {
          light[at + column] = far;
          continue;
        }
        const fold = billow(block, x / 44 + from, flow * 1.7, seconds * 0.4);
        const fine = billow(block, x / 22 + 0.4, flow * 2.9 - seconds * 0.6, seconds * 0.55 + from);
        light[at + column] =
          far +
          bell(x, 1.6 + 1.7 * fold) +
          bell(out, 1.05) * (0.12 + 0.62 * fold) +
          0.5 * bell(out, 1.5) * (fine - 0.33);
      }
    } else {
      const flow = y / 22 - seconds * 26;
      const lump = noise(seed, flow, 0.5) * 0.65 + noise(seed + 1, flow * 2.7, 0.5) * 0.35;
      for (let column = 0; column < WIDE; column++) {
        const x = column - halves;
        const wall = Math.abs(x) - 7;
        light[at + column] =
          look.body === "soft"
            ? 1.05 * bell(x, 2.4 + 1.1 * lump) + 0.48 * bell(x, 7 + 1.5 * lump) + 0.09 * bell(x, 15)
            : 1.1 * bell(x, 1.3 + 0.7 * lump) +
              (0.42 + 0.3 * lump) * bell(wall, 1.5) +
              (wall < 0 ? 0.17 : 0.17 * bell(wall, 4)) +
              0.08 * bell(x, 15);
      }
    }
  }
  if (block) {
    // Between the rows that were worked out
    for (let row = 0; row < rows; row++) {
      const part = (row % BILLOW_STEP) / BILLOW_STEP;
      if (part === 0) continue;
      const above = (row - (row % BILLOW_STEP)) * WIDE;
      const below = above + BILLOW_STEP * WIDE < rows * WIDE ? above + BILLOW_STEP * WIDE : above;
      for (let column = 0; column < WIDE; column++)
        light[row * WIDE + column] = light[above + column] * (1 - part) + light[below + column] * part;
    }
  }
  if (look.spiral !== "frayed") {
    STRANDS[look.spiral].forEach((strand, index) => {
      let before = strandAt(strand, index, -0.5 * tall, seconds, seed, held);
      for (let row = 0; row < rows; row++) {
        const y = (row + 0.5) * tall;
        const { x, near } = strandAt(strand, index, y, seconds, seed, held);
        // Wider across where it lies flatter, so that it is as thick along all of its way
        const flat = Math.sqrt(1 + ((x - before.x) / tall) ** 2);
        before = { x, near };
        const close = 0.5 + 0.5 * near;
        const pulse = 0.72 + 0.45 * noise(seed + index + 31, y / 55 - seconds * 5, 0.5);
        const bright = (0.16 + 0.84 * close) * pulse;
        const wide = strand.width * (0.65 + 0.45 * close) * flat;
        const first = Math.max(0, Math.floor(x + halves - 3 * wide));
        const last = Math.min(WIDE - 1, Math.ceil(x + halves + 3 * wide));
        for (let column = first; column <= last; column++) {
          const aside = column - halves - x;
          light[row * WIDE + column] += bright * (0.75 * bell(aside, wide) + 0.22 * bell(aside, wide * 2.6));
        }
      }
    });
  }
  for (let at = 0; at < rows * WIDE; at++) colors[at] = plasmaStep(light[at]);
  canvas.getContext("2d")?.putImageData(pixels, 0, 0, 0, 0, WIDE, rows);
  return canvas;
}

/**
 * The frayed spiral, as lines of electricity: jagged strands that are others a dozen times a second, those before the
 * beam apart from those behind it, and a few arcs that leap out of the beam and back.
 */
export function frayedStrands(seconds: number, high: number, level: number, wide: number, seed: number, held: Held) {
  const behind: Arc[] = [];
  const before: Arc[] = [];
  STRANDS.frayed.forEach((strand, index) => {
    const step = 7;
    const shiver = Math.floor(seconds * 13 + index * 0.3);
    let points: { x: number; y: number }[] = [];
    let side = 0;
    const end = () => {
      if (points.length > 1)
        (side < 0 ? behind : before).push({ points, level: level * (side < 0 ? 0.4 : 1), width: strand.width });
    };
    for (let y = -step; y <= high + step; y += step) {
      const { x, near } = strandAt(strand, index, y, seconds, seed, held);
      const point = { x: x * wide + (hash(Math.round(y / step) + seed, shiver, index) - 0.5) * 6 * held(y), y };
      const now = near < 0 ? -1 : 1;
      if (now !== side) {
        points.push(point);
        end();
        points = [];
        side = now;
      }
      points.push(point);
    }
    end();
  });
  for (let i = 0; i < 7; i++) {
    const at = seconds / (0.07 + 0.05 * hash(seed, i, 41)) + i * 0.37;
    const slot = Math.floor(at);
    const random = createRandom((hash(seed + i * 71, slot, 42) * 2 ** 32) | 0);
    if (random() > 0.6) continue;
    const y = random() * high;
    const long = 16 + random() * 34;
    // Out of the beam there is no room for them in the dirt
    if (held(y) < 1 || held(y + long) < 1) continue;
    const side = random() < 0.5 ? -1 : 1;
    const out = 8 + random() * 15;
    const points = jagged(random, { x: side * 5, y }, { x: side * 5, y: y + long }, 0.3, 4).map((point, k, all) => {
      const t = k / (all.length - 1);
      return { x: point.x + side * out * 4 * t * (1 - t), y: point.y };
    });
    before.push({ points, level: level * (1 - 0.6 * (at - slot)), width: 0.6 });
  }
  return { behind, before };
}

// The dirt it burns through

/** The dirt at one side of the beam: from where to where down the column beside the shaft. */
function dirtBeside(terrain: Terrain, x: number) {
  const column = terrain[Math.min(terrain.length - 1, Math.max(0, Math.round(x)))] ?? [];
  const parts: [number, number][] = [];
  for (let i = 0; i + 1 < column.length; i += 2) if (column[i + 1] > column[i]) parts.push([column[i], column[i + 1]]);
  return parts;
}

const GLOW_WIDE = 12;
const embers = new Map<string, HTMLCanvasElement>();

/** The glow of burnt dirt beside the shaft: the hottest at its edge, reaching unevenly into the dirt. Repeats down it. */
function emberTile(color: string) {
  const had = embers.get(color);
  if (had) return had;
  const [wide, high] = [GLOW_WIDE * 2, 128];
  const canvas = Object.assign(document.createElement("canvas"), { width: wide, height: high });
  const context = canvas.getContext("2d");
  if (context) {
    for (let row = 0; row < high; row++) {
      // Some of it glows deep into the dirt, and some hardly at all
      const lump = wrappedNoise(91, row / 10.67, 0.5, 12) * 0.5 + wrappedNoise(92, row / 4, 0.5, 32) * 0.5;
      const reach = 0.7 + 5.5 * lump ** 2.2;
      for (let column = 0; column < wide; column++) {
        const grain = 0.75 + 0.5 * hash(column, row, 93);
        const deep = Math.abs(column / 2 - 1.8);
        const alpha = clamp((0.1 + 1.1 * lump) * grain * Math.exp(-((deep / reach) ** 1.3)) * rise(column, -1, 4));
        context.fillStyle = `rgba(${color}, ${alpha.toFixed(3)})`;
        context.fillRect(column, row, 1, 1);
      }
    }
  }
  embers.set(color, canvas);
  return canvas;
}

/** Draws the edges of the shaft as they glow and cool: yellow hot at first, and dark red before they are out. */
function drawShaft(context: CanvasRenderingContext2D, terrain: Terrain, x: number, down: number, heat: number) {
  if (heat <= 0.01) return;
  context.save();
  context.imageSmoothingEnabled = true;
  for (const side of [-1, 1]) {
    for (const [from, to] of dirtBeside(terrain, x + side * (DEATH_BEAM + 2))) {
      const bottom = Math.min(to, down);
      if (bottom <= from) continue;
      context.save();
      context.translate(x + side * (DEATH_BEAM - 1), 0);
      context.scale(side, 1);
      context.beginPath();
      context.rect(0, from, GLOW_WIDE, bottom - from);
      context.clip();
      for (const [color, level] of [
        ["226, 44, 14", Math.min(1, heat * 1.8)],
        ["255, 150, 60", 0.65 * clamp(heat * 1.6 - 0.6)]
      ] as const) {
        context.globalAlpha = level;
        const tile = emberTile(color);
        for (let y = Math.floor(from / 128) * 128; y < bottom; y += 128) context.drawImage(tile, 0, y, GLOW_WIDE, 128);
      }
      context.restore();
    }
  }
  context.restore();
}

/** The red-hot sparks at the sides of the beam, each a short streak. */
function drawBeamSparks(
  context: CanvasRenderingContext2D,
  look: SparkLook,
  terrain: Terrain,
  x: number,
  age: number,
  seed: number
) {
  if (look === "none") return;
  const seconds = age / 1000;
  const until = (DEATH_BEAM_TIME - THINS * 0.6) / 1000;
  context.save();
  context.lineCap = "round";
  const streak = (atX: number, atY: number, vx: number, vy: number, left: number, long: number, width: number) => {
    const [red, green, blue] = fireColor(0.3 + 0.58 * left).map(Math.round);
    context.globalAlpha = Math.min(1, left * 2);
    context.strokeStyle = `rgb(${red}, ${green}, ${blue})`;
    // A long thin tail and a short bright head
    for (const [share, thick] of [
      [1, 0.45],
      [0.4, 1]
    ]) {
      context.lineWidth = width * thick;
      context.beginPath();
      context.moveTo(atX, atY);
      context.lineTo(atX - vx * long * share, atY - vy * long * share);
      context.stroke();
    }
  };
  for (const side of [-1, 1]) {
    const edge = x + side * DEATH_BEAM;
    const parts = dirtBeside(terrain, x + side * (DEATH_BEAM + 2));
    const height = terrain.length > 0 ? Math.max(...parts.map(([, to]) => to), 0) : 0;
    if (look !== "walls") {
      // Thrown out of the mouth of the shaft, up and aside, and down from under the roof of a cave
      const mouths = parts.flatMap(([from, to]) => [
        ...(from > 1 ? [{ y: from, up: -1 }] : []),
        ...(to < height - 1 ? [{ y: to, up: 1 }] : [])
      ]);
      mouths.forEach(({ y, up }, mouth) => {
        const every = look === "both" ? 0.022 : 0.016;
        for (let k = Math.max(4, Math.ceil((seconds - 0.95) / every)); k * every < Math.min(seconds, until); k++) {
          const own = k * 2 + (side > 0 ? 1 : 0) + mouth * 5003;
          const time = seconds - k * every;
          const life = 0.35 + 0.6 * hash(seed, own, 1);
          if (time >= life) continue;
          const lean = 0.12 + 0.85 * hash(seed, own, 2) ** 1.3;
          const speed = 70 + 130 * hash(seed, own, 3);
          const vx = side * Math.sin(lean) * speed;
          const vy = up * Math.cos(lean) * speed * (up < 0 ? 1 : 0.35) + 270 * time;
          const atX = edge + vx * time;
          const atY = y + up * Math.cos(lean) * speed * (up < 0 ? 1 : 0.35) * time + 135 * time * time;
          const top = terrain[Math.round(atX)]?.find((from, i) => i % 2 === 0 && from >= y - 40) ?? Infinity;
          if (up < 0 && atY > top + 1) continue;
          streak(atX, atY, vx, vy, 1 - time / life, 0.034, 0.7 + 0.9 * hash(seed, own, 4) ** 2);
        }
      });
    }
    if (look === "mouth") continue;
    // Spat out of the walls of the shaft, all the way down, as the red sparks of the original
    for (const [from, to] of parts) {
      const every = 1 / (((to - from) / 100) * (look === "both" ? 12 : 22));
      for (let k = Math.max(0, Math.ceil((seconds - 0.4) / every)); k * every < Math.min(seconds, until); k++) {
        const own = k * 2 + (side > 0 ? 1 : 0) + 90001;
        const y = from + (to - from) * hash(seed, own, 5);
        const time = seconds - k * every;
        const life = 0.14 + 0.24 * hash(seed, own, 6);
        if (time >= life) continue;
        const vx = side * (30 + 70 * hash(seed, own, 7));
        const vy = (hash(seed, own, 8) - 0.6) * 60 + 90 * time;
        streak(edge + vx * time, y + vy * time, vx, vy, 1 - time / life, 0.07, 0.8 + 0.8 * hash(seed, own, 4));
      }
    }
  }
  context.restore();
}

// The whole beam

/** How the beam is at an age, in milliseconds: how far it has come down, how wide and how bright it is, from 0 to 1. */
export function beamAt(age: number, soft = false) {
  if (age < 0 || age >= DEATH_BEAM_TIME) return { down: 1, wide: 0, level: 0, loose: 1 };
  const ends = clamp((age - (DEATH_BEAM_TIME - THINS)) / THINS);
  if (soft) return { down: 1, wide: 1, level: rise(age, 0, 300) * (1 - rise(ends, 0, 1)), loose: 0 };
  // A little too wide as it comes, then even, and at last a thread that goes out
  const swells = 1 + 0.45 * Math.exp(-(((age - COMES) / 130) ** 2));
  return {
    down: Math.min(1, (age / COMES) ** 1.4),
    wide: swells * (1 - ends) ** 1.25 + 0.06 * (1 - ends),
    level: 1 - ends ** 3,
    loose: ends
  };
}

/** How far the light of the beam reaches to its sides, in pixels of the field. */
const SIDE = 80;
let sideLight: HTMLCanvasElement | null = null;

/**
 * Draws the light the beam throws on the sky and the land close to it. The picture is as large as it is drawn, laid on
 * whole pixels and not added: to stretch it in every frame costs the most where there is no GPU.
 */
function drawSideLight(context: CanvasRenderingContext2D, x: number, high: number, down: number, level: number) {
  const before = context.getTransform();
  const [wide, tall] = [Math.max(1, Math.round(2 * SIDE * before.a)), Math.max(1, Math.round(high * before.d))];
  if (!sideLight || sideLight.width !== wide || sideLight.height !== tall) {
    sideLight = Object.assign(document.createElement("canvas"), { width: wide, height: tall });
    const paint = sideLight.getContext("2d");
    if (paint) {
      const fade = paint.createLinearGradient(0, 0, wide, 0);
      for (let i = 0; i <= 16; i++) {
        const out = Math.abs(i / 8 - 1);
        fade.addColorStop(i / 16, `rgba(92, 130, 255, ${((1 - out) ** 2.2).toFixed(3)})`);
      }
      paint.fillStyle = fade;
      paint.fillRect(0, 0, wide, tall);
    }
  }
  const reached = Math.round(tall * Math.min(1, down / high));
  if (reached < 1) return;
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalAlpha = level;
  const [left, top] = [Math.round(before.a * (x - SIDE) + before.e), Math.round(before.f)];
  context.drawImage(sideLight, 0, 0, wide, reached, left, top, wide, reached);
  context.restore();
}

/**
 * Draws the beam at an age, in milliseconds.
 *
 * @param pixel A pixel of the screen in pixels of the field.
 * @param soft Whether less motion is asked for: then it fades in and out, and neither flickers, spins nor throws sparks.
 */
export function drawPlasmaBeam(
  context: CanvasRenderingContext2D,
  look: BeamLook,
  beam: { x1: number; y1: number; y2: number },
  age: number,
  field: { height: number; terrain: Terrain },
  pixel: number,
  soft: boolean
) {
  if (age < 0 || age >= DEATH_BEAM_TIME + BEAM_LINGER) return;
  const x = beam.x1;
  const high = Math.max(beam.y1, beam.y2);
  const seed = Math.round(x * 7919) ^ 0xbea3;
  const { down, wide, level, loose } = beamAt(age, soft);
  const reached = high * down;
  // Still when less motion is asked for, at a moment where its strands stand well
  const seconds = soft ? 0.4 : age / 1000;
  const heats = rise(age, 60, 500) * (1 - rise(age, DEATH_BEAM_TIME - 200, DEATH_BEAM_TIME + BEAM_LINGER)) ** 1.2;
  const heat = heats * (soft ? 0.8 : 1);

  if (level > 0) {
    const shake = soft ? 1 : 0.9 + 0.1 * noise(seed, age / 45, 0.5);
    drawSideLight(context, x, high, reached, 0.3 * level * shake * Math.min(1, wide + 0.2));
    const dirt = dirtBeside(field.terrain, x - DEATH_BEAM - 2);
    const held: Held = (y) =>
      dirt.reduce((most, [from, to]) => {
        const deep = rise(Math.min(y - from, to - y), -4, 14);
        return Math.min(most, 1 - (1 - IN_SHAFT) * deep);
      }, 1);
    const strands =
      look.spiral === "frayed"
        ? frayedStrands(seconds, high, level * (1 - loose) ** 0.6, 1 + 0.5 * loose, seed, held)
        : { behind: [], before: [] };
    const core = Math.max(1.1 * pixel, 0.95);
    const placed = (arcs: Arc[]) =>
      arcs.map((arc) => ({ ...arc, points: arc.points.map((point) => ({ x: x + point.x, y: point.y })) }));
    context.save();
    context.beginPath();
    context.rect(x - 2 * WIDE, 0, 4 * WIDE, reached);
    context.clip();
    drawArcs(context, placed(strands.behind), core, 0);
    context.globalAlpha = level * shake;
    context.imageSmoothingEnabled = true;
    // As fine as the screen shows it, and no finer
    const rows = Math.min(ROWS, Math.max(120, Math.round(high / pixel / 3)));
    const picture = paintBeam(look, seconds, high, rows, seed, held);
    context.drawImage(picture, 0, 0, WIDE, rows, x - (WIDE / 2) * wide, 0, WIDE * wide, high);
    context.globalAlpha = 1;
    drawArcs(context, placed(strands.before), core, 0);
    context.restore();
    drawShaft(context, field.terrain, x, reached, heat);
    // Its light where it meets the dirt, and at its head as it comes down
    const tops = [-1, 1].map((side) => dirtBeside(field.terrain, x + side * (DEATH_BEAM + 2)).find(([top]) => top > 1));
    const mouth = Math.min(...tops.map((part) => part?.[0] ?? high));
    const strikes = soft ? 0 : Math.exp(-(((age - COMES) / 110) ** 2));
    if (reached >= mouth)
      drawLight(context, x, mouth, 60 + 60 * strikes, "120, 155, 255", level * (0.26 + 0.6 * strikes));
    if (!soft && down < 1) drawLight(context, x, reached, 46, "200, 220, 255", 0.9);
  } else {
    drawShaft(context, field.terrain, x, high, heat);
  }
  if (!soft) drawBeamSparks(context, look.sparks, field.terrain, x, age, seed);
}
