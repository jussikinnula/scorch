/**
 * Thin clouds that drift slowly with the wind behind the land on the ordinary skies (issue 282), our own: the
 * original's skies have no clouds but the band of its storm. Looks of them are tried on the page #/wind. The clouds
 * of a round are made from its seed and painted once for a round and the size of the screen, on a picture that wraps
 * round across the field; it is drawn where the wind has drifted it (SkyWindFollow), at the speed of the cloud of a
 * storm (driftSpeed in storm.ts), so every screen sees the same.
 */
import type { Sky } from "../../shared/protocol";
import { createRandom } from "../../shared/sim/random";
import { drawWrapped } from "./storm";

export const CLOUD_LOOKS = ["none", "cirrus", "puffs", "stratus", "mixed"] as const;
export type CloudLook = (typeof CLOUD_LOOKS)[number];
export const CLOUD_AMOUNTS = ["few", "some", "many"] as const;
export type CloudAmount = (typeof CLOUD_AMOUNTS)[number];
const AMOUNT: Record<CloudAmount, number> = { few: 0.5, some: 1, many: 2 };

type Kind = "cirrus" | "puffs" | "stratus";

/** How far down the field the picture of the clouds reaches, as a share of its height: they stay high in the sky. */
export const CLOUD_DEPTH = 0.55;

/**
 * The light of the clouds on each sky: the colour of their shaded tops and of their lit sides, as red, green and
 * blue, how clear they are at most, and whether the light comes from below, as at sunset. Under the Stormy sky the
 * storm has its own cloud, the black sky stays black as in the original, the cave has no sky, and the night of the
 * Stars sky stays clear (Jussi, on the trial page).
 */
interface CloudLight {
  shade: [number, number, number];
  lit: [number, number, number];
  alpha: number;
  below: boolean;
}
const LIGHTS: Partial<Record<Sky, CloudLight>> = {
  plain: { shade: [150, 156, 214], lit: [214, 218, 248], alpha: 0.5, below: false },
  shaded: { shade: [205, 212, 255], lit: [255, 255, 255], alpha: 0.62, below: false },
  sunset: { shade: [150, 104, 182], lit: [255, 196, 150], alpha: 0.62, below: true }
};

/** Whether a sky gets thin clouds. */
export const hasThinClouds = (sky: Sky | undefined) => !!sky && !!LIGHTS[sky];

/** A soft blob of a cloud: its middle, its half width and half height, in rows of the original, and how clear it is. */
export interface Blob {
  x: number;
  y: number;
  rx: number;
  ry: number;
  alpha: number;
}

/** How many clouds of a kind there are across the large field with some cloud, about 1280 by 720 pixels. */
const COUNTS: Record<Kind, number> = { cirrus: 7, puffs: 6, stratus: 4 };

/** The kinds of the clouds of a look in a round: the mixed look has one or two kinds, from the seed. */
export function cloudKinds(look: CloudLook, seed: number): Kind[] {
  if (look === "none") return [];
  if (look !== "mixed") return [look];
  const random = createRandom(seed ^ 0xc10d);
  const kinds: Kind[] = ["cirrus", "puffs", "stratus"];
  const first = kinds[Math.floor(random() * 3)];
  const second = kinds[Math.floor(random() * 3)];
  return first === second ? [first] : [first, second];
}

/**
 * The blobs of the clouds of a round across a field width rows wide and high rows high (in rows of the original, 440
 * high): a cirrus is a long thin wisp of many small streaks on a gentle curve, with hooks hanging from it; a puff a
 * few round billows on a flat base; a stratus a long, flat, very faint band. The x of a blob is anywhere across the
 * width, and the picture wraps round.
 */
