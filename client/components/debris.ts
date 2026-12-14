/**
 * Debris blown by the wind on the skies without rain (issue 278), our own: the original shows the wind only as text in
 * the corner. Looks of it are tried on the page #/wind. Each piece is where the seed, the clock and how far the wind
 * has blown (SkyWindFollow) put it, so nothing is kept for a piece from a frame to the next and every screen sees the
 * same. It is drawn under the tanks, the shots and the traces, faintly, and never as a dot with a tail.
 */
import type { FieldState, Sky } from "../../shared/protocol";
import { hasCeiling, Terrain } from "../../shared/sim/terrain";
import { dirtColor } from "./Scenery";
import { SkyWindFollow } from "./skyWind";
import { hash } from "./stormCloud";

export const DEBRIS_LOOKS = ["none", "leaves", "grass", "dust", "litter", "pollen", "motes"] as const;
export type DebrisLook = (typeof DEBRIS_LOOKS)[number];

type Shape = "leaf" | "blade" | "streak" | "bit" | "speck";

/** How a look of debris is made. Sizes are in rows of the original's 440, so that any field looks alike. */
export interface DebrisKind {
  shape: Shape;
  /** How many pieces there are in a square of 100 rows of the original in a full wind. */
  count: number;
  /** How fast they are blown in a wind of 100, in rows a second. */
  speed: number;
  size: number;
  /** In what wind the first pieces show, and in what wind all of them do. */
  calm: number;
  full: number;
  /** Low over the ground (how high above it, from and to) or free in the air (from and to, in shares of the height). */
  ground: boolean;
  low: number;
  high: number;
  /** How far they bob up and down as they go, in rows, and how often, a second. */
  bob: number;
  often: number;
  alpha: number;
  /** How long a piece is seen before it fades and comes again, in seconds, or 0 for always. */
  life: number;
  colors: string[];
}

/** The looks of the debris to choose from on the page #/wind. */
export const DEBRIS: Record<Exclude<DebrisLook, "none">, DebrisKind> = {
  leaves: {
    shape: "leaf",
    count: 0.8,
    speed: 150,
    size: 4,
    calm: 5,
    full: 90,
    ground: true,
    low: 3,
    high: 70,
    bob: 14,
    often: 0.5,
    alpha: 0.7,
    life: 0,
    colors: ["#b8692c", "#c99a3c", "#8a5a2a", "#a03c22"]
  },
  grass: {
    shape: "blade",
    count: 1.3,
    speed: 135,
    size: 4.5,
    calm: 5,
    full: 90,
    ground: true,
    low: 1,
    high: 40,
    bob: 8,
    often: 0.8,
    alpha: 0.6,
    life: 0,
    colors: ["#d2c27e", "#a8ad62", "#e6dcb0"]
  },
  dust: {
    shape: "streak",
    count: 0.9,
    speed: 260,
    size: 22,
    calm: 25,
    full: 150,
    ground: true,
    low: 0,
    high: 14,
    bob: 2,
    often: 0.3,
    alpha: 0.3,
    life: 2.2,
    colors: []
  },
  litter: {
    shape: "bit",
    count: 0.35,
    speed: 140,
    size: 3.6,
    calm: 10,
    full: 110,
    ground: true,
    low: 4,
    high: 90,
    bob: 22,
    often: 0.35,
    alpha: 0.7,
    life: 0,
    colors: ["#ece6d6", "#cfc7b2", "#d9b9a0"]
  },
  pollen: {
    shape: "speck",
    count: 2.4,
    speed: 70,
    size: 1.5,
    calm: 0,
    full: 70,
    ground: false,
    low: 0.12,
    high: 0.95,
    bob: 7,
    often: 0.25,
    alpha: 0.6,
    life: 5,
    colors: ["#fff4c4", "#fffbe8"]
  },
  motes: {
    shape: "speck",
    count: 1.6,
    speed: 45,
    size: 1.5,
    calm: 0,
    full: 60,
    ground: false,
    low: 0.08,
    high: 0.95,
    bob: 5,
    often: 0.15,
    alpha: 0.7,
    life: 7,
    colors: ["#d4dcff", "#ffffff"]
  }
};

/** How few pieces there are when less motion is asked for. */
export const SOFT_COUNT = 0.4;

/**
 * How the light of each sky colours the debris, red, green and blue: dimmer and bluer at night, warm at sunset. The
 * Stormy sky has none, since its rain shows the wind (issue 272).
 */
const LIGHT: Record<Sky, [number, number, number] | null> = {
  plain: [0.78, 0.78, 0.88],
  shaded: [1, 1, 1],
  sunset: [1, 0.82, 0.72],
  stars: [0.42, 0.44, 0.6],
  cavern: [0.62, 0.56, 0.5],
  black: [0.55, 0.55, 0.55],
  storm: null
};

/** Whether a sky gets debris: all but the Stormy one. */
export const hasDebris = (sky: Sky | undefined) => !!sky && LIGHT[sky] !== null;

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** The share of the pieces of a look that are blown in a wind, from 0 in a calm to 1 in a full wind. */
export const debrisShare = (kind: Pick<DebrisKind, "calm" | "full">, wind: number) =>
  smooth((Math.abs(wind) - kind.calm) / (kind.full - kind.calm));

