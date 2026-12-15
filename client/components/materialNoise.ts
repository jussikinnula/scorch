/**
 * The noise that the materials of the ground are made of (issue 305, materials.ts): smooth noise of many sizes, the
 * cells that stones, cushions and cracks are cut from, and the light on a relief. Everything is worked out for a
 * patch of the field at the points of a grid, which may be finer or coarser than the pixels of the field, so that
 * the same ground can be painted as finely as a screen shows it.
 *
 * Only arithmetic and square roots are used, which every browser computes alike, so that the ground is the same on
 * every screen.
 */

export type Rgb = [number, number, number];

/**
 * The points a patch is worked out at: `cols` by `rows` of them, `step` pixels of the field apart, from (x0, y0).
 * A step of one is a point for each pixel of the field, a step of a third three points across it.
 */
export interface Grid {
  x0: number;
  y0: number;
  step: number;
  cols: number;
  rows: number;
}

/** A whole number that looks random, for a point and a seed. */
export function hash32(x: number, y: number, seed: number) {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(seed, 0x61c88647);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** A number from 0 to 1 that looks random, for a point and a seed. */
export const hash01 = (x: number, y: number, seed: number) => hash32(x, y, seed) / 4294967296;

export const clamp01 = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value);

/** From 0 at `from` to 1 at `to`, eased at both ends. */
export function smooth(from: number, to: number, value: number) {
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}

/** Sixteen directions, all as long, written out so that no browser has to work out a sine. */
const [C1, C2, C3] = [0.9238795325112867, 0.7071067811865476, 0.3826834323650898];
export const DIRECTIONS_X = [1, C1, C2, C3, 0, -C3, -C2, -C1, -1, -C1, -C2, -C3, 0, C3, C2, C1];
export const DIRECTIONS_Y = [0, C3, C2, C1, 1, C1, C2, C3, 0, -C3, -C2, -C1, -1, -C1, -C2, -C3];

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/**
 * Adds smooth noise (from about -1 to 1, times `weight`) to `out` at the points of a grid. The noise is made of
 * slopes at the corners of cells `cellX` by `cellY` pixels of the field (gradient noise): the slopes of two rows of
 * corners are drawn once for the rows of points between them.
 */
export function addNoise(grid: Grid, cellX: number, cellY: number, seed: number, weight: number, out: Float32Array) {
  const { x0, y0, step, cols, rows } = grid;
  const first = Math.floor(x0 / cellX);
  const count = Math.floor((x0 + (cols - 1) * step) / cellX) - first + 2;
  const corner = new Int32Array(cols);
  const part = new Float32Array(cols);
  const eased = new Float32Array(cols);
  for (let i = 0; i < cols; i++) {
    const x = (x0 + i * step) / cellX;
    const cell = Math.floor(x);
    corner[i] = cell - first;
    part[i] = x - cell;
    eased[i] = fade(x - cell);
  }
  let [ax, ay, bx, by] = [0, 1, 2, 3].map(() => new Float32Array(count));
  const fill = (row: number, gx: Float32Array, gy: Float32Array) => {
    for (let k = 0; k < count; k++) {
      const direction = hash32(first + k, row, seed) >>> 28;
      gx[k] = DIRECTIONS_X[direction];
      gy[k] = DIRECTIONS_Y[direction];
    }
  };
  let filled = NaN;
  const scale = weight * 1.5;
  for (let j = 0; j < rows; j++) {
    const y = (y0 + j * step) / cellY;
    const row = Math.floor(y);
    if (row !== filled) {
      if (row === filled + 1) {
        [ax, ay, bx, by] = [bx, by, ax, ay];
        fill(row + 1, bx, by);
      } else {
        fill(row, ax, ay);
        fill(row + 1, bx, by);
      }
      filled = row;
    }
    const dy = y - row;
    const v = fade(dy);
    const at = j * cols;
    for (let i = 0; i < cols; i++) {
      const k = corner[i];
      const dx = part[i];
      const a = ax[k] * dx + ay[k] * dy;
      const b = ax[k + 1] * (dx - 1) + ay[k + 1] * dy;
      const c = bx[k] * dx + by[k] * (dy - 1);
      const d = bx[k + 1] * (dx - 1) + by[k + 1] * (dy - 1);
      const top = a + (b - a) * eased[i];
      out[at + i] += scale * (top + (c + (d - c) * eased[i] - top) * v);
    }
  }
}

