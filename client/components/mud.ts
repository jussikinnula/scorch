/**
 * The wet mud of Liquid Dirt (issue 459), our own: the original shows what Liquid Dirt makes as dry dirt from the first
 * moment. Here the dirt that it makes is wet while it still flows: darker than the dry dirt, with a soft shine of the
 * sky on its top that thins out at its ends, as on a rounded edge. When a column has stopped rising, its mud dries into
 * the dirt of the round over a few seconds. It is only drawn: where the dirt goes, how much of it there is and how long
 * it takes are those of the simulation, and nothing is told for it.
 *
 * Which dirt is the mud is seen from the terrain the screen is told: a column whose ground rises while Liquid Dirt
 * pours out has new mud on it, from the ground as it was before down to where it is now. The mud is drawn over the
 * picture of the dirt, a few shapes for all its columns, and not into the picture, which is kept.
 */
import type { FieldState, ShotState, Sky } from "../../shared/protocol";
import { ceilingOf, groundAt, Terrain } from "../../shared/sim/terrain";
import { findWeapon } from "../../shared/weapons";
import type { Surface } from "./wetGround";

/**
 * How the mud looks, our own values, chosen on a trial page as "Dark and shining" among a glossier, rippling look and
 * one with a wet film running down to it: what the dirt is multiplied with where it is wet, as red, green and blue,
 * how strong the shine of the sky on its top is, from 0 to 1, how deep its sheen reaches, in pixels of the field, and
 * how long it takes to dry when it has stopped, in seconds.
 */
export const MUD_WET: readonly [number, number, number] = [150, 120, 96];
export const MUD_SHINE = 0.5;
const MUD_SHEEN = 2;
export const MUD_DRY = 4;

/**
 * How long a column stays wholly wet after it last rose, in milliseconds: the pour steps come a frame or two apart,
 * so that a column that still fills does not start to dry between them.
 */
export const MUD_FLOWING = 200;
/**
 * How long after the pour was last seen the dirt that rises is still its mud, in milliseconds: the last of it can be
 * told a moment after the shot that poured it is gone.
 */
export const MUD_GRACE = 300;
/** How many times slower the mud dries when less motion is asked for. */
export const MUD_CALM_DRYING = 2.5;
/** How many shades of wetness the mud is drawn in, a shape for each, so that only a few shapes are filled. */
const SHADES = 10;
/** Over how many columns the shine thins out at the ends of the mud, as on a rounded edge. */
export const MUD_EDGE = 6;
/** How deep the bright line of the shine is, in pixels of the field, and how strong the sheen under it is, as a part of it. */
const GLOSS = 1;
const SHEEN = 0.35;
/** How deep under its top the mud is wet, in pixels of the field: the lower half of it half as wet. */
export const MUD_DEPTH = 24;

/** The light of each sky that shines on the wet mud, and how strong it is there: our own values. */
const SKY_SHINE: Record<Sky, { colour: string; strength: number }> = {
  plain: { colour: "236, 246, 255", strength: 1 },
  shaded: { colour: "242, 245, 255", strength: 1 },
  sunset: { colour: "255, 216, 184", strength: 1 },
  storm: { colour: "205, 216, 232", strength: 0.8 },
  stars: { colour: "170, 188, 240", strength: 0.6 },
  black: { colour: "200, 200, 210", strength: 0.5 },
  cavern: { colour: "214, 190, 156", strength: 0.5 }
};

/** A column with mud on it: the ground as it was before the mud came, and when the column last rose (milliseconds). */
export interface MudColumn {
  base: number;
  wetAt: number;
}

/** The mud on the field, followed from frame to frame. */
export interface Mud {
  /** The terrain as it was last seen, and the round it is of (the seed of its scenery). */
  of: Terrain;
  seed?: number;
  /** The columns with mud on them, by their x. */
  columns: Map<number, MudColumn>;
  /** When Liquid Dirt was last seen pouring out (milliseconds). */
  pouredAt: number;
}

/** Whether Liquid Dirt pours out now, of the shots in the air: one of it has landed. */
export const pouring = (shots: readonly ShotState[]) =>
  shots.some((shot) => shot.landed && findWeapon(shot.weapon)?.kind === "liquid");

