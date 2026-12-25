/**
 * The light on the shape of the land (issue 418), our own: the original draws its dirt flat, and the light of the
 * sky (skyLight.ts) is fixed to the field. This follows the surface of the dirt as it is carved: a slope that faces
 * the light is lit, one that turns from it is shaded, the bottom of a valley is a little darker, the dirt grows darker
 * a little the deeper it lies under its surface, and dirt that hangs over open air has a dark underside.
 *
 * It is worked out at the pixels of the field, only for the columns that changed, and laid over the picture of the
 * ground enlarged and smoothed, so that it is soft at every size and costs no more than another picture of the dirt.
 * It is only how the dirt is drawn: the shape of the land, where a shot hits it and the game are as they were.
 */
import { onPicturesLost } from "../lostPictures";
import type { Sky } from "../../shared/protocol";
import type { Terrain } from "../../shared/sim/terrain";

/**
 * The light on the land, in the plane of the field (x to the right, y down): from the left and above, the same side
 * as the light of the tanks (tankPaint.ts). It is lower than theirs, so that a slope that faces it gets more light
 * than flat ground does, and the side of the light is seen.
 */
export const LAND_LIGHT = (() => {
  const [x, y] = [-0.68, -0.73];
  const length = Math.hypot(x, y);
  return [x / length, y / length] as const;
})();

/** How much of the light is there wherever the sky reaches, whichever way the surface faces. */
const AMBIENT = 0.4;

/** How strongly the shape of the land is lit under each sky: our own values. Diffuse light shows less of it. */
export const SURFACE_LIGHT_STRENGTH: Record<Sky, number> = {
  shaded: 1,
  plain: 1,
  sunset: 0.85,
  stars: 0.6,
  black: 0.5,
  storm: 0.55,
  cavern: 0.6
};

/** How much the light of a slope is made stronger, as the soft light it is laid with keeps it gentle. */
const SLOPE_GAIN = 1.6;

/** How many columns on each side a column looks at to tell whether it lies in a valley. */
const VALLEY_REACH = 6;
/**
 * Over how many columns on each side the light is smoothed across: a column at the edge of a step is lit quite
 * otherwise than the one beside it, which showed as a narrow upright streak.
 */
const SMOOTHING = 2;
/** How many columns on each side the light of a column depends on: a change there changes its light. */
export const SURFACE_LIGHT_REACH = VALLEY_REACH + SMOOTHING;
/** The slope of a column is taken over so many columns on each side, which smooths the steps of single columns. */
const SLOPE_REACH = 3;
/**
 * How deep under the surface the light of a slope reaches, in pixels of the field. Deep and fading smoothly, with no
 * lit line on the edge: a narrow band and a light edge were tried in issue 275 and looked like a bevel.
 */
const SLOPE_DEPTH = 40;
/** How much darker the dirt is deep under its surface, as a share of the soft light that darkens it fully. */
const DEEP_DARK = 0.2;
/** At what depth under the surface, in pixels of the field, the dirt is as dark as it gets. */
const DEEP_DEPTH = 90;
/** How dark the bottom of a valley is, and how deep a valley has to be for that, in pixels of the field. */
const VALLEY_DARK = 0.3;
const VALLEY_DEPTH = 14;
/** How dark the underside of dirt over open air is, and how far up it reaches, in pixels of the field. */
const UNDER_DARK = 0.55;
const UNDER_DEPTH = 8;
/** At most so much lighter or darker, of the soft light. */
const MOST = 0.9;

/**
 * The surface of the dirt of a column next to a piece of dirt from `top` to `bottom`: the top of the piece of the
 * column that lies beside it, or null where there is none.
 */
function surfaceNear(column: number[] | undefined, top: number, bottom: number) {
  if (!column) return null;
  for (let i = 0; i + 1 < column.length; i += 2) {
    if (column[i + 1] <= top) continue;
    return column[i] < bottom ? column[i] : null;
  }
  return null;
}

/** How much more or less light a surface with a slope (pixels down for one to the right) gets than flat ground. */
export function slopeLight(slope: number) {
  const length = Math.hypot(slope, 1);
  const facing = Math.max(0, (slope * LAND_LIGHT[0] - LAND_LIGHT[1]) / length);
  const flat = AMBIENT + (1 - AMBIENT) * -LAND_LIGHT[1];
  return (AMBIENT + (1 - AMBIENT) * facing) / flat - 1;
}

/**
 * How much lighter (above 0) or darker (below 0) each pixel of a column is drawn, from -1 to 1, written to `out`
 * (one value for each pixel from the top of the field down; what is not dirt is 0). `strength` is that of the sky.
 */
