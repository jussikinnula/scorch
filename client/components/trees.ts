/**
 * Trees that suit each kind of land, and that break and burn as the war rages (issue 386). Our own: the original has
 * no trees (docs/ORIGINAL.md, "Trees"). They are only a look: shots fly through them, they stop nothing and burn no
 * one, and nothing of the game knows of them.
 *
 * Which trees a round has, of what kind and where, comes from the seed of the round, and where each may stand from
 * the field as the screen first sees it: every screen that sees a round begin has the same trees. What happens to them
 * is followed from what the field is told (the explosions, the burning Napalm, the lightning, the dirt), and what this
 * screen has seen happen is kept for the tab, so that a page that is loaded again shows them as they were. A screen
 * that joins later reads what it can from the dirt: a tree on dirt that Napalm blackened has burnt, and one under dirt
 * is buried; one that an explosion took before it came is still standing there.
 */
import { onPicturesLost } from "../lostPictures";
import type { FieldState, Scenery, Sky, TankState } from "../../shared/protocol";
import { FIELD_WIDTH, widthOf } from "../../shared/sim/field";
import { createRandom, Random } from "../../shared/sim/random";
import { groundAt, hasCeiling } from "../../shared/sim/terrain";
import { blastKind } from "./blasts";
import type { Caster } from "./contactShadows";
import type { Action } from "./Field";
import { clamp, rise } from "./fireFilm";
import { dirtColor } from "./Scenery";
import { SKY_LIGHT } from "./skyLight";
import { FLAME_FILMS, FLAME_FRAMES, flamePicture } from "./flameFilm";
import { drawFire, drawFireGlow, drawSoot, Fire, flameLevel, sootColor, Tongue } from "./wrecks";

/** The lands, as the dirt of a round looks (Scenery.ts, materialDirt.ts): each has trees of its own. */
export type Land = "grass" | "moss" | "meadow" | "earth" | "limestone" | "sand" | "mountain" | "cavern";

export type TreeKind =
  "oak" | "bush" | "spruce" | "birch" | "pine" | "snag" | "bent" | "shrub" | "palm" | "cactus" | "fir" | "mushroom";

/** The land of a round: the Cavern and the scanned mountains whatever their dirt, and else by the colour of the dirt. */
export function landOf(scenery: Pick<Scenery, "sky" | "mountain" | "seed" | "form">): Land {
  if (scenery.sky === "cavern") return "cavern";
  if (scenery.mountain) return "mountain";
  const lands: Record<string, Land> = {
    "#248e24": "grass",
    "#51fb51": "moss",
    "#92db71": "meadow",
    "#9a6545": "earth",
    "#d7d7be": "limestone",
    "#db9271": "sand"
  };
  return lands[dirtColor(scenery)] ?? "grass";
}

/**
 * What grows on each land: the kinds and how often each, the chance of a round with none, how many a round of a large
 * field has at least and at most, and whether they stand in small groves. Our own values.
 */
export const FLORA: Record<
  Land,
  { kinds: [TreeKind, number][]; none: number; least: number; most: number; groves: boolean }
> = {
  grass: {
    kinds: [
      ["oak", 3],
      ["bush", 2]
    ],
    none: 0.15,
    least: 5,
    most: 10,
    groves: true
  },
  moss: {
    kinds: [
      ["spruce", 3],
      ["birch", 2]
    ],
    none: 0.15,
    least: 5,
    most: 10,
    groves: true
  },
  meadow: {
    kinds: [
      ["birch", 2],
      ["oak", 1],
      ["bush", 2]
    ],
    none: 0.2,
    least: 4,
    most: 8,
    groves: true
  },
  earth: {
    kinds: [
      ["pine", 4],
      ["snag", 1]
    ],
    none: 0.2,
    least: 4,
    most: 8,
    groves: false
  },
  limestone: {
    kinds: [
      ["bent", 3],
      ["shrub", 2]
    ],
    none: 0.2,
    least: 3,
    most: 7,
    groves: false
  },
  sand: {
    kinds: [
      ["cactus", 2],
      ["palm", 1]
    ],
    none: 0.35,
    least: 2,
    most: 4,
    groves: false
  },
  mountain: { kinds: [["fir", 1]], none: 0.25, least: 3, most: 7, groves: true },
  cavern: { kinds: [["mushroom", 1]], none: 0.2, least: 4, most: 9, groves: true }
};

/**
 * How tall each kind is and how far it reaches to each side, in pixels of the field at its usual size, and how much it
 * gives to the wind. A tank is 12 high and its barrel 18 long: none is much taller than a tank, so the tanks stay easy
 * to see, and none reaches up to a name or a bar.
 */
export const SHAPES: Record<TreeKind, { high: number; half: number; flex: number; snaps: boolean }> = {
  oak: { high: 16, half: 8, flex: 0.6, snaps: true },
  bush: { high: 6.5, half: 6.5, flex: 0.5, snaps: false },
  spruce: { high: 18, half: 5.5, flex: 0.5, snaps: true },
  birch: { high: 17, half: 5, flex: 1, snaps: true },
  pine: { high: 19, half: 6.5, flex: 0.6, snaps: true },
  snag: { high: 13, half: 5, flex: 0.2, snaps: true },
  bent: { high: 10, half: 8, flex: 0.4, snaps: true },
  shrub: { high: 5, half: 5, flex: 0.6, snaps: false },
  palm: { high: 17, half: 8, flex: 1, snaps: true },
  cactus: { high: 11, half: 5, flex: 0, snaps: false },
  fir: { high: 13, half: 6, flex: 0.4, snaps: true },
  mushroom: { high: 5, half: 4, flex: 0, snaps: false }
};

