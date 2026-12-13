import { BURN_TIME } from "../../shared/sim/shots";
import { groundAt, Terrain } from "../../shared/sim/terrain";

/**
 * The looks of the flames of Napalm and Hot Napalm that are tried on the page #/flames (issue 244), beside the
 * flames the game has now ("now", drawn in Field.tsx). Each of them is lower than now: about as high over a pool as
 * the flames of the original, 13 to 21 of its pixels (docs/ORIGINAL.md, "Napalm").
 *
 * - lower: the flames of now, only lower, and calmer.
 * - tongues: tongues of flame side by side, each with a hot core and cooler tips, that flicker and lick upwards
 *   over the burning liquid, and die down at the end.
 * - embers: the tongues, with sparks that fly up, darker smoke that drifts on a moment after the fire, and the
 *   glow of the fire on what is around it.
 * - steady: the tongues standing still as in the original: they rise and then only shimmer.
 */
export type FlameLook = "now" | "lower" | "tongues" | "embers" | "steady";

/** What burns, as the field is told it (Action.burns in Field.tsx). */
export interface Burn {
  id: number;
  x: number;
  depths: number[];
  weapon: string;
  at: number;
}

/** How long the flames take to rise to their full height, in milliseconds: about 0.2 s in the original. */
const RISE = 200;
/** From what part of its time the fire dies down, to nothing at its end. Our own value. */
const DIE_FROM = 0.6;
/** How long the smoke and the sparks of the look "embers" are seen after the fire is out, in milliseconds. */
export const LINGER = 900;