export function columnShade(terrain: Terrain, x: number, height: number, strength: number, out: Float32Array) {
  out.fill(0);
  const column = terrain[x];
  for (let i = 0; i + 1 < column.length; i += 2) {
    const [top, bottom] = [column[i], column[i + 1]];
    const from = Math.max(0, Math.floor(top));
    const to = Math.min(height, Math.ceil(bottom));
    // The roof of a cavern has no surface to the sky, only its underside
    const open = top > 0;
    let slopeShade = 0;
    let valley = 0;
    if (open) {
      // The slope: fitted to the surfaces beside this one, as a pixel of the original is two columns wide and a slope
      // taken from single columns would go in steps
      let [sum, squares] = [0, 0];
      for (let d = -SLOPE_REACH; d <= SLOPE_REACH; d++) {
        const near = d === 0 ? top : surfaceNear(terrain[x + d], top, bottom);
        if (near === null) continue;
        sum += d * (near - top);
        squares += d * d;
      }
      slopeShade = squares > 0 ? slopeLight(sum / squares) : 0;
      // The valley: how far this column lies under the mean of those around it
      let [around, count] = [0, 0];
      for (let d = 1; d <= VALLEY_REACH; d++) {
        for (const side of [x - d, x + d]) {
          const near = surfaceNear(terrain[side], top, bottom);
          if (near === null) continue;
          around += near;
          count++;
        }
      }
      if (count > 0) valley = Math.max(0, Math.min(1, (top - around / count) / VALLEY_DEPTH));
    }
    // Dirt that rests on the bottom of the field has no underside to be seen
    const under = bottom < height;
    for (let y = from; y < to; y++) {
      let shade = 0;
      if (open) {
        const depth = y + 0.5 - top;
        const near = Math.max(0, 1 - depth / SLOPE_DEPTH);
        shade += (SLOPE_GAIN * slopeShade - VALLEY_DARK * valley) * near * near * (3 - 2 * near) * strength;
        shade -= DEEP_DARK * Math.min(1, depth / DEEP_DEPTH);
      }
      if (under) {
        const near = Math.max(0, 1 - (bottom - y - 0.5) / UNDER_DEPTH);
        shade -= UNDER_DARK * near * near * strength;
      }
      out[y] = Math.max(-MOST, Math.min(MOST, shade));
    }
  }
  return out;
}

/** The light of the land of a field, kept to be worked out again only where the dirt changes. */
export interface FieldShade {
  width: number;
  height: number;
  strength: number;
  /** The light of each pixel before it is smoothed across, a column after another. */
  raw: Float32Array;
  /** The picture of it, smoothed: white where it is lighter, black where it is darker, as strong as it is seen. */
  data: Uint8ClampedArray;
  of: Terrain | null;
}

/** The light of the land of a field, none of it worked out yet; `data` is where its picture goes, if given. */
export const fieldShade = (
  width: number,
  height: number,
  sky: Sky,
  data = new Uint8ClampedArray(width * height * 4)
): FieldShade => ({
  width,
  height,
  strength: SURFACE_LIGHT_STRENGTH[sky],
  raw: new Float32Array(width * height),
  data,
  of: null
});

/**
 * The columns that have to be worked out again, from the terrain they were last worked out for: those that changed
 * and those whose light depends on them. All of them when there was none.
 */
export function changedColumns(of: Terrain | null, terrain: Terrain): [number, number] | null {
  if (!of || of.length !== terrain.length) return [0, terrain.length];
  let [first, end] = [terrain.length, 0];
  for (let x = 0; x < terrain.length; x++) {
    if (of[x] === terrain[x]) continue;
    first = Math.min(first, x);
    end = x + 1;
  }
  if (first >= end) return null;
  return [Math.max(0, first - SURFACE_LIGHT_REACH), Math.min(terrain.length, end + SURFACE_LIGHT_REACH)];
}

/** Works out the light of the columns that changed since the last time; returns them, or null when none did. */
export function updateShade(shade: FieldShade, terrain: Terrain) {
  const span = changedColumns(shade.of, terrain);
  shade.of = terrain;
  if (!span) return null;
  const { width, height, raw, data } = shade;
  for (let x = span[0]; x < span[1]; x++)
    columnShade(terrain, x, height, shade.strength, raw.subarray(x * height, (x + 1) * height));
  // Smoothed across, from the columns beside, as far as there are any
  for (let x = span[0]; x < span[1]; x++) {
    const [from, to] = [Math.max(0, x - SMOOTHING), Math.min(width - 1, x + SMOOTHING)];
    for (let y = 0; y < height; y++) {
      let sum = 0;
      for (let c = from; c <= to; c++) sum += raw[c * height + y];
      const value = sum / (to - from + 1);
      const at = (y * width + x) * 4;
      data[at] = data[at + 1] = data[at + 2] = value > 0 ? 255 : 0;
      data[at + 3] = Math.round(Math.abs(value) * 255);
    }
  }
  return span;
}

interface Lit {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  pixels: ImageData;
  shade: FieldShade;
}

/** The light of the land of the fields drawn lately, by their size and sky: a page draws one field at a time. */
const lights = new Map<string, Lit>();
onPicturesLost(() => lights.clear());

/**
 * The light of the land of a field as a picture of its pixels, to be laid over the ground with "soft-light". Only
 * the columns that changed since it was last asked for are worked out again. Null where the canvas cannot be drawn on.
 */
export function surfaceLight(terrain: Terrain, width: number, height: number, sky: Sky) {
  const key = `${width}x${height} ${sky}`;
  let lit = lights.get(key);
  if (!lit) {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [width, height];
    const context = canvas.getContext("2d");
    if (!context) return null;
    const pixels = context.createImageData(width, height);
    lit = { canvas, context, pixels, shade: fieldShade(width, height, sky, pixels.data) };
    if (lights.size > 1) lights.delete(lights.keys().next().value!);
    lights.set(key, lit);
  }
  const span = updateShade(lit.shade, terrain);
  if (span) lit.context.putImageData(lit.pixels, 0, 0, span[0], 0, span[1] - span[0], height);
  return lit.canvas;
}
