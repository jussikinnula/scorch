/**
 * A little dust where falling dirt lands (issue 455), our own: in the original the dirt that hangs falls and the
 * ground just has its new shape. After nearly every explosion some dirt is left with nothing under it and falls a
 * moment later (`settle`); where it comes down, a puff of the dust of the riot bombs (dirtSpray.ts) rises, larger
 * where more of it fell, and the wind takes it.
 *
 * It is worked out once, when the terrain is told, from the columns where dirt fell and how much fell in each: never
 * looked for in a frame. The columns are taken in stretches, and a stretch has only a few puffs however wide it is,
 * the whole fall a few more, fewer at a lower quality. Everything comes from the terrain that every screen is told,
 * so every screen draws the same. Only the look: when and how the dirt falls does not change.
 */
import type { FieldState } from "../../shared/protocol";
import { groundAt, hasCeiling } from "../../shared/sim/terrain";
import { hash } from "./blasts";
import { DirtSource, Spray } from "./dirtSpray";
import type { Fall } from "./dirtWeapons";

/** How much dirt fell in a column of the field, and how far its top came down, in units of the field. */
export interface Landing {
  x: number;
  amount: number;
  drop: number;
}

/** How the dust rises where falling dirt lands. */
export interface FallLook {
  name: string;
  /** How far apart the puffs of a stretch are at least, in rows of the original's 440. */
  step: number;
  /** How many puffs a stretch has at most, however wide. */
  most: number;
  /** How large a puff is for the dirt that fell under it, as a share of the width of a ball of that dirt. */
  size: number;
  /** How hard the dust is thrown up, from 0 to 1. */
  strength: number;
  /** How many crumbs bounce off the top, as a share of what a spray of that strength throws. */
  pieces: number;
  /** How wide, as an angle to each side of up. */
  spread: number;
  /** How much dust, as a share of the usual. */
  dust: number;
  /** Whether the dust is pushed out along the ground to both sides, as by the dirt that lands on it. */
  sideways?: boolean;
  /** Whether a thin veil of dust hangs where the dirt fell through, from where it hung to where it landed. */
  veil?: boolean;
}

/** The looks to choose from on the trial page (issue 455): the first is how it was, with no dust. */
export const FALL_LOOKS: readonly FallLook[] = [
  { name: "0 · Now", step: 0, most: 0, size: 0, strength: 0, pieces: 0, spread: 0, dust: 0 },
  { name: "1 · Puff", step: 30, most: 3, size: 1.2, strength: 0.35, pieces: 0, spread: 1.2, dust: 1 },
  {
    name: "2 · Billow",
    step: 40,
    most: 3,
    size: 1.25,
    strength: 0.55,
    pieces: 0,
    spread: 0.35,
    dust: 1.2,
    sideways: true
  },
  { name: "3 · Crumbs", step: 30, most: 3, size: 1, strength: 0.6, pieces: 0.8, spread: 1, dust: 0.9 },
  { name: "4 · Veil", step: 30, most: 3, size: 1, strength: 0.3, pieces: 0, spread: 1.2, dust: 0.9, veil: true }
];

/** The look that the game draws. */
export const FALL_LOOK = 3;

/** How many puffs a whole fall has at most, at the full quality, however much fell: our own value, for the cost. */
export const FALL_MOST = 14;
/** How much dirt a stretch must have shed to raise any dust, in rows squared: a trickle raises none. */
const LEAST = 24;

/** A spray as it is followed, from a time on the clock of performance.now(). */
const source = (spray: Spray, start: number): DirtSource => ({
  spray,
  start,
  blown: null,
  shock: false,
  landed: new Map()
});

/** The parts of the fall that each raise a puff: where, how much dirt and how far it fell. */
interface Part {
  x: number;
  amount: number;
  drop: number;
  width: number;
}

/**
 * The stretches of the columns where dirt fell, as they come one after another, each cut into a few parts: the
 * dirt of each part, and where its middle is, by its dirt.
 */
