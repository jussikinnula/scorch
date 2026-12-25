/**
 * Fair weather clouds that drift slowly with the wind behind the land on the ordinary skies (issue 282), our own: the
 * original's skies have no clouds but the band of its storm. They are after photographs of cumulus on a deep blue sky
 * that Jussi chose: puffy tops of round billows, bright where the sun is on them and grey under, on flat bases,
 * smaller and flatter towards the horizon. Each round has one kind of them, from its seed, as the look "Of the round"
 * that he chose on the trial page, a little clear and soft so that they do not stand out too sharp. The clouds of a
 * round are made from its seed and painted once for a round and the size of the screen, on a picture that wraps
 * round across the field; it is drawn where the wind has drifted it (SkyWindFollow), at the speed of the cloud of a
 * storm (driftSpeed in storm.ts), so every screen sees the same.
 */
import { onPicturesLost } from "../lostPictures";
import type { Sky } from "../../shared/protocol";
import { createRandom } from "../../shared/sim/random";
import { drawWrapped } from "./storm";
import { fbm } from "./stormCloud";

/** The kinds of the clouds: many puffs, a few large heaped ones, or a few long and low ones. */
export const CLOUD_KINDS = ["scattered", "towers", "stretched"] as const;
export type CloudKind = (typeof CLOUD_KINDS)[number];

/** How far down the field the clouds reach at most, as a share of its height: they stay high in the sky. */
export const CLOUD_DEPTH = 0.6;

/**
 * The light of the clouds on each sky: the colour of their sunlit tops and of their shaded undersides, as red, green
 * and blue, and whether the light comes from below, as at sunset. Under the Stormy sky the storm has its own cloud,
 * the black sky stays black as in the original, the cave has no sky, and the night of the Stars sky stays clear
 * (Jussi, on the trial page).
 */
export interface CloudLight {
  lit: [number, number, number];
  shade: [number, number, number];
  alpha: number;
  below: boolean;
}
const LIGHTS: Partial<Record<Sky, CloudLight>> = {
  plain: { lit: [226, 228, 246], shade: [118, 122, 170], alpha: 0.92, below: false },
  shaded: { lit: [255, 255, 255], shade: [168, 176, 214], alpha: 1, below: false },
  sunset: { lit: [255, 206, 160], shade: [150, 102, 168], alpha: 0.95, below: true }
};

/** Whether a sky gets thin clouds. */
export const hasThinClouds = (sky: Sky | undefined) => !!sky && !!LIGHTS[sky];

