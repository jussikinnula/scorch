/**
 * The wet ground of a storm (issue 274), our own: in the rain the top of the dirt gets a thin wet layer, a pixel of
 * the original deep, that grows in a shower, is wetter in a heavier rain and dries slowly after it. It is only drawn:
 * no water collects, and the dirt, the tanks and the shots are as before. How wet the ground is comes from the
 * showers (storm.ts), which come from the seed of the round and the clock, so every screen sees the same; where it is
 * wet is read from the terrain on every frame, so it follows new craters, falling dirt and digging.
 */
import type { FieldState } from "../../shared/protocol";
import { ORIGINAL_SCALE } from "../../shared/sim/shots";
import type { Terrain } from "../../shared/sim/terrain";

/** How wet the ground gets in a light, a medium and a heavy shower, from 0 to 1, by the strength of the rain. */
export const WET_LIGHT = 0.45;
export const WET_HEAVY = 1;
/** How fast the ground gets wet in the rain and dries after it: about two thirds of the way in this many seconds. */
export const WETTING = 8;
export const DRYING = 45;
/** How far back the clock is followed to tell how wet the ground is, and in steps of how many seconds. */
const MEMORY = 4 * DRYING;
const STEP = 1;

/** How much rain falls at a time and how hard, as the showers of storm.ts give them. */
export type RainAt = (time: number) => { level: number; strength: number };

/** How wet the rain at a moment would make the ground, from 0 to 1. */
export const wetTarget = ({ level, strength }: { level: number; strength: number }) =>
  level * (WET_LIGHT + ((WET_HEAVY - WET_LIGHT) * Math.min(2, Math.max(0, strength))) / 2);

/**
 * How wet the ground is at a time (milliseconds), from 0 to 1: the rain of the last few minutes followed in steps of
 * a second, at the same points of the clock on every screen, getting wetter quickly towards how wet the rain makes it
 * and drying slowly when the rain eases.
 */
export function wetness(rainAt: RainAt, time: number) {
  const seconds = time / 1000;
  const last = Math.floor(seconds / STEP) * STEP;
  let wet = 0;
  const towards = (wet: number, target: number, span: number) =>
    wet + (target - wet) * (1 - Math.exp(-span / (target > wet ? WETTING : DRYING)));
  for (let at = last - MEMORY; at < last; at += STEP) wet = towards(wet, wetTarget(rainAt(at * 1000)), STEP);
  // The part of a step since the last whole one, so that it changes smoothly from a frame to the next
  return towards(wet, wetTarget(rainAt(last * 1000)), seconds - last);
}

/** How the wet layer looks, while its looks are tried on the page #/storm. */
export type WetLook = "none" | "dark" | "sheen" | "sky";

/** The heights of the top of a piece of dirt at the edges of its column, as the dirt is drawn (Field.tsx). */
type Surface = (terrain: Terrain, x: number, top: number, bottom: number) => [number, number];

/**
 * The outline of the wet layer: a band a pixel of the original deep under the top of the dirt of each column, as
 * smoothed as the dirt is drawn, and no deeper than the dirt. Only the top of the dirt is wet, where the rain falls:
 * not under an overhang. Columns side by side are one shape, so that no seam shows between them.
 */
function wetOutline(context: Path2D, terrain: Terrain, height: number, surface: Surface) {
  const depth = ORIGINAL_SCALE;
  let lower: [number, number][] = [];
  const close = () => {
    for (let i = lower.length - 1; i >= 0; i--) context.lineTo(lower[i][0], lower[i][1]);
    context.closePath();
    lower = [];
  };
  terrain.forEach((column, x) => {
    if (column.length < 2 || column[0] >= height) {
      if (lower.length > 0) close();
      return;
    }
    const [top, bottom] = [column[0], column[1]];
    const [left, right] = surface(terrain, x, top, bottom);
    if (lower.length === 0) context.moveTo(x, left);
    else context.lineTo(x, left);
    context.lineTo(x + 1, right);
    lower.push([x, Math.min(bottom, left + depth)], [x + 1, Math.min(bottom, right + depth)]);
  });
  if (lower.length > 0) close();
}

/** The top edge of the wet layer alone, for its sheen. */
function sheenLine(context: Path2D, terrain: Terrain, height: number, surface: Surface) {
  let drawing = false;
  terrain.forEach((column, x) => {
    if (column.length < 2 || column[0] >= height) {
      drawing = false;
      return;
    }
    const [left, right] = surface(terrain, x, column[0], column[1]);
    if (drawing) context.lineTo(x, left);
    else context.moveTo(x, left);
    context.lineTo(x + 1, right);
    drawing = true;
  });
}

/** The shapes of the wet layer and of its sheen, made once for each terrain: the terrain is new when the dirt changes. */
const shapes = new WeakMap<Terrain, { band: Path2D; sheen: Path2D }>();

function shapesOf(terrain: Terrain, height: number, surface: Surface) {
  const made = shapes.get(terrain);
  if (made) return made;
  const [band, sheen] = [new Path2D(), new Path2D()];
  wetOutline(band, terrain, height, surface);
  sheenLine(sheen, terrain, height, surface);
  shapes.set(terrain, { band, sheen });
  return { band, sheen };
}

/**
 * Draws the wet layer on the top of the dirt, in pixels of the field, as wet as `wet` (0 to 1): darker, as wet dirt
 * is, and with sheen, a faint pale line of light on its very top, or sky, the dark of it tinted by the blue of the
 * sky that it mirrors. pixel is a pixel of the screen in pixels of the field.
 */
export function drawWetGround(
  context: CanvasRenderingContext2D,
  field: Pick<FieldState, "terrain" | "height">,
  wet: number,
  look: WetLook,
  pixel: number,
  surface: Surface
) {
  if (look === "none" || wet <= 0.01 || typeof Path2D === "undefined") return;
  const { band, sheen } = shapesOf(field.terrain, field.height, surface);
  context.save();
  context.fillStyle = look === "sky" ? `rgba(8, 8, 70, ${0.42 * wet})` : `rgba(0, 0, 0, ${0.32 * wet})`;
  context.fill(band);
  if (look !== "dark") {
    // Half a pixel of the screen down, so that the line lies on the dirt and not on the sky
    context.translate(0, pixel / 2);
    context.strokeStyle = `rgba(205, 215, 255, ${0.3 * wet})`;
    context.lineWidth = pixel;
    context.lineJoin = "round";
    context.stroke(sheen);
  }
  context.restore();
}
