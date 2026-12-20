/**
 * The wet mud of Liquid Dirt (issue 459), our own: the original shows what Liquid Dirt makes as dry dirt from the first
 * moment. Here the dirt that it makes is wet while it still flows: darker than the dry dirt, with a soft shine of the
 * sky on its top, a slow ripple in it, and a rounded edge. When a column has stopped rising, its mud dries into the
 * dirt of the round over a few seconds. It is only drawn: where the dirt goes, how much of it there is and how long it
 * takes are those of the simulation, and nothing is told for it.
 *
 * Which dirt is the mud is seen from the terrain the screen is told: a column whose ground rises while Liquid Dirt
 * pours out has new mud on it, from the ground as it was before down to where it is now. The mud is drawn over the
 * picture of the dirt, a few shapes for all its columns, and not into the picture, which is kept.
 */
import type { FieldState, ShotState, Sky } from "../../shared/protocol";
import { ceilingOf, groundAt, Terrain } from "../../shared/sim/terrain";
import { findWeapon } from "../../shared/weapons";
import type { Surface } from "./wetGround";

/** How the mud looks: our own values, chosen on a trial page. */
export interface MudLook {
  /** What the dirt is multiplied with where it is wet, as red, green and blue: the darker, the wetter it looks. */
  wet: [number, number, number];
  /** How strong the shine of the sky on its top is, from 0 to 1. */
  shine: number;
  /** How deep the shine reaches from the top, in pixels of the field. */
  sheen: number;
  /** Whether the shine ripples slowly while the mud flows. */
  ripple: boolean;
  /** Whether a wet film runs on the ground from where it pours out down to where it gathers, while it pours. */
  stream: boolean;
  /** How long the mud takes to dry when it has stopped, in seconds. */
  dry: number;
}

/** The looks of the trial page, and the one of the game. "0 · Now" has no mud: the dirt is dry from the first moment. */
export const MUD_LOOKS: readonly { name: string; look: MudLook | null }[] = [
  { name: "0 · Now", look: null },
  {
    name: "1 · Dark and shining",
    look: { wet: [150, 120, 96], shine: 0.5, sheen: 2, ripple: false, stream: false, dry: 4 }
  },
  {
    name: "2 · Glossy, rippling",
    look: { wet: [125, 96, 74], shine: 0.75, sheen: 4, ripple: true, stream: false, dry: 5 }
  },
  {
    name: "3 · Running down",
    look: { wet: [125, 96, 74], shine: 0.75, sheen: 4, ripple: true, stream: true, dry: 5 }
  }
];

/** The look of the mud in the game. */
export const MUD_LOOK: MudLook = MUD_LOOKS[3].look!;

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
/** The ripple: how long its waves are, in pixels of the field, how fast they go, in radians a second, and how much. */
const RIPPLE_LENGTH = 22;
const RIPPLE_SPEED = 2.2;
const RIPPLE_DEPTH = 0.45;
/** How fast the front of the wet film runs down from where Liquid Dirt pours out, in pixels of the field a second. */
export const STREAM_SPEED = 420;
/** How deep the bright line of the shine is, in pixels of the field, and how strong the sheen under it is, as a part of it. */
const GLOSS = 1;
const SHEEN = 0.35;
/** How deep under its top the mud is wet, in pixels of the field: the lower half of it half as wet. */
export const MUD_DEPTH = 24;
/** How thick the wet film is on the ground it runs over, in pixels of the field. */
const FILM = 2;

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
  /** Where Liquid Dirt pours out now, or null when it does not. */
  pour: number | null;
  /** When the pour was last seen, and when the one now began (milliseconds). */
  pouredAt: number;
  began: number;
}

/** Where Liquid Dirt pours out now, of the shots in the air: the column of one that has landed, or null. */
export function pourOf(shots: readonly ShotState[]): number | null {
  const pouring = shots.find((shot) => shot.landed && findWeapon(shot.weapon)?.kind === "liquid");
  return pouring ? Math.round(pouring.x) : null;
}

