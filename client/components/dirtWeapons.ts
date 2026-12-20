/**
 * The look of the weapons that move dirt and burn nothing (issues 456, 457 and 458), our own: in the original a
 * digger and an Earth Disrupter show a flat ball where they land, and a ball of dirt is in the ground at once with
 * nothing around it (docs/ORIGINAL.md, "Dirt weapons"). They are drawn with the dust and the flying dirt of the riot
 * bombs (dirtSpray.ts), in the colour of the ground of the round:
 *
 * - **Diggers and sandhogs:** in place of the brown ball of a digger, dust that rises from the ground where the dirt
 *   over its tunnels has fallen, when it falls: then, and not when it digs. With Suspend Dirt the dirt may stay up for
 *   a while, and the dust waits for it; if it never falls, no dust comes.
 * - **Earth Disrupter:** a pulse that runs through the ground from where it lands, out to both ends of the field,
 *   raising dust and a few crumbs where it passes, so that one sees that it did something everywhere.
 * - **Dirt Clod, Dirt Ball, Ton of Dirt:** a splash of clods, crumbs and dust thrown out of the edge of the ball. The
 *   ball itself is in the ground at once and as large as the weapon makes it, as measured: only what flies around it
 *   is new. A destroyed tank that goes up as a ball of dirt throws the same.
 *
 * Only the look: no dirt is moved, nothing waits for it, and all of it comes from the explosions and the terrain that
 * every screen is told. Nothing of it is fire, so it does not light the land at night (landGlow.ts).
 */
import type { FieldState } from "../../shared/protocol";
import { ORIGINAL_SCALE } from "../../shared/sim/shots";
import { groundAt, hasCeiling } from "../../shared/sim/terrain";
import { findWeapon } from "../../shared/weapons";
import type { Explosion } from "./blasts";
import { DirtSource, dustColor, lightAt, Spray } from "./dirtSpray";

/** How the dust rises where the dirt over the tunnels of a digger or a sandhog has fallen. */
export interface DiggerLook {
  /** How far apart the puffs rise along the ground that fell, in units of the field. */
  step: number;
  /** How large each puff is, in units of the field, for a weapon of one head: more heads, larger. */
  size: number;
  /** How hard the dust is thrown up, from 0 to 1: a haze low, or a billow. */
  strength: number;
  /** How many crumbs fly with it, as a share of what a spray of that strength throws. */
  pieces: number;
  /** How wide, as an angle to each side of up. */
  spread: number;
  /** How much dust, as a share of the usual. */
  dust: number;
}

/** How the ground shows the pulse of an Earth Disrupter. */
export interface DisrupterLook {
  /** Whether a crest of light runs along the top of the dirt with the pulse. */
  crest: boolean;
  /** Whether the field shudders for a moment as it goes (never with less motion asked for). */
  shake: boolean;
  /** How much dust the pulse raises where it passes, as a share of the usual. */
  dust: number;
}

/** How a ball of dirt splashes as it lands. */
export interface BallLook {
  /** How hard the clods are thrown out, from 0 to about 1. */
  power: number;
  /** How wide around the top of the ball, as an angle to each side. */
  spread: number;
  /** How much dust, as a share of the usual. */
  dust: number;
}

/** A choice of look of each group, by its number in its list: 0 is the look as it was, a ball or nothing. */
export interface DirtLook {
  digger: number;
  disrupter: number;
  ball: number;
}

export const DIGGER_LOOKS: readonly { name: string; look: DiggerLook | null }[] = [
  { name: "0 · Now", look: null },
  { name: "1 · Haze", look: { step: 40, size: 30, strength: 0.5, pieces: 0, spread: 0.7, dust: 1 } },
  { name: "2 · Cloud", look: { step: 34, size: 40, strength: 0.9, pieces: 0.12, spread: 0.6, dust: 1 } },
  { name: "3 · Cloud and crumbs", look: { step: 34, size: 40, strength: 0.9, pieces: 0.5, spread: 0.8, dust: 1 } }
];

export const DISRUPTER_LOOKS: readonly { name: string; look: DisrupterLook | null }[] = [
  { name: "0 · Now", look: null },
  { name: "1 · Ripple", look: { crest: true, shake: false, dust: 0.7 } },
  { name: "2 · Shudder", look: { crest: true, shake: true, dust: 0.7 } },
  { name: "3 · Dust wave", look: { crest: false, shake: false, dust: 1.6 } }
];