/** The noise of addNoise at one point, for what is placed here and there. */
export function noiseAt(x: number, y: number, seed: number) {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [dx, dy] = [x - ix, y - iy];
  const slope = (cx: number, cy: number) => {
    const direction = hash32(ix + cx, iy + cy, seed) >>> 28;
    return DIRECTIONS_X[direction] * (dx - cx) + DIRECTIONS_Y[direction] * (dy - cy);
  };
  const [u, v] = [fade(dx), fade(dy)];
  const top = slope(0, 0) + (slope(1, 0) - slope(0, 0)) * u;
  return 1.5 * (top + (slope(0, 1) + (slope(1, 1) - slope(0, 1)) * u - top) * v);
}

export interface Layers {
  /** How many sizes of noise are laid on each other, each half as wide: 5 unless told. */
  octaves?: number;
  /** How much weaker each is than the one before: 0.5 unless told. */
  gain?: number;
  /** How many times taller than wide the cells are: 1 unless told. */
  tall?: number;
  /** Folded at its middle: "ridge" makes sharp crests, "billow" round bumps with creases between. */
  fold?: "ridge" | "billow";
}

/**
 * Noise of many sizes at the points of a grid, from about -1 to 1: from cells of `cell` pixels of the field down,
 * each half as wide and weaker. The sizes too fine for the grid to show are left out, fading as they near it, so a
 * coarser picture of the same ground is the same ground with less in it.
 */
export function layers(grid: Grid, cell: number, seed: number, options: Layers = {}) {
  const { octaves = 5, gain = 0.5, tall = 1, fold } = options;
  const out = new Float32Array(grid.cols * grid.rows);
  // Folded noise creases where the noise is nought, which it is at every corner of its cells: the creases would
  // draw the grid. So each size is folded around a part of the size before it, which is nought elsewhere
  let one = fold ? new Float32Array(out.length) : out;
  let before = fold ? new Float32Array(out.length) : out;
  let [size, amplitude, total] = [cell, 1, 0];
  for (let octave = 0; octave < octaves; octave++, size /= 2, amplitude *= gain) {
    total += amplitude;
    const shown = clamp01(Math.min(size, size * tall) / grid.step - 1);
    if (shown <= 0) continue;
    if (!fold) {
      addNoise(grid, size, size * tall, seed + octave * 31, amplitude * shown, out);
      continue;
    }
    one.fill(0);
    addNoise(grid, size, size * tall, seed + octave * 31, 1, one);
    const sign = fold === "ridge" ? 1 : -1;
    for (let at = 0; at < out.length; at++) {
      const value = one[at] + before[at] * 0.4;
      out[at] += sign * amplitude * shown * (0.55 - 2 * (value < 0 ? -value : value));
    }
    [one, before] = [before, one];
  }
  for (let at = 0; at < out.length; at++) out[at] /= total;
  return out;
}

/** Noise of many sizes at one point (as layers, without the folding). */
export function layersAt(x: number, y: number, cell: number, seed: number, octaves = 3) {
  let [size, amplitude, total, sum] = [cell, 1, 0, 0];
  for (let octave = 0; octave < octaves; octave++, size /= 2, amplitude *= 0.5) {
    sum += amplitude * noiseAt(x / size, y / size, seed + octave * 31);
    total += amplitude;
  }
  return sum / total;
}

/** For each point of a grid, the cell it is in: see cells. */
export interface Cells {
  /** How far the point is from the middle of its cell, and from the nearest edge of the cell, in cells. */
  near: Float32Array;
  edge: Float32Array;
  /** From the middle of the cell to the point, in cells. */
  dx: Float32Array;
  dy: Float32Array;
  /** A whole number that looks random for the cell. */
  id: Uint32Array;
}

/**
 * Cuts the field into cells around points scattered one to a square of `cell` pixels of the field (the cells of
 * Voronoi): what pebbles, cushions of moss and the plates of cracked clay are made from. With `bendX` and `bendY`
 * (in pixels of the field, at most `reach`) each point is looked up a little aside, which bends the straight edges.
 */
