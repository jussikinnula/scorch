/**
 * The wet ground of a storm (issue 274), our own: under the Stormy sky, drops of rain tint pixels of the original on
 * the top of the dirt bluish here and there, and each speck fades slowly away. A heavier shower makes more of them, a
 * light one fewer, and none fall between the showers. It is only drawn: no water collects, and the dirt, the tanks
 * and the shots are as before. Where and when a drop lands comes from the seed of the round and the clock, in ticks of
 * a quarter of a second, so every screen sees the same specks. A speck keeps its column and is drawn on the top of
 * the dirt there as it is now, so it follows new craters, falling dirt and digging.
 */
import type { FieldState } from "../../shared/protocol";
import { createRandom } from "../../shared/sim/random";
import { ORIGINAL_SCALE } from "../../shared/sim/shots";
import type { Terrain } from "../../shared/sim/terrain";

/** How much rain falls at a time and how hard, as the showers of storm.ts give them. */
export type RainAt = (time: number) => { level: number; strength: number };

/** The heights of the top of a piece of dirt at the edges of its column, as the dirt is drawn (Field.tsx). */
export type Surface = (terrain: Terrain, x: number, top: number, bottom: number) => [number, number];

/** The clock of the specks: drops land in ticks of this many milliseconds. */
export const SPECK_TICK = 250;
/** How fast a speck fades: to about a third in this many seconds. It is no longer drawn after a few times this. */
export const SPECK_FADE = 12;
const SPECK_LIFE = 4 * SPECK_FADE;
/**
 * How many drops land on each pixel of the original of the top of the dirt in a second, in full light and in full
 * heavy rain: with SPECK_FADE, about a tenth of the surface is speckled in a light shower and nearly half in a heavy
 * one.
 */
export const SPECKS_LIGHT = 0.008;
export const SPECKS_HEAVY = 0.05;

/** A speck: its column of pixels of the original, and the tick it landed in. */
export interface Speck {
  column: number;
  tick: number;
}

/** How many columns of pixels of the original a field has for specks. */
export const speckColumns = (width: number) => Math.ceil(width / ORIGINAL_SCALE);

/** How many drops land on a pixel of the original in a second, by how much rain falls and how hard. */
export const speckRate = ({ level, strength }: { level: number; strength: number }) =>
  level * (SPECKS_LIGHT + ((SPECKS_HEAVY - SPECKS_LIGHT) * Math.min(2, Math.max(0, strength))) / 2);

/** The drops of a tick: the same for a round and a tick on every screen. */
export function specksOf(seed: number, rainAt: RainAt, tick: number, columns: number): Speck[] {
  const random = createRandom(Math.imul(seed, 0x9e3779b1) ^ Math.imul(tick, 0x85ebca6b));
  const expected = (speckRate(rainAt(tick * SPECK_TICK)) * columns * SPECK_TICK) / 1000;
  const count = Math.floor(expected) + (random() < expected % 1 ? 1 : 0);
  return Array.from({ length: count }, () => ({ column: Math.floor(random() * columns), tick }));
}

/** The specks that are still seen, kept between frames, and the round (its seed) and the tick they are of. */
export interface SpeckMemo {
  seed?: number;
  last?: number;
  specks: Speck[];
}

/**
 * The specks still seen at a time (milliseconds), and its tick. The ticks since the last frame are added and those
 * faded away dropped, so a frame follows only what is new; a screen that just came in follows the last SPECK_LIFE
 * seconds, and sees the same specks as one that watched all along.
 */
export function specksAt(seed: number, rainAt: RainAt, time: number, columns: number, memo: SpeckMemo) {
  const tick = Math.floor(time / SPECK_TICK);
  const first = tick - Math.ceil((SPECK_LIFE * 1000) / SPECK_TICK);
  const known = memo.seed === seed && memo.last !== undefined && memo.last <= tick;
  const from = known ? Math.max(first, memo.last! + 1) : first;
  if (!known || from === first) memo.specks = [];
  for (let at = from; at <= tick; at++) memo.specks.push(...specksOf(seed, rainAt, at, columns));
  if (memo.specks.length > 0 && memo.specks[0].tick < first)
    memo.specks = memo.specks.filter((speck) => speck.tick >= first);
  memo.seed = seed;
  memo.last = tick;
  return { tick, specks: memo.specks };
}

/** How many shades of fading the specks are drawn in, a shape for each, so that only a few shapes are filled. */
const SHADES = 12;
/** The blue of a fresh speck laid over the dirt, and how much of it: our own values, chosen on a trial page. */
const SPECK_COLOUR = "70, 110, 255";
const SPECK_STRONGEST = 0.95;

/** How much of its blue a speck has left when it is `age` seconds old, in a shade from 0 (none) to SHADES. */
export const speckShade = (age: number) => Math.round(Math.exp(-age / SPECK_FADE) * SHADES);

/** Adds a pixel of the original under the top of the dirt of the columns of a speck. */
function speckShape(path: Path2D, terrain: Terrain, height: number, column: number, surface: Surface) {
  for (let x = column * ORIGINAL_SCALE; x < (column + 1) * ORIGINAL_SCALE; x++) {
    const pieces = terrain[x];
    if (!pieces || pieces.length < 2 || pieces[0] >= height) continue;
    const [left, right] = surface(terrain, x, pieces[0], pieces[1]);
    const below = (y: number) => Math.min(pieces[1], y + ORIGINAL_SCALE);
    path.moveTo(x, left);
    path.lineTo(x + 1, right);
    path.lineTo(x + 1, below(right));
    path.lineTo(x, below(left));
    path.closePath();
  }
}

