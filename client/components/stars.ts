/**
 * The stars of the Stars sky (issue 292). The original draws single grey pixels: 35 in a thousand pixels at the top,
 * fewer down to a quarter of that at the bottom. Their places and their density are kept, from the seed of the round,
 * so that every screen sees the same sky; how a star looks is our own: a small soft point of light, its size from its
 * brightness and the pixels of the screen, not from the scale of the field, so that it does not grow into a block on
 * a large screen. They are drawn into the sky layer once for a round and a size of the screen.
 */
import type { FieldState, Scenery } from "../../shared/protocol";
import { createRandom } from "../../shared/sim/random";
import { hash2, hasMoon, MOON_RADIUS, moonPlace } from "./skyBodies";

/** The height of the playing area of the original in 640x480, to which the sizes here are measured. */
const ORIGINAL_HEIGHT = 440;

/** The looks of the trial (#/stars): "now" is the grey squares of before. */
export type StarLook = "now" | "soft" | "colour" | "glow" | "twinkle" | "tv";

/** The scenery of the trial page, with the look of its stars. Only the trial gives one. */
export type TrialScenery = Scenery & { stars?: StarLook };

export const starLookOf = (scenery: Scenery | undefined): StarLook => (scenery as TrialScenery)?.stars ?? "now";

/** A star: where it is in parts of the width and the height of the field, its brightness from 0 to 1 and its tint. */
export interface Star {
  x: number;
  y: number;
  light: number;
  tint: number;
}

/** The share of the pixels of the original with a star at the top, where they are densest. */
export const STAR_DENSITY = 0.035;

/**
 * The stars of a round for a field of a size in pixels of the original, in the order of the original's draw: from the
 * seed alone, so the same on every screen. Each place is a star at the top, and a quarter of them at the bottom.
 */
export function starsOf(seed: number, columns: number, rows = ORIGINAL_HEIGHT): Star[] {
  const random = createRandom(seed);
  const candidates = Math.round(columns * rows * STAR_DENSITY);
  const tints = hash2(seed, 292) * 4294967296;
  const stars: Star[] = [];
  for (let i = 0; i < candidates; i++) {
    const x = random();
    const depth = random();
    const light = random();
    if (random() > 1 - 0.75 * depth) continue;
    stars.push({ x, y: depth, light, tint: hash2(tints, i) });
  }
  return stars;
}

/** The colours of the stars, faint: bluish, white and warm. */
const TINTS: [number, string][] = [
  [0.3, "rgb(205, 220, 255)"],
  [0.8, "rgb(255, 255, 255)"],
  [1, "rgb(255, 232, 200)"]
];
const tintOf = (tint: number) => TINTS.find(([up]) => tint < up)![1];

/** The soft round point of light of a colour, drawn once and then scaled to each star. */
const sprites = new Map<string, HTMLCanvasElement>();
function sprite(color: string) {
  const made = sprites.get(color);
  if (made) return made;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const context = canvas.getContext("2d")!;
  // A gaussian: its edge at three times its spread
  const light = context.createRadialGradient(16, 16, 0, 16, 16, 16);
  for (let i = 0; i <= 8; i++) {
    const at = i / 8;
    light.addColorStop(at, color.replace("rgb(", "rgba(").replace(")", `, ${Math.exp(-4.5 * at * at)})`));
  }
  context.fillStyle = light;
  context.fillRect(0, 0, 32, 32);
  sprites.set(color, canvas);
  return canvas;
}

/** The spread of a star of a brightness, in pixels of the page: faint ones are fine points, the brightest larger. */
const spread = (light: number) => 0.38 + 0.85 * light ** 5.5;
/** How opaque a star of a brightness is: most stars are faint, a few bright. */
const opacity = (light: number) => 0.16 + 0.84 * light ** 1.55;
/** The stars bright enough to have a glow around them. */
const GLOWING = 0.975;

/** How much larger the stars are on a large screen in the look for a TV, which is seen from afar: at most half again. */
const growthOf = (look: StarLook, height: number, ratio: number) =>
  look === "tv" ? Math.min(1.5, Math.max(1, Math.sqrt(height / ratio / 900))) : 1;

/**
 * Draws the stars of a round in a look into its sky, the field at left and top and of a width and height in pixels of
 * the screen, with ratio pixels of the screen to one of the page.
 */