/**
 * Follows the mud: the columns whose ground rose while Liquid Dirt poured out are wet from then, and those that rose
 * otherwise, or lost their mud, are not. The terrain is only read.
 *
 * @param pours Whether Liquid Dirt pours out now (pouring).
 * @param now The time of the frame, in milliseconds.
 * @param dry How long the mud takes to dry, in seconds (dryingTime).
 */
export function followMud(
  mud: Mud | null,
  field: Pick<FieldState, "terrain" | "height" | "scenery">,
  pours: boolean,
  now: number,
  dry: number
): Mud {
  const { terrain, height } = field;
  const ceiling = field.scenery?.sky === "cavern";
  const seed = field.scenery?.seed;
  // A new round, or another field, has no mud yet: its land is not the dirt of a pour
  const same = mud && mud.seed === seed && mud.of.length === terrain.length;
  const followed: Mud = same ? mud : { of: terrain, seed, columns: new Map(), pouredAt: -Infinity };
  if (pours) followed.pouredAt = now;
  if (terrain !== followed.of) {
    const poured = now - followed.pouredAt <= MUD_GRACE;
    const before = followed.of;
    // The columns that changed are new arrays: the others are the same ones
    for (let x = 0; x < terrain.length; x++) {
      if (terrain[x] === before[x] || !before[x]) continue;
      const [was, is] = [groundAt(before, x, height, ceiling), groundAt(terrain, x, height, ceiling)];
      const known = followed.columns.get(x);
      if (poured && is < was) followed.columns.set(x, { base: known?.base ?? was, wetAt: now });
      else if (known && (is < was || is >= known.base)) followed.columns.delete(x);
    }
    followed.of = terrain;
  }
  // What has dried is dirt like any other
  for (const [x, column] of followed.columns)
    if (now - column.wetAt > MUD_FLOWING + dry * 1000) followed.columns.delete(x);
  return followed;
}

/** How long the mud takes to dry, in seconds, by whether less motion is asked for. */
export const dryingTime = (calm: boolean) => MUD_DRY * (calm ? MUD_CALM_DRYING : 1);

/** How wet a column of mud is at a time, from 1 (it flows) to 0 (it has dried into the dirt). */
export function wetness(column: MudColumn, now: number, dry: number) {
  const drying = (now - column.wetAt - MUD_FLOWING) / (dry * 1000);
  if (drying <= 0) return 1;
  if (drying >= 1) return 0;
  // Slowly at first and at the end, as a smoothstep
  return 1 - drying * drying * (3 - 2 * drying);
}

/** The shade of a part from 0 to 1, from -1 (not drawn) to SHADES - 1. */
const shadeOf = (part: number) => Math.min(SHADES, Math.ceil(part * SHADES)) - 1;

/** The run of mud a column is in: how far it is from the nearer end of it, in columns, from 0 at the end. */
function fromEnds(columns: Map<number, MudColumn>, x: number) {
  let [left, right] = [0, 0];
  while (left < MUD_EDGE && columns.has(x - left - 1)) left++;
  while (right < MUD_EDGE && columns.has(x + right + 1)) right++;
  return Math.min(left, right);
}

/**
 * Draws the mud on the top of the dirt, in pixels of the field: each column of it darker as wet as it is, from the
 * ground before it down, with the shine of the sky on its top.
 *
 * @param calm Whether less motion is asked for: it dries more slowly.
 */