/**
 * Follows the mud: the columns whose ground rose while Liquid Dirt poured out are wet from then, and those that rose
 * otherwise, or lost their mud, are not. The terrain is only read.
 *
 * @param pour Where Liquid Dirt pours out now (pourOf), or null.
 * @param now The time of the frame, in milliseconds.
 */
export function followMud(
  mud: Mud | null,
  field: Pick<FieldState, "terrain" | "height" | "scenery">,
  pour: number | null,
  now: number,
  dry: number
): Mud {
  const { terrain, height } = field;
  const ceiling = field.scenery?.sky === "cavern";
  const seed = field.scenery?.seed;
  // A new round, or another field, has no mud yet: its land is not the dirt of a pour
  const same = mud && mud.seed === seed && mud.of.length === terrain.length;
  const followed: Mud = same
    ? mud
    : { of: terrain, seed, columns: new Map(), pour: null, pouredAt: -Infinity, began: now };
  if (pour !== null) {
    if (followed.pour === null) followed.began = now;
    followed.pouredAt = now;
  }
  followed.pour = pour;
  if (terrain !== followed.of) {
    const pouring = now - followed.pouredAt <= MUD_GRACE;
    const before = followed.of;
    // The columns that changed are new arrays: the others are the same ones
    for (let x = 0; x < terrain.length; x++) {
      if (terrain[x] === before[x] || !before[x]) continue;
      const [was, is] = [groundAt(before, x, height, ceiling), groundAt(terrain, x, height, ceiling)];
      const known = followed.columns.get(x);
      if (pouring && is < was) followed.columns.set(x, { base: known?.base ?? was, wetAt: now });
      else if (known && (is < was || is >= known.base)) followed.columns.delete(x);
    }
    followed.of = terrain;
  }
  // What has dried is dirt like any other
  for (const [x, column] of followed.columns)
    if (now - column.wetAt > MUD_FLOWING + dry * 1000) followed.columns.delete(x);
  return followed;
}

/** How long the mud takes to dry, in seconds, with a look and whether less motion is asked for. */
export const dryingTime = (look: MudLook, calm: boolean) => look.dry * (calm ? MUD_CALM_DRYING : 1);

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

/** The columns of the wet film from where Liquid Dirt pours out down to the mud, each way that the ground goes down. */
export function streamColumns(mud: Mud, terrain: Terrain, height: number, ceiling: boolean) {
  const from = mud.pour;
  if (from === null || from < 0 || from >= terrain.length) return [];
  const ground = (x: number) => groundAt(terrain, x, height, ceiling);
  const film: number[] = [];
  for (const way of [-1, 1]) {
    const run: number[] = [];
    let at = from;
    for (let steps = 0; steps < terrain.length; steps++) {
      const next = at + way;
      // It runs as long as the ground does not go up, and has reached the mud where it gathers
      if (next < 0 || next >= terrain.length || ground(next) < ground(at)) break;
      if (mud.columns.has(next)) {
        film.push(...run);
        break;
      }
      run.push(next);
      at = next;
    }
  }
  return mud.columns.has(from) ? film : [from, ...film];
}

/**
 * Draws the mud on the top of the dirt, in pixels of the field: each column of it darker as wet as it is, from the
 * ground before it down, with the shine of the sky on its top. While it pours, a wet film runs over the ground from
 * where it pours out to where it gathers.
 *
 * @param calm Whether less motion is asked for: no ripple, and the film is there at once.
 */
