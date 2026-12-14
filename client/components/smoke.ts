/**
 * Smoke that explosions leave and the wind blows away (issue 278), our own: the original shows the wind only as text
 * in the corner, and its explosions leave no smoke. The nukes already leave a little smoke that rises for two seconds
 * (blasts.ts); these looks, tried on the page #/wind, let it linger and drift with the wind, and some let smaller
 * explosions smoke too. Only the look: the explosions, their craters and their damage do not change. Each puff is
 * where the explosion, the clock and how far the wind has blown since (SkyWindFollow) put it, so a screen that sees
 * the same explosions in the same wind sees the same smoke.
 */
import type { ExplosionScale, FieldState, Sky } from "../../shared/protocol";
import { ballTime, blastKind, Explosion, hash } from "./blasts";
import { blownRate, SkyWindFollow } from "./skyWind";
import { noise } from "./stormCloud";

export const SMOKE_LOOKS = ["none", "drift", "trail", "every", "column", "haze"] as const;
export type SmokeLook = (typeof SMOKE_LOOKS)[number];

/** How a look of smoke is made. Times are in seconds, speeds in rows of the original's 440 a second. */
export interface SmokeKind {
  /** Which explosions leave smoke: the nukes alone, or every explosion of fire, the nukes the most. */
  from: "nukes" | "fire";
  /** How long a puff lingers, and how many puffs a nuke leaves. */
  linger: number;
  puffs: number;
  /** How far the smoke rises, in radii of its explosion, and how fast the wind blows it in a wind of 100. */
  rise: number;
  drift: number;
  /** How much larger a puff grows as it lingers, and how far the wind pulls it long in a wind of 100. */
  grow: number;
  shear: number;
  /** For how long after the explosion new smoke keeps rising from the crater, as a column, or 0. */
  column: number;
  alpha: number;
  color: [number, number, number];
}

/** The looks of the smoke to choose from on the page #/wind. */
export const SMOKE: Record<Exclude<SmokeLook, "none">, SmokeKind> = {
  drift: {
    from: "nukes",
    linger: 10,
    puffs: 8,
    rise: 1.3,
    drift: 22,
    grow: 1.2,
    shear: 0.8,
    column: 0,
    alpha: 0.55,
    color: [62, 54, 52]
  },
  trail: {
    from: "nukes",
    linger: 24,
    puffs: 10,
    rise: 1.5,
    drift: 30,
    grow: 2,
    shear: 3,
    column: 0,
    alpha: 0.5,
    color: [70, 64, 62]
  },
  every: {
    from: "fire",
    linger: 9,
    puffs: 8,
    rise: 1.3,
    drift: 22,
    grow: 1.2,
    shear: 0.8,
    column: 0,
    alpha: 0.5,
    color: [66, 60, 58]
  },
  column: {
    from: "nukes",
    linger: 9,
    puffs: 16,
    rise: 3.2,
    drift: 26,
    grow: 1.5,
    shear: 1,
    column: 7,
    alpha: 0.45,
    color: [52, 46, 46]
  },
  haze: {
    from: "fire",
    linger: 30,
    puffs: 6,
    rise: 1.8,
    drift: 14,
    grow: 3.5,
    shear: 2.5,
    column: 0,
    alpha: 0.22,
    color: [150, 146, 150]
  }
};

/** How the light of each sky colours the smoke: darker at night, warmer at sunset. */
const LIGHT: Record<Sky, [number, number, number]> = {
  plain: [1.6, 1.6, 1.8],
  shaded: [1, 1, 1],
  sunset: [1.15, 0.92, 0.85],
  stars: [0.9, 0.9, 1.1],
  cavern: [0.7, 0.62, 0.55],
  black: [0.6, 0.6, 0.6],
  storm: [0.6, 0.62, 0.75]
};

/** An explosion that leaves smoke: when its smoke begins (on the clock of the beams) and how far the wind had blown then. */
export interface SmokeSource {
  explosion: Explosion;
  start: number;
  blown: number | null;
}