/** A tree a round could have, as the seed draws it, before it is known where on the land it may stand. */
export interface Tree {
  index: number;
  x: number;
  kind: TreeKind;
  /** How large it is beside the usual size of its kind. */
  size: number;
  /** 1 as it is drawn, -1 the other way round. */
  flip: 1 | -1;
  /** Its own number, for what is drawn of it: its details, how it sways and how it burns. */
  seed: number;
  /** From 0 to 1: at a lower quality of the graphics only those with a low rank are drawn. */
  rank: number;
}

/** How many places the seed gives for each tree a round wants, as some are where no tree may stand. */
const SPARES = 3;

/**
 * The trees a round wants, and the places it could have them at, from its seed alone and the width of the field: the
 * same on every screen. The first of the places where a tree may stand are taken (siteTrees).
 */
export function plantTrees(
  scenery: Pick<Scenery, "sky" | "mountain" | "seed" | "form">,
  width: number
): { wanted: number; trees: Tree[] } {
  const flora = FLORA[landOf(scenery)];
  // A generator of its own, so that nothing else of the round changes with the trees
  const random = createRandom((scenery.seed ^ 0x7ee5) >>> 0);
  if (random() < flora.none) return { wanted: 0, trees: [] };
  const wanted = Math.max(
    1,
    Math.floor(((flora.least + random() * (flora.most - flora.least + 1)) * width) / FIELD_WIDTH)
  );
  const trees: Tree[] = [];
  const kindOf = () => {
    const all = flora.kinds.reduce((sum, [, weight]) => sum + weight, 0);
    let pick = random() * all;
    for (const [kind, weight] of flora.kinds) if ((pick -= weight) < 0) return kind;
    return flora.kinds[0][0];
  };
  const add = (x: number) =>
    trees.push({
      index: trees.length,
      x: Math.round(x),
      kind: kindOf(),
      size: 0.8 + 0.4 * random(),
      flip: random() < 0.5 ? 1 : -1,
      seed: Math.floor(random() * 2 ** 30),
      rank: random()
    });
  const count = wanted * SPARES;
  while (trees.length < count) {
    const x = random() * width;
    if (flora.groves && random() < 0.6) {
      // A small grove: two or three close together
      const members = 2 + Math.floor(random() * 2);
      for (let k = 0; k < members && trees.length < count; k++)
        add(x + (k === 0 ? 0 : (random() < 0.5 ? -1 : 1) * (7 + random() * 10)));
    } else add(x);
  }
  return { wanted, trees };
}

/** How far from a tank, beyond half its width, no tree stands. */
const TANK_ROOM = 8;
/** How steep the ground under a tree may be: at most so many pixels up or down over SLOPE_REACH to either side. */
const SLOPE_MOST = 4;
const SLOPE_REACH = 4;
/** How far a tree stands from the sides of the field, and from another tree, at least. */
const EDGE_ROOM = 10;
const TREE_ROOM = 4;
/** On a mountain, how far down from its peak to its foot a fir may stand at the highest: only low down. */
const MOUNTAIN_LOW = 0.55;

const topAt = (field: Pick<FieldState, "terrain" | "height" | "scenery">, x: number) =>
  groundAt(field.terrain, x, field.height, hasCeiling(field));

/**
 * The trees that may stand where the seed put them on the field as it is: not on or right beside a tank, not on a
 * steep slope, on dirt, with room under a ceiling, and on a mountain only low down. Each with the top of the dirt it
 * stands on.
 */
export function siteTrees(
  trees: readonly Tree[],
  field: Pick<FieldState, "terrain" | "height" | "width" | "scenery" | "tanks">,
  wanted = Infinity
): { tree: Tree; base: number }[] {
  const tops = field.terrain.map((_, x) => topAt(field, x));
  const highest = Math.min(...tops);
  const lowest = Math.max(...tops);
  const ceiling = hasCeiling(field);
  const sited: { tree: Tree; base: number }[] = [];
  for (const tree of trees) {
    if (sited.length >= wanted) break;
    const { x } = tree;
    const shape = SHAPES[tree.kind];
    if (x < EDGE_ROOM || x > field.width - EDGE_ROOM || x >= tops.length) continue;
    const base = tops[x];
    if (base >= field.height - 1) continue;
    const near = [tops[Math.max(0, x - SLOPE_REACH)], tops[Math.min(tops.length - 1, x + SLOPE_REACH)]];
    if (near.some((top) => Math.abs(top - base) > SLOPE_MOST)) continue;
    if (field.tanks.some((tank) => Math.abs(tank.x - x) < widthOf(tank) / 2 + shape.half * tree.size + TANK_ROOM))
      continue;
    if (field.scenery?.mountain && base < highest + MOUNTAIN_LOW * (lowest - highest)) continue;
    if (ceiling) {
      const column = field.terrain[x];
      const hangs = column[0] === 0 ? column[1] : 0;
      if (base - hangs < shape.high * tree.size + 6) continue;
    }
    const room = (other: Tree) => (SHAPES[other.kind].half * other.size + shape.half * tree.size) * 0.5 + TREE_ROOM;
    if (sited.some((one) => Math.abs(one.tree.x - x) < room(one.tree))) continue;
    sited.push({ tree, base });
  }
  return sited;
}

// What happens to them

/** The part of a tree that flies, when an explosion snaps it or blows it away. */
export interface Flying {
  at: number;
  /** Whether the whole tree flies, or only what is over the break. */
  whole: boolean;
  vx: number;
  vy: number;
  spin: number;
}

/** A tree of a round, as it is followed from frame to frame. */
export interface TreeNow {
  tree: Tree;
  /** The top of the dirt it stands on: it falls with the dirt, and stays where it was when dirt comes over it. */
  base: number;
  /** Standing, snapped with its stump left, or gone: blown away, run over or buried. */
  state: "standing" | "snapped" | "gone";
  /** Whether it has burnt: a black trunk, with no leaves. */
  charred: boolean;
  /** When it caught fire, on the clock of performance.now(). */
  fireAt: number | null;
  /** When an explosion further off shook it, and how hard, from 0 to 1. */
  shookAt: number | null;
  shake: number;
  flying: Flying | null;
  /** How deep dirt lies on its foot: what is under it is not seen. */
  buried: number;
}