/** Draws specks on the top of the dirt, in pixels of the field, each faded from its tick to the tick of now. */
export function drawSpecks(
  context: CanvasRenderingContext2D,
  field: Pick<FieldState, "terrain" | "height">,
  specks: Speck[],
  tick: number,
  surface: Surface
) {
  if (typeof Path2D === "undefined") return;
  const shades = Array.from({ length: SHADES }, () => new Path2D());
  for (const speck of specks) {
    const shade = speckShade(((tick - speck.tick) * SPECK_TICK) / 1000) - 1;
    if (shade >= 0) speckShape(shades[shade], field.terrain, field.height, speck.column, surface);
  }
  shades.forEach((path, shade) => {
    context.fillStyle = `rgba(${SPECK_COLOUR}, ${(SPECK_STRONGEST * (shade + 1)) / SHADES})`;
    context.fill(path);
  });
}

/**
 * How many strips the field is cut into across for fading the specks: each tick, one strip is drawn anew with its
 * specks as faded as they now are, so every strip is drawn anew every STRIPS ticks (two seconds). A speck so fades in
 * steps of two seconds, which cannot be told from a smooth fade as slow as SPECK_FADE, and no frame draws all of them.
 */
export const STRIPS = 8;

/** The columns of a strip, from the first to before the last. */
export const stripColumns = (strip: number, columns: number) =>
  [Math.floor((strip * columns) / STRIPS), Math.floor(((strip + 1) * columns) / STRIPS)] as const;

/**
 * What the layer of the specks drawn at tick `last` needs to be brought to tick `tick`: drawn whole ("whole"), when
 * it is new or more than a round of the strips behind, or the ticks to bring it through, a strip each.
 */
export function wetSteps(last: number | null, tick: number): "whole" | number[] {
  if (last === null || tick < last || tick - last >= STRIPS) return "whole";
  return Array.from({ length: tick - last }, (_, i) => last + 1 + i);
}

/** The background with the specks on it, kept for a canvas, the background it was drawn on and the tick it is of. */
export interface WetLayer {
  picture: HTMLCanvasElement;
  of: HTMLCanvasElement;
  tick: number;
}

/**
 * The background of the field (the sky and the dirt) with the specks drawn on it, or the background itself where
 * there are none. Drawing the specks on every frame would cost a phone that draws without its graphics chip frames, so
 * they are drawn into a canvas of their own (layer, given back), copied in the place of the background: each tick
 * the new specks are added to it and one strip of it is drawn anew to fade its specks (wetSteps), and it is drawn
 * whole only when the dirt or the size of the canvas changes.
 */
export function wetGroundOver(
  background: HTMLCanvasElement,
  layer: WetLayer | null,
  field: Pick<FieldState, "terrain" | "width" | "height">,
  layout: { scale: number; left: number; top: number },
  specks: Speck[],
  tick: number,
  surface: Surface
): { picture: HTMLCanvasElement; layer: WetLayer | null } {
  if (specks.length === 0 || typeof document === "undefined") return { picture: background, layer: null };
  const steps = layer && layer.of === background ? wetSteps(layer.tick, tick) : "whole";
  if (steps !== "whole" && steps.length === 0) return { picture: layer!.picture, layer };
  const picture = layer?.picture ?? document.createElement("canvas");
  if (picture.width !== background.width || picture.height !== background.height) {
    picture.width = background.width;
    picture.height = background.height;
  }
  const context = picture.getContext("2d");
  if (!context) return { picture: background, layer: null };
  const inField = () => context.setTransform(layout.scale, 0, 0, layout.scale, layout.left, layout.top);
  context.save();
  if (steps === "whole") {
    context.globalCompositeOperation = "copy";
    context.drawImage(background, 0, 0);
    context.globalCompositeOperation = "source-over";
    inField();
    drawSpecks(context, field, specks, tick, surface);
    context.restore();
    return { picture, layer: { picture, of: background, tick } };
  }
  const columns = speckColumns(field.width);
  const drawn: (readonly [number, number])[] = [];
  for (const step of steps) {
    // The strip of this tick drawn anew, at whole pixels of the canvas, from the background up
    const [from, to] = stripColumns(step % STRIPS, columns);
    const x = (column: number) => Math.round(layout.left + column * ORIGINAL_SCALE * layout.scale);
    const [left, width] = [x(from), x(to) - x(from)];
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    if (width > 0) context.drawImage(background, left, 0, width, picture.height, left, 0, width, picture.height);
    context.beginPath();
    context.rect(left, 0, width, picture.height);
    context.clip();
    inField();
    // With the specks of the columns beside it too, whose soft edges reach into it
    const near = specks.filter((speck) => speck.column >= from - 1 && speck.column <= to);
    drawSpecks(context, field, near, tick, surface);
    context.restore();
    drawn.push([from, to]);
  }
  // The specks that landed since, outside the strips just drawn
  inField();
  const fresh = specks.filter(
    (speck) => speck.tick > layer!.tick && !drawn.some(([from, to]) => speck.column >= from && speck.column < to)
  );
  drawSpecks(context, field, fresh, tick, surface);
  context.restore();
  return { picture, layer: { picture, of: background, tick } };
}