export const BALL_LOOKS: readonly { name: string; look: BallLook | null }[] = [
  { name: "0 · Now", look: null },
  { name: "1 · Splash", look: { power: 1.1, spread: 1.4, dust: 0.9 } },
  { name: "2 · Dusty", look: { power: 0.6, spread: 1.75, dust: 1.4 } }
];

/** The looks that the game draws. */
export const DIRT_LOOK: DirtLook = { digger: 2, disrupter: 1, ball: 2 };

/** Which group of looks a weapon is drawn by, if any. The sandhogs are drawn as the diggers. */
export function dirtGroup(weapon: string): keyof DirtLook | null {
  const kind = findWeapon(weapon)?.kind;
  if (kind === "digger" || kind === "sandhog") return "digger";
  if (kind === "disrupter") return "disrupter";
  if (kind === "dirt") return "ball";
  return null;
}

/** Whether the explosion of a weapon is drawn as its dust and dirt by a look, and not as the ball it was. */
export function drawnAsDirt(weapon: string, look: DirtLook = DIRT_LOOK) {
  // Of a sandhog only where it goes into the ground, not its charges (dirtOfWeapon)
  const group = findWeapon(weapon)?.kind === "sandhog" ? null : dirtGroup(weapon);
  if (group === "digger") return DIGGER_LOOKS[look.digger]?.look != null;
  if (group === "disrupter") return DISRUPTER_LOOKS[look.disrupter]?.look != null;
  return false;
}

/** A spray as it is followed, from a time on the clock of performance.now(). */
const source = (spray: Spray, start: number): DirtSource => ({
  spray,
  start,
  blown: null,
  shock: false,
  landed: new Map()
});

/**
 * Which way the dirt of a hole in the ground comes out: up, leaning out of a slope, as a drill throws its cuttings
 * back the way it went in. From the top of the ground beside it, as every screen is told it.
 */
export function outOfGround(field: Pick<FieldState, "terrain" | "height" | "scenery">, x: number) {
  const ceiling = hasCeiling(field);
  const top = (at: number) => groundAt(field.terrain, at, field.height, ceiling);
  const reach = 8;
  const slope = (top(x + reach) - top(x - reach)) / (2 * reach);
  // Half way between straight up and square to the slope, so that it does not lie down on a steep one
  return -Math.PI / 2 + 0.5 * Math.atan(slope);
}

/**
 * The dust that rises where the dirt over the tunnels of digging weapons has fallen, from a time on: puffs along each
 * stretch of the columns where it fell, from the top of the ground as it is after the fall.
 */
function collapseDust(
  columns: readonly number[],
  field: Pick<FieldState, "terrain" | "height" | "scenery">,
  look: DiggerLook,
  heads: number,
  at: number
) {
  const sorted = [...columns].sort((a, b) => a - b);
  // The stretches of the ground that fell, as the columns come one after another
  const stretches: [number, number][] = [];
  for (const x of sorted) {
    const last = stretches[stretches.length - 1];
    if (last && x - last[1] <= 4) last[1] = x;
    else stretches.push([x, x]);
  }
  const length = stretches.reduce((sum, [from, to]) => sum + to - from + 1, 0);
  // Not too many puffs for a wide fall: they lie further apart
  const step = Math.max(look.step, length / MOST_PUFFS);
  const places = stretches.flatMap(([from, to]) => {
    const count = Math.max(1, Math.round((to - from + 1) / step));
    const gap = (to - from) / count;
    return Array.from({ length: count }, (_, i) => from + gap * (i + 0.5));
  });
  // A larger weapon, with more heads, raises more: the Baby Digger the least, the Heavy Sandhog the most
  const size = look.size * (0.85 + 0.05 * heads);
  return places.flatMap((x, i) => {
    const y = groundAt(field.terrain, Math.round(x), field.height, hasCeiling(field));
    if (y >= field.height) return [];
    return [
      source(
        {
          x,
          y,
          size,
          direction: outOfGround(field, x),
          spread: look.spread,
          strength: look.strength,
          pieces: look.pieces,
          rim: 0.3,
          dust: look.dust,
          salt: i
        },
        // Not all at once, but the same on every screen
        at + ((i * 37) % 5) * 25
      )
    ];
  });
}