/** A number from 0 up to 1 that looks like chance but is always the same for the same number. */
const chance = (seed: number) => {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/**
 * How high a flame stands over what burns where it lies this deep, in pixels of the field, at its full height and
 * with no flicker. It grows with the square root of the depth, so that a film on a slope has flames about 9 pixels
 * of the original high and a deep pool about 15 to 18: in the band of 13 to 21 of the original.
 */
export function lowFlame(depth: number) {
  return depth <= 0 ? 0 : 10 + 5 * Math.sqrt(depth);
}

/**
 * How much of its full height the fire has, from 0 to 1, by how long it has burned (in milliseconds): it rises
 * in RISE, and from DIE_FROM of its time it dies down, slowly at first, to nothing at its end, so that it does
 * not stop at once.
 */
export function fireStrength(time: number) {
  if (time <= 0 || time >= BURN_TIME) return 0;
  const rise = Math.min(1, time / RISE);
  const left = (BURN_TIME - time) / (BURN_TIME * (1 - DIE_FROM));
  return Math.min(1, rise * (2 - rise)) * Math.min(1, left) ** 1.4;
}

/** The colours of a fire, from its hottest to its coolest, and the faint blue at the foot of what burns hotter. */
interface Palette {
  core: string;
  inner: string;
  middle: string;
  outer: string;
  tip: string;
  bed: string;
  deep: string;
  glow: string;
  smoke: string;
  foot?: string;
}

const NAPALM: Palette = {
  core: "#fff3c4",
  inner: "#ffcf4a",
  middle: "#ff8a1f",
  outer: "#d93a16",
  tip: "rgba(120, 24, 8, 0)",
  bed: "#ffd04a",
  deep: "#d8481a",
  glow: "rgba(255, 110, 30, 1)",
  smoke: "#4a423d"
};
/** Hot Napalm burns whiter, with a white heart and a blue foot, as hotter flames do. */
const HOT_NAPALM: Palette = {
  core: "#ffffff",
  inner: "#fff4b0",
  middle: "#ffd23a",
  outer: "#ff8a1f",
  tip: "rgba(220, 70, 16, 0)",
  bed: "#fff6c0",
  deep: "#f08a24",
  glow: "rgba(255, 200, 110, 1)",
  smoke: "#5a534e",
  foot: "rgba(150, 200, 255, 0.3)"
};
/** The dying fire: what is left of it is red and dull, whatever burned. */
const DYING: Palette = {
  core: "#ffb347",
  inner: "#f07a24",
  middle: "#c8401a",
  outer: "#8a2410",
  tip: "rgba(60, 12, 4, 0)",
  bed: "#e8641e",
  deep: "#a8361a",
  glow: "rgba(200, 60, 20, 1)",
  smoke: "#3a3430"
};
const paletteOf = (weapon: string) => (weapon === "hot-napalm" ? HOT_NAPALM : NAPALM);

/** How many ways a tongue leans, from the left to the right: each is drawn once, and only placed in each frame. */
const LEANS = 7;
/** The size of the picture of a tongue, in pixels: large enough for a field drawn at 4K. */
const TONGUE_WIDTH = 48;
const TONGUE_HEIGHT = 160;

/**
 * The pictures of a tongue of flame in a palette, one for each lean: a drop, round at its foot and pointed at its
 * tip, hot and white at its foot and core and cooler and see-through to its tip. Drawn once, so that a frame only
 * places them.
 */
const tongues = new Map<Palette, HTMLCanvasElement[]>();
function tonguePictures(palette: Palette) {
  let made = tongues.get(palette);
  if (made) return made;
  made = Array.from({ length: LEANS }, (_, index) => {
    const lean = (index - (LEANS - 1) / 2) / ((LEANS - 1) / 2);
    const picture = document.createElement("canvas");
    picture.width = TONGUE_WIDTH;
    picture.height = TONGUE_HEIGHT;
    const context = picture.getContext("2d")!;
    const drop = (scale: number, from: number, to: number[]) => {
      const w = TONGUE_WIDTH * scale;
      const middle = TONGUE_WIDTH / 2;
      const foot = TONGUE_HEIGHT;
      const tip = TONGUE_HEIGHT * (1 - scale);
      const tipX = middle + lean * TONGUE_WIDTH * 0.28 * scale;
      const gradient = context.createLinearGradient(0, foot, 0, tip);
      const colours = [palette.core, palette.inner, palette.middle, palette.outer, palette.tip].slice(from);
      colours.forEach((colour, stop) => gradient.addColorStop(to[stop] ?? 1, colour));
      context.fillStyle = gradient;
      context.beginPath();
      context.moveTo(tipX, tip);
      context.bezierCurveTo(
        middle + w * 0.5 + lean * w * 0.1,
        tip + (foot - tip) * 0.45,
        middle + w * 0.5,
        foot - w * 0.1,
        middle,
        foot
      );
      context.bezierCurveTo(
        middle - w * 0.5,
        foot - w * 0.1,
        middle - w * 0.5 + lean * w * 0.1,
        tip + (foot - tip) * 0.45,
        tipX,
        tip
      );
      context.fill();
    };
    // The cooler body, and the hot core in it
    drop(1, 1, [0, 0.35, 0.7, 1]);
    drop(0.6, 0, [0, 0.35, 0.75, 1]);
    // The edges are soft
    context.globalCompositeOperation = "destination-in";
    const edges = context.createLinearGradient(0, 0, TONGUE_WIDTH, 0);
    edges.addColorStop(0, "rgba(0, 0, 0, 0)");
    edges.addColorStop(0.2, "rgba(0, 0, 0, 1)");
    edges.addColorStop(0.8, "rgba(0, 0, 0, 1)");
    edges.addColorStop(1, "rgba(0, 0, 0, 0)");
    context.fillStyle = edges;
    context.fillRect(0, 0, TONGUE_WIDTH, TONGUE_HEIGHT);
    return picture;
  });
  tongues.set(palette, made);
  return made;
}

/** The picture of the glow of a fire: a soft round light, drawn once for a palette. */
const glows = new Map<Palette, HTMLCanvasElement>();
function glowPicture(palette: Palette) {
  let made = glows.get(palette);
  if (made) return made;
  made = document.createElement("canvas");
  made.width = made.height = 64;
  const context = made.getContext("2d")!;
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, palette.glow);
  gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  glows.set(palette, made);
  return made;
}

/**
 * How a tongue flickers right now, from about 0 to 1: two waves of its own pace and moment, and now and then a lick
 * that stretches it. In a calm fire (less motion asked for, or the look "steady") it only breathes, slowly.
 */