/** A round billow of a cloud: its middle and its radius across and up, in rows of the original. */
export interface Billow {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

/**
 * A cloud: billows on a flat base at a height (base, in rows), how ragged its edges are (0 a crisp top, 1 soft and
 * torn), and how clear it is: a far cloud is fainter.
 */
export interface Cumulus {
  x: number;
  base: number;
  billows: Billow[];
  ragged: number;
  alpha: number;
  seed: number;
}

/** The kind of the clouds of a round, from its seed. */
export function cloudKind(seed: number): CloudKind {
  return CLOUD_KINDS[Math.floor(createRandom(seed ^ 0xc10d)() * CLOUD_KINDS.length)];
}

/**
 * The billows of a cumulus wide rows across with its base at base: a row of billows along the base, and on them
 * smaller ones heaped up, highest in the middle, as the cauliflower top of a fair weather cumulus. Stretched, it is
 * wider and lower, as one pulled along by the wind.
 */
export function heap(
  random: () => number,
  x: number,
  base: number,
  wide: number,
  tall: number,
  stretch: number
): Billow[] {
  const billows: Billow[] = [];
  const along = Math.max(2, Math.round(wide / (12 * stretch)) + Math.floor(random() * 2));
  for (let k = 0; k < along; k++) {
    const t = k / (along - 1);
    const lift = Math.sin(Math.PI * (0.15 + 0.7 * t));
    const r = (wide / along) * (0.75 + 0.35 * random()) * (0.7 + 0.5 * lift);
    billows.push({ x: x + (t - 0.5) * wide, y: base - r * 0.45, rx: r * stretch, ry: r });
  }
  // Heaped up on the row, smaller as they go up, most in the middle
  let tier = billows.slice();
  for (let level = 0; level < 4; level++) {
    const next: Billow[] = [];
    for (const under of tier) {
      const middle = 1 - Math.abs(under.x - x) / (wide / 2 + 1);
      if (random() > 0.25 + 0.7 * middle * tall) continue;
      const r = under.ry * (0.68 + 0.22 * random());
      next.push({
        x: under.x + (random() - 0.5) * under.rx * 1.2,
        y: under.y - under.ry * (0.35 + 0.25 * random()) * tall,
        rx: r * (stretch > 1 ? 1 + (stretch - 1) * 0.6 : 1),
        ry: r
      });
    }
    billows.push(...next);
    tier = next;
  }
  return billows;
}

/**
 * How many clouds of a kind there are across the large field, about 782 rows wide: as many as the amount "Some" on
 * the trial page, between "Few" (half of these) and "Many" (nearly twice as many).
 */
const COUNTS: Record<CloudKind, number> = { scattered: 16, towers: 4, stretched: 6 };

/**
 * The clouds of a round across a field width rows wide (in rows of the original, 440 high), of a kind (by default
 * the kind of the round, from its seed). Scattered: many puffs,
 * large and high, and smaller, flatter and fainter towards the horizon. Towers: a few large heaped cumulus. Stretched:
 * a few long, low and soft ones with torn edges. The x of a cloud is anywhere across the width, and the picture wraps.
 */
export function cumulusClouds(seed: number, width: number, kind = cloudKind(seed)): Cumulus[] {
  const random = createRandom(seed ^ 0x7c1d);
  const count = Math.max(1, Math.round((COUNTS[kind] * width) / 782));
  const clouds: Cumulus[] = [];
  for (let cloud = 0; cloud < count; cloud++) {
    // Spread across the width, each moved a little by chance, so that no place is crowded
    const x = ((cloud + 0.1 + 0.8 * random()) / count) * width;
    // How far away it is, from 0 (high and near) to 1 (low, at the horizon)
    const far =
      kind === "scattered" ? random() ** 0.7 : kind === "towers" ? 0.15 + 0.35 * random() : 0.2 + 0.5 * random();
    const base = 440 * (0.12 + 0.4 * far) + 6 * random();
    const near = 1 - far;
    const wide =
      kind === "towers"
        ? 70 + 50 * random()
        : kind === "stretched"
          ? (40 + 50 * random()) * (0.6 + 0.5 * near)
          : (14 + 40 * random()) * (0.35 + 0.85 * near);
    const tall = kind === "towers" ? 1.3 : kind === "stretched" ? 0.45 : 0.8 + 0.6 * near;
    const stretch = kind === "stretched" ? 1.8 + 0.6 * random() : 1 + far * 0.5;
    clouds.push({
      x,
      base,
      billows: heap(random, x, base, wide, tall, stretch),
      ragged: kind === "stretched" ? 0.8 : 0.25,
      alpha: kind === "scattered" ? 1 - 0.35 * far : kind === "stretched" ? 0.85 : 1,
      seed: Math.floor(random() * 1e6)
    });
  }
  return clouds;
}

const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** The larger of two, rounded where they meet, so that billows grow into each other without a crease. */
const blend = (a: number, b: number, k = 0.2) => {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.max(a, b) + (h * h * k) / 4;
};

/**
 * How clear the clouds are, and how many pixels of a picture of a cloud there are to a row at most: painted coarse,
 * blurred (SOFTEN) and drawn larger, they are soft at their edges, and quick to paint when a round begins.
 */
export const CLOUD_ALPHA = 0.78;
const PAINT_MOST = 1;
/** How far the picture of a cloud is blurred, in pixels of it: two passes of a box this many pixels each way. */
const SOFTEN = 1;

/** How far through the cloud the light is traced towards the sun, in rows, and in how many steps. */
const LIGHT_REACH = 24;
const LIGHT_STEPS = 6;

/**
 * Paints a cloud on a picture of its own, unit pixels to a row. How much of it there is at each point is how far the
 * point is inside its billows, grown into each other, with fine lumps on its edges, as the cauliflower top of a
 * cumulus, and its base cut flat. Its light is traced from each point towards the sun through the cloud: where
 * little of the cloud is between, it is bright, and deep inside and under it, grey. At sunset the light is from below.
 */
export function paintCumulus(cloud: Cumulus, unit: number, light: CloudLight) {
  const left = Math.min(...cloud.billows.map((b) => b.x - b.rx)) - 5;
  const right = Math.max(...cloud.billows.map((b) => b.x + b.rx)) + 5;
  const top = Math.min(...cloud.billows.map((b) => b.y - b.ry)) - 5;
  const bottom = cloud.base + 3;
  const picture = document.createElement("canvas");
  const [wide, high] = [Math.max(1, Math.ceil((right - left) * unit)), Math.max(1, Math.ceil((bottom - top) * unit))];
  picture.width = wide;
  picture.height = high;
  const context = picture.getContext("2d");
  if (!context) return null;
  // How much cloud there is at each pixel
  const density = new Float32Array(wide * high);
  const size = Math.max(...cloud.billows.map((b) => b.ry));
  for (let j = 0; j < high; j++) {
    const y = top + (j + 0.5) / unit;
    const flat = smooth(cloud.base - 4 - 4 * cloud.ragged, cloud.base + 1, y) * (1 - 0.4 * cloud.ragged);
    for (let i = 0; i < wide; i++) {
      const x = left + (i + 0.5) / unit;
      let inside = -1;
      for (const billow of cloud.billows) {
        const v = 1 - Math.hypot((x - billow.x) / billow.rx, (y - billow.y) / billow.ry);
        inside = inside < -0.9 ? v : blend(inside, v);
      }
      if (inside < -0.4) {
        density[j * wide + i] = -1;
        continue;
      }
      // Lumps of two sizes: the bulges of the billows and the fine cauliflower on them
      const lumps =
        (fbm(cloud.seed, x / (size * 0.35), y / (size * 0.35), 2) - 0.5) * 0.45 +
        (fbm(cloud.seed + 7, x / 2.2, y / 2.2, 2) - 0.5) * 0.14 * (1 - 0.6 * cloud.ragged);
      density[j * wide + i] = inside + lumps * (1 + 0.5 * cloud.ragged) - flat;
    }
  }
  const at = (i: number, j: number) =>
    i < 0 || j < 0 || i >= wide || j >= high ? 0 : Math.max(0, density[j * wide + i]);
  // Towards the sun: up and a little to the left, or at sunset from below
  const [sx, sy] = light.below ? [0.2, 1] : [-0.35, -1];
  const length = Math.hypot(sx, sy);
  const step = (LIGHT_REACH / LIGHT_STEPS) * unit;
  const [di, dj] = [(sx / length) * step, (sy / length) * step];
  const image = context.createImageData(wide, high);
  const edge = 0.05 + 0.4 * cloud.ragged;
  for (let j = 0; j < high; j++) {
    for (let i = 0; i < wide; i++) {
      const d = density[j * wide + i];
      const alpha = smooth(0, edge, d) * cloud.alpha * light.alpha * CLOUD_ALPHA;
      if (alpha <= 0.004) continue;
      let between = 0;
      for (let k = 1; k <= LIGHT_STEPS; k++) between += at(Math.round(i + di * k), Math.round(j + dj * k));
      const through = Math.exp(-between * 0.9);
      // Thin edges let the light through, and the flat base is in its own shade
      const thin = 1 - smooth(0, 0.35, d);
      const low = smooth(cloud.base - 8, cloud.base, top + (j + 0.5) / unit);
      const lit = Math.min(1, 0.3 + 0.7 * through + 0.25 * thin - (light.below ? 0 : 0.2 * low));
      const pixel = (j * wide + i) * 4;
      for (let c = 0; c < 3; c++) image.data[pixel + c] = light.shade[c] + (light.lit[c] - light.shade[c]) * lit;
      image.data[pixel + 3] = Math.round(255 * Math.min(1, alpha));
    }
  }
  soften(image.data, wide, high, SOFTEN);
  soften(image.data, wide, high, SOFTEN);
  context.putImageData(image, 0, 0);
  return { picture, left, top };
}

/**
 * Blurs a picture with a box radius pixels each way, across and then down. Its colours are weighed by how much is
 * there, so that the clear pixels around a cloud do not darken its edge.
 */
export function soften(data: Uint8ClampedArray, wide: number, high: number, radius: number) {
  if (radius <= 0) return;
  const premultiplied = new Float32Array(data.length);
  for (let at = 0; at < data.length; at += 4) {
    const a = data[at + 3] / 255;
    premultiplied[at] = data[at] * a;
    premultiplied[at + 1] = data[at + 1] * a;
    premultiplied[at + 2] = data[at + 2] * a;
    premultiplied[at + 3] = data[at + 3];
  }
  const pass = (from: Float32Array, along: number, count: number, step: number, line: number) => {
    const to = new Float32Array(from.length);
    for (let l = 0; l < line; l++) {
      for (let k = 0; k < count; k++) {
        for (let c = 0; c < 4; c++) {
          let sum = 0;
          for (let d = -radius; d <= radius; d++) {
            const n = Math.min(count - 1, Math.max(0, k + d));
            sum += from[(l * along + n * step) * 4 + c];
          }
          to[(l * along + k * step) * 4 + c] = sum / (2 * radius + 1);
        }
      }
    }
    return to;
  };
  // Across each row, then down each column
  const across = pass(premultiplied, wide, wide, 1, high);
  const down = pass(across, 1, high, wide, wide);
  for (let at = 0; at < data.length; at += 4) {
    const a = down[at + 3];
    data[at + 3] = a;
    if (a <= 0) continue;
    for (let c = 0; c < 3; c++) data[at + c] = down[at + c] / (a / 255);
  }
}

/** The picture of the clouds of a round, as tall as the rows that have cloud in them, and where its top is, in pixels of the screen. */
export interface CloudsPicture {
  picture: HTMLCanvasElement;
  top: number;
}

/** The pictures of the clouds that were painted, by their sky, seed and size. */
const pictures = new Map<string, CloudsPicture | null>();
onPicturesLost(() => pictures.clear());

/**
 * Paints the clouds of a round on a picture as wide as the field on the screen (width pixels), wrapping round: a
 * cloud near an edge is painted again past the other. Each cloud is painted at no more than PAINT_MOST pixels to a
 * row, and drawn larger on a larger screen.
 */
function paintClouds(sky: Sky, seed: number, width: number, height: number): CloudsPicture | null {
  const light = LIGHTS[sky];
  if (!light) return null;
  const unit = height / 440;
  const paint = Math.min(unit, PAINT_MOST);
  const clouds = cumulusClouds(seed, width / unit);
  if (clouds.length === 0) return null;
  const top = Math.max(0, Math.floor(Math.min(...clouds.flatMap((c) => c.billows.map((b) => b.y - b.ry - 6))) * unit));
  const bottom = Math.min(height * CLOUD_DEPTH, Math.ceil((Math.max(...clouds.map((c) => c.base)) + 4) * unit));
  const picture = document.createElement("canvas");
  picture.width = Math.max(1, Math.round(width));
  picture.height = Math.max(1, Math.round(bottom - top));
  const context = picture.getContext("2d");
  if (!context) return null;
  context.imageSmoothingEnabled = true;
  // The far ones first, so that the near ones are in front of them
  for (const cloud of [...clouds].sort((a, b) => a.base - b.base)) {
    const painted = paintCumulus(cloud, paint, light);
    if (!painted) continue;
    const [w, h] = [(painted.picture.width / paint) * unit, (painted.picture.height / paint) * unit];
    const [x, y] = [painted.left * unit, painted.top * unit - top];
    for (const at of [x - picture.width, x, x + picture.width]) {
      if (at + w < 0 || at > picture.width) continue;
      context.drawImage(painted.picture, at, y, w, h);
    }
  }
  return { picture, top };
}

/** The picture of the clouds of a round for a field of a size in pixels of the screen, or null where there is none. */
export function thinCloudPicture(sky: Sky, seed: number, width: number, height: number) {
  if (typeof document === "undefined" || typeof ImageData === "undefined") return null;
  const key = `${sky} ${seed} ${Math.round(width)} ${Math.round(height)}`;
  if (pictures.has(key)) return pictures.get(key) ?? null;
  const painted = paintClouds(sky, seed, width, height);
  // Each is as wide as the screen: only those of the round and the one before are kept
  if (pictures.size > 2) pictures.delete(pictures.keys().next().value!);
  pictures.set(key, painted);
  return painted;
}

/**
 * Draws the clouds of a round where the wind has drifted them (offset, in pixels of the field, followSkyWind), in
 * pixels of the field: over the sky and under the land, which is drawn after them. Gives back how far down the
 * clouds reach, in pixels of the field, or 0 where none are drawn.
 */
export function drawThinClouds(
  context: CanvasRenderingContext2D,
  field: { width: number; height: number; scenery?: { sky: Sky; seed: number } },
  offset: number,
  scale: number
) {
  if (!field.scenery || !hasThinClouds(field.scenery.sky)) return 0;
  const painted = thinCloudPicture(field.scenery.sky, field.scenery.seed, field.width * scale, field.height * scale);
  if (!painted) return 0;
  context.save();
  context.translate(0, painted.top / scale);
  drawWrapped(context, painted.picture, offset, scale);
  context.restore();
  return (painted.top + painted.picture.height) / scale;
}