/** How many puffs the dust of a fall has at most, however wide the fall: our own value, for the cost of drawing. */
const MOST_PUFFS = 16;

/** Where a digger or a sandhog went into the ground, until the dirt over its tunnels falls. */
export interface Hole {
  x: number;
  y: number;
  weapon: string;
  at: number;
  look: DiggerLook;
}

/** When dirt fell, and in which columns of the field. */
export interface Fall {
  at: number;
  columns: readonly number[];
  /** The terrain after it fell, when the field that is drawn may not have it yet. */
  terrain?: FieldState["terrain"];
}

/**
 * How far from its hole the dirt that falls is taken to be over the tunnels of a digger or a sandhog, in units of the
 * field: its tunnels spread about 100 to 150 pixels of the original from where it went in. Our own value.
 */
export const HOLE_REACH = 320;

/**
 * Raises the dust of the holes when dirt falls over their tunnels, at the time it fell and where it fell. Returns the
 * holes that are still waiting, and the dust of those that are not.
 */
export function followHoles(
  holes: readonly Hole[],
  falls: readonly Fall[],
  field: Pick<FieldState, "terrain" | "height" | "scenery">
): { holes: Hole[]; sources: DirtSource[] } {
  const sources: DirtSource[] = [];
  let waiting = [...holes];
  for (const fall of falls) {
    const near = (hole: Hole, x: number) => Math.abs(x - hole.x) <= HOLE_REACH;
    const over = waiting.filter((hole) => fall.at >= hole.at && fall.columns.some((x) => near(hole, x)));
    if (over.length === 0) continue;
    waiting = waiting.filter((hole) => !over.includes(hole));
    // Dirt that fell over the tunnels of several at once raises its dust once
    const columns = fall.columns.filter((x) => over.some((hole) => near(hole, x)));
    const heads = Math.max(...over.map((hole) => findWeapon(hole.weapon)?.warheads ?? 1));
    const after = fall.terrain ? { ...field, terrain: fall.terrain } : field;
    sources.push(...collapseDust(columns, after, over[0].look, heads, fall.at));
  }
  return { holes: waiting, sources };
}

/** The splash of a ball of dirt as it lands: thrown out of its edge, up and to the sides. */
function ballDirt(explosion: Explosion, look: BallLook) {
  return [
    source(
      {
        x: explosion.x,
        y: explosion.y,
        size: explosion.radius,
        direction: -Math.PI / 2,
        spread: look.spread,
        strength: look.power * Math.min(1.3, 0.75 + explosion.radius / 140),
        rim: 0.9,
        dust: look.dust
      },
      explosion.at
    )
  ];
}

/** The pulse of an Earth Disrupter through the ground, as it is followed. */
export interface Pulse {
  x: number;
  at: number;
  look: DisrupterLook;
  /** How far out the pulse has raised its dust on each side, in steps of PULSE.step. */
  raised: [number, number];
}

/** How the pulse of an Earth Disrupter runs. Our own values. */
export const PULSE = {
  /** How fast it runs along the field, in units of the field a second: out to the ends of a field in a second or two. */
  speed: 700,
  /** How far apart it raises dust, in units of the field. */
  step: 56,
  /** How long the crest along the top of the dirt is, behind its front, in units of the field. */
  crest: 220,
  /** How long it is seen, in milliseconds: once it has reached the ends, the crest fades. */
  fade: 700,
  /** How long the field shudders, in milliseconds, and how far at most, in pixels of the screen. */
  shake: 650,
  shudder: 3.5,
  /** How fast it shudders, a second. Slow enough not to flicker. */
  rate: 11
};

/** The dust that the pulse raises at a place of the field, from the top of the ground there now. */
function pulseDust(
  field: Pick<FieldState, "terrain" | "height" | "scenery">,
  x: number,
  at: number,
  look: DisrupterLook
) {
  const y = groundAt(field.terrain, x, field.height, hasCeiling(field));
  if (y >= field.height) return null;
  return source(
    {
      x,
      y,
      // More dust is larger puffs, thrown higher, as well as more of them
      size: 20 + 15 * look.dust,
      direction: -Math.PI / 2,
      spread: 0.6,
      strength: 0.2 + 0.25 * look.dust,
      rim: 0,
      dust: look.dust,
      salt: 457
    },
    at
  );
}

