import { createRandom } from "../../shared/sim/random";

/**
 * The halo of the leader (issue 317), painted once for each kind, look of the game and size, and then only turned.
 *
 * Light is painted as how much of it each point has, from the angle and the distance to the middle: the rays are the
 * peaks of a noise around the circle, so that no two are alike, and they fade as light does.
 */
export type HaloKind = "rays" | "ring" | "corona" | "gold";

/** How many pixels a picture is wide and high: enough for a halo of 250 pixels on a TV. */
const SIZE = 384;

const TAU = Math.PI * 2;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** A noise around the circle, from 0 to 1, with about this many peaks. */
function around(peaks: number, random: () => number) {
  const values = Array.from({ length: peaks }, random);
  return (angle: number) => {
    const at = ((angle / TAU + 1) % 1) * peaks;
    const index = Math.floor(at);
    const t = at - index;
    const eased = t * t * (3 - 2 * t);
    return values[index % peaks] * (1 - eased) + values[(index + 1) % peaks] * eased;
  };
}

/** The colours of the light from its middle outwards. By day it is deeper: pale light is not seen on a pale plate. */
const LIGHT = {
  day: [
    [255, 206, 70],
    [238, 132, 0]
  ],
  night: [
    [255, 244, 205],
    [255, 176, 46]
  ]
} as const;

type Shade = (r: number, angle: number) => { light: number; warm: number };

/** Rays at about the same distance from each other, each of a width, a length and a strength of its own. */
function raysOf(random: () => number, count: number): Shade {
  const rays = Array.from({ length: count }, (_, index) => ({
    at: ((index + (random() - 0.5) * 0.7) / count) * TAU,
    half: 0.035 + 0.055 * random(),
    length: 0.62 + 0.38 * random(),
    strength: 0.55 + 0.45 * random()
  }));
  return (r, angle) => {
    let light = 0.62 * Math.exp(-Math.pow(r / 0.3, 2));
    for (const ray of rays) {
      const off = Math.abs(((((angle - ray.at) % TAU) + TAU * 1.5) % TAU) - Math.PI);
      if (off > 0.4) continue;
      light += ray.strength * Math.exp(-Math.pow(off / ray.half, 2)) * Math.pow(clamp(1 - r / ray.length), 0.9) * 0.95;
    }
    return { light: clamp(light), warm: smooth(0.2, 0.8, r) };
  };
}

/** Where the rings are, from the middle to the edge of the picture. */
const RING = 0.66;

const ringOf = (): Shade => (r) => {
  const off = r - RING;
  const line = Math.exp(-Math.pow(off / 0.03, 2));
  const glow = 0.42 * Math.exp(-Math.pow(off / (off < 0 ? 0.13 : 0.16), 2));
  return { light: clamp(line + glow) * smooth(1, 0.9, r), warm: clamp(Math.abs(off) / 0.1) };
};

function coronaOf(random: () => number): Shade {
  const edge = 0.5;
  const fine = around(71, random);
  const coarse = around(19, random);
  return (r, angle) => {
    const off = r - edge;
    const line = Math.exp(-Math.pow(off / (off < 0 ? 0.018 : 0.035), 2));
    const ray = 0.25 + 1.5 * Math.pow(fine(angle), 1.5) * (0.35 + coarse(angle));
    const streams = off < 0 ? 0 : ray * Math.pow(clamp(1 - off / (0.34 + 0.18 * coarse(angle))), 1.9) * 0.8;
    return { light: clamp(line + streams), warm: smooth(0, 0.35, off) };
  };
}