export function flicker(seed: number, time: number, calm: boolean) {
  const pace = 0.006 + 0.008 * chance(seed * 1.3);
  const moment = 2 * Math.PI * chance(seed * 2.7);
  if (calm) return 0.75 + 0.1 * Math.sin(time * 0.002 + moment);
  const slow = Math.sin(time * pace + moment);
  const quick = Math.sin(time * (0.021 + 0.017 * chance(seed * 4.1)) + moment * 3);
  // A lick: a short stretch upwards, once in a while
  const period = 380 + 420 * chance(seed * 5.3);
  const into = ((time + period * chance(seed * 6.7)) % period) / period;
  const lick = into < 0.2 ? Math.sin((into / 0.2) * Math.PI) : 0;
  return Math.max(0, Math.min(1.2, 0.55 + 0.25 * slow + 0.12 * quick + 0.3 * lick));
}

/** The depth of what burns evened out over this many columns to each side, so that the flames have no steps. */
const SMOOTH = 4;

/** Where the tongues of a fire stand: by the column, and the depth and the ground there. */
function standing(burn: Burn, terrain: Terrain, height: number, ceiling: boolean) {
  return burn.depths.map((depth, index) => {
    let sum = 0;
    for (let k = -SMOOTH; k <= SMOOTH; k++) sum += burn.depths[index + k] ?? 0;
    const x = burn.x + index;
    const even = sum / (2 * SMOOTH + 1);
    const ground = groundAt(terrain, x, height, ceiling);
    // The top of what burns, which the flames stand on
    return { x, depth, even, ground, surface: ground - Math.max(depth, even) };
  });
}

/**
 * Draws what burns on the ground in one of the looks other than that of now.
 *
 * @param calm Less motion: the flames only breathe, and nothing flies from them.
 */
export function drawFlames(
  context: CanvasRenderingContext2D,
  burns: Burn[],
  terrain: Terrain,
  height: number,
  now: number,
  ceiling: boolean,
  look: Exclude<FlameLook, "now">,
  calm: boolean
) {
  for (const burn of burns) {
    const time = now - burn.at;
    const columns = standing(burn, terrain, height, ceiling);
    if (columns.length === 0) continue;
    const palette = paletteOf(burn.weapon);
    if (look === "lower") {
      if (time < BURN_TIME) drawLower(context, columns, burn, time, palette, calm);
      continue;
    }
    const strength = fireStrength(time);
    const still = calm || look === "steady";
    if (look === "embers" && strength > 0) drawGlow(context, columns, palette, strength);
    if (strength > 0) {
      drawBed(context, columns, palette, strength, time, still);
      drawTongues(context, columns, burn, palette, strength, time, still);
    }
    if (look === "embers" && !calm) {
      drawSparks(context, columns, burn, time);
      drawSmoke(context, columns, burn, palette, time, true);
    } else if (look === "tongues" && !calm && strength > 0) drawSmoke(context, columns, burn, palette, time, false);
  }
}

type Column = ReturnType<typeof standing>[number];

/** The look "lower": the layers of the flames of now, lower and with a calmer flicker, and no smoke. */
function drawLower(
  context: CanvasRenderingContext2D,
  columns: Column[],
  burn: Burn,
  time: number,
  palette: Palette,
  calm: boolean
) {
  const rise = Math.min(1, time / RISE);
  const end = Math.min(1, ((BURN_TIME - time) / BURN_TIME) * 10);
  const tops = columns.map(({ x, even }) => {
    // Tongues of about 13 columns, each its own flicker, smoothly from a column to the next
    const place = x / 13;
    const tongue = Math.floor(place);
    const shape = 0.55 + 0.45 * Math.sin(Math.PI * (place - tongue)) ** 2;
    const a = flicker(tongue * 7 + burn.id, time, calm);
    const b = flicker(tongue * 7 + 7 + burn.id, time, calm);
    const sway = a + (b - a) * (place - tongue);
    return lowFlame(even) * shape * (0.65 + 0.4 * sway) * Math.min(rise, end);
  });
  const layers: [number, string][] = [
    [1, palette.outer],
    [0.62, palette.middle],
    [0.3, palette.core]
  ];
  for (const [part, colour] of layers) {
    context.fillStyle = colour;
    context.globalAlpha = 0.92;
    context.beginPath();
    context.moveTo(columns[0].x, columns[0].ground + 1);
    columns.forEach(({ x, ground, surface }, index) =>
      context.lineTo(x + 0.5, ground + (surface - ground - tops[index]) * part)
    );
    for (let index = columns.length - 1; index >= 0; index--)
      context.lineTo(columns[index].x + 1, columns[index].ground + 1);
    context.closePath();
    context.fill();
  }
  context.globalAlpha = 1;
}

