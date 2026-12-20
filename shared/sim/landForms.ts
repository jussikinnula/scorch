import { DEFAULT_BUMPINESS, DEFAULT_SLOPE, LandForm } from "../protocol";
import { Random } from "./random";
import {
  DEFAULT_LAND,
  FLAT_STEEPNESS,
  generateCavern,
  generateTerrain,
  Land,
  LOWEST_EVER,
  limitSteepness,
  Terrain,
  TOP_MARGIN
} from "./terrain";

/**
 * The forms of the land (issue 467). Classic is the land SCORCH has always had (generateTerrain), of the original's
 * kind; the others are our own, made to look like land of the world while keeping the colours and the look of the
 * game: smooth slopes, rolling hills, sharp ridges, a plateau cut by canyons, mesas and dunes. Each round draws one
 * from the seed of its scenery (drawForm), and the colour of its dirt to suit it (client/components/Scenery.ts).
 *
 * Every form is made the same way as Classic: a shape is drawn, stretched from its highest point to its lowest over a
 * band of the height of the field, and small detail is added. So the land settings mean the same in each: Bumpiness
 * makes the smaller features and the detail higher against the main shape (at 0 the land is smooth), Slope makes the
 * land first higher, up to the margins of the field, and then narrower (at 0 it is level), and Flatten Peaks cuts it
 * down where it rises or falls more than a pixel from a column to the next. All of the values here are our own.
 */

/**
 * How often each form comes, in rounds of a hundred. Classic comes most, so that the original's kind of profile is
 * still the land of many rounds, and the forms that change the play the most come least (measured with
 * tools/terrain/measure.ts): on Ridges and Mesas the tanks hide better and the weaker computer players miss more, on
 * a Canyon and on Dunes the other way round. With these weights they even out, and the game as a whole plays within a
 * few points of Classic.
 */
export const FORM_WEIGHTS: Record<LandForm, number> = {
  classic: 30,
  gentle: 18,
  rolling: 18,
  ridges: 12,
  canyon: 8,
  mesas: 7,
  dunes: 7
};

/** The form of the land of a round, by chance with the weights above. */
export function drawForm(random: Random): LandForm {
  const forms = Object.entries(FORM_WEIGHTS) as [LandForm, number][];
  let left = random() * forms.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [form, weight] of forms) {
    left -= weight;
    if (left < 0) return form;
  }
  return "classic";
}

/**
 * Random values a step apart, joined with a Catmull-Rom curve: unlike the smoothstep of Classic it does not stop flat
 * at each point, so a slope goes on through it, and a hill has no shelf on its side.
 */
function spline(width: number, step: number, random: Random, size = 1) {
  const count = Math.ceil(width / step) + 3;
  const points = Array.from({ length: count }, () => (random() * 2 - 1) * size);
  return Array.from({ length: width }, (_, x) => {
    const i = Math.floor(x / step) + 1;
    const t = (x % step) / step;
    const [p0, p1, p2, p3] = [points[i - 1], points[i], points[i + 1], points[i + 2]];
    return (
      0.5 *
      (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t)
    );
  });
}

/** Waves of halving width, the widest first, each smaller than the last by gain, and all but the widest by bumpy. */
function octaves(width: number, step: number, count: number, gain: number, bumpy: number, random: Random) {
  const sum = new Array<number>(width).fill(0);
  let size = 1;
  for (let i = 0; i < count; i++, step /= 2, size *= gain) {
    const wave = spline(width, Math.max(2, Math.round(step)), random, i === 0 ? size : size * bumpy);
    for (let x = 0; x < width; x++) sum[x] += wave[x];
  }
  return sum;
}

const between = (random: Random, [a, b]: readonly [number, number]) => a + (b - a) * random();
const add = (a: number[], b: number[], times = 1) => a.map((value, x) => value + b[x] * times);

/**
 * What a form draws: its shape, in any unit, the higher the value the higher the land; the detail on it in pixels;
 * and where its highest point and its lowest are drawn at the default slope, as parts of the height from the top.
 */
interface Drawn {
  shape: number[];
  detail: number[];
}
interface Form {
  /** Between what the highest point and the lowest of the land are drawn, at the default slope. */
  highest: [number, number];
  lowest: [number, number];
  draw: (width: number, random: Random, narrower: number, bumpy: number) => Drawn;
}

/** Gentle slopes: four waves of halving width, each a third of the last, with a fine grain of a pixel or two. */
const GENTLE: Form = {
  highest: [0.2, 0.34],
  lowest: [0.8, 0.93],
  draw: (width, random, narrower, bumpy) => ({
    shape: octaves(width, 360 / narrower, 4, 0.33, bumpy, random),
    detail: spline(width, 6, random, bumpy)
  })
};