export function cloudBlobs(look: CloudLook, amount: CloudAmount, seed: number, width: number, high = 440): Blob[] {
  const kinds = cloudKinds(look, seed);
  const random = createRandom(seed ^ 0x7c1d);
  const blobs: Blob[] = [];
  const across = width / ((1280 * 440) / 720);
  for (const kind of kinds) {
    const count = Math.max(1, Math.round((COUNTS[kind] * AMOUNT[amount] * across) / kinds.length));
    for (let cloud = 0; cloud < count; cloud++) {
      // Spread across the width, each moved a little by chance, so that the sky is never empty nor crowded in one place
      const x = ((cloud + 0.15 + 0.7 * random()) / count) * width;
      if (kind === "cirrus") {
        const y = high * (0.04 + 0.26 * random());
        const length = 60 + 120 * random();
        const bend = (random() - 0.5) * 18;
        const tilt = (random() - 0.5) * 0.25;
        const strands = 1 + Math.floor(random() * 3);
        for (let strand = 0; strand < strands; strand++) {
          const lift = (strand - (strands - 1) / 2) * (2.5 + 3 * random());
          const steps = Math.round(length / 4);
          for (let step = 0; step <= steps; step++) {
            const t = step / steps;
            // Thin at the ends, the clearest a little ahead of the middle
            const taper = Math.sin(Math.PI * t) ** 0.7 * (0.7 + 0.3 * random());
            blobs.push({
              x: x + (t - 0.5) * length,
              y: y + lift + tilt * (t - 0.5) * length + bend * (4 * t * (1 - t) - 0.5),
              rx: 5 + 7 * random(),
              ry: 0.8 + 1.2 * random() * taper,
              alpha: 0.2 * taper
            });
            // Now and then a hook of fallen ice hangs down and back
            if (random() < 0.06) {
              const hang = 6 + 10 * random();
              for (let k = 1; k <= 4; k++)
                blobs.push({
                  x: x + (t - 0.5) * length - k * hang * 0.35,
                  y: y + lift + tilt * (t - 0.5) * length + k * hang * 0.22,
                  rx: 3 + 2 * random(),
                  ry: 0.8,
                  alpha: 0.1 * taper * (1 - k / 5)
                });
            }
          }
        }
      } else if (kind === "puffs") {
        const base = high * (0.14 + 0.3 * random());
        const wide = 14 + 22 * random();
        const billows = 4 + Math.floor(random() * 5);
        for (let billow = 0; billow < billows; billow++) {
          const t = billows === 1 ? 0.5 : billow / (billows - 1);
          // Highest in the middle, as a small fair weather cumulus is
          const r = wide * (0.28 + 0.32 * Math.sin(Math.PI * t)) * (0.8 + 0.4 * random());
          blobs.push({ x: x + (t - 0.5) * wide * 1.6, y: base - r * 0.6, rx: r, ry: r * 0.85, alpha: 0.5 });
        }
        // A flat, darker base
        blobs.push({ x, y: base, rx: wide * 0.95, ry: wide * 0.12, alpha: 0.35 });
      } else {
        const y = high * (0.08 + 0.32 * random());
        const length = 140 + 220 * random();
        const pieces = 4 + Math.floor(random() * 4);
        for (let piece = 0; piece < pieces; piece++) {
          const t = pieces === 1 ? 0.5 : piece / (pieces - 1);
          blobs.push({
            x: x + (t - 0.5) * length * 0.8 + (random() - 0.5) * 20,
            y: y + (random() - 0.5) * 5,
            rx: length * (0.18 + 0.14 * random()),
            ry: 2.5 + 3.5 * random(),
            alpha: 0.13 * (0.6 + 0.4 * Math.sin(Math.PI * t))
          });
        }
      }
    }
  }
  return blobs;
}

/** A picture of the clouds of a round, painted once for its look, amount and the size of the screen. */
const pictures = new Map<string, CloudsPicture | null>();

/** The picture of the clouds of a round, as tall as the rows that have cloud in them, and where its top is, in pixels of the screen. */
export interface CloudsPicture {
  picture: HTMLCanvasElement;
  top: number;
}

/**
 * Paints the clouds of a round on a picture as wide as the field on the screen (width pixels) and CLOUD_DEPTH of its
 * height, wrapping round: a blob near an edge is painted again past the other. Each blob is a soft oval, lit from
 * above, or from below at sunset.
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
  const blobs = cloudBlobs(look, amount, seed, width / unit);
  // Only the rows that have cloud in them, so that less is drawn on every frame
  const top = Math.max(0, Math.floor(Math.min(...blobs.map((blob) => blob.y - blob.ry * 1.4)) * unit));
  const bottom = Math.min(height * CLOUD_DEPTH, Math.ceil(Math.max(...blobs.map((blob) => blob.y + blob.ry)) * unit));
  const picture = document.createElement("canvas");
  picture.width = Math.max(1, Math.round(width));
  picture.height = Math.max(1, Math.round(bottom - top));
  const context = picture.getContext("2d");
  if (!context) return null;
  context.translate(0, -top);
  const color = ([red, green, blue]: number[], alpha: number) =>
    `rgba(${red}, ${green}, ${blue}, ${Math.min(1, alpha * light.alpha)})`;
  for (const blob of blobs) {
    const [x, y, rx, ry] = [blob.x * unit, blob.y * unit, blob.rx * unit, blob.ry * unit];
    for (const at of [x - picture.width, x, x + picture.width]) {
      if (at + rx < 0 || at - rx > picture.width) continue;
      context.save();
      context.translate(at, y);
      context.scale(1, ry / rx);
      // The body in its shade, and over it a softer light on the side where the light comes from
      const body = context.createRadialGradient(0, 0, 0, 0, 0, rx);
      body.addColorStop(0, color(light.shade, blob.alpha));
      body.addColorStop(0.55, color(light.shade, blob.alpha * 0.7));
      body.addColorStop(1, color(light.shade, 0));
      context.fillStyle = body;
      context.fillRect(-rx, -rx, rx * 2, rx * 2);
      const toward = (light.below ? 1 : -1) * rx * 0.3;
      const lit = context.createRadialGradient(0, toward, 0, 0, toward, rx * 0.75);
      lit.addColorStop(0, color(light.lit, blob.alpha * 0.8));
      lit.addColorStop(0.6, color(light.lit, blob.alpha * 0.35));
      lit.addColorStop(1, color(light.lit, 0));
      context.fillStyle = lit;
      context.fillRect(-rx, toward - rx, rx * 2, rx * 2);
      context.restore();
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
  if (typeof document === "undefined") return null;
  const key = `${look} ${amount} ${sky} ${seed} ${Math.round(width)} ${Math.round(height)}`;
  if (pictures.has(key)) return pictures.get(key) ?? null;
  const painted = paintClouds(look, amount, sky, seed, width, height);
  if (pictures.size > 12) pictures.delete(pictures.keys().next().value!);
  pictures.set(key, painted);
  return painted;
}

/**
 * Draws the thin clouds of a round where the wind has drifted them (offset, in pixels of the field, followSkyWind),
 * in pixels of the field: over the sky and under the land, which is drawn after them. Gives back how far down the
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
