/**
 * The trial of electric light (issues 377 and 376, the hidden page #/electric): the arcs that jump over a tank that
 * lightning has struck. They are lines as jagged as the bolt itself (storm.ts), between points on the outline of the
 * tank, along its barrel, on the ring of its shield and on the ground beside it. Each lives for less than a tenth of a
 * second and is then another, and they come in bursts that die away. All of it is only drawn, from the place of the
 * strike and how long ago it was, so that every screen shows the same.
 */
import type { TankState, TankType } from "../../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS, TURRET_LENGTH, widthOf } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { barrelAngle, MIDDLE_BARREL, SIDE_BARRELS } from "../../shared/sim/shots";
import { outlines, planFacing, smooth } from "../tanks";
import { clamp, rise } from "./fireFilm";
import { jagged, LEADER } from "./storm";
import { hash } from "./stormCloud";

type Point = { x: number; y: number };

/** The arcs to choose from: fine ones on the hull, into the ground, leaping off it, and a glow with brushes of light. */
export type ArcLook = "fine" | "ground" | "leap" | "glow";
/** Where the arcs run on a tank with a shield: along its ring, or on the tank as without one. */
export type RingLook = "ring" | "tank";

/** How long the arcs are seen after the strike, in milliseconds, and those of a tank that the strike destroyed. */
export const ARCS_TIME = 1050;
export const FIERCE_TIME = 1250;

// Lines of electricity, shared by the arcs of a tank and the strands of the beam

/** A line of electricity: how bright it is, from 0 to 1, and how wide, as a share of the others. */
export interface Arc {
  points: readonly Point[];
  level: number;
  width: number;
}

/** The blue around an arc, the pale blue in it and its near white core, as those of the bolt. */
const HALO = "70, 110, 255";
const GLOW = "150, 180, 255";
const CORE = "238, 244, 255";

/**
 * Draws lines of electricity: a blue halo that is laid over, so that it is seen on snow and a bright sky too, a pale
 * glow that is added, and a near white core. Lines of about the same brightness are one path, so that many cost little.
 *
 * @param core How wide the core is, in pixels of the field.
 * @param halo How strong the halo is: none for lines that are in the light of the beam already, as it costs the most.
 */