export function cells(
  grid: Grid,
  cell: number,
  seed: number,
  bendX?: Float32Array,
  bendY?: Float32Array,
  reach = 0
): Cells {
  const { x0, y0, step, cols, rows } = grid;
  const margin = 1 + Math.ceil(reach / cell);
  const firstX = Math.floor(x0 / cell) - margin;
  const firstY = Math.floor(y0 / cell) - margin;
  const across = Math.floor((x0 + (cols - 1) * step) / cell) + margin - firstX + 1;
  const down = Math.floor((y0 + (rows - 1) * step) / cell) + margin - firstY + 1;
  // Whole numbers of cells from the first one, which differs from patch to patch: kept exactly, so that a point is
  // the same in every patch it is painted in
  const px = new Float64Array(across * down);
  const py = new Float64Array(across * down);
  for (let cy = 0; cy < down; cy++) {
    for (let cx = 0; cx < across; cx++) {
      const roll = hash32(firstX + cx, firstY + cy, seed);
      px[cy * across + cx] = cx + 0.08 + ((roll & 0xffff) / 65536) * 0.84;
      py[cy * across + cx] = cy + 0.08 + ((roll >>> 16) / 65536) * 0.84;
    }
  }
  const size = cols * rows;
  const result: Cells = {
    near: new Float32Array(size),
    edge: new Float32Array(size),
    dx: new Float32Array(size),
    dy: new Float32Array(size),
    id: new Uint32Array(size)
  };
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const at = j * cols + i;
      const x = (x0 + i * step + (bendX ? bendX[at] : 0)) / cell - firstX;
      const y = (y0 + j * step + (bendY ? bendY[at] : 0)) / cell - firstY;
      const cx = Math.min(across - 2, Math.max(1, Math.floor(x)));
      const cy = Math.min(down - 2, Math.max(1, Math.floor(y)));
      let [best, second, bx, by, sx, sy, which] = [9, 9, 0, 0, 0, 0, 0];
      for (let ny = cy - 1; ny <= cy + 1; ny++) {
        for (let nx = cx - 1; nx <= cx + 1; nx++) {
          const k = ny * across + nx;
          const [ex, ey] = [x - px[k], y - py[k]];
          const distance = ex * ex + ey * ey;
          if (distance < best) {
            [second, sx, sy] = [best, bx, by];
            [best, bx, by, which] = [distance, ex, ey, k];
          } else if (distance < second) [second, sx, sy] = [distance, ex, ey];
        }
      }
      result.near[at] = Math.sqrt(best);
      // How far to the line half-way between the two nearest middles
      const apart = Math.sqrt((bx - sx) * (bx - sx) + (by - sy) * (by - sy));
      result.edge[at] = apart > 0 ? (second - best) / (2 * apart) : 0;
      result.dx[at] = bx;
      result.dy[at] = by;
      result.id[at] = hash32(firstX + (which % across), firstY + Math.floor(which / across), seed + 7);
    }
  }
  return result;
}

/** Where the light comes from: the upper left, and towards the viewer, as on the stones and the tanks. */
const LIGHT = [-0.48, -0.62, 0.62];

/**
 * How much light falls on each point of a relief (heights in pixels of the field, `steep` times as steep), against a
 * level one: 1 where it is level, more where it leans to the light, less where it leans away.
 */
export function lightOn(grid: Grid, heights: Float32Array, steep = 1) {
  const { cols, rows, step } = grid;
  const light = new Float32Array(cols * rows);
  const scale = steep / (2 * step);
  for (let j = 0; j < rows; j++) {
    const [up, down] = [j > 0 ? -cols : 0, j < rows - 1 ? cols : 0];
    for (let i = 0; i < cols; i++) {
      const at = j * cols + i;
      const [left, right] = [i > 0 ? -1 : 0, i < cols - 1 ? 1 : 0];
      const dx = (heights[at + right] - heights[at + left]) * scale * (left && right ? 1 : 2);
      const dy = (heights[at + down] - heights[at + up]) * scale * (up && down ? 1 : 2);
      const lit = (-dx * LIGHT[0] - dy * LIGHT[1] + LIGHT[2]) / Math.sqrt(dx * dx + dy * dy + 1);
      light[at] = (lit < 0 ? 0 : lit) / LIGHT[2];
    }
  }
  return light;
}