/** Rolling hills: fewer, rounder and lower hills, with broad valleys between them. */
const ROLLING: Form = {
  highest: [0.34, 0.44],
  lowest: [0.78, 0.88],
  draw: (width, random, narrower, bumpy) => {
    const hills = spline(width, Math.max(2, Math.round(between(random, [190, 250]) / narrower)), random);
    const knolls = spline(width, Math.max(2, Math.round(80 / narrower)), random, 0.2 * bumpy);
    // A hilltop is made rounder and a valley broader by bending the shape towards its middle
    const shape = hills.map((value, x) => Math.sign(value) * Math.abs(value) ** 0.8 + knolls[x]);
    return { shape, detail: spline(width, 8, random, 0.8 * bumpy) };
  }
};

/**
 * Ridges: sharp crests and rounded valleys, as of mountains worn by water. The ridge of a wave is where it crosses
 * its middle, so the land is the wave turned so that those places are the highest.
 */
const RIDGES: Form = {
  highest: [0.2, 0.32],
  lowest: [0.82, 0.93],
  draw: (width, random, narrower, bumpy) => {
    const wave = octaves(width, 320 / narrower, 3, 0.4, bumpy, random);
    const shape = wave.map((value) => -(Math.abs(value) ** 0.9));
    return { shape, detail: spline(width, 5, random, 1.2 * bumpy) };
  }
};

/** How wide a canyon is, in pixels, at the least and at the most, and how many a land has. */
const CANYON_WIDTH: [number, number] = [150, 280];
const CANYONS: [number, number] = [1, 2];

/**
 * Canyon: a high plain, gently uneven, cut by one or two canyons with steep walls, each with a ledge on its way down
 * and a narrow floor.
 */
const CANYON: Form = {
  highest: [0.3, 0.4],
  lowest: [0.82, 0.92],
  draw: (width, random, narrower, bumpy) => {
    const plain = octaves(width, 400 / narrower, 2, 0.5, bumpy, random).map((value) => value * 0.15);
    const count = CANYONS[0] + Math.floor(random() * (CANYONS[1] - CANYONS[0] + 1));
    const shape = [...plain];
    for (let i = 0; i < count; i++) {
      const middle = width * (0.15 + 0.7 * random());
      const half = between(random, CANYON_WIDTH) / 2 / narrower;
      const ledge = between(random, [0.35, 0.6]);
      const depth = between(random, [0.8, 1]);
      for (let x = 0; x < width; x++) {
        const t = Math.abs(x - middle) / half;
        if (t >= 1) continue;
        // From the rim down to the ledge, along it, and down to the floor: two walls, each a steep smooth step
        const step = (from: number, to: number) => {
          const u = Math.min(1, Math.max(0, (t - from) / (to - from)));
          return u * u * (3 - 2 * u);
        };
        const cut = depth * (1 - ledge * step(0.78, 0.95) - (1 - ledge) * step(0.3, 0.5));
        shape[x] = Math.min(shape[x], plain[x] - cut);
      }
    }
    return { shape, detail: spline(width, 6, random, bumpy) };
  }
};

/** How many levels a land of mesas has, at the least and at the most, and how sharp the step between two is. */
const MESA_LEVELS: [number, number] = [3, 4];
const MESA_SHARPNESS = 5;

/**
 * Mesas: broad flat tops at a few levels, with sides between them nearly as steep as cliffs, and a little rubble on
 * the tops. A tank does not drive up a side, and dirt that falls on a top stays there.
 */
const MESAS: Form = {
  highest: [0.24, 0.34],
  lowest: [0.82, 0.93],
  draw: (width, random, narrower, bumpy) => {
    const shape = octaves(width, 300 / narrower, 3, 0.45, bumpy, random);
    const [low, high] = [Math.min(...shape), Math.max(...shape)];
    const levels = MESA_LEVELS[0] + Math.floor(random() * (MESA_LEVELS[1] - MESA_LEVELS[0] + 1));
    const terraced = shape.map((value) => {
      const t = ((value - low) / Math.max(high - low, 1e-9)) * levels;
      const level = Math.min(levels - 1, Math.floor(t));
      const part = Math.min(1, Math.max(0, (t - level - 0.5) * MESA_SHARPNESS + 0.5));
      return level + part * part * (3 - 2 * part);
    });
    return { shape: terraced, detail: spline(width, 5, random, bumpy) };
  }
};