export function drawArcs(context: CanvasRenderingContext2D, arcs: readonly Arc[], core: number, halo = 0.3) {
  const steps = new Map<number, Arc[]>();
  for (const arc of arcs) {
    const step = Math.round(clamp(arc.level) * 5) * 10 + (arc.width > 0.7 ? 1 : 0);
    if (step < 10) continue;
    steps.set(step, [...(steps.get(step) ?? []), arc]);
  }
  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  for (const [color, width, alpha, added] of [
    [HALO, 5.5, halo, false],
    [GLOW, 2.4, 0.5, true],
    [CORE, 1, 1, false]
  ] as const) {
    if (alpha === 0) continue;
    context.globalCompositeOperation = added ? "lighter" : "source-over";
    for (const [step, lines] of steps) {
      const level = Math.floor(step / 10) / 5;
      context.beginPath();
      for (const { points } of lines)
        points.forEach(({ x, y }, i) => (i === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
      context.strokeStyle = `rgba(${color}, ${alpha * level})`;
      context.lineWidth = core * width * (step % 10 ? 1 : 0.6);
      context.stroke();
    }
  }
  context.restore();
}

const lights = new Map<string, HTMLCanvasElement>();

/** Lays a round light over a place, from its middle fading out to its radius. */
export function drawLight(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  level: number
) {
  if (level <= 0.01) return;
  let light = lights.get(color);
  if (!light) {
    light = Object.assign(document.createElement("canvas"), { width: 128, height: 128 });
    const paint = light.getContext("2d");
    if (paint) {
      const fade = paint.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (let i = 0; i <= 10; i++) {
        const out = i / 10;
        fade.addColorStop(out, `rgba(${color}, ${((1 - out) ** 2 * (1 - 0.3 * out)).toFixed(3)})`);
      }
      paint.fillStyle = fade;
      paint.fillRect(0, 0, 128, 128);
    }
    lights.set(color, light);
  }
  context.save();
  context.globalCompositeOperation = "lighter";
  context.globalAlpha = clamp(level);
  context.imageSmoothingEnabled = true;
  context.drawImage(light, x - radius, y - radius, 2 * radius, 2 * radius);
  context.restore();
}

// The tanks that were struck

/** A tank that lightning struck: where the bolt ended and when it began, on the clock of the field. */
export interface Struck {
  id: number;
  x: number;
  at: number;
}

type Strike = { x2: number; y2: number; at: number; lightning?: boolean };

/** The tank a bolt ended on, if any: a bolt that strikes a tank ends at the top of it, and one that misses in the ground. */
export const struckBy = (beam: Strike, tanks: readonly TankState[]) =>
  tanks.find((tank) => Math.abs(tank.x - beam.x2) <= widthOf(tank) / 2 && Math.abs(tank.y - TANK_HEIGHT - beam.y2) < 1);

/** Follows the tanks that were struck: adds those of the bolts not seen before, and lets go those whose arcs are over. */
export function followStruck(
  struck: readonly Struck[],
  seen: WeakSet<object>,
  beams: readonly Strike[],
  tanks: readonly TankState[],
  now: number
): Struck[] {
  const added = beams.flatMap((beam): Struck[] => {
    if (!beam.lightning || seen.has(beam)) return [];
    seen.add(beam);
    const tank = struckBy(beam, tanks);
    return tank ? [{ id: tank.id, x: beam.x2, at: beam.at }] : [];
  });
  return [...struck.filter(({ at }) => now - at < FIERCE_TIME && now >= at), ...added];
}

// How strong the arcs are

/** A burst of arcs: up at once at a time and gone about so long after it. */
const burst = (age: number, at: number, time: number) => (age < at ? 0 : Math.exp(-(((age - at) / time) ** 2)));

/**
 * How many of the arcs are seen at an age, from 0 to 1. A struck tank crackles at once, a few times more, each less, and
 * is quiet. One that the strike destroyed crackles on and ever harder, until it explodes.
 */
export function arcLevel(age: number, fierce = false) {
  const after = age - LEADER;
  if (after < 0) return 0;
  if (fierce) {
    if (after > FIERCE_TIME - LEADER) return 0;
    return 0.5 * burst(after, 0, 170) + 0.35 + 0.65 * clamp(after / 1050) ** 1.6;
  }
  if (age >= ARCS_TIME) return 0;
  const level = Math.max(burst(after, 0, 230), 0.72 * burst(after, 330, 120), 0.5 * burst(after, 560, 90));
  return Math.max(level, 0.34 * burst(after, 790, 70)) * (1 - rise(age, ARCS_TIME - 120, ARCS_TIME));
}

/** How bright the calm glow is that is seen in place of the arcs when less motion is asked for: one slow pulse. */
export const calmLevel = (age: number, time = ARCS_TIME) => rise(age, 0, 200) * (1 - rise(age, 350, time));

// Where they run

/** The points of a tank that arcs jump between, from the middle of its bottom: those of its outline, and its barrels. */
interface Shape {
  outline: Point[];
  loops: Point[][];
}
const shapes = new Map<string, Shape>();

function shapeOf(type: TankType, angle: number): Shape {
  const key = `${type}|${angle > 90}`;
  const had = shapes.get(key);
  if (had) return had;
  const rows = planFacing(type, angle);
  const [wide, high] = [TANK_WIDTHS[type] / rows[0].length, TANK_HEIGHT / rows.length];
  const loops = outlines(rows).map((loop) =>
    smooth(loop).map(([column, row]) => ({ x: column * wide - TANK_WIDTHS[type] / 2, y: row * high - TANK_HEIGHT }))
  );
  // Every point of the outline about a pixel of the field from the next, but for its underside
  const outline = loops.flatMap((loop) =>
    loop.flatMap((from, i) => {
      const to = loop[(i + 1) % loop.length];
      const count = Math.max(1, Math.round(Math.hypot(to.x - from.x, to.y - from.y)));
      return Array.from({ length: count }, (_, k) => ({
        x: from.x + ((to.x - from.x) * k) / count,
        y: from.y + ((to.y - from.y) * k) / count
      })).filter(({ y }) => y < -2.5);
    })
  );
  const shape = { outline, loops };
  shapes.set(key, shape);
  return shape;
}

/** What the arcs of a tank run on. */
export interface Stage {
  tank: Pick<TankState, "x" | "y" | "angle">;
  type: TankType;
  /** How high the ground is at a column, as a y of the field. */
  ground: (x: number) => number;
  /** The ring of its shield, where it is in the air, if the arcs run along it. */
  ring?: { middle: Point; radius: number; arcs: readonly { from: number; to: number }[] } | null;
}

/** A jagged line that bows aside in its middle by so much, up for what is over a tank. */
function bowed(random: () => number, from: Point, to: Point, bow: number, rough: number): Point[] {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const depth = length > 22 ? 4 : length > 9 ? 3 : 2;
  return jagged(random, from, to, rough, depth).map((point, i, all) => {
    const t = i / (all.length - 1);
    return { x: point.x, y: point.y - bow * 4 * t * (1 - t) };
  });
}

type Kind = "hull" | "barrel" | "earth" | "leap" | "brush";

/** How an arc is drawn: how many there are at most, and how likely each kind of them is. */
const LOOKS: Record<ArcLook, { count: number; kinds: [Kind, number][]; glow: number; rim: number; sparks: number }> = {
  fine: {
    count: 7,
    kinds: [
      ["hull", 0.5],
      ["barrel", 0.28],
      ["earth", 0.22]
    ],
    glow: 0.3,
    rim: 0,
    sparks: 4
  },
  ground: {
    count: 8,
    kinds: [
      ["earth", 0.6],
      ["hull", 0.25],
      ["barrel", 0.15]
    ],
    glow: 0.34,
    rim: 0,
    sparks: 6
  },
  leap: {
    count: 10,
    kinds: [
      ["leap", 0.45],
      ["barrel", 0.2],
      ["hull", 0.15],
      ["earth", 0.2]
    ],
    glow: 0.5,
    rim: 0.2,
    sparks: 12
  },
  glow: {
    count: 11,
    kinds: [
      ["brush", 0.75],
      ["hull", 0.25]
    ],
    glow: 0.45,
    rim: 0.9,
    sparks: 0
  }
};

/** The barrels of a tank, each from where it turns to its tip. */
function barrelsOf({ tank, type }: Stage): [Point, Point][] {
  return (type === "triple" ? [...SIDE_BARRELS, MIDDLE_BARREL] : [MIDDLE_BARREL]).map((barrel) => {
    const turned = (barrelAngle(tank.angle, barrel) * Math.PI) / 180;
    const root = { x: tank.x + barrel.dx, y: tank.y - TANK_HEIGHT };
    const length = barrel.length ?? TURRET_LENGTH;
    return [root, { x: root.x + Math.cos(turned) * length, y: root.y - Math.sin(turned) * length }];
  });
}

/** The lines of one arc, the second of them a fork of it. */
function arcLines(random: () => number, kind: Kind, stage: Stage, reach: number): Point[][] {
  const { tank, type, ground } = stage;
  const { outline } = shapeOf(type, tank.angle);
  const pick = () => {
    const { x, y } = outline[Math.floor(random() * outline.length)];
    return { x: tank.x + x, y: tank.y + y };
  };
  const from = pick();
  if (kind === "hull") {
    // Over the plates to another edge of the hull, not too near and not all the way across
    let to = pick();
    for (let tries = 0; tries < 6 && Math.abs(Math.hypot(to.x - from.x, to.y - from.y) - 11) > 5; tries++) to = pick();
    return [bowed(random, from, to, 1 + random() * 2.5, 0.3)];
  }
  if (kind === "barrel") {
    const barrels = barrelsOf(stage);
    const [root, tip] = barrels[Math.floor(random() * barrels.length)];
    const [a, b] = random() < 0.6 ? [0.1, 1] : [0.45 + random() * 0.2, 1.06];
    const on = (t: number) => ({ x: root.x + (tip.x - root.x) * t, y: root.y + (tip.y - root.y) * t });
    const line = jagged(random, on(a), on(b), 0.34, 3);
    // Or from its tip down to the hull
    return random() < 0.3 ? [bowed(random, on(1), from, 2, 0.26)] : [line];
  }
  if (kind === "earth") {
    const side = random() < 0.5 ? -1 : 1;
    const half = TANK_WIDTHS[type] / 2;
    const start = { x: tank.x + side * half * (0.7 + 0.28 * random()), y: tank.y - 2.5 - 4 * random() };
    const far = half + 3 + reach * (0.25 + 0.75 * random());
    const end = { x: tank.x + side * far, y: ground(tank.x + side * far) };
    // It keeps to the ground, as the current spreads in it
    const line = bowed(random, start, end, -1 + random() * 3, 0.24).map((point, i, all) => ({
      x: point.x,
      y: Math.min(point.y, ground(point.x) + (i === all.length - 1 ? 0.5 : -0.4))
    }));
    if (random() > 0.55) return [line];
    const fork = line[Math.floor(line.length * 0.5)];
    const to = fork.x + side * (4 + random() * 7);
    return [line, jagged(random, fork, { x: to, y: ground(to) + 0.5 }, 0.3, 2)];
  }
  if (kind === "leap") {
    let to = pick();
    for (let tries = 0; tries < 5 && Math.abs(to.x - from.x) < 7; tries++) to = pick();
    const line = bowed(random, from, to, 4 + random() * 8, 0.42);
    if (random() < 0.45) return [line];
    // A hair of light that leaves it and ends in the air
    const root = line[Math.floor(line.length * (0.3 + 0.4 * random()))];
    const end = { x: root.x + (random() - 0.5) * 14, y: root.y - 3 - random() * 6 };
    return [line, jagged(random, root, end, 0.3, 2)];
  }
  // A brush: a few hairs of light from a point of the tank, most of them from the tip of a barrel
  const barrels = barrelsOf(stage);
  const root = random() < 0.4 ? barrels[Math.floor(random() * barrels.length)][1] : from;
  const away = Math.atan2(root.y - (tank.y - 5), root.x - tank.x);
  return Array.from({ length: 3 }, (_, i) => {
    const turn = away + (i - 1) * 0.5 + (random() - 0.5) * 0.4;
    const length = 3 + random() * 4.5;
    const end = { x: root.x + Math.cos(turn) * length, y: root.y + Math.sin(turn) * length };
    return jagged(random, root, end, 0.16, 2);
  });
}

/** An arc from one place of the ring of a shield to another: it leaps clear of the ring, or it would be lost in its light. */
function ringLine(random: () => number, ring: NonNullable<Stage["ring"]>): Point[] {
  const arc = ring.arcs[Math.floor(random() * ring.arcs.length)];
  if (!arc) return [];
  const span = Math.min(arc.to - arc.from, 0.5 + random() * 1.3);
  const start = arc.from + random() * (arc.to - arc.from - span);
  const count = Math.max(4, Math.round(span * 11));
  const bow = (random() < 0.75 ? 1 : -0.8) * (4 + random() * 5);
  return Array.from({ length: count + 1 }, (_, i) => {
    const end = i === 0 || i === count;
    const angle = start + (span * (i + (end ? 0 : (random() - 0.5) * 0.7))) / count;
    const t = i / count;
    const out = ring.radius + (end ? 0 : bow * 4 * t * (1 - t) + (random() - 0.5) * 4.5);
    return { x: ring.middle.x + Math.cos(angle) * out, y: ring.middle.y + Math.sin(angle) * out };
  });
}

/** The arcs that are seen on a struck tank at an age, in milliseconds. */
export function arcsOf(look: ArcLook, stage: Stage, strike: Pick<Struck, "id" | "x">, age: number, fierce = false) {
  const dense = arcLevel(age, fierce);
  if (dense <= 0) return [];
  const { count, kinds } = LOOKS[look];
  const seed = Math.round(strike.x * 7919) + strike.id * 131;
  const all = Math.round(count * (fierce ? 1.7 : 1));
  const reach = fierce ? 26 : look === "ground" ? 24 : 11;
  const arcs: Arc[] = [];
  for (let i = 0; i < all; i++) {
    // Each arc goes out and comes again elsewhere at moments of its own
    const life = 55 + 55 * hash(seed, i, 3);
    const at = age / life + hash(seed, i, 4);
    const slot = Math.floor(at);
    const random = createRandom((hash(seed + i * 977, slot, 5) * 2 ** 32) | 0);
    if (random() > dense * 0.95) continue;
    const level = (0.55 + 0.45 * random()) * (1 - 0.55 * (at - slot)) * (0.6 + 0.4 * Math.min(1, dense));
    let drawn = random();
    const kind = kinds.find(([, share]) => (drawn -= share) < 0)?.[0] ?? kinds[0][0];
    const onRing = stage.ring && stage.ring.arcs.length > 0 && random() < 0.72;
    const lines = onRing ? [ringLine(random, stage.ring!)] : arcLines(random, kind, stage, reach);
    const wide = kind === "brush" ? 0.5 : 1;
    lines.forEach((points, k) =>
      arcs.push({ points, level: level * (k && kind !== "brush" ? 0.7 : 1), width: k ? 0.5 : wide })
    );
  }
  return arcs;
}

/** Draws the few sparks a strike throws: white at first, then yellow, pulled down and gone in half a second. */
function drawStrikeSparks(
  context: CanvasRenderingContext2D,
  from: Point,
  count: number,
  age: number,
  seed: number,
  ground: (x: number) => number
) {
  const seconds = (age - LEADER) / 1000;
  if (seconds <= 0 || seconds > 0.7) return;
  context.save();
  context.globalCompositeOperation = "lighter";
  context.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const left = 1 - seconds / (0.3 + 0.35 * hash(seed, i, 11));
    if (left <= 0) continue;
    const angle = -Math.PI * (0.08 + 0.84 * hash(seed, i, 12));
    const speed = 45 + 75 * hash(seed, i, 13);
    const [vx, vy] = [Math.cos(angle) * speed, Math.sin(angle) * speed + 260 * seconds];
    const x = from.x + vx * seconds;
    const y = from.y + (Math.sin(angle) * speed + 130 * seconds) * seconds;
    if (y > ground(x)) continue;
    const long = Math.min(0.035 * left, seconds * 0.35);
    context.strokeStyle = left > 0.6 ? `rgba(235, 242, 255, ${left})` : `rgba(255, 214, 130, ${left * 1.3})`;
    context.lineWidth = 0.25 + 0.4 * left * hash(seed, i, 14);
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x - vx * long, y - vy * long);
    context.stroke();
  }
  context.restore();
}