/** How far apart the points of the outline of the land are that the debris follows, in pixels of the field. */
const OUTLINE_STEP = 16;

/**
 * The land that the debris goes over: the top of the ground and, under the Cavern sky, the bottom of the ceiling, at
 * every OUTLINE_STEP pixels, the highest of what is between, so that the debris rises over a bump instead of going
 * into it. Made once for each terrain.
 */
const outlines = new WeakMap<Terrain, { ground: number[]; ceiling: number[] }>();
function outlineOf(field: Pick<FieldState, "terrain" | "height" | "scenery">) {
  const made = outlines.get(field.terrain);
  if (made) return made;
  const ceiled = hasCeiling(field);
  const ground: number[] = [];
  const ceiling: number[] = [];
  for (let from = 0; from < field.terrain.length + OUTLINE_STEP; from += OUTLINE_STEP) {
    let [top, under] = [field.height, 0];
    for (
      let x = Math.max(0, from - OUTLINE_STEP / 2);
      x < Math.min(field.terrain.length, from + OUTLINE_STEP / 2);
      x++
    ) {
      const column = field.terrain[x];
      const hangs = ceiled && column.length >= 2 && column[0] === 0;
      const at = hangs ? 2 : 0;
      top = Math.min(top, column.length > at ? column[at] : field.height);
      if (hangs) under = Math.max(under, column[1]);
    }
    ground.push(top);
    ceiling.push(under);
  }
  const outline = { ground, ceiling };
  outlines.set(field.terrain, outline);
  return outline;
}

/** The height of a line of points OUTLINE_STEP apart at x, straight between them. */
function along(points: number[], x: number) {
  const at = Math.min(points.length - 1.001, Math.max(0, x / OUTLINE_STEP));
  const i = Math.floor(at);
  return points[i] + (points[i + 1] - points[i]) * (at - i);
}

/** A piece of debris as it is drawn: where, how large and turned, how clear, its colour and its look. */
export interface Piece {
  x: number;
  y: number;
  size: number;
  /** How it is turned, in radians, and how much it is turned towards the eye, from -1 to 1 (it flips). */
  angle: number;
  flip: number;
  alpha: number;
  color: number;
}

/**
 * Where the pieces of a look of debris are at a time (Date.now()): each where the seed, the clock and how far the
 * wind has blown (follow) put it, blown across the field and round again. With soft (prefers-reduced-motion), fewer.
 */
export function debrisPieces(
  field: Pick<FieldState, "width" | "height" | "terrain" | "scenery">,
  kind: DebrisKind,
  follow: Pick<SkyWindFollow, "wind" | "debris">,
  time: number,
  soft = false
): Piece[] {
  const share = debrisShare(kind, follow.wind) * (soft ? SOFT_COUNT : 1);
  if (share <= 0) return [];
  const row = field.height / 440;
  const seed = (field.scenery?.seed ?? 0) ^ 0xdeb1;
  const outline = outlineOf(field);
  const margin = (kind.shape === "streak" ? kind.size * 1.6 : kind.size * 2) * row;
  const span = field.width + 2 * margin;
  const most = Math.ceil(((field.width * field.height) / (100 * row) ** 2) * kind.count);
  const seconds = time / 1000;
  const pieces: Piece[] = [];
  for (let each = 0; each < most; each++) {
    // The same pieces stay as the wind grows: a piece is blown when its number is under the share, fading in near it
    const chance = hash(seed, each, 1);
    const shown = Math.min(1, (share - chance) / 0.08);
    if (shown <= 0) continue;
    const fast = 0.75 + 0.5 * hash(seed, each, 2);
    const blown = hash(seed, each, 3) * span + kind.speed * row * fast * follow.debris;
    const x = (((blown % span) + span) % span) - margin;
    const phase = hash(seed, each, 4) * Math.PI * 2;
    const bob = Math.sin(seconds * kind.often * Math.PI * 2 * fast + phase);
    const height = hash(seed, each, 5);
    let y: number;
    if (kind.ground) {
      // Blown along over the land, hopping, nearer to it in a lighter wind
      const lift = (kind.low + (kind.high - kind.low) * height * height) * row * (0.4 + 0.6 * share);
      y = along(outline.ground, x) - lift - Math.abs(bob) * kind.bob * row * (0.3 + height);
    } else {
      y = (kind.low + (kind.high - kind.low) * height) * field.height + bob * kind.bob * row;
      if (y > along(outline.ground, x)) continue;
    }
    if (y < along(outline.ceiling, x) || y < 0) continue;
    let alpha = kind.alpha * shown;
    if (kind.life > 0) {
      // Seen for a while, then faded away, and seen again further along
      const age = (seconds / (kind.life * fast) + hash(seed, each, 6)) % 1;
      alpha *= Math.sin(age * Math.PI) ** 2;
    }
    if (kind.shape === "speck") alpha *= 0.7 + 0.3 * Math.sin(seconds * 3 * fast + phase * 3);
    if (alpha <= 0.01) continue;
    const spin = (hash(seed, each, 7) < 0.5 ? -1 : 1) * (1.5 + 2.5 * hash(seed, each, 8));
    pieces.push({
      x,
      y,
      size: kind.size * row * (0.7 + 0.6 * hash(seed, each, 9)),
      angle: phase + spin * seconds * Math.min(1, Math.abs(follow.wind) / 100) * (soft ? 0.4 : 1),
      flip: Math.cos(phase * 2 + spin * 1.3 * seconds * (soft ? 0.4 : 1)),
      alpha,
      color: Math.floor(hash(seed, each, 10) * Math.max(1, kind.colors.length))
    });
  }
  return pieces;
}