/** How large a share of a nuke's smoke an explosion leaves: the nukes all of it, smaller explosions less, by radius. */
export function smokeShare(explosion: Explosion, kind: Pick<SmokeKind, "from">, scale: ExplosionScale = "normal") {
  const blast = blastKind(explosion, scale);
  if (blast === "nuke") return 1;
  if (kind.from === "fire" && blast === "plain") return Math.min(1, Math.max(0.45, explosion.radius / 80));
  return 0;
}

/**
 * Takes the new explosions of an action into the smoke that is followed, and lets go of smoke that is gone: its
 * smoke begins where the nuke's own smoke does, as its ball fades. now is performance.now(), the clock of the beams.
 */
export function followSmoke(
  sources: SmokeSource[],
  seen: WeakSet<object>,
  explosions: readonly Explosion[],
  kind: SmokeKind,
  scale: ExplosionScale,
  follow: Pick<SkyWindFollow, "blown">,
  now: number
): SmokeSource[] {
  const kept = sources.filter((source) => now < source.start + (kind.column + kind.linger * 1.3) * 1000);
  for (const explosion of explosions) {
    if (seen.has(explosion)) continue;
    seen.add(explosion);
    if (smokeShare(explosion, kind, scale) <= 0) continue;
    kept.push({ explosion, start: explosion.at + ballTime(explosion, scale) * 0.7, blown: null });
  }
  for (const source of kept) if (source.blown === null && now >= source.start) source.blown = follow.blown;
  return kept;
}

/** A puff of smoke as it is drawn: its middle, how wide and high, how clear, and which picture of a puff. */
export interface Puff {
  x: number;
  y: number;
  wide: number;
  high: number;
  alpha: number;
  picture: number;
}

/** How much of a puff is seen through its life (from 0 to 1): it comes quickly and thins slowly to nothing. */
export const puffLevel = (t: number) => (t <= 0 || t >= 1 ? 0 : Math.min(1, t * 8) * (1 - t) ** 1.6);

/**
 * Where the puffs of the smoke of an explosion are at a time (now, the clock of the beams): risen from the crater,
 * grown, and blown with the wind as far as it has blown since the smoke began (follow), the higher ones further.
 * With soft (prefers-reduced-motion), fewer puffs that rise less.
 */
export function smokePuffs(
  source: SmokeSource,
  kind: SmokeKind,
  follow: Pick<SkyWindFollow, "blown" | "wind">,
  now: number,
  field: { height: number },
  soft = false,
  scale: ExplosionScale = "normal"
): Puff[] {
  if (source.blown === null || now < source.start) return [];
  const { explosion } = source;
  const share = smokeShare(explosion, kind, scale);
  const row = field.height / 440;
  const seconds = (now - source.start) / 1000;
  const blown = follow.blown - source.blown;
  const rate = blownRate(follow.wind, soft);
  const count = Math.max(2, Math.round(kind.puffs * share * (soft ? 0.5 : 1)));
  const seed = hash(Math.round(explosion.x), Math.round(explosion.y), explosion.radius);
  const puffs: Puff[] = [];
  for (let each = 0; each < count; each++) {
    const h = (salt: number) => hash(seed, each, salt);
    // A column lets its puffs out one after another; the others all at once
    const born = kind.column > 0 ? (each / count) * kind.column : 0;
    const age = seconds - born;
    const life = kind.linger * (0.75 + 0.5 * h(1));
    if (age <= 0 || age >= life) continue;
    const t = age / life;
    const r = explosion.radius;
    const up = r * kind.rise * (0.55 + 0.6 * h(2)) * (1 - Math.exp(-age / 2.2)) * (soft ? 0.3 : 1);
    // The wind has blown a puff born later for less time
    const since = blown - rate * born;
    const aloft = 0.6 + 0.8 * (up / (r * kind.rise + 1));
    const x = explosion.x + (h(3) - 0.5) * r * 1.1 + since * kind.drift * row * (0.75 + 0.5 * h(4)) * aloft;
    const y = explosion.y - r * 0.35 + (h(5) - 0.5) * r * 0.7 - up;
    const size = r * (0.2 + 0.16 * h(6)) * (0.6 + 0.4 * Math.sqrt(share)) * (1 + kind.grow * t);
    const pulled = 1 + kind.shear * Math.min(2.5, Math.abs(follow.wind) / 100) * t;
    const alpha = kind.alpha * puffLevel(t) * (0.7 + 0.3 * share);
    if (alpha <= 0.005) continue;
    puffs.push({ x, y, wide: size * pulled, high: size, alpha, picture: Math.floor(h(7) * PUFF_PICTURES) });
  }
  return puffs;
}