/** The trees of a round, as they are followed. */
export interface Grove {
  seed: number;
  /** When the screen first saw the round: what happened before that is not taken for something it saw. */
  since: number;
  trees: TreeNow[];
  /** The explosions and the beams already looked at. */
  seen: WeakSet<object>;
}

/** How a tree burns: as a wreck burns (wrecks.ts), shorter, with lower flames and thinner smoke. Our own values. */
export const TREE_FIRE: Fire = { high: 11, full: 3, out: 8, smokes: 15, thick: 0.55 };

/** How long the part of a tree that flies is seen, in milliseconds, and how fast it falls, in pixels a second each second. */
const FLIES = 1400;
const FALLS = 260;
/** How long a tree that was shaken sways, in seconds. */
const SHAKES = 1.6;
/** How far from an explosion a tree is shaken, beyond its radius. */
const SHAKE_REACH = 30;
/** A fire is taken as told only this long after it was told, in milliseconds: an older one was before the screen came. */
const FRESH = 3000;
/** How near a bolt of lightning must strike a tree to light it, in pixels. */
const BOLT_REACH = 8;
/** The weapons whose explosions set trees alight: the nukes. Napalm and lightning light them where they are. */
const FIERY = new Set(["baby-nuke", "nuke"]);

const STORAGE_KEY = "scorch.trees.round";

/** What this tab saw happen to the trees of the round it shows, so that a page loaded again shows them so too. */
interface Kept {
  seed: number;
  trees: [index: number, state: TreeNow["state"], charred: boolean][];
}

