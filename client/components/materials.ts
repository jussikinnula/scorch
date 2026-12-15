/**
 * The materials of the ground (issue 305): what the dirt of a colour of the original could be made of, painted so
 * that it looks like the real thing (materialDirt.ts). Our own: the original paints dirt in one flat colour
 * (docs/ORIGINAL.md). What is kept of the original is the colour: a material is of the measured colour as a whole.
 *
 * A material is painted for a patch of the field at the points of a grid (materialNoise.ts), from where each point
 * is on the field and the seed of the round, so the ground is the same on every screen, as fine as the screen shows
 * it, and it does not move when the dirt is carved or falls.
 */
import type { Grid, Rgb } from "./materialNoise";

/** A patch of the field to paint: its grid, the round, the size of the field, and the colours to fill in. */
export interface Patch {
  grid: Grid;
  seed: number;
  fieldWidth: number;
  fieldHeight: number;
  r: Float32Array;
  g: Float32Array;
  b: Float32Array;
}

/** Paints a patch in a material of a colour. */
export type Painter = (patch: Patch, base: Rgb) => void;

export const rgbOf = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Rgb;

/** How many points each way a patch is painted wider than asked, for the slopes at its edges. */
const MARGIN = 1;

function patchOf(seed: number, fieldWidth: number, fieldHeight: number, grid: Grid): Patch {
  const size = grid.cols * grid.rows;
  return {
    grid,
    seed,
    fieldWidth,
    fieldHeight,
    r: new Float32Array(size),
    g: new Float32Array(size),
    b: new Float32Array(size)
  };
}

/** How far the colours of each material are moved so that it is of its measured colour as a whole. */
const shifts = new Map<Painter, Map<string, Rgb>>();

/** The size of the field the mean of a material is taken over, and the squares of it that are painted for it. */
const [MEAN_WIDTH, MEAN_HEIGHT, MEAN_SQUARE, MEAN_ACROSS, MEAN_DOWN] = [1280, 720, 24, 12, 6];

/**
 * How far the colours of a material of a colour are moved so that its mean is the measured colour: by as much as the
 * mean of small squares of it all over a field of a fixed seed is off, the same for every round, so that the picture
 * of a part of a field is that part of the picture of the whole. The colours are cut to what a screen can show after
 * the move, so it is found in a few rounds.
 */
function shiftOf(paint: Painter, base: Rgb): Rgb {
  const key = base.join();
  const made = shifts.get(paint)?.get(key);
  if (made) return made;
  const square = MEAN_SQUARE * MEAN_SQUARE;
  const length = MEAN_ACROSS * MEAN_DOWN * square;
  const samples = [0, 1, 2].map(() => new Float32Array(length));
  for (let n = 0; n < MEAN_ACROSS * MEAN_DOWN; n++) {
    // A square in each part of the field, at a place of its own in it
    const [column, row] = [n % MEAN_ACROSS, Math.floor(n / MEAN_ACROSS)];
    const x0 = Math.floor(((column + ((n * 7) % 10) / 10) * (MEAN_WIDTH - MEAN_SQUARE)) / MEAN_ACROSS);
    const y0 = Math.floor(((row + ((n * 3) % 10) / 10) * (MEAN_HEIGHT - MEAN_SQUARE)) / MEAN_DOWN);
    const patch = patchOf(0, MEAN_WIDTH, MEAN_HEIGHT, { x0, y0, step: 1, cols: MEAN_SQUARE, rows: MEAN_SQUARE });
    paint(patch, base);
    [patch.r, patch.g, patch.b].forEach((values, k) => samples[k].set(values, n * square));
  }
  const shift: Rgb = [0, 0, 0];
  for (let round = 0; round < 4; round++) {
    for (let k = 0; k < 3; k++) {
      let sum = 0;
      for (let at = 0; at < length; at++) {
        const value = samples[k][at] + shift[k];
        sum += value < 0 ? 0 : value > 255 ? 255 : value;
      }
      shift[k] += base[k] - sum / length;
    }
  }
  if (!shifts.has(paint)) shifts.set(paint, new Map());
  shifts.get(paint)!.set(key, shift);
  return shift;
}

/**
 * The picture of a part of the ground in a material: `width` by `height` pixels from (left, top), `detail` of them to
 * a pixel of the field each way, as red, green, blue and alpha, row by row.
 */
export function materialPixels(
  paint: Painter,
  base: Rgb,
  seed: number,
  fieldWidth: number,
  fieldHeight: number,
  detail: number,
  left: number,
  top: number,
  width: number,
  height: number
) {
  const step = 1 / detail;
  const grid: Grid = {
    x0: (left - MARGIN + 0.5) * step,
    y0: (top - MARGIN + 0.5) * step,
    step,
    cols: width + 2 * MARGIN,
    rows: height + 2 * MARGIN
  };
  const patch = patchOf(seed, fieldWidth, fieldHeight, grid);
  paint(patch, base);
  const shift = shiftOf(paint, base);
  const pixels = new Uint8ClampedArray(width * height * 4);
  const { r, g, b } = patch;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const from = (y + MARGIN) * grid.cols + x + MARGIN;
      const to = (y * width + x) * 4;
      pixels[to] = r[from] + shift[0];
      pixels[to + 1] = g[from] + shift[1];
      pixels[to + 2] = b[from] + shift[2];
      pixels[to + 3] = 255;
    }
  }
  return pixels;
}

/**
 * A colour times a light: darker towards black, lighter also a little towards white, as a lit surface is. What would
 * be brighter than a screen can show is eased in under its brightest, so that a pale ground keeps its relief.
 */
export function lit(value: number, light: number) {
  const bright = light <= 1 ? value * light : value * light + (light - 1) * 40;
  return bright <= 190 ? bright : 190 + ((bright - 190) * 65) / (bright - 190 + 65);
}