function paintLight(context: CanvasRenderingContext2D, shade: Shade, night: boolean, strength: number) {
  const image = context.createImageData(SIZE, SIZE);
  const [core, rim] = LIGHT[night ? "night" : "day"];
  const middle = (SIZE - 1) / 2;
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const dx = (x - middle) / middle;
      const dy = (y - middle) / middle;
      const r = Math.hypot(dx, dy);
      if (r >= 1) continue;
      const { light, warm } = shade(r, Math.atan2(dy, dx) + Math.PI);
      const at = (y * SIZE + x) * 4;
      for (let i = 0; i < 3; i++) image.data[at + i] = core[i] + (rim[i] - core[i]) * warm;
      image.data[at + 3] = 255 * clamp(light * strength) * smooth(1, 0.92, r);
    }
  context.putImageData(image, 0, 0);
}

/** Rays of metal, long and short by turns: each has a ridge, with one side to the light and the other away from it. */
function paintGold(context: CanvasRenderingContext2D) {
  const RAYS = 16;
  const middle = SIZE / 2;
  const inner = middle * 0.5;
  const point = (angle: number, r: number) => [middle + Math.cos(angle) * r, middle + Math.sin(angle) * r] as const;
  // The light is from above and a little from the left, as on the tanks
  const tone = (normal: number) => {
    const lit = 0.5 + 0.5 * Math.cos(normal + Math.PI * 0.6);
    const mix = (a: number, b: number) => Math.round(a + (b - a) * lit);
    return `rgb(${mix(112, 255)}, ${mix(68, 226)}, ${mix(8, 132)})`;
  };
  for (const long of [false, true])
    for (let i = 0; i < RAYS; i++) {
      const angle = ((i + (long ? 0 : 0.5)) / RAYS) * TAU;
      const half = (TAU / RAYS) * 0.5;
      const tip = point(angle, middle * (long ? 0.97 : 0.8));
      for (const side of [-1, 1]) {
        context.beginPath();
        context.moveTo(...point(angle, inner * 0.9));
        context.lineTo(...point(angle + side * half, inner));
        context.lineTo(...tip);
        context.closePath();
        context.fillStyle = tone(angle + (side * Math.PI) / 2);
        context.fill();
      }
      context.beginPath();
      context.moveTo(...point(angle - half, inner));
      context.lineTo(...tip);
      context.lineTo(...point(angle + half, inner));
      context.strokeStyle = "rgba(70, 40, 0, 0.55)";
      context.lineWidth = 3;
      context.stroke();
    }
  // The disc the rays are struck around, a little lower than they are, with a raised edge
  const disc = context.createLinearGradient(0, middle - inner, 0, middle + inner);
  disc.addColorStop(0, "#5b3c0c");
  disc.addColorStop(1, "#a87a26");
  context.beginPath();
  context.arc(middle, middle, inner, 0, TAU);
  context.fillStyle = disc;
  context.fill();
  const edge = context.createLinearGradient(0, middle - inner, 0, middle + inner);
  edge.addColorStop(0, "#fff0b8");
  edge.addColorStop(1, "#8a5c10");
  context.strokeStyle = edge;
  context.lineWidth = SIZE * 0.022;
  context.stroke();
}

const painted = new Map<string, string[]>();

/** The pictures of a halo, as addresses: those of rays are two, which turn against each other. */
export function haloPictures(kind: HaloKind, night: boolean): string[] {
  const key = `${kind}-${night}`;
  const known = painted.get(key);
  if (known) return known;
  const random = createRandom(317);
  const layers: ((context: CanvasRenderingContext2D) => void)[] =
    kind === "gold"
      ? [paintGold]
      : kind === "ring"
        ? [(context) => paintLight(context, ringOf(), night, 1)]
        : [0, 1].map((index) => {
            const shade = kind === "rays" ? raysOf(random, index === 0 ? 13 : 9) : coronaOf(random);
            return (context: CanvasRenderingContext2D) => paintLight(context, shade, night, 0.8);
          });
  const pictures: string[] = [];
  for (const paint of layers) {
    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    const context = canvas.getContext("2d");
    if (!context) return [];
    paint(context);
    pictures.push(canvas.toDataURL());
  }
  painted.set(key, pictures);
  return pictures;
}