/** Draws the light on the edges of a tank, as of the glow that wraps the masts of a ship in a storm. */
function drawRim(context: CanvasRenderingContext2D, stage: Stage, level: number, core: number) {
  if (level <= 0.02) return;
  const { tank, type } = stage;
  context.save();
  context.globalCompositeOperation = "lighter";
  context.lineJoin = "round";
  context.lineCap = "round";
  context.beginPath();
  for (const loop of shapeOf(type, tank.angle).loops) {
    loop.forEach(({ x, y }, i) =>
      i === 0 ? context.moveTo(tank.x + x, tank.y + y) : context.lineTo(tank.x + x, tank.y + y)
    );
    context.closePath();
  }
  for (const [root, tip] of barrelsOf(stage)) {
    context.moveTo(root.x, root.y);
    context.lineTo(tip.x, tip.y);
  }
  for (const [width, alpha] of [
    [5, 0.16],
    [2.6, 0.26],
    [1, 0.5]
  ]) {
    context.strokeStyle = `rgba(110, 140, 255, ${alpha * level})`;
    context.lineWidth = Math.max(width, core * width * 0.6);
    context.stroke();
  }
  context.restore();
}

/**
 * Draws a tank that was struck: its light on what is near it, its arcs and the sparks of the strike.
 *
 * @param age How long ago the bolt began, in milliseconds: the arcs come with its bright stroke.
 * @param pixel A pixel of the screen in pixels of the field.
 * @param fierce Whether the strike destroyed it: its arcs are more and grow until it explodes.
 * @param soft Whether less motion is asked for: then it only glows, with one slow pulse.
 */