/** How wide a dune is, in pixels, how much of it is its steep lee side, and how high it is against its width. */
const DUNE_WIDTH: [number, number] = [150, 280];
const LEE_SIDE = 0.35;
const DUNE_HEIGHT: [number, number] = [0.12, 0.24];
/** How far the slow swell of the sand rises and falls against the dunes, in the unit of their heights. */
const SWELL = 0.16;
/** The height of the field the dunes were made for: their heights are parts of it. */
const DUNE_FIELD = 720;

/**
 * Dunes: a row of dunes that the wind has built, each with a long gentle side towards the wind and a short steep one
 * away from it, about as steep as dry sand lies, on a slow swell of the sand, with small ripples. The land is lower
 * than the others, and the dunes are lower against the swell the less bumpy it is.
 */
const DUNES: Form = {
  highest: [0.44, 0.56],
  lowest: [0.7, 0.78],
  draw: (width, random, narrower, bumpy) => {
    const leeward = random() < 0.5 ? 1 : -1;
    const dune = new Array<number>(width).fill(0);
    let x = -Math.floor(random() * DUNE_WIDTH[1]);
    while (x < width) {
      const span = Math.max(4, Math.round(between(random, DUNE_WIDTH) / narrower));
      const tall = (span * narrower * between(random, DUNE_HEIGHT)) / DUNE_FIELD;
      const crest = Math.round(span * (1 - LEE_SIDE));
      for (let i = 0; i < span; i++) {
        // Up the windward side, and down the lee side faster
        const t = i < crest ? i / crest : 1 - (i - crest) / (span - crest);
        const at = leeward === 1 ? x + i : width - 1 - (x + i);
        if (at >= 0 && at < width) dune[at] = tall * t * t * (3 - 2 * t);
      }
      x += span;
    }
    const swell = spline(width, Math.max(2, Math.round(520 / narrower)), random, SWELL);
    return { shape: add(swell, dune, bumpy), detail: spline(width, 10, random, 0.8 * bumpy) };
  }
};

const FORMS: Record<Exclude<LandForm, "classic">, Form> = {
  gentle: GENTLE,
  rolling: ROLLING,
  ridges: RIDGES,
  canyon: CANYON,
  mesas: MESAS,
  dunes: DUNES
};

/**
 * The land of a form, made as generateTerrain makes Classic: the shape is stretched from its highest point to its
 * lowest over the part of the height this land uses, a steeper land first higher and then narrower, and the detail
 * is added on top.
 */
export function generateLand(
  form: LandForm,
  width: number,
  height: number,
  random: Random,
  land: Land = DEFAULT_LAND,
  /** Where the land goes from its highest point to its lowest at the default slope, if not where it is drawn: parts of the height. */
  band?: [number, number]
): Terrain {
  if (form === "classic") return generateTerrain(width, height, random, land, band);
  const { highest, lowest, draw } = FORMS[form];
  const bumpy = land.bumpiness / DEFAULT_BUMPINESS;
  const steep = land.slope / DEFAULT_SLOPE;
  const middleTop = (highest[0] + highest[1]) / 2;
  const middleBottom = (lowest[0] + lowest[1]) / 2;
  const taller = Math.min(steep, band ? 1 : (LOWEST_EVER - TOP_MARGIN) / (middleBottom - middleTop));
  const narrower = taller > 0 ? Math.max(1, steep / taller) : 1;

  const { shape, detail } = draw(width, random, narrower, bumpy);
  // Drawn also in a band, so that the rest is drawn the same
  const drawn = [between(random, highest), between(random, lowest)];
  const [drawnTop, drawnBottom] = band ?? drawn;
  const [least, most] = band ?? [TOP_MARGIN, LOWEST_EVER];
  const middle = (drawnTop + drawnBottom) / 2;
  const top = Math.max(least, drawnTop + (middle - drawnTop) * (1 - taller)) * height;
  const bottom = Math.min(most, drawnBottom - (drawnBottom - middle) * (1 - taller)) * height;
  const [high, low] = [Math.max(...shape), Math.min(...shape)];
  const tops = shape.map((value, x) => {
    const y = top + ((high - value) / Math.max(high - low, 1e-9)) * (bottom - top) + detail[x];
    return Math.min(height - 1, Math.max(0, Math.round(y)));
  });
  if (land.flattenPeaks) limitSteepness(tops, FLAT_STEEPNESS);
  return tops.map((y) => [y, height]);
}

/** The land of a cavern in a form: its ground and its ceiling are both of that form. */
export function generateFormedCavern(
  form: LandForm,
  width: number,
  height: number,
  random: Random,
  land: Land = DEFAULT_LAND
): Terrain {
  return generateCavern(width, height, random, land, (band) => generateLand(form, width, height, random, land, band));
}