/**
 * The dust and dirt that a new explosion of a dirt weapon throws by a look, and the pulse of an Earth Disrupter. The
 * explosion is marked as drawn so (dirt), so that the ball it was is not drawn too.
 */
export function dirtOfWeapon(
  explosion: Explosion & { dirt?: boolean },
  field: Pick<FieldState, "terrain" | "height" | "scenery">,
  look: DirtLook = DIRT_LOOK
): { sources: DirtSource[]; pulse: Pulse | null; hole?: Hole } {
  const group = dirtGroup(explosion.weapon);
  if (group === "digger") {
    const chosen = DIGGER_LOOKS[look.digger]?.look;
    // A sandhog goes in with a tiny explosion as wide as its tunnel; its charges are explosions of fire, as before
    const charge = findWeapon(explosion.weapon)?.kind === "sandhog" && explosion.radius > ORIGINAL_SCALE;
    if (!chosen || charge) return { sources: [], pulse: null };
    explosion.dirt = true;
    const { x, y, weapon, at } = explosion;
    return { sources: [], pulse: null, hole: { x, y, weapon, at, look: chosen } };
  }
  if (group === "disrupter") {
    const chosen = DISRUPTER_LOOKS[look.disrupter]?.look;
    if (!chosen) return { sources: [], pulse: null };
    explosion.dirt = true;
    // Where it lands, a little of the ground is thrown up, as by a thump from below
    const thump = source(
      {
        x: explosion.x,
        y: explosion.y,
        size: 26,
        direction: -Math.PI / 2,
        spread: 1.1,
        strength: 0.45,
        dust: 0.8,
        rim: 0.1
      },
      explosion.at
    );
    return { sources: [thump], pulse: { x: explosion.x, at: explosion.at, look: chosen, raised: [0, 0] } };
  }
  if (group === "ball") {
    const chosen = BALL_LOOKS[look.ball]?.look;
    // The ball itself is drawn by the terrain, as before: this is only what flies around it
    return { sources: chosen ? ballDirt(explosion, chosen) : [], pulse: null };
  }
  return { sources: [], pulse: null };
}

/** How long a pulse runs, in milliseconds: until it has reached the farther end of the field. */
const runTime = (pulse: Pulse, width: number) => (Math.max(pulse.x, width - pulse.x) / PULSE.speed) * 1000;

/**
 * Follows the pulses: lets go of those that are over, and raises the dust where each has come to since, from the top
 * of the ground as it is then, after the hanging dirt has come down. Returns the new dust, for those that are followed.
 */
export function followPulses(
  pulses: Pulse[],
  field: Pick<FieldState, "terrain" | "height" | "width" | "scenery">,
  now: number
): { pulses: Pulse[]; raised: DirtSource[] } {
  const raised: DirtSource[] = [];
  // Even one that is over raises what it has not yet, as after a frame that came late
  for (const pulse of pulses) {
    const reached = Math.max(0, ((now - pulse.at) / 1000) * PULSE.speed);
    for (const side of [0, 1] as const) {
      const direction = side === 0 ? -1 : 1;
      while (true) {
        const next = (pulse.raised[side] + 1) * PULSE.step;
        const x = pulse.x + direction * next;
        if (next > reached || x < 0 || x >= field.width) break;
        pulse.raised[side]++;
        const dust = pulseDust(field, x, pulse.at + (next / PULSE.speed) * 1000, pulse.look);
        if (dust) raised.push(dust);
      }
    }
  }
  const kept = pulses.filter((pulse) => now < pulse.at + runTime(pulse, field.width) + PULSE.fade);
  return { pulses: kept, raised };
}

/** The tops of the ground of a terrain, every few units, kept while the terrain is the same. */
let surface: { of: unknown; every: number; tops: Float32Array } | null = null;
function topsOf(field: Pick<FieldState, "terrain" | "height" | "width" | "scenery">, every: number) {
  if (surface?.of === field.terrain && surface.every === every) return surface.tops;
  const ceiling = hasCeiling(field);
  const tops = new Float32Array(Math.ceil(field.width / every) + 1);
  for (let i = 0; i < tops.length; i++) tops[i] = groundAt(field.terrain, i * every, field.height, ceiling);
  surface = { of: field.terrain, every, tops };
  return tops;
}