function storageOf(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

function keep(grove: Grove) {
  const kept: Kept = {
    seed: grove.seed,
    trees: grove.trees
      .filter((one) => one.state !== "standing" || one.charred || one.fireAt !== null)
      .map((one) => [one.tree.index, one.state, one.charred || one.fireAt !== null])
  };
  try {
    storageOf()?.setItem(STORAGE_KEY, JSON.stringify(kept));
  } catch {
    // A browser that keeps nothing shows the trees as the dirt tells after a reload
  }
}

function kept(seed: number): Map<number, Kept["trees"][number]> {
  try {
    const value = storageOf()?.getItem(STORAGE_KEY);
    const parsed = value ? (JSON.parse(value) as Kept) : null;
    if (parsed?.seed === seed && Array.isArray(parsed.trees)) return new Map(parsed.trees.map((one) => [one[0], one]));
  } catch {
    // Something else under the key: as if nothing was kept
  }
  return new Map();
}

/** Whether Napalm has blackened the top of the dirt where a tree stands, which tells that it has burnt. */
function burntUnder(field: Pick<FieldState, "burnt">, x: number, base: number) {
  for (let column = x - 1; column <= x + 1; column++) {
    const pairs = field.burnt?.[column];
    if (!pairs) continue;
    for (let i = 0; i + 1 < pairs.length; i += 2) if (pairs[i] <= base + 1 && pairs[i + 1] > base) return true;
  }
  return false;
}

/** The trees of the round of a field as the screen first sees it. */
export function groveOf(field: FieldState, now: number): Grove | null {
  if (!field.scenery) return null;
  const { seed } = field.scenery;
  const before = kept(seed);
  const { wanted, trees: places } = plantTrees(field.scenery, field.width);
  const trees = siteTrees(places, field, wanted).map(({ tree, base }): TreeNow => {
    const was = before.get(tree.index);
    return {
      tree,
      base,
      state: was?.[1] ?? "standing",
      charred: was?.[2] ?? burntUnder(field, tree.x, base),
      fireAt: null,
      shookAt: null,
      shake: 0,
      flying: null,
      buried: 0
    };
  });
  return { seed, since: now, trees, seen: new WeakSet() };
}

const heightOf = (tree: Tree) => SHAPES[tree.kind].high * tree.size;

function blowAway(one: TreeNow, from: number, now: number, whole: boolean, push: number) {
  const away = one.tree.x >= from ? 1 : -1;
  one.state = whole ? "gone" : "snapped";
  one.flying = { at: now, whole, vx: away * (40 + 60 * push), vy: -(70 + 90 * push), spin: away * (3 + 4 * push) };
  // Snapped, it burns on in its stump; blown away, there is nothing left to burn
  if (whole) one.fireAt = null;
}

function catchFire(one: TreeNow, now: number) {
  if (one.state === "gone" || one.charred || one.fireAt !== null) return false;
  one.fireAt = now;
  return true;
}

/**
 * Follows the trees of a round to now: what the explosions, the fires and the lightning that the field is told of do
 * to them, and where the dirt has taken them. Returns the grove, a new one for a new round.
 */
export function followTrees(
  grove: Grove | null,
  field: FieldState,
  action: Pick<Action, "explosions" | "burns" | "beams"> | undefined,
  now: number
): Grove | null {
  if (!field.scenery) return null;
  if (!grove || grove.seed !== field.scenery.seed) grove = groveOf(field, now);
  if (!grove) return null;
  let changed = false;
  const scale = field.scale ?? "normal";
  for (const explosion of action?.explosions ?? []) {
    if (now < explosion.at || grove.seen.has(explosion)) continue;
    grove.seen.add(explosion);
    // One that went off before the screen came, or long ago, was not seen
    if (explosion.at < grove.since - 100 || now - explosion.at > FRESH) continue;
    const kind = blastKind(explosion, scale);
    // What only makes dirt or digs (blastKind "other") does not break trees
    if (kind === "other") continue;
    const { x, y, radius } = explosion;
    for (const one of grove.trees) {
      if (one.state === "gone") continue;
      const high = heightOf(one.tree);
      const distance = Math.hypot(one.tree.x - x, one.base - high / 2 - y);
      const push = clamp(1 - distance / (radius + high));
      if (distance < radius + 2) blowAway(one, x, now, true, push);
      else if (distance < radius + high * 0.6 + 6 && one.state === "standing")
        blowAway(one, x, now, !SHAPES[one.tree.kind].snaps, push);
      else if (distance < 2 * radius + SHAKE_REACH) {
        one.shookAt = now;
        one.shake = clamp(1 - (distance - radius) / (radius + SHAKE_REACH));
      }
      if (FIERY.has(explosion.weapon) && distance < 1.8 * radius + 20) catchFire(one, now);
      changed = true;
    }
  }
  for (const burn of action?.burns ?? []) {
    if (now < burn.at || now - burn.at > FRESH || burn.at < grove.since - 100) continue;
    for (const one of grove.trees) {
      const depth = burn.depths[one.tree.x - burn.x];
      if (depth === undefined || depth <= 0) continue;
      if (catchFire(one, now)) changed = true;
    }
  }
  for (const beam of action?.beams ?? []) {
    if (!beam.lightning || now < beam.at || grove.seen.has(beam)) continue;
    grove.seen.add(beam);
    if (beam.at < grove.since - 100 || now - beam.at > FRESH) continue;
    for (const one of grove.trees) {
      if (Math.abs(one.tree.x - beam.x2) > BOLT_REACH) continue;
      if (catchFire(one, now)) changed = true;
      one.shookAt = now;
      one.shake = 0.6;
    }
  }
  for (const one of grove.trees) {
    if (one.state === "gone") continue;
    const top = topAt(field, one.tree.x);
    const high = heightOf(one.tree);
    // The ground under it went: it falls with the dirt. Dirt that came over it buries it
    if (top > one.base + 0.5) [one.base, one.buried] = [top, 0];
    else one.buried = Math.max(0, one.base - top);
    if (one.buried > high * 0.75 || (one.state === "snapped" && one.buried > high * 0.3)) {
      one.state = "gone";
      one.fireAt = null;
      changed = true;
      continue;
    }
    // A tank that drives into it runs it over
    if (field.tanks.some((tank) => runsOver(tank, one))) {
      one.state = "gone";
      one.fireAt = null;
      changed = true;
      continue;
    }
    if (one.fireAt !== null && !one.charred && now - one.fireAt > TREE_FIRE.out * 1000) {
      one.charred = true;
      changed = true;
    }
  }
  if (changed) keep(grove);
  return grove;
}

const runsOver = (tank: TankState, one: TreeNow) =>
  tank.energy > 0 && Math.abs(tank.x - one.tree.x) < widthOf(tank) / 2 - 2 && Math.abs(tank.y - one.base) < 5;

// How they are drawn

/** A colour of #rrggbb in the light of a sky. */
function lit(hex: string, gain: readonly number[], darker = 1) {
  const [r, g, b] = [1, 3, 5].map((at, i) =>
    Math.round(Math.min(255, parseInt(hex.slice(at, at + 2), 16) * gain[i] * darker))
  );
  return `rgb(${r}, ${g}, ${b})`;
}

/** What is drawn of a tree: whole, its stump, and the same burnt. */
type Look = "whole" | "stump" | "charred" | "charred-stump";

/** How high the stump of a snapped tree is, as a part of its height. */
const STUMP = 0.32;

const CHAR = "#2b2623";

interface Painter {
  (
    context: CanvasRenderingContext2D,
    random: Random,
    colour: (hex: string, darker?: number) => string,
    burnt: boolean,
    leaves: boolean
  ): void;
}

function trunk(
  context: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  w0: number,
  w1: number,
  fill: string
) {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const length = Math.hypot(dx, dy) || 1;
  const [nx, ny] = [-dy / length, dx / length];
  context.fillStyle = fill;
  context.beginPath();
  context.moveTo(x0 + (nx * w0) / 2, y0 + (ny * w0) / 2);
  context.lineTo(x1 + (nx * w1) / 2, y1 + (ny * w1) / 2);
  context.lineTo(x1 - (nx * w1) / 2, y1 - (ny * w1) / 2);
  context.lineTo(x0 - (nx * w0) / 2, y0 - (ny * w0) / 2);
  context.closePath();
  context.fill();
}

/** A round clump of leaves, lit from the upper left as the dirt and the tanks are. */
function clump(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  light: string,
  dark: string
) {
  const gradient = context.createRadialGradient(x - rx * 0.35, y - ry * 0.4, 0, x, y, Math.max(rx, ry) * 1.1);
  gradient.addColorStop(0, light);
  gradient.addColorStop(1, dark);
  context.fillStyle = gradient;
  context.beginPath();
  context.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
  context.fill();
}

/** The bare stems of a bush or a shrub, fanning out of its root. */
function stems(context: CanvasRenderingContext2D, random: Random, reach: number, fill: string, count: number) {
  for (let k = 0; k < count; k++) {
    const out = (k / (count - 1) - 0.5) * 2;
    const tip = [out * reach * (0.6 + 0.3 * random()), -reach * (0.55 + 0.35 * random()) * (1 - 0.4 * Math.abs(out))];
    trunk(context, out * 0.6, 0.5, tip[0], tip[1], 0.8, 0.25, fill);
  }
}

/** The bare branches of a conifer, short stubs on both sides that are shorter towards the top, drooping a little. */
function stubs(
  context: CanvasRenderingContext2D,
  random: Random,
  from: number,
  to: number,
  reach: number,
  fill: string,
  count: number
) {
  for (let k = 0; k < count; k++) {
    const y = from + ((to - from) * (k + 0.5)) / count;
    const side = k % 2 === 0 ? -1 : 1;
    const long = reach * (1 - (0.7 * k) / count) * (0.7 + 0.3 * random());
    trunk(context, 0, y, side * long, y + 0.6 + random() * 0.6, 0.6, 0.2, fill);
  }
}

const PAINTERS: Record<TreeKind, Painter> = {
  oak(context, random, colour, burnt, leaves) {
    const bark = burnt ? CHAR : colour("#5a4232");
    trunk(context, 0, 0.5, 0.3, -9, 2.4, 1.3, bark);
    trunk(context, 0.2, -6, -3.5, -10, 1.1, 0.5, bark);
    trunk(context, 0.2, -6.5, 3.8, -10.5, 1.1, 0.5, bark);
    if (!leaves) return;
    const [light, dark] = [colour("#78ad45"), colour("#2c5a1f")];
    const clumps = [
      [0, -11, 4.6, 4],
      [-4.2, -9.6, 3.6, 3.2],
      [4.2, -10, 3.8, 3.3],
      [-2, -14, 3.6, 2.8],
      [2.6, -14, 3.2, 2.6]
    ];
    for (const [x, y, rx, ry] of clumps)
      clump(context, x + (random() - 0.5), y + (random() - 0.5), rx, ry, light, dark);
  },
  bush(context, random, colour, burnt, leaves) {
    if (!leaves || burnt) return stems(context, random, 5, burnt ? CHAR : colour("#5a4232"), 6);
    const [light, dark] = [colour("#7bab48"), colour("#2f5a22")];
    clump(context, -3, -2.6, 3, 2.6, light, dark);
    clump(context, 2.8, -2.7, 3.2, 2.7, light, dark);
    clump(context, 0, -4.2, 3.4, 2.6, light, dark);
  },
  spruce(context, random, colour, burnt, leaves) {
    trunk(context, 0, 0.5, 0, -17, 1.4, 0.4, burnt ? CHAR : colour("#4a3628"));
    if (!leaves) return burnt ? stubs(context, random, -3, -15, 4.5, CHAR, 8) : undefined;
    const [light, dark] = [colour("#3f7a45"), colour("#173d24")];
    for (let k = 0; k < 5; k++) {
      const bottom = -2 - k * 3.1;
      const half = 5.2 - k * 0.95;
      const gradient = context.createLinearGradient(-half, 0, half, 0);
      gradient.addColorStop(0, light);
      gradient.addColorStop(1, dark);
      context.fillStyle = gradient;
      context.beginPath();
      context.moveTo(-half, bottom);
      context.lineTo(0, bottom - 5.2 + k * 0.15);
      context.lineTo(half, bottom);
      context.quadraticCurveTo(0, bottom - 1, -half, bottom);
      context.fill();
    }
  },
  birch(context, random, colour, burnt, leaves) {
    trunk(context, 0, 0.5, 0.4, -15, 1.4, 0.6, burnt ? CHAR : colour("#e9e6dc"));
    if (!burnt) {
      context.fillStyle = colour("#2c2a28");
      for (let k = 0; k < 4; k++) context.fillRect(-0.6 + random() * 0.3, -2 - k * 3.2 - random(), 0.7, 0.35);
    }
    trunk(context, 0.2, -9, -2.6, -12.5, 0.6, 0.3, burnt ? CHAR : colour("#d8d4c8"));
    trunk(context, 0.3, -10, 2.8, -13, 0.6, 0.3, burnt ? CHAR : colour("#d8d4c8"));
    if (!leaves) return;
    const [light, dark] = [colour("#a6cf62"), colour("#4f7f2c")];
    const clumps = [
      [0.3, -13, 3, 3.2],
      [-2.8, -11, 2.4, 2.2],
      [2.9, -11.5, 2.5, 2.3],
      [0.2, -16, 2.2, 1.8]
    ];
    for (const [x, y, rx, ry] of clumps) clump(context, x + (random() - 0.5) * 0.6, y, rx, ry, light, dark);
  },
  pine(context, random, colour, burnt, leaves) {
    const bark = burnt ? CHAR : colour("#8a5636");
    trunk(context, 0, 0.5, 0.8, -8, 1.8, 1.3, bark);
    trunk(context, 0.8, -8, 0, -16, 1.3, 0.7, bark);
    trunk(context, 0.4, -12, -3.5, -14.5, 0.7, 0.3, bark);
    trunk(context, 0.5, -13, 3.8, -15, 0.7, 0.3, bark);
    if (!leaves) return;
    const [light, dark] = [colour("#4e8445"), colour("#1d4222")];
    clump(context, 0, -16.6, 5, 2.4, light, dark);
    clump(context, -3.4, -14.6, 3, 1.7, light, dark);
    clump(context, 3.8, -15.2, 3, 1.7, light, dark);
    clump(context, 0.5, -18.5, 2.8, 1.5, light, dark);
  },
  snag(context, random, colour, burnt) {
    const wood = burnt ? CHAR : colour("#7a6c5e");
    trunk(context, 0, 0.5, 0.5, -13, 1.8, 0.4, wood);
    trunk(context, 0.3, -6, -3.5, -9.5, 0.7, 0.2, wood);
    trunk(context, 0.4, -8.5, 3.2, -11.5, 0.6, 0.2, wood);
    trunk(context, 0.2, -4, 2.5, -5.5, 0.5, 0.2, wood);
  },
  bent(context, random, colour, burnt, leaves) {
    const bark = burnt ? CHAR : colour("#6e5844");
    trunk(context, 0, 0.5, 1.5, -4, 1.8, 1.4, bark);
    trunk(context, 1.5, -4, 4.5, -7.5, 1.4, 0.8, bark);
    trunk(context, 4.5, -7.5, 7.5, -8.5, 0.8, 0.4, bark);
    if (!leaves) return;
    const [light, dark] = [colour("#8aa457"), colour("#435c2a")];
    clump(context, 3.5, -8.6, 4.5, 2.1, light, dark);
    clump(context, 7, -8.2, 2.6, 1.6, light, dark);
    clump(context, 0.8, -7.4, 2.4, 1.6, light, dark);
  },
  shrub(context, random, colour, burnt, leaves) {
    if (!leaves || burnt) return stems(context, random, 3.5, burnt ? CHAR : colour("#6e5844"), 5);
    const [light, dark] = [colour("#a3ad7a"), colour("#56603a")];
    clump(context, -2.2, -2, 2.6, 2, light, dark);
    clump(context, 2, -2.1, 2.6, 2.1, light, dark);
    clump(context, 0, -3.3, 2.4, 1.8, light, dark);
  },
  palm(context, random, colour, burnt, leaves) {
    const bark = burnt ? CHAR : colour("#8b6b45");
    const steps = 6;
    for (let k = 0; k < steps; k++) {
      const [t0, t1] = [k / steps, (k + 1) / steps];
      const at = (t: number) => [3.5 * t * t, -16 * t] as const;
      const [a, b] = [at(t0), at(t1)];
      trunk(context, a[0], a[1] + (k === 0 ? 0.5 : 0), b[0], b[1], 1.8 - t0 * 0.6, 1.8 - t1 * 0.6, bark);
      if (!burnt) {
        context.fillStyle = colour("#6d5236");
        context.fillRect(b[0] - 0.8, b[1], 1.6, 0.35);
      }
    }
    if (!leaves) {
      // The burnt stalks of its fronds hang from the top
      if (burnt)
        for (const way of [-1, -0.3, 0.5, 1])
          trunk(context, 3.5, -16, 3.5 + way * 3, -15 + Math.abs(way) * 1.5, 0.6, 0.2, CHAR);
      return;
    }
    const [light, dark] = [colour("#5d9a3e"), colour("#2b5a24")];
    for (let k = 0; k < 7; k++) {
      const angle = -Math.PI / 2 + (k - 3) * 0.55 + (random() - 0.5) * 0.2;
      const reach = 6.5 + random() * 1.5;
      const [tx, ty] = [
        3.5 + Math.cos(angle) * reach,
        -16 + Math.sin(angle) * reach * 0.6 + 2.5 * Math.abs(Math.cos(angle))
      ];
      const [mx, my] = [3.5 + Math.cos(angle) * reach * 0.5, -16 + Math.sin(angle) * reach * 0.5 - 1];
      context.fillStyle = k % 2 ? light : dark;
      context.beginPath();
      context.moveTo(3.5, -16.4);
      context.quadraticCurveTo(mx, my - 1, tx, ty);
      context.quadraticCurveTo(mx, my + 0.6, 3.5, -15.6);
      context.fill();
    }
  },
  cactus(context, random, colour, burnt) {
    const [light, dark] = burnt ? [CHAR, "#1c1917"] : [colour("#6fa052"), colour("#2f5a2c")];
    const column = (x: number, y0: number, y1: number, wide: number) => {
      const gradient = context.createLinearGradient(x - wide / 2, 0, x + wide / 2, 0);
      gradient.addColorStop(0, light);
      gradient.addColorStop(1, dark);
      context.fillStyle = gradient;
      context.beginPath();
      context.roundRect(x - wide / 2, y1, wide, y0 - y1, wide / 2);
      context.fill();
    };
    column(0, 0.5, -11, 2.8);
    const left = 4 + random() * 2;
    context.fillStyle = dark;
    column(-2.6, -left + 0.8, -left - 3.5, 1.7);
    context.fillRect(-2.6, -left - 0.4, 2.6, 1.4);
    const right = 6 + random() * 1.5;
    column(2.6, -right + 0.8, -right - 2.8, 1.6);
    context.fillRect(0, -right - 0.4, 2.6, 1.3);
  },
  fir(context, random, colour, burnt, leaves) {
    // Drawn 10 high, and made a little larger, so that it is seen on a phone beside the rock
    context.scale(1.3, 1.3);
    trunk(context, 0, 0.5, 0, -9.5, 1.1, 0.3, burnt ? CHAR : colour("#4a3628"));
    if (!leaves) return burnt ? stubs(context, random, -2, -8.5, 3, CHAR, 5) : undefined;
    const [light, dark, snow] = [colour("#356a48"), colour("#153826"), colour("#f2f6ff")];
    for (let k = 0; k < 3; k++) {
      const bottom = -1.5 - k * 2.6;
      const half = 4.2 - k * 1.05;
      const top = bottom - 4.4 + k * 0.2;
      context.fillStyle = k % 2 ? dark : light;
      context.beginPath();
      context.moveTo(-half, bottom);
      context.lineTo(0, top);
      context.lineTo(half, bottom);
      context.closePath();
      context.fill();
      // The snow that lies on each tier
      context.fillStyle = snow;
      context.beginPath();
      context.moveTo(-half * 0.55, bottom - (bottom - top) * 0.45);
      context.lineTo(0, top);
      context.lineTo(half * 0.75, bottom - (bottom - top) * 0.35);
      context.quadraticCurveTo(0, top + (bottom - top) * 0.6, -half * 0.55, bottom - (bottom - top) * 0.45);
      context.fill();
    }
  },
  mushroom(context, random, colour, burnt) {
    const caps = random() < 0.5 ? ["#c86ad8", "#e7a0f0"] : ["#5fd8c4", "#a8f2e6"];
    const one = (x: number, high: number, wide: number) => {
      trunk(context, x, 0.5, x + 0.2, -high, 0.9 * wide, 0.6 * wide, burnt ? CHAR : colour("#d9cfb8"));
      if (!burnt) {
        // They glow a little in the dark of the cave
        const glow = context.createRadialGradient(x, -high, 0, x, -high, 3.5 * wide);
        glow.addColorStop(0, `${caps[0]}66`);
        glow.addColorStop(1, `${caps[0]}00`);
        context.fillStyle = glow;
        context.fillRect(x - 3.5 * wide, -high - 3.5 * wide, 7 * wide, 7 * wide);
      }
      context.fillStyle = burnt ? "#1f1b19" : caps[0];
      context.beginPath();
      context.ellipse(x, -high, 2.4 * wide, 1.7 * wide, 0, Math.PI, 2 * Math.PI);
      context.fill();
      if (!burnt) {
        context.fillStyle = caps[1];
        context.beginPath();
        context.arc(x - 0.8 * wide, -high - 0.8 * wide, 0.4 * wide, 0, 2 * Math.PI);
        context.fill();
      }
    };
    one(-1.8, 2.5, 0.7);
    one(0.8, 3.8, 1);
    if (random() < 0.6) one(2.8, 1.8, 0.55);
  }
};

const sprites = new Map<string, HTMLCanvasElement | null>();
onPicturesLost(() => sprites.clear());
/** How many pictures of trees are kept at most: a round has a few kinds, each in a few looks. */
const SPRITES_KEPT = 64;
/** The room around a tree in its picture, in pixels of the field. */
const MARGIN = 2;

/** The picture of a tree in a look, at so many pixels of the canvas to one of the field: drawn once, then only placed. */
function spriteOf(tree: Tree, look: Look, sky: Sky, scale: number) {
  const variant = tree.seed % 3;
  const key = `${tree.kind} ${variant} ${look} ${sky} ${scale}`;
  if (sprites.has(key)) return sprites.get(key)!;
  if (sprites.size >= SPRITES_KEPT) sprites.clear();
  const { high, half } = SHAPES[tree.kind];
  const canvas = typeof document === "undefined" ? null : document.createElement("canvas");
  const context = canvas?.getContext("2d");
  if (!canvas || !context) {
    sprites.set(key, null);
    return null;
  }
  canvas.width = Math.ceil((2 * half + 2 * MARGIN) * scale);
  canvas.height = Math.ceil((high + 2 * MARGIN + 2) * scale);
  context.scale(scale, scale);
  context.translate(half + MARGIN, high + MARGIN + 2);
  const gain = SKY_LIGHT[sky][1];
  const colour = (hex: string, darker = 1) => lit(hex, gain, darker);
  const burnt = look === "charred" || look === "charred-stump";
  const stump = look === "stump" || look === "charred-stump";
  if (stump) {
    const cut = high * STUMP;
    context.beginPath();
    context.rect(-half - MARGIN, -cut, 2 * half + 2 * MARGIN, cut + MARGIN + 2);
    context.clip();
  }
  context.save();
  PAINTERS[tree.kind](context, createRandom(tree.seed), colour, burnt, !stump && !burnt);
  context.restore();
  if (stump && !burnt) {
    // The pale wood where it broke
    context.fillStyle = colour("#d9c49a");
    context.beginPath();
    const cut = high * STUMP;
    context.moveTo(-1, -cut + 0.2);
    context.lineTo(-0.2, -cut - 0.4);
    context.lineTo(0.4, -cut + 0.3);
    context.lineTo(1, -cut - 0.2);
    context.lineTo(1, -cut + 0.9);
    context.lineTo(-1, -cut + 0.9);
    context.fill();
  }
  sprites.set(key, canvas);
  return canvas;
}

/** Draws the picture of a tree with its foot at (0, 0) of the context. */
function place(context: CanvasRenderingContext2D, picture: HTMLCanvasElement, tree: Tree) {
  const { high, half } = SHAPES[tree.kind];
  context.drawImage(picture, -half - MARGIN, -high - MARGIN - 2, 2 * half + 2 * MARGIN, high + 2 * MARGIN + 2);
}

/** The flames of a tree: a few tongues over its crown, or over its stump. */
const CROWN: Tongue[] = [
  { at: -0.3, size: 0.7 },
  { at: 0.28, size: 0.6 },
  { at: 0, size: 1 }
];
const STUMP_FIRE: Tongue[] = [{ at: 0, size: 0.6 }];

/** How far the wind leans a tree, in radians, by a wind of 100. Our own value: enough to see which way it blows. */
const WIND_LEAN = 0.08;
/** How much the gusts sway it on top of that. */
const SWAY = 0.025;

/** How far a tree leans now, in radians, to the right: with the wind, swaying, and shaken by an explosion. */
export function leanOf(one: TreeNow, wind: number, now: number, soft: boolean) {
  const { flex } = SHAPES[one.tree.kind];
  const stiff = one.state === "snapped" || one.charred ? 0.25 : 1;
  const blown = clamp(wind / 100, -1.5, 1.5);
  let lean = WIND_LEAN * blown * flex * stiff;
  if (soft) return lean;
  const t = now / 1000;
  const phase = (one.tree.seed % 1000) / 159;
  lean +=
    SWAY *
    flex *
    stiff *
    (0.35 + Math.abs(blown)) *
    (Math.sin(t * 1.4 + phase) * 0.7 + Math.sin(t * 3.1 + phase * 2) * 0.3);
  if (one.shookAt !== null) {
    const after = (now - one.shookAt) / 1000;
    if (after < SHAKES) lean += 0.3 * one.shake * Math.exp(-after * 3) * Math.sin(after * 20);
  }
  return lean;
}

/**
 * Draws the trees, behind the tanks. `density` is the part of them that is drawn, from the quality of the graphics:
 * at the lowest quality fewer, chosen by their rank, the same on every screen of that quality.
 */
export function drawTrees(
  context: CanvasRenderingContext2D,
  grove: Grove | null,
  field: Pick<FieldState, "scenery">,
  wind: number,
  now: number,
  soft: boolean,
  density: number
) {
  if (!grove || grove.trees.length === 0) return;
  warmFlames();
  const sky = field.scenery?.sky ?? "plain";
  const scale = Math.max(0.5, Math.round(context.getTransform().a * 4) / 4) * 1.25;
  const soot = sootColor(sky);
  const share = 0.4 + 0.6 * density;
  context.save();
  context.imageSmoothingEnabled = true;
  for (const one of grove.trees) {
    const { tree } = one;
    if (tree.rank >= share) continue;
    const high = heightOf(tree);
    const seconds = one.fireAt === null ? -1 : (now - one.fireAt) / 1000;
    if (one.state !== "gone") {
      const stump = one.state === "snapped";
      const lean = leanOf(one, wind, now, soft);
      context.save();
      if (one.buried > 0) {
        // What dirt lies on is not seen
        context.beginPath();
        context.rect(tree.x - 50, one.base - 100, 100, 100 - one.buried);
        context.clip();
      }
      // Leaned from its foot, which stays where it stands
      context.translate(tree.x, one.base);
      context.transform(1, 0, -Math.tan(lean), 1, 0, 0);
      context.scale(tree.flip * tree.size, tree.size);
      const charred = spriteOf(tree, stump ? "charred-stump" : "charred", sky, scale);
      const whole = spriteOf(tree, stump ? "stump" : "whole", sky, scale);
      // While it burns its leaves go: the burnt tree shows through more and more
      const burnt = one.charred ? 1 : seconds < 0 ? 0 : rise(seconds, 1, TREE_FIRE.out - 1);
      if (burnt > 0 && charred) place(context, charred, tree);
      if (burnt < 1 && whole) {
        context.globalAlpha = 1 - burnt;
        place(context, whole, tree);
        context.globalAlpha = 1;
      }
      context.restore();
      if (seconds >= 0) {
        const level = flameLevel(seconds, TREE_FIRE);
        const top = stump ? high * STUMP : high;
        if (level > 0) {
          drawFireGlow(context, tree.x, one.base - top * 0.6, 5 + top * 0.7, 0.35 * level);
          const tongues = stump ? STUMP_FIRE : CROWN;
          const foot = one.base - (stump ? top * 0.6 : top * 0.35);
          const wide = SHAPES[tree.kind].half * tree.size * 1.6;
          drawFire(
            context,
            tongues,
            tree.x,
            foot,
            wide,
            TREE_FIRE.high * tree.size * (stump ? 0.6 : 1) * level,
            tree.seed,
            now,
            soft
          );
        }
        drawSoot(context, tree.x, one.base - top * 0.8, TREE_FIRE, seconds, tree.seed, wind, soot, soft, 0.5 * density);
      }
    }
    if (one.flying) drawFlying(context, one, sky, scale, now, soft);
  }
  context.restore();
}

/**
 * What of the trees drawn casts a soft shadow on the dirt (contactShadows.ts, issue 465): those that stand, or their
 * stumps, with their foot in the open. The crown is wider than the foot, but its shadow on the dirt is narrower than
 * it, as the light comes from above.
 */
export function treeCasters(grove: Grove | null, density: number): Caster[] {
  if (!grove) return [];
  const share = 0.4 + 0.6 * density;
  return grove.trees
    .filter((one) => one.tree.rank < share && one.state !== "gone" && one.buried <= 0 && !one.flying?.whole)
    .map(({ tree, base, state }) => ({
      x: tree.x,
      y: base,
      half: SHAPES[tree.kind].half * tree.size * (state === "snapped" ? 0.5 : 0.7),
      high: heightOf(tree) * (state === "snapped" ? STUMP : 1)
    }));
}

let warming = false;
let warmed = 0;

/**
 * Makes the pictures of the flames beforehand, when the page has nothing else to do: several trees that catch fire at
 * once would else make many of them in one frame, which a slow phone feels. They are those that wrecks burn with too.
 */
function warmFlames() {
  const all = FLAME_FILMS * FLAME_FRAMES;
  if (warming || warmed >= all || typeof window === "undefined") return;
  warming = true;
  const makeOne = () => {
    flamePicture(Math.floor(warmed / FLAME_FRAMES), warmed % FLAME_FRAMES);
    warmed++;
  };
  // Safari has no idle callbacks: there a few at a time between the frames
  const idle = typeof window.requestIdleCallback === "function";
  const work = (deadline?: IdleDeadline) => {
    if (deadline) while (warmed < all && deadline.timeRemaining() > 4) makeOne();
    else for (let k = 0; k < 2 && warmed < all; k++) makeOne();
    if (warmed >= all) warming = false;
    else if (idle) window.requestIdleCallback(work, { timeout: 2000 });
    else window.setTimeout(work, 60);
  };
  if (idle) window.requestIdleCallback(work, { timeout: 2000 });
  else window.setTimeout(work, 60);
}

/** Draws the part of a tree that flies off, until it is gone: it tumbles and falls, and fades. */
function drawFlying(
  context: CanvasRenderingContext2D,
  one: TreeNow,
  sky: Sky,
  scale: number,
  now: number,
  soft: boolean
) {
  const flying = one.flying!;
  const t = (now - flying.at) / 1000;
  if (t * 1000 > (soft ? FLIES / 2 : FLIES) || t < 0) {
    if (t > 0) one.flying = null;
    return;
  }
  const { tree } = one;
  const burnt = one.charred || one.fireAt !== null;
  const picture = spriteOf(tree, burnt ? "charred" : "whole", sky, scale);
  if (!picture) return;
  const cut = flying.whole ? 0 : SHAPES[tree.kind].high * STUMP;
  context.save();
  context.globalAlpha = 1 - rise(t * 1000, soft ? 0 : FLIES * 0.45, soft ? FLIES / 2 : FLIES);
  // Calm, it only fades where it stood
  const [x, y, turned] = soft ? [0, 0, 0] : [flying.vx * t, flying.vy * t + (FALLS * t * t) / 2, flying.spin * t];
  context.translate(tree.x + x, one.base - cut * tree.size + y);
  context.rotate(turned);
  context.scale(tree.flip * tree.size, tree.size);
  if (!flying.whole) {
    const { high, half } = SHAPES[tree.kind];
    context.beginPath();
    context.rect(-half - MARGIN, cut - high - MARGIN - 2, 2 * half + 2 * MARGIN, high - cut + MARGIN + 2);
    context.clip();
  }
  context.translate(0, cut);
  place(context, picture, tree);
  context.restore();
}