export function drawMud(
  context: CanvasRenderingContext2D,
  mud: Mud | null,
  field: Pick<FieldState, "terrain" | "height" | "scenery">,
  look: MudLook | null,
  now: number,
  calm: boolean,
  surface: Surface
) {
  if (!mud || !look || typeof Path2D === "undefined") return;
  const { terrain, height } = field;
  const ceiling = field.scenery?.sky === "cavern";
  const film = look.stream ? streamColumns(mud, terrain, height, ceiling) : [];
  if (mud.columns.size === 0 && film.length === 0) return;
  const dry = dryingTime(look, calm);
  const sky = SKY_SHINE[field.scenery?.sky ?? "plain"];
  const dark = new Shapes();
  const sheens = new Shapes();
  const glosses = new Shapes();
  const time = now / 1000;
  /** Adds the column x from its top down to y, and its shine as deep as sheen, rounded at the ends as far as edge. */
  const add = (x: number, to: number, wet: number, edge: number, sheen: number) => {
    const pieces = terrain[x];
    const index = pieces ? ceilingOf(pieces, ceiling) : 0;
    if (!pieces || pieces.length < index + 2 || to <= pieces[index]) return;
    const [left, right] = surface(terrain, x, pieces[index], pieces[index + 1]);
    const bottom = Math.min(pieces[index + 1], to);
    const shade = shadeOf(wet);
    if (shade < 0) return;
    // Wet in a strip under its top, whose lower half is half as wet: a deep pool filled whole costs a slow phone more
    // frames for little more to see
    const top = Math.max(left, right);
    const half = shadeOf(wet / 2);
    dark.add(shade, x, left, right, Math.min(bottom, top + MUD_DEPTH / 2));
    if (half >= 0 && bottom > top + MUD_DEPTH / 2)
      dark.add(half, x, top + MUD_DEPTH / 2, top + MUD_DEPTH / 2, Math.min(bottom, top + MUD_DEPTH));
    // The rounded edge: the shine thins out to nothing at the ends, as the light on a drop does
    const round = Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, (edge + 0.5) / MUD_EDGE)) ** 2));
    const ripple =
      look.ripple && !calm
        ? 1 - RIPPLE_DEPTH * wet * (0.5 + 0.5 * Math.sin((x * 2 * Math.PI) / RIPPLE_LENGTH - time * RIPPLE_SPEED))
        : 1;
    const bright = shadeOf(wet * ripple * (0.4 + 0.6 * round));
    if (bright < 0) return;
    // A soft sheen as deep as the look has it, and over it a thin bright line where the sky is mirrored
    const under = (deep: number) => Math.min(bottom, Math.max(left, right) + deep);
    sheens.add(bright, x, left, right, under(Math.max(GLOSS, sheen * round)));
    glosses.add(bright, x, left, right, under(GLOSS));
  };
  // From the left, so that the columns side by side are one shape
  for (const x of [...mud.columns.keys()].sort((a, b) => a - b)) {
    const column = mud.columns.get(x)!;
    const wet = wetness(column, now, dry);
    add(x, column.base, wet, fromEnds(mud.columns, x), look.sheen);
  }
  // The film runs out from where it pours, its front a moment behind, at once when less motion is asked for
  const reach = calm ? Infinity : ((now - mud.began) / 1000) * STREAM_SPEED;
  for (const x of [...film].sort((a, b) => a - b)) {
    if (Math.abs(x - mud.pour!) > reach) continue;
    const top = groundAt(terrain, x, height, ceiling);
    add(x, top + FILM, 1, MUD_EDGE, look.sheen * 0.6);
  }
  context.save();
  context.globalCompositeOperation = "multiply";
  dark.done().forEach((path, shade) => {
    const part = (shade + 1) / SHADES;
    const [r, g, b] = look.wet.map((wet) => Math.round(255 - (255 - wet) * part));
    context.fillStyle = `rgb(${r}, ${g}, ${b})`;
    context.fill(path);
  });
  context.globalCompositeOperation = "source-over";
  const shine = (paths: Path2D[], part: number) =>
    paths.forEach((path, shade) => {
      context.fillStyle = `rgba(${sky.colour}, ${(look.shine * part * sky.strength * (shade + 1)) / SHADES})`;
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