/** How many pictures of a puff there are, and how large each is, in pixels. */
const PUFF_PICTURES = 3;
const PUFF_SIZE = 96;
const pictures = new Map<string, HTMLCanvasElement[]>();

/** Soft, uneven puffs of smoke in a colour: lumpy at their edges, a little lighter at the top. */
function puffPictures(color: [number, number, number]) {
  const key = color.join();
  const made = pictures.get(key);
  if (made) return made;
  const list: HTMLCanvasElement[] = [];
  for (let k = 0; k < PUFF_PICTURES; k++) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = PUFF_SIZE;
    const context = canvas.getContext("2d");
    if (!context) continue;
    const image = context.createImageData(PUFF_SIZE, PUFF_SIZE);
    for (let j = 0; j < PUFF_SIZE; j++) {
      for (let i = 0; i < PUFF_SIZE; i++) {
        const [u, v] = [((i + 0.5) / PUFF_SIZE) * 2 - 1, ((j + 0.5) / PUFF_SIZE) * 2 - 1];
        const lumps = noise(k * 31 + 5, u * 3 + 4, v * 3 + 4) * 0.6 + noise(k * 31 + 6, u * 7 + 9, v * 7 + 9) * 0.4;
        const edge = Math.hypot(u, v) * (1 + (lumps - 0.5) * 0.9);
        const t = Math.min(1, Math.max(0, (edge - 0.5) / 0.45));
        // Lit from above, and the bulges of its lumps catch the light
        const shade = 0.95 + 0.5 * (lumps - 0.5) - v * 0.22;
        const at = (j * PUFF_SIZE + i) * 4;
        for (let c = 0; c < 3; c++) image.data[at + c] = Math.min(255, color[c] * shade);
        image.data[at + 3] = Math.round(255 * (1 - t * t * (3 - 2 * t)) * (0.75 + 0.25 * lumps));
      }
    }
    context.putImageData(image, 0, 0);
    list.push(canvas);
  }
  pictures.set(key, list);
  return list;
}

/** How many puffs of smoke are drawn at most. */
export const SMOKE_MOST = 80;

/**
 * Draws the smoke of the explosions in pixels of the field, under the tanks, the shots and the traces. now is
 * performance.now(), the clock of the beams, and follow how far the wind has blown (followSkyWind). At most
 * SMOKE_MOST puffs are drawn, the clearest: each costs much to draw where the canvas is drawn without a GPU.
 */
export function drawSmokes(
  context: CanvasRenderingContext2D,
  field: Pick<FieldState, "width" | "height" | "scenery" | "scale">,
  look: SmokeLook,
  sources: readonly SmokeSource[],
  follow: SkyWindFollow,
  now: number,
  soft: boolean
) {
  if (look === "none" || sources.length === 0 || typeof document === "undefined") return;
  const kind = SMOKE[look];
  const puffs = sources
    .flatMap((source) => smokePuffs(source, kind, follow, now, field, soft, field.scale ?? "normal"))
    .sort((a, b) => b.alpha - a.alpha)
    .slice(0, SMOKE_MOST);
  if (puffs.length === 0) return;
  const light = LIGHT[field.scenery?.sky ?? "plain"];
  const colored = kind.color.map((value, c) => Math.min(255, Math.round(value * light[c]))) as [number, number, number];
  const list = puffPictures(colored);
  if (list.length === 0) return;
  context.save();
  context.imageSmoothingEnabled = true;
  for (const puff of puffs) {
    context.globalAlpha = Math.min(1, puff.alpha);
    context.drawImage(
      list[puff.picture % list.length],
      puff.x - puff.wide,
      puff.y - puff.high,
      2 * puff.wide,
      2 * puff.high
    );
  }
  context.restore();
}