function partsOf(landings: readonly Landing[], row: number, look: FallLook): Part[] {
  const sorted = [...landings].filter((one) => one.amount > 0).sort((a, b) => a.x - b.x);
  const stretches: Landing[][] = [];
  for (const one of sorted) {
    const last = stretches[stretches.length - 1];
    if (last && one.x - last[last.length - 1].x <= 4) last.push(one);
    else stretches.push([one]);
  }
  return stretches.flatMap((stretch) => {
    const width = stretch[stretch.length - 1].x - stretch[0].x + 1;
    const count = Math.max(1, Math.min(look.most, Math.round(width / (look.step * row))));
    return Array.from({ length: count }, (_, i) => {
      const these = stretch.filter(
        (one) => Math.min(count - 1, Math.floor(((one.x - stretch[0].x) / width) * count)) === i
      );
      const amount = these.reduce((sum, one) => sum + one.amount, 0);
      const x = these.reduce((sum, one) => sum + one.x * one.amount, 0) / (amount || 1);
      const drop = these.reduce((sum, one) => sum + one.drop * one.amount, 0) / (amount || 1);
      return { x, amount, drop, width: width / count };
    });
  });
}

/**
 * The dust where the dirt of a fall lands, from a time on: a few puffs along each stretch where it fell, from the
 * top of the ground after the fall, larger where more fell and stronger where it fell further. At most FALL_MOST
 * puffs, the largest, and a share of them at a lower quality (`particles`). With soft (prefers-reduced-motion) only
 * a faint haze, which dustPuffs keeps still.
 */
export function landingDust(
  landings: readonly Landing[],
  field: Pick<FieldState, "terrain" | "height" | "scenery">,
  at: number,
  look: FallLook,
  options: { particles?: number; soft?: boolean } = {}
): DirtSource[] {
  const { particles = 1, soft = false } = options;
  if (look.dust <= 0 || landings.length === 0) return [];
  const row = field.height / 440;
  const ceiling = hasCeiling(field);
  const most = Math.max(1, Math.round(FALL_MOST * particles));
  const parts = partsOf(landings, row, look)
    .filter((part) => part.amount >= LEAST * row * row)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, most);
  return parts.flatMap((part, i) => {
    const y = groundAt(field.terrain, Math.round(part.x), field.height, ceiling);
    if (y >= field.height) return [];
    // As wide as a ball of the dirt that fell there, within bounds: a sliver is a small puff, a hill a large one
    const ball = Math.sqrt(part.amount / Math.PI);
    const size = Math.min(70 * row, Math.max(8 * row, ball * 1.6 * look.size));
    // Dirt that fell further lands harder
    const hard = Math.min(1.3, 0.7 + part.drop / (80 * row));
    const salt = Math.round(hash(Math.round(part.x), Math.round(part.amount), 455) * 1000);
    // Not all at once, but the same on every screen
    const start = at + ((i * 37) % 5) * 20;
    const spray = (direction: number, extra: Partial<Spray> = {}): Spray => ({
      x: part.x,
      y,
      size,
      direction,
      spread: look.spread,
      strength: look.strength * hard,
      pieces: look.pieces,
      rim: 0.15,
      dust: look.dust * (soft ? 0.6 : 1),
      salt,
      ...extra
    });
    const made = look.sideways
      ? [-1, 1].map((side) => source(spray(-Math.PI / 2 + side * 1.15, { salt: salt + side }), start))
      : [source(spray(-Math.PI / 2), start)];
    // The veil where it fell through, only where it fell far enough to be seen
    if (look.veil && !soft && part.drop > 12 * row) {
      for (const share of [0.3, 0.6, 0.9]) {
        made.push(
          source(
            spray(-Math.PI / 2, {
              y: y - part.drop * share,
              size: Math.min(size, Math.max(6 * row, part.width * 0.6)),
              spread: Math.PI,
              strength: 0.05,
              pieces: 0,
              rim: 0,
              dust: look.dust * 0.8,
              salt: salt + Math.round(share * 10)
            }),
            start
          )
        );
      }
    }
    return made;
  });
}

/**
 * The dust where the dirt of the falls lands, each from the terrain after it fell. None while the pulse of an Earth
 * Disrupter runs (pulsing): it raises dust of its own all along the ground, the dirt that it brings down with it.
 */
export function fallsDust(
  falls: readonly Fall[],
  field: Pick<FieldState, "terrain" | "height" | "scenery">,
  look: FallLook,
  options: { particles?: number; soft?: boolean; pulsing?: boolean } = {}
): DirtSource[] {
  if (options.pulsing) return [];
  return falls.flatMap((fall) =>
    landingDust(fall.landings ?? [], fall.terrain ? { ...field, terrain: fall.terrain } : field, fall.at, look, options)
  );
}
