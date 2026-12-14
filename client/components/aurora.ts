/**
 * The aurora of the Stars sky, our own (issue 281): bands of light that hang high in the sky, wave slowly and pulse,
 * with the stars showing through them. It moves from the seed of the round and the clock, so every screen sees the
 * same. It is only drawn: nothing in the game changes.
 *
 * While its looks are tried on the page #/aurora, none is in the game.
 */
import type { FieldState } from "../../shared/protocol";
import type { Terrain } from "../../shared/sim/terrain";

/** A number from 0 to 1 for two whole numbers, the same for the same two. */
function hash2(a: number, b: number) {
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

/** How the aurora looks, while its looks are tried. */
export type AuroraLook = "arc" | "pink" | "ribbons" | "mixed" | "curtains" | "double" | "veil" | "dance";

/** A colour of a band of the aurora at a height in it: from its base (0) to its top (1), and red, green and blue. */
type AuroraColor = [number, number, number, number];

/**
 * A band of the aurora: its colours; how bright it is; where its base is and how much it waves, in parts of the height
 * of the aurora; how tall it is; how much of the width it spans (1 for all of it); how far its top leans to the side,
 * in parts of the width (a slanted ribbon); and how strong the rays in it are.
 */
export interface AuroraBand {
  colors: AuroraColor[];
  level: number;
  base: number;
  swing: number;
  tall: number;
  span: number;
  slant: number;
  rays: number;
}

/**
 * A look of the aurora: its bands, how strongly and how fast light pulses along them, how fast they move, and the
 * colour of the glow it gives the sky.
 */
export interface Aurora {
  bands: AuroraBand[];
  pulse: number;
  beat: number;
  pace: number;
  haze: string;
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
const GREEN_RED: AuroraColor[] = [
  [0, 190, 255, 190],
  [0.1, 90, 255, 140],
  [0.3, 70, 225, 110],
  [0.5, 255, 70, 110],
  [1, 220, 40, 90]
];
const TEAL: AuroraColor[] = [
  [0, 195, 255, 240],
  [0.15, 75, 245, 205],
  [0.5, 30, 175, 165],
  [1, 20, 100, 125]
];
const VIOLET: AuroraColor[] = [
  [0, 150, 170, 230],
  [0.04, 120, 255, 170],
  [0.3, 60, 220, 130],
  [0.7, 110, 70, 170],
  [1, 70, 40, 140]
];

const band = (colors: AuroraColor[], rest: Omit<AuroraBand, "colors">): AuroraBand => ({ colors, ...rest });

/** The looks of the aurora, after photographs of it. */
export const AURORAS: Record<AuroraLook, Aurora> = {
  // A broad soft arc, whitish green at its base, with faint blue rays rising from it
  arc: {
    bands: [
      band(GREEN, { level: 1, base: 0.62, swing: 0.1, tall: 0.42, span: 1, slant: 0, rays: 0.35 }),
      band(GREEN_BLUE, { level: 0.45, base: 0.5, swing: 0.08, tall: 0.5, span: 0.45, slant: 0, rays: 0.8 })
    ],
    pulse: 0.6,
    beat: 0.16,
    pace: 1,
    haze: "30, 130, 90"
  },
  // Green curtains with pink and red between them and over them
  pink: {
    bands: [
      band(GREEN, { level: 1, base: 0.66, swing: 0.14, tall: 0.36, span: 0.55, slant: 0, rays: 0.6 }),
      band(PINK, { level: 0.75, base: 0.52, swing: 0.08, tall: 0.45, span: 0.45, slant: 0, rays: 0.7 }),
      band(GREEN_PINK, { level: 0.8, base: 0.58, swing: 0.12, tall: 0.5, span: 0.5, slant: 0, rays: 0.6 })
    ],
    pulse: 0.6,
    beat: 0.16,
    pace: 1,
    haze: "60, 110, 100"
  },
  // Broad turquoise ribbons that lean across the sky and swirl
  ribbons: {
    bands: [
      band(TEAL, { level: 1, base: 0.85, swing: 0.06, tall: 0.75, span: 0.16, slant: 0.3, rays: 0.3 }),
      band(TEAL, { level: 0.55, base: 0.8, swing: 0.05, tall: 0.7, span: 0.2, slant: -0.25, rays: 0.3 }),
      band(GREEN, { level: 0.35, base: 0.75, swing: 0.05, tall: 0.6, span: 0.3, slant: 0.35, rays: 0.4 })
    ],
    pulse: 0.5,
    beat: 0.12,
    pace: 1,
    haze: "30, 140, 130"
  },
  // A green arc with pink tops, and a leaning ribbon beside it
  mixed: {
    bands: [
      band(GREEN_PINK, { level: 1, base: 0.64, swing: 0.13, tall: 0.45, span: 0.7, slant: 0, rays: 0.6 }),
      band(TEAL, { level: 0.6, base: 0.8, swing: 0.05, tall: 0.7, span: 0.15, slant: 0.28, rays: 0.3 })
    ],
    pulse: 0.6,
    beat: 0.16,
    pace: 1,
    haze: "30, 130, 100"
  },
  // Bright, folded green curtains, dense with rays, their tops red
  curtains: {
    bands: [
      band(GREEN_RED, { level: 1, base: 0.72, swing: 0.2, tall: 0.5, span: 0.8, slant: 0, rays: 0.85 }),
      band(GREEN_RED, { level: 0.7, base: 0.62, swing: 0.16, tall: 0.45, span: 0.5, slant: 0, rays: 0.85 })
    ],
    pulse: 0.7,
    beat: 0.2,
    pace: 1.2,
    haze: "40, 120, 80"
  },
  // Two arcs, one over the other, the lower brighter, with a violet fringe under it
  double: {
    bands: [
      band(VIOLET, { level: 1, base: 0.7, swing: 0.07, tall: 0.32, span: 1, slant: 0, rays: 0.45 }),
      band(GREEN, { level: 0.55, base: 0.42, swing: 0.06, tall: 0.3, span: 1, slant: 0, rays: 0.45 })
    ],
    pulse: 0.55,
    beat: 0.14,
    pace: 0.8,
    haze: "40, 120, 110"
  },
  // A faint, wide veil of green that breathes slowly, with hardly any rays: a quiet night
  veil: {
    bands: [
      band(GREEN, { level: 0.65, base: 0.7, swing: 0.08, tall: 0.6, span: 1, slant: 0, rays: 0.15 }),
      band(GREEN_BLUE, { level: 0.35, base: 0.55, swing: 0.06, tall: 0.55, span: 0.6, slant: 0.1, rays: 0.15 })
    ],
    pulse: 0.45,
    beat: 0.07,
    pace: 0.6,
    haze: "30, 120, 90"
  },
  // A lively aurora: curtains that fold faster and flare, light racing along them
  dance: {
    bands: [
      band(GREEN_PINK, { level: 1, base: 0.68, swing: 0.18, tall: 0.48, span: 0.75, slant: 0.05, rays: 0.8 }),
      band(GREEN, { level: 0.7, base: 0.58, swing: 0.15, tall: 0.42, span: 0.45, slant: -0.08, rays: 0.8 })
    ],
    pulse: 0.85,
    beat: 0.35,
    pace: 2.2,
    haze: "40, 130, 100"
  }
};

/** The columns and rows of the small picture the aurora is drawn into, before it is spread over the sky. */
const COLUMNS = 200;
const ROWS = 96;
/** How far down the field the aurora reaches, in parts of its height. */
export const AURORA_DEPTH = 0.6;
/** How much slower the aurora moves when less motion is asked for. */
export const SOFT_AURORA = 0.12;
/** The rows of a column of a band above its base, and under it, where it fades softly out. */
const STRIP_ABOVE = 52;
const STRIP_BELOW = 14;

/**
 * The colour of a band at a height in it, from 0 at its base to 1 at its top, or a part of the way down its soft edge
 * under its base, and how bright it is there: brightest at its base, fading up into the dark and softly out under
 * it, so that it never has an edge.
 */
export function bandColor(colors: AuroraColor[], up: number, down = 0): [number, number, number, number] {
  const k = colors.findIndex(([at]) => at >= up);
  const [a, b] = k <= 0 ? [colors[0], colors[0]] : [colors[k - 1], colors[k]];
  const mix = b[0] > a[0] ? (up - a[0]) / (b[0] - a[0]) : 0;
  const alpha = down > 0 ? (1 - smooth(Math.min(1, down))) ** 1.5 : (1 - up) ** 1.4;
  return [a[1] + (b[1] - a[1]) * mix, a[2] + (b[2] - a[2]) * mix, a[3] + (b[3] - a[3]) * mix, alpha];
}

/** A column of a band, drawn once for each set of colours: from its faint top to its bright base, and soft under it. */
const strips = new Map<AuroraColor[], HTMLCanvasElement>();
function strip(colors: AuroraColor[]) {
  let made = strips.get(colors);
  if (!made) {
    made = document.createElement("canvas");
    made.width = 1;
    made.height = STRIP_ABOVE + STRIP_BELOW;
    const context = made.getContext("2d")!;
    const image = context.createImageData(1, made.height);
    for (let row = 0; row < made.height; row++) {
      const up = Math.max(0, (STRIP_ABOVE - row) / STRIP_ABOVE);
      const down = Math.max(0, (row - STRIP_ABOVE) / STRIP_BELOW);
      const [red, green, blue, alpha] = bandColor(colors, up, down);
      image.data.set([red, green, blue, 255 * alpha], row * 4);
    }
    context.putImageData(image, 0, 0);
    strips.set(colors, made);
  }
  return made;
}

/** The highest point of the land in a field, in its rows. */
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
 * How bright a column of a band is at a time (seconds), from 0 to 1: faded at the ends of the band, with rays that
 * brighten and fade, light that pulses along it in waves and flares up here and there, and the whole of it breathing.
 * The phases place the band: the last is the middle of it across the sky.
 */
export function columnLight(look: Aurora, band: AuroraBand, x: number, t: number, seed: number, phases: number[]) {
  const from = Math.abs(x - phases[6] - 0.06 * Math.sin(t / 25 + phases[4]));
  const along = band.span >= 1 ? 1 : 1 - smoothstep(band.span * 0.3, band.span * 0.5, from);
  if (along <= 0) return 0;
  const rays =
    1 - band.rays + band.rays * (0.6 * noise1(x * 30 + t * 0.08, seed) + 0.4 * noise1(x * 90 - t * 0.2, seed + 9));
  const wave = (0.5 + 0.5 * Math.sin(2 * Math.PI * (2.2 * x - look.beat * t) + phases[3])) ** 2;
  const flare = smoothstep(0.55, 0.9, noise1(x * 4 + t * look.beat * 0.8, seed + 17));
  const pulse = 1 - look.pulse + look.pulse * Math.min(1, wave + 0.6 * flare);
  const breath = 0.75 + 0.25 * Math.sin(t * 0.45 + phases[5]);
  return clamp(band.level * along * rays * pulse * breath);
}

let canvas: HTMLCanvasElement | null = null;

/**
 * Draws the aurora of a round at a time (milliseconds of the clock), in pixels of the field. Its bands are drawn into
 * a small picture, faded out at the bottom so that no edge shows, and spread over the top of the field, so that they
 * are soft and cost little; they are added to the light of the sky, so the stars show through them, and the land is
 * in front of them. With less motion it moves much slower.
 */
export function drawAurora(
  context: CanvasRenderingContext2D,
  field: FieldState,
  look: AuroraLook,
  time: number,
  soft: boolean
) {
  if (typeof document === "undefined" || field.scenery?.sky !== "stars") return;
  const aurora = AURORAS[look];
  const seed = field.scenery.seed;
  canvas ??= document.createElement("canvas");
  if (canvas.width !== COLUMNS || canvas.height !== ROWS) [canvas.width, canvas.height] = [COLUMNS, ROWS];
  const small = canvas.getContext("2d");
  if (!small) return;
  small.setTransform(1, 0, 0, 1, 0, 0);
  small.globalCompositeOperation = "source-over";
  small.clearRect(0, 0, COLUMNS, ROWS);
  small.globalCompositeOperation = "lighter";
  const random = numbers(seed, 281);
  const t = (((time / 1000) * aurora.pace * (soft ? SOFT_AURORA : 1)) % 100000) + 1000 * random();
  aurora.bands.forEach((band, b) => {
    const picture = strip(band.colors);
    const phases = [0, 1, 2, 3, 4, 5].map(() => 2 * Math.PI * random());
    phases.push(band.span >= 1 ? 0.5 : 0.15 + 0.7 * random());
    const lean = band.slant * (0.85 + 0.15 * Math.sin(t / 30 + phases[5]));
    const tall = band.tall * ROWS;
    // A leaning band: its columns are sheared, so its top is further to the side than its base
    const shear = (-lean * COLUMNS) / tall;
    for (let column = 0; column < COLUMNS; column++) {
      const x = column / COLUMNS;
      const light = columnLight(aurora, band, x, t, seed + b, phases);
      if (light <= 0.004) continue;
      const base =
        ROWS *
        (band.base +
          band.swing *
            (0.6 * Math.sin(2 * Math.PI * (1.1 * x + 0.012 * t) + phases[0]) +
              0.3 * Math.sin(2 * Math.PI * (2.7 * x - 0.02 * t) + phases[1]) +
              0.1 * Math.sin(2 * Math.PI * (6.3 * x + 0.05 * t) + phases[2])));
      small.globalAlpha = light;
      small.setTransform(1, 0, shear, 1, column - shear * base, 0);
      small.drawImage(picture, 0, base - tall, 1, (tall * (STRIP_ABOVE + STRIP_BELOW)) / STRIP_ABOVE);
    }
  });
  small.setTransform(1, 0, 0, 1, 0, 0);
  small.globalAlpha = 1;
  // Faded out towards the bottom of the picture, so that no line shows where it ends
  small.globalCompositeOperation = "destination-in";
  const fade = small.createLinearGradient(0, 0, 0, ROWS);
  fade.addColorStop(0, "rgba(0, 0, 0, 1)");
  fade.addColorStop(0.75, "rgba(0, 0, 0, 1)");
  fade.addColorStop(1, "rgba(0, 0, 0, 0)");
  small.fillStyle = fade;
  small.fillRect(0, 0, COLUMNS, ROWS);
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
 * The faint glow an aurora gives the whole sky, greenest low down near the land: it stands still, so it is drawn into
 * the sky layer.
 */
export function drawAuroraHaze(
  context: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  look: AuroraLook
) {
  const color = AURORAS[look].haze;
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