export function drawStruck(
  context: CanvasRenderingContext2D,
  look: ArcLook,
  stage: Stage,
  strike: Pick<Struck, "id" | "x">,
  age: number,
  pixel: number,
  fierce: boolean,
  soft: boolean
) {
  const { tank, ground } = stage;
  const { glow, rim, sparks } = LOOKS[look];
  const core = Math.max(1.1 * pixel, 0.62) * (fierce ? 1.25 : 1);
  if (soft) {
    const level = calmLevel(age, fierce ? FIERCE_TIME : ARCS_TIME);
    drawLight(context, tank.x, tank.y - 7, 38, "90, 130, 255", 0.5 * level);
    drawRim(context, stage, 0.45 * level, core);
    return;
  }
  const dense = arcLevel(age, fierce);
  if (dense > 0) {
    const arcs = arcsOf(look, stage, strike, age, fierce);
    // The light of the tank is that of the arcs that are seen
    const lit = Math.min(1, arcs.reduce((sum, { level, width }) => sum + level * width, 0) / 5);
    const light = glow * (0.45 * Math.min(1, dense) + 0.55 * lit) * (fierce ? 1.5 : 1);
    drawLight(context, tank.x, tank.y - 7, fierce ? 58 : 44, "80, 120, 255", light);
    drawRim(context, stage, Math.max(rim, fierce ? 0.5 : 0) * (0.6 * Math.min(1, dense) + 0.4 * lit), core);
    drawArcs(context, arcs, core);
  }
  const from = { x: strike.x, y: tank.y - TANK_HEIGHT };
  drawStrikeSparks(context, from, sparks * (fierce ? 2 : 1), age, Math.round(strike.x * 31) + strike.id, ground);
}