/** The burning liquid itself: deep orange as deep as it lies, with a hot bright skin on top that flickers a little. */
function drawBed(
  context: CanvasRenderingContext2D,
  columns: Column[],
  palette: Palette,
  strength: number,
  time: number,
  still: boolean
) {
  // Whole until the very end, so that the sky does not show through it
  const shown = Math.min(1, strength * 6);
  context.globalAlpha = shown;
  context.fillStyle = strength > 0.5 ? palette.deep : DYING.deep;
  context.beginPath();
  context.moveTo(columns[0].x, columns[0].ground + 1);
  for (const { x, surface } of columns) context.lineTo(x + 0.5, surface - 1);
  for (let index = columns.length - 1; index >= 0; index--)
    context.lineTo(columns[index].x + 1, columns[index].ground + 1);
  context.closePath();
  context.fill();
  context.globalAlpha = shown * (still ? 1 : 0.85 + 0.15 * Math.sin(time * 0.03));
  context.strokeStyle = strength > 0.5 ? palette.bed : DYING.bed;
  context.lineWidth = 2;
  context.beginPath();
  columns.forEach(({ x, surface }, index) => (index === 0 ? context.moveTo : context.lineTo).call(context, x, surface));
  context.stroke();
  context.globalAlpha = 1;
}

/** How far apart the tongues of a row stand, how wide each is, and how high, as a part of the full flame. */
const ROWS = [
  { every: 7, wide: 15, tall: 1, alpha: 0.8 },
  { every: 5, wide: 9, tall: 0.62, alpha: 1 }
];

/** The tongues of flame: a row of large ones at the back and a row of smaller, brighter ones in front. */
function drawTongues(
  context: CanvasRenderingContext2D,
  columns: Column[],
  burn: Burn,
  palette: Palette,
  strength: number,
  time: number,
  still: boolean
) {
  const hot = tonguePictures(palette);
  const dying = tonguePictures(DYING);
  // As it dies down, the fire cools: its tongues turn from its own colours to dull red
  const cooling = Math.max(0, Math.min(1, (0.75 - strength) / 0.5));
  ROWS.forEach((row, rank) => {
    const first = Math.floor(columns[0].x / row.every);
    const last = Math.floor(columns[columns.length - 1].x / row.every);
    for (let place = first; place <= last; place++) {
      const seed = place * 13 + rank * 101 + burn.id * 7;
      const x = Math.round(place * row.every + chance(seed) * row.every);
      const column = columns[x - columns[0].x];
      if (!column || column.depth <= 0) continue;
      const shake = flicker(seed, time, still);
      const tall = lowFlame(column.even) * row.tall * (0.55 + 0.5 * shake) * strength;
      if (tall < 1) continue;
      const wide = row.wide * (0.8 + 0.4 * chance(seed * 3.3)) * (0.6 + 0.4 * strength);
      const sway = still ? 0 : Math.sin(time * (0.004 + 0.004 * chance(seed * 8.1)) + seed);
      const lean = Math.round(((sway + 1) / 2) * (LEANS - 1));
      // The picture of a tongue fades out at its tip: it reaches a little higher than the flame is seen
      const drawn = tall * 1.2 + 2;
      const top = column.surface + 2 - drawn;
      if (cooling < 1) {
        context.globalAlpha = row.alpha * (1 - cooling);
        context.drawImage(hot[lean], x - wide / 2, top, wide, drawn);
      }
      if (cooling > 0) {
        context.globalAlpha = row.alpha * cooling;
        context.drawImage(dying[lean], x - wide / 2, top, wide, drawn);
      }
      // What burns hotter has a blue foot
      if (palette.foot && rank === 1 && cooling < 1) {
        context.globalAlpha = 1 - cooling;
        context.fillStyle = palette.foot;
        context.fillRect(x - wide / 4, column.surface, wide / 2, 2);
      }
    }
  });
  context.globalAlpha = 1;
}