export function drawStars(
  context: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  seed: number,
  look: Exclude<StarLook, "now">,
  ratio: number
) {
  if (typeof document === "undefined") return;
  const unit = height / ORIGINAL_HEIGHT;
  const stars = starsOf(seed, width / unit);
  const pixel = ratio * growthOf(look, height, ratio);
  context.save();
  // On a large screen the look for a TV adds fine faint dust between the stars, so that the sky is not sparse
  if (look === "tv") {
    const random = createRandom(hash2(seed, 2921) * 4294967296);
    const dust = Math.round(((width * height) / ratio ** 2) * 0.003) - stars.length;
    for (let i = 0; i < dust; i++) {
      const [x, depth, light] = [random(), random(), random()];
      if (random() > 1 - 0.75 * depth) continue;
      context.fillStyle = `rgba(220, 225, 240, ${0.06 + 0.16 * light})`;
      context.fillRect(left + x * width, top + depth * height, ratio, ratio);
    }
  }
  for (const star of stars) {
    const color = look === "soft" ? "rgb(255, 255, 255)" : tintOf(star.tint);
    const [x, y] = [left + star.x * width, top + star.y * height];
    const size = 6 * spread(star.light) * pixel;
    context.globalAlpha = opacity(star.light);
    context.drawImage(sprite(color), x - size / 2, y - size / 2, size, size);
    if (look !== "soft" && look !== "colour" && star.light > GLOWING) {
      const glow = 6 * 2.2 * pixel * (star.light - GLOWING) * 40;
      context.globalAlpha = 0.16;
      context.drawImage(sprite(color), x - glow / 2, y - glow / 2, glow, glow);
    }
  }
  context.restore();
}

interface Twinkler {
  star: Star;
  period: number;
  phase: number;
}

const twinklers = new Map<string, Twinkler[]>();

/** The few bright stars of a round that twinkle, none of them in the light of its moon. */
function twinklersOf(seed: number, columns: number) {
  const key = `${seed} ${columns}`;
  const made = twinklers.get(key);
  if (made) return made;
  const moon = hasMoon(seed) ? moonPlace(seed) : null;
  const chosen: Twinkler[] = [];
  for (const star of starsOf(seed, columns)) {
    if (star.light < 0.86 || hash2(star.tint * 4294967296, 7) > 0.18) continue;
    if (moon && Math.hypot((star.x - moon.x) * columns, (star.y - moon.y) * ORIGINAL_HEIGHT) < 5 * MOON_RADIUS)
      continue;
    const pick = hash2(star.tint * 4294967296, 8);
    chosen.push({ star, period: 2600 + 4400 * pick, phase: hash2(star.tint * 4294967296, 9) });
  }
  if (twinklers.size > 3) twinklers.delete(twinklers.keys().next().value!);
  twinklers.set(key, chosen);
  return chosen;
}

/**
 * Draws the twinkle of a few bright stars of a Stars round in the looks that have it, in pixels of the field, with
 * pixel the size of a pixel of the screen in them: now and then one flares softly. Not when less motion is asked for.
 */
export function drawTwinkles(
  context: CanvasRenderingContext2D,
  field: FieldState,
  time: number,
  pixel: number,
  soft: boolean
) {
  const look = starLookOf(field.scenery);
  if (field.scenery?.sky !== "stars" || soft || (look !== "twinkle" && look !== "tv")) return;
  const ratio = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const columns = (field.width / field.height) * ORIGINAL_HEIGHT;
  const grow = growthOf(look, field.height / pixel, ratio);
  context.save();
  context.globalCompositeOperation = "lighter";
  for (const { star, period, phase } of twinklersOf(field.scenery.seed, columns)) {
    const t = (time / period + phase) % 1;
    if (t > 0.22) continue;
    const flare = Math.sin((Math.PI * t) / 0.22) ** 2;
    const color = tintOf(star.tint);
    const size = 6 * spread(star.light) * (1 + 1.2 * flare) * ratio * grow * pixel;
    context.globalAlpha = 0.75 * flare;
    context.drawImage(sprite(color), star.x * field.width - size / 2, star.y * field.height - size / 2, size, size);
  }
  context.restore();
}