export function drawMud(
  context: CanvasRenderingContext2D,
  mud: Mud | null,
  field: Pick<FieldState, "terrain" | "height" | "scenery">,
  now: number,
  calm: boolean,
  surface: Surface
) {
  if (!mud || mud.columns.size === 0 || typeof Path2D === "undefined") return;
  const { terrain } = field;
  const ceiling = field.scenery?.sky === "cavern";
  const dry = dryingTime(calm);
  const sky = SKY_SHINE[field.scenery?.sky ?? "plain"];
  const dark = new Shapes();
  const sheens = new Shapes();
  const glosses = new Shapes();
  // From the left, so that the columns side by side are one shape
  for (const x of [...mud.columns.keys()].sort((a, b) => a - b)) {
    const column = mud.columns.get(x)!;
    const wet = wetness(column, now, dry);
    const pieces = terrain[x];
    const index = pieces ? ceilingOf(pieces, ceiling) : 0;
    const shade = shadeOf(wet);
    if (!pieces || pieces.length < index + 2 || column.base <= pieces[index] || shade < 0) continue;
    const [left, right] = surface(terrain, x, pieces[index], pieces[index + 1]);
    const bottom = Math.min(pieces[index + 1], column.base);
    // Wet in a strip under its top, whose lower half is half as wet: a deep pool filled whole costs a slow phone more
    // frames for little more to see
    const top = Math.max(left, right);
    const half = shadeOf(wet / 2);
    dark.add(shade, x, left, right, Math.min(bottom, top + MUD_DEPTH / 2));
    if (half >= 0 && bottom > top + MUD_DEPTH / 2)
      dark.add(half, x, top + MUD_DEPTH / 2, top + MUD_DEPTH / 2, Math.min(bottom, top + MUD_DEPTH));
    // The rounded edge: the shine thins out to nothing at the ends, as the light on a drop does
    const edge = fromEnds(mud.columns, x);
    const round = Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, (edge + 0.5) / MUD_EDGE)) ** 2));
    const bright = shadeOf(wet * (0.4 + 0.6 * round));
    if (bright < 0) continue;
    // A soft sheen, and over it a thin bright line where the sky is mirrored
    const under = (deep: number) => Math.min(bottom, top + deep);
    sheens.add(bright, x, left, right, under(Math.max(GLOSS, MUD_SHEEN * round)));
    glosses.add(bright, x, left, right, under(GLOSS));
  }
  context.save();
  context.globalCompositeOperation = "multiply";
  dark.done().forEach((path, shade) => {
    const part = (shade + 1) / SHADES;
    const [r, g, b] = MUD_WET.map((wet) => Math.round(255 - (255 - wet) * part));
    context.fillStyle = `rgb(${r}, ${g}, ${b})`;
    context.fill(path);
  });
  context.globalCompositeOperation = "source-over";
  const shine = (paths: Path2D[], part: number) =>
    paths.forEach((path, shade) => {
      context.fillStyle = `rgba(${sky.colour}, ${(MUD_SHINE * part * sky.strength * (shade + 1)) / SHADES})`;
      context.fill(path);
    });
  shine(sheens.done(), SHEEN);
  shine(glosses.done(), 1);
  context.restore();
}

/**
 * The shapes of the columns of the mud, one for each shade. The columns of a shade side by side are one shape, with
 * their tops and bottoms as its edges: a shape for each column, each closed, cost a slow phone a third of its frames.
 * The columns are to be added from the left.
 */
class Shapes {
  paths = Array.from({ length: SHADES }, () => new Path2D());
  /** The shape of each shade that is still being added to: the column next to it, its top and its bottom. */
  private runs: ({ next: number; top: number[]; bottom: number[] } | null)[] = Array(SHADES).fill(null);

  /** Adds a column of the field from its top, at its left and right edge, down to a y. */
  add(shade: number, x: number, left: number, right: number, bottom: number) {
    let run = this.runs[shade];
    if (run && run.next !== x) {
      this.end(shade);
      run = null;
    }
    run ??= this.runs[shade] = { next: x, top: [], bottom: [] };
    run.top.push(x, left, x + 1, right);
    run.bottom.push(x, Math.max(left, bottom), x + 1, Math.max(right, bottom));
    run.next = x + 1;
  }

  /** Ends the shape of a shade: along its top, and back along its bottom. Filling it closes it. */
  private end(shade: number) {
    const run = this.runs[shade];
    if (!run) return;
    const path = this.paths[shade];
    path.moveTo(run.top[0], run.top[1]);
    for (let i = 2; i < run.top.length; i += 2) path.lineTo(run.top[i], run.top[i + 1]);
    for (let i = run.bottom.length - 2; i >= 0; i -= 2) path.lineTo(run.bottom[i], run.bottom[i + 1]);
    this.runs[shade] = null;
  }

  /** The shapes of all the shades. */
  done() {
    for (let shade = 0; shade < SHADES; shade++) this.end(shade);
    return this.paths;
  }
}