/** The colours of a look on a sky: in its light, and the dust in that of the dirt of the round. */
function colorsOf(kind: DebrisKind, field: Pick<FieldState, "scenery">) {
  const light = LIGHT[field.scenery?.sky ?? "plain"] ?? [1, 1, 1];
  const base = kind.shape === "streak" ? [dirtColor(field.scenery ?? { seed: 0 })] : kind.colors;
  return base.map((color) => {
    const [red, green, blue] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
    // The dust is the dirt lifted into the air: paler than it
    const pale = kind.shape === "streak" ? 0.35 : 0;
    const lit = (value: number, k: number) => Math.round((value + (255 - value) * pale) * light[k]);
    return `rgb(${lit(red, 0)}, ${lit(green, 1)}, ${lit(blue, 2)})`;
  });
}

/**
 * Draws a look of debris in pixels of the field, under the tanks, the shots and the traces. follow is how far the
 * wind has blown (followSkyWind), time is Date.now() and pixel a pixel of the screen in pixels of the field, the
 * least a piece is.
 */
export function drawDebris(
  context: CanvasRenderingContext2D,
  field: FieldState,
  look: DebrisLook,
  follow: SkyWindFollow,
  time: number,
  pixel: number,
  soft: boolean
) {
  if (look === "none" || !hasDebris(field.scenery?.sky)) return;
  const kind = DEBRIS[look];
  const pieces = debrisPieces(field, kind, follow, time, soft);
  if (pieces.length === 0) return;
  const colors = colorsOf(kind, field);
  const side = follow.wind < 0 ? -1 : 1;
  context.save();
  for (const piece of pieces) {
    const { x, y, angle, flip } = piece;
    const size = Math.max(pixel, piece.size);
    context.globalAlpha = piece.alpha;
    const color = colors[piece.color % colors.length];
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    if (kind.shape === "leaf" || kind.shape === "bit") {
      // A leaf is a pointed oval and a bit of litter a little sheet, both turning over as they tumble
      const long = kind.shape === "leaf" ? size : size * 0.8;
      const wide = (kind.shape === "leaf" ? size * 0.45 : size * 0.6) * Math.max(0.15, Math.abs(flip));
      const corner = (a: number, b: number): [number, number] => [x + a * c - b * s, y + a * s + b * c];
      context.beginPath();
      if (kind.shape === "leaf") {
        context.moveTo(...corner(-long, 0));
        context.quadraticCurveTo(...corner(0, -wide * 2), ...corner(long, 0));
        context.quadraticCurveTo(...corner(0, wide * 2), ...corner(-long, 0));
      } else {
        context.moveTo(...corner(-long, -wide));
        context.lineTo(...corner(long, -wide));
        context.lineTo(...corner(long, wide));
        context.lineTo(...corner(-long, wide));
        context.closePath();
      }
      context.fillStyle = color;
      context.fill();
    } else if (kind.shape === "blade") {
      // A blade of grass or a stalk turning, and every third a tuft of seed
      context.strokeStyle = color;
      context.fillStyle = color;
      if (piece.color % 3 === 2) {
        context.beginPath();
        context.arc(x, y, size * 0.35, 0, Math.PI * 2);
        context.fill();
      } else {
        const long = size * (0.5 + 0.5 * Math.abs(flip));
        context.lineWidth = Math.max(pixel, size * 0.18);
        context.beginPath();
        context.moveTo(x - long * c, y - long * s);
        context.lineTo(x + long * c, y + long * s);
        context.stroke();
      }
    } else if (kind.shape === "streak") {
      // A soft streak of dust low over the ground, thickest at its front, fading behind it
      const long = size;
      const thick = Math.max(pixel, (field.height / 440) * (0.9 + 0.5 * Math.abs(flip)));
      context.lineCap = "round";
      context.strokeStyle = color;
      for (const [from, to, width, alpha] of [
        [1, 0.35, thick, 0.45],
        [0.6, 0, thick * 1.6, 1]
      ]) {
        context.globalAlpha = piece.alpha * alpha;
        context.lineWidth = width;
        context.beginPath();
        context.moveTo(x - side * long * from, y);
        context.lineTo(x - side * long * to, y);
        context.stroke();
      }
    } else {
      context.fillStyle = color;
      context.fillRect(x - size / 2, y - size / 2, size, size);
    }
  }
  context.restore();
}
