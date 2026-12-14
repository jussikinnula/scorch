/**
 * Fair weather clouds that drift slowly with the wind behind the land on the ordinary skies (issue 282), our own: the
 * original's skies have no clouds but the band of its storm. Looks of them are tried on the page #/wind, after
 * photographs of cumulus on a deep blue sky that Jussi chose: puffy tops of round billows, bright where the sun is on
 * them and grey under, on flat bases, smaller and flatter towards the horizon. The clouds of a round are made from
 * its seed and painted once for a round and the size of the screen, on a picture that wraps round across the field;
 * it is drawn where the wind has drifted it (SkyWindFollow), at the speed of the cloud of a storm (driftSpeed in
 * storm.ts), so every screen sees the same.
 */
import type { Sky } from "../../shared/protocol";
import { createRandom } from "../../shared/sim/random";
import { drawWrapped } from "./storm";
import { fbm } from "./stormCloud";

export const CLOUD_LOOKS = ["none", "scattered", "towers", "stretched", "mixed"] as const;
export type CloudLook = (typeof CLOUD_LOOKS)[number];
export const CLOUD_AMOUNTS = ["few", "some", "many"] as const;
export type CloudAmount = (typeof CLOUD_AMOUNTS)[number];
const AMOUNT: Record<CloudAmount, number> = { few: 0.5, some: 1, many: 1.8 };

type Kind = Exclude<CloudLook, "none" | "mixed">;

/** How far down the field the clouds reach at most, as a share of its height: they stay high in the sky. */
export const CLOUD_DEPTH = 0.6;

/**
 * The light of the clouds on each sky: the colour of their sunlit tops and of their shaded undersides, as red, green
 * and blue, and whether the light comes from below, as at sunset. Under the Stormy sky the storm has its own cloud,
 * the black sky stays black as in the original, the cave has no sky, and the night of the Stars sky stays clear
 * (Jussi, on the trial page).
 */
interface CloudLight {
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

/** The kind of the clouds of a look in a round: the look of the round is one of the three, from the seed. */
export function cloudKind(look: CloudLook, seed: number): Kind | null {
  if (look === "none") return null;
  if (look !== "mixed") return look;
  const kinds: Kind[] = ["scattered", "towers", "stretched"];
  return kinds[Math.floor(createRandom(seed ^ 0xc10d)() * kinds.length)];
}

/**
 * The billows of a cumulus wide rows across with its base at base: a row of billows along the base, and on them
 * smaller ones heaped up, highest in the middle, as the cauliflower top of a fair weather cumulus. Stretched, it is
 * wider and lower, as one pulled along by the wind.
 */
function heap(random: () => number, x: number, base: number, wide: number, tall: number, stretch: number): Billow[] {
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

/** How many clouds of a kind there are across the large field with some cloud, about 782 rows wide. */
const COUNTS: Record<Kind, number> = { scattered: 16, towers: 4, stretched: 6 };

/**
 * The clouds of a round across a field width rows wide (in rows of the original, 440 high). Scattered: many puffs,
 * large and high, and smaller, flatter and fainter towards the horizon. Towers: a few large heaped cumulus. Stretched:
 * a few long, low and soft ones with torn edges. The x of a cloud is anywhere across the width, and the picture wraps.
 */
export function cumulusClouds(look: CloudLook, amount: CloudAmount, seed: number, width: number): Cumulus[] {
  const kind = cloudKind(look, seed);
  if (!kind) return [];
  const random = createRandom(seed ^ 0x7c1d);
  const count = Math.max(1, Math.round((COUNTS[kind] * AMOUNT[amount] * width) / 782));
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

/** How far through the cloud the light is traced towards the sun, in rows, and in how many steps. */
const LIGHT_REACH = 24;
const LIGHT_STEPS = 6;

/**
 * Paints a cloud on a picture of its own, unit pixels to a row. How much of it there is at each point is how far the
 * point is inside its billows, grown into each other, with fine lumps on its edges, as the cauliflower top of a
 * cumulus, and its base cut flat. Its light is traced from each point towards the sun through the cloud: where
 * little of the cloud is between, it is bright, and deep inside and under it, grey. At sunset the light is from below.
 */
function paintCumulus(cloud: Cumulus, unit: number, light: CloudLight) {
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
      const alpha = smooth(0, edge, d) * cloud.alpha * light.alpha;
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
  context.putImageData(image, 0, 0);
  return { picture, left, top };
}

/** The picture of the clouds of a round, as tall as the rows that have cloud in them, and where its top is, in pixels of the screen. */
export interface CloudsPicture {
  picture: HTMLCanvasElement;
  top: number;
}

/** The pictures of the clouds that were painted, by their look, amount, sky, seed and size. */
const pictures = new Map<string, CloudsPicture | null>();

/**
 * Paints the clouds of a round on a picture as wide as the field on the screen (width pixels), wrapping round: a
 * cloud near an edge is painted again past the other. Each cloud is painted at no more than 2 pixels to a row, and
 * drawn larger on a larger screen.
 */
function paintClouds(
  look: CloudLook,
  amount: CloudAmount,
  sky: Sky,
  seed: number,
  width: number,
  height: number
): CloudsPicture | null {
  const light = LIGHTS[sky];
  if (!light || look === "none") return null;
  const unit = height / 440;
  const paint = Math.min(unit, 2);
  const clouds = cumulusClouds(look, amount, seed, width / unit);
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
export function thinCloudPicture(
  look: CloudLook,
  amount: CloudAmount,
  sky: Sky,
  seed: number,
  width: number,
  height: number
) {
  if (typeof document === "undefined" || typeof ImageData === "undefined") return null;
  const key = `${look} ${amount} ${sky} ${seed} ${Math.round(width)} ${Math.round(height)}`;
  if (pictures.has(key)) return pictures.get(key) ?? null;
  const painted = paintClouds(look, amount, sky, seed, width, height);
  if (pictures.size > 12) pictures.delete(pictures.keys().next().value!);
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
  look: CloudLook,
  amount: CloudAmount,
  offset: number,
  scale: number
) {
  if (!field.scenery || !hasThinClouds(field.scenery.sky)) return 0;
  const painted = thinCloudPicture(
    look,
    amount,
    field.scenery.sky,
    field.scenery.seed,
    field.width * scale,
    field.height * scale
  );
  if (!painted) return 0;
  context.save();
  context.translate(0, painted.top / scale);
  drawWrapped(context, painted.picture, offset, scale);
  context.restore();
  return (painted.top + painted.picture.height) / scale;
}
