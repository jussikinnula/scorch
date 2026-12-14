/**
 * Blue specks of rain on the ground of a storm (issue 274), our own, tried on the page #/storm beside the wet band
 * (wetGround.ts): in the rain, drops tint pixels of the original on the top of the dirt bluish here and there, and
 * each speck fades slowly away. A heavier rain makes more of them, a light one fewer. It is only drawn: nothing in
 * the simulation changes. Where and when a drop lands comes from the seed of the round and the clock, in ticks of a
 * quarter of a second, so every screen sees the same specks; a speck keeps its column and is drawn on the top of
 * the dirt there as it is now, so it follows new craters, falling dirt and digging.
 */
import type { FieldState } from "../../shared/protocol";
import { createRandom } from "../../shared/sim/random";
import { ORIGINAL_SCALE } from "../../shared/sim/shots";
import type { Terrain } from "../../shared/sim/terrain";
import type { RainAt, Surface } from "./wetGround";

/** The clock of the specks: drops land in ticks of this many milliseconds, and the specks are drawn again each tick. */
export const SPECK_TICK = 250;
/**
 * How many ticks go between the times the specks are drawn anew, faded: in between, only the specks of the new ticks
 * are added, as drawing all of them four times a second cost a slow phone frames. A speck then fades in steps of
 * two seconds, which cannot be told from a smooth fade as slow as SPECK_FADE.
 */
export const SPECK_REDRAW = 8;
/** How fast a speck fades: to about a third in this many seconds, and it is gone after a few times this. */
export const SPECK_FADE = 12;
const SPECK_LIFE = 4 * SPECK_FADE;
/**
 * How many drops land on each pixel of the original of the top of the dirt in a second, in full light and heavy
 * rain: with SPECK_FADE, about a tenth of the surface is speckled in a light shower and nearly half in a heavy one.
 */
export const SPECKS_LIGHT = 0.008;
export const SPECKS_HEAVY = 0.05;
/** How many of the drops soak a pixel deeper as well (the look "deep"). */
const DEEPER = 0.4;

/** A speck: its column of pixels of the original, the tick it landed in, and whether it soaked a pixel deeper too. */
export interface Speck {
  column: number;
  tick: number;
  deep: boolean;
}

/** How many drops land on a pixel of the original in a second, by how much rain falls and how hard. */
export const speckRate = ({ level, strength }: { level: number; strength: number }) =>
  level * (SPECKS_LIGHT + ((SPECKS_HEAVY - SPECKS_LIGHT) * Math.min(2, Math.max(0, strength))) / 2);

/** The drops of a tick: the same for a round and a tick on every screen. */
export function specksOf(seed: number, rainAt: RainAt, tick: number, columns: number): Speck[] {
  const random = createRandom(Math.imul(seed, 0x9e3779b1) ^ Math.imul(tick, 0x85ebca6b));
  const expected = (speckRate(rainAt(tick * SPECK_TICK)) * columns * SPECK_TICK) / 1000;
  const count = Math.floor(expected) + (random() < expected % 1 ? 1 : 0);
  return Array.from({ length: count }, () => ({
    column: Math.floor(random() * columns),
    tick,
    deep: random() < DEEPER
  }));
}

/** The specks that are still seen, kept between frames: key names the rain (the seed, or a trial of it). */
export interface SpeckMemo {
  key: string;
  of?: string;
  last?: number;
  specks: Speck[];
}

/**
 * The specks still seen at a time (milliseconds), with the tick of the time. The ticks since the last frame are
 * added and those faded away dropped, so a frame only follows what is new.
 */
export function specksAt(seed: number, rainAt: RainAt, time: number, columns: number, memo: SpeckMemo) {
  const tick = Math.floor(time / SPECK_TICK);
  const first = tick - Math.ceil((SPECK_LIFE * 1000) / SPECK_TICK);
  let from = memo.of === memo.key && memo.last !== undefined && memo.last <= tick ? memo.last + 1 : first;
  if (from < first) from = first;
  if (from === first) memo.specks = [];
  for (let at = from; at <= tick; at++) memo.specks.push(...specksOf(seed, rainAt, at, columns));
  if (memo.specks.length > 0 && memo.specks[0].tick < first) memo.specks = memo.specks.filter((s) => s.tick >= first);
  memo.of = memo.key;
  memo.last = tick;
  return { tick, specks: memo.specks };
}

/** How the specks look: on the top pixel only, also a pixel deeper, or over a faint dark wet band. */
export type SpeckLook = "specks" | "deep" | "soaked";

/** How many shades of fading the specks are drawn in, a shape for each, so that a frame fills only a few shapes. */
const SHADES = 12;
/** How blue a fresh speck is: the colour laid over the dirt, and how much of it. */
const SPECK_COLOUR = "70, 110, 255";
const SPECK_STRONGEST = 0.6;
/** How dark the faint wet band under the specks is at its wettest (the look "soaked"). */
const BAND_DARK = 0.18;

/** Adds a pixel of the original under the top of the dirt of the columns of a speck, `down` pixels of it down. */
function speckShape(path: Path2D, terrain: Terrain, height: number, column: number, down: number, surface: Surface) {
  for (let x = column * ORIGINAL_SCALE; x < (column + 1) * ORIGINAL_SCALE; x++) {
    const pieces = terrain[x];
    if (!pieces || pieces.length < 2 || pieces[0] >= height) continue;
    const [left, right] = surface(terrain, x, pieces[0], pieces[1]);
    const at = (y: number, depth: number) => Math.min(pieces[1], y + depth * ORIGINAL_SCALE);
    path.moveTo(x, at(left, down));
    path.lineTo(x + 1, at(right, down));
    path.lineTo(x + 1, at(right, down + 1));
    path.lineTo(x, at(left, down + 1));
    path.closePath();
  }
}

/**
 * Draws the specks on the top of the dirt, in pixels of the field: each fades from its tick to the tick of now.
 * wet (0 to 1) is how wet the ground is, for the faint band of the look "soaked", and strength how much bluer and
 * darker than the faintest they are drawn.
 */
export function drawSpecks(
  context: CanvasRenderingContext2D,
  field: Pick<FieldState, "terrain" | "height">,
  specks: Speck[],
  tick: number,
  look: SpeckLook,
  wet: number,
  surface: Surface,
  band?: Path2D,
  strength = 1
) {
  if (typeof Path2D === "undefined") return;
  if (look === "soaked" && band && wet > 0.01) {
    context.fillStyle = `rgba(0, 0, 0, ${Math.min(0.85, BAND_DARK * strength) * wet})`;
    context.fill(band);
  }
  const shades = Array.from({ length: SHADES }, () => new Path2D());
  for (const speck of specks) {
    const age = ((tick - speck.tick) * SPECK_TICK) / 1000;
    const strength = Math.exp(-age / SPECK_FADE);
    const shade = Math.round(strength * SHADES) - 1;
    if (shade < 0) continue;
    speckShape(shades[shade], field.terrain, field.height, speck.column, 0, surface);
    // Soaked deeper: the pixel under it, fainter
    if (look === "deep" && speck.deep && shade >= 2)
      speckShape(shades[Math.floor(shade / 2)], field.terrain, field.height, speck.column, 1, surface);
  }
  shades.forEach((path, shade) => {
    context.fillStyle = `rgba(${SPECK_COLOUR}, ${(Math.min(0.95, SPECK_STRONGEST * strength) * (shade + 1)) / SHADES})`;
    context.fill(path);
  });
}