/**
 * Draws the crest of the pulses that have one: a pale band just under the top of the dirt that runs out to both ends
 * of the field from where the Earth Disrupter landed, brightest at its front, and fades. With soft (less motion asked
 * for) nothing runs: the dust it raises is enough.
 */
export function drawPulses(
  context: CanvasRenderingContext2D,
  pulses: readonly Pulse[],
  field: Pick<FieldState, "terrain" | "height" | "width" | "scenery">,
  now: number,
  pixel: number,
  soft: boolean
) {
  if (soft || pulses.length === 0) return;
  const every = 4;
  const row = field.height / 440;
  const width = Math.max(pixel * 3, row * 4);
  const [red, green, blue] = dustColor(field.scenery);
  // Paler than the dust, under the light of the middle of the field
  const gain = lightAt(field.scenery?.sky ?? "plain", 0.5);
  const pale = [red, green, blue].map((value, c) =>
    Math.min(255, Math.round((value + (255 - value) * 0.35) * gain[c]))
  );
  let tops: Float32Array | null = null;
  context.save();
  context.lineWidth = width;
  context.lineJoin = "round";
  context.lineCap = "round";
  for (const pulse of pulses) {
    if (!pulse.look.crest || now < pulse.at) continue;
    const time = now - pulse.at;
    const run = runTime(pulse, field.width);
    const front = (time / 1000) * PULSE.speed;
    const fading = time > run ? 1 - (time - run) / PULSE.fade : 1;
    if (fading <= 0) continue;
    tops ??= topsOf(field, every);
    for (const direction of [-1, 1]) {
      const head = pulse.x + direction * Math.min(front, field.width);
      const tail = pulse.x + direction * Math.max(0, front - PULSE.crest);
      const [from, to] = [Math.max(0, Math.min(head, tail)), Math.min(field.width, Math.max(head, tail))];
      if (to - from < every) continue;
      // Fainter the farther it has run, and gone where it has left the field
      const far = Math.min(1, front / field.width);
      const alpha = 0.8 * (1 - 0.4 * far) * fading;
      const gradient = context.createLinearGradient(tail, 0, head, 0);
      gradient.addColorStop(0, `rgba(${pale.join(", ")}, 0)`);
      gradient.addColorStop(1, `rgba(${pale.join(", ")}, ${alpha.toFixed(3)})`);
      context.strokeStyle = gradient;
      context.beginPath();
      let started = false;
      for (let i = Math.floor(from / every); i <= Math.ceil(to / every) && i < tops.length; i++) {
        const top = tops[i];
        // Over a hole to the bottom there is no ground to run along
        if (top >= field.height) {
          started = false;
          continue;
        }
        // Just under the top of the dirt, as a dull flash in it
        const [x, y] = [i * every, top + width / 2];
        if (started) context.lineTo(x, y);
        else context.moveTo(x, y);
        started = true;
      }
      context.stroke();
      // A wide faint glow of it deeper in the dirt, the same line moved down
      context.save();
      context.translate(0, width * 1.5);
      context.lineWidth = width * 3;
      context.globalAlpha = 0.3;
      context.stroke();
      context.restore();
    }
  }
  context.restore();
}

/**
 * How far the field is moved up or down now by the shudder of the pulses that have one, in pixels of the screen: a
 * few, for a moment, and none with soft (less motion asked for). The canvas is moved as it is, so nothing is drawn
 * again for it.
 */
export function shakeOf(pulses: readonly Pulse[], now: number, soft: boolean) {
  if (soft) return 0;
  let most = 0;
  for (const pulse of pulses) {
    const time = now - pulse.at;
    if (!pulse.look.shake || time < 0 || time >= PULSE.shake) continue;
    const left = 1 - time / PULSE.shake;
    const offset = PULSE.shudder * left * left * Math.sin((2 * Math.PI * PULSE.rate * time) / 1000);
    if (Math.abs(offset) > Math.abs(most)) most = offset;
  }
  return Math.round(most * 4) / 4;
}