/** The light of the fire on the dirt and the air around it, a soft glow for every stretch of it. */
function drawGlow(context: CanvasRenderingContext2D, columns: Column[], palette: Palette, strength: number) {
  const picture = glowPicture(palette);
  const STRETCH = 40;
  context.globalCompositeOperation = "lighter";
  context.globalAlpha = 0.3 * strength;
  for (let from = 0; from < columns.length; from += STRETCH) {
    const part = columns.slice(from, from + STRETCH);
    const ground = part.reduce((sum, { ground }) => sum + ground, 0) / part.length;
    const tall = Math.max(...part.map(({ even }) => lowFlame(even)));
    const wide = part.length + 2 * tall;
    context.drawImage(picture, part[0].x - tall, ground - tall * 1.6, wide, tall * 2.4);
  }
  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 1;
}

/**
 * Sparks that fly up from the fire, each from a place and at a moment of its own, and go out as they rise. No new
 * ones start as the fire dies, and the last are gone a moment after it.
 */
function drawSparks(context: CanvasRenderingContext2D, columns: Column[], burn: Burn, time: number) {
  const count = Math.ceil(columns.length / 6);
  context.globalCompositeOperation = "lighter";
  for (let spark = 0; spark < count; spark++) {
    const seed = burn.id * 31 + spark;
    const life = 450 + 450 * chance(seed * 1.9);
    // When this spark last started: it starts again and again while the fire is strong
    const period = life + 200 * chance(seed * 2.3);
    const start = Math.floor((time - period * chance(seed * 3.7)) / period) * period + period * chance(seed * 3.7);
    if (start < 0 || start > BURN_TIME * 0.7) continue;
    const age = (time - start) / life;
    if (age < 0 || age >= 1) continue;
    const from = columns[Math.floor(chance(seed * 4.3 + Math.floor(start)) * columns.length)];
    if (from.depth <= 0) continue;
    const rise = (25 + 45 * chance(seed * 5.1)) * age * (2 - age);
    const drift = Math.sin(age * 6 + seed) * 3 + (chance(seed * 6.7) - 0.5) * 12 * age;
    const x = from.x + drift;
    const y = from.surface - lowFlame(from.even) * 0.5 - rise;
    context.globalAlpha = 1 - age;
    context.fillStyle = age < 0.35 ? "#fff2a0" : age < 0.7 ? "#ff9a2a" : "#c8401a";
    const size = 1.2 - 0.6 * age;
    context.fillRect(x - size / 2, y - size / 2, size, size);
  }
  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 1;
}

/** A wisp of smoke rises from every this many columns of a fire. */
const SMOKE_EVERY = 22;

/**
 * Smoke that rises from the tips of the flames, curls and thins out. Thick, it rises higher and drifts on a moment
 * after the fire is out.
 */
function drawSmoke(
  context: CanvasRenderingContext2D,
  columns: Column[],
  burn: Burn,
  palette: Palette,
  time: number,
  thick: boolean
) {
  context.fillStyle = palette.smoke;
  const left = Math.min(1, Math.max(0, 1 - (time - BURN_TIME) / LINGER));
  for (let place = 0; place * SMOKE_EVERY < columns.length; place++) {
    const seed = burn.id * 17 + place;
    const column = columns[Math.min(columns.length - 1, Math.floor((place + chance(seed)) * SMOKE_EVERY))];
    if (column.depth <= 0) continue;
    const life = 1100 + 900 * chance(seed * 5.9);
    const top = column.surface - lowFlame(column.even) * 0.9;
    // Each wisp is drawn where it is and where it was a moment ago: a curl, not a ball
    for (let trail = 0; trail < 5; trail++) {
      const since = time - trail * 80 - life * 0.25 * chance(seed * 9.1);
      if (since < 0) continue;
      const age = (since % life) / life;
      // A wisp that starts after the fire is out is not there
      if (since - age * life > BURN_TIME * (thick ? 0.9 : 0.75)) continue;
      const rise = age * (thick ? 70 : 45);
      const curl = Math.sin(age * (4 + 4 * chance(seed * 2.3)) + seed) * (3 + 8 * age);
      context.globalAlpha = (thick ? 0.32 : 0.2) * (1 - age) * left;
      if (context.globalAlpha <= 0) continue;
      context.beginPath();
      context.arc(column.x + curl, top - rise, 2 + (thick ? 7 : 5) * age, 0, 2 * Math.PI);
      context.fill();
    }
  }
  context.globalAlpha = 1;
}
