/**
 * A tank that lightning has struck (issue 377, our own): for about a second its edges glow blue and violet, as the fire
 * on the masts of a ship in a storm, with brushes of fine light at them and at the tips of its barrels, and arcs that run
 * along the ring of its shield. They are lines as jagged as the bolt itself (storm.ts). Each lives for about a tenth of a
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

/** How long the light is seen on a tank after the strike, in milliseconds. */
export const ARCS_TIME = 1050;

// Lines of electricity

/** A line of electricity: how bright it is, from 0 to 1, and how wide, as a share of the others. */
export interface Arc {
  points: readonly Point[];
  level: number;
  width: number;
}

/** The colours of a line of electricity: the halo around it, the glow in it and its core, each as "red, green, blue". */
export interface ArcColors {
  halo: string;
  glow: string;
  core: string;
}

/** The blue around an arc, the pale blue in it and its near white core, as those of the bolt. */
const BLUE: ArcColors = { halo: "70, 110, 255", glow: "150, 180, 255", core: "238, 244, 255" };

/**
 * Draws lines of electricity: a blue halo that is laid over, so that it is seen on snow and a bright sky too, a pale
 * glow that is added, and a near white core. Lines of about the same brightness are one path, so that many cost little.
 *
 * @param core How wide the core is, in pixels of the field.
 * @param colors Those of the bolt, unless another light is drawn so: the threads of a Plasma Blast (plasmaCloud.ts).
 */
export function drawArcs(context: CanvasRenderingContext2D, arcs: readonly Arc[], core: number, colors = BLUE) {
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
    [colors.halo, 5.5, 0.3, false],
    [colors.glow, 2.4, 0.5, true],
    [colors.core, 1, 1, false]
  ] as const) {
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
export const struckBy = (beam: Pick<Strike, "x2" | "y2">, tanks: readonly TankState[]) =>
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
  return [...struck.filter(({ at }) => now - at < ARCS_TIME && now >= at), ...added];
}

// How strong the arcs are

/** A burst of arcs: up at once at a time and gone about so long after it. */
const burst = (age: number, at: number, time: number) => (age < at ? 0 : Math.exp(-(((age - at) / time) ** 2)));

/**
 * How much of the light is seen at an age, from 0 to 1. A struck tank crackles at once, a few times more, each less, and
 * is quiet.
 */
export function arcLevel(age: number) {
  const after = age - LEADER;
  if (after < 0 || age >= ARCS_TIME) return 0;
  const level = Math.max(burst(after, 0, 230), 0.72 * burst(after, 330, 120), 0.5 * burst(after, 560, 90));
  return Math.max(level, 0.34 * burst(after, 790, 70)) * (1 - rise(age, ARCS_TIME - 120, ARCS_TIME));
}

/** How bright the calm glow is that is seen in place of the arcs when less motion is asked for: one slow pulse. */
export const calmLevel = (age: number) => rise(age, 0, 200) * (1 - rise(age, 350, ARCS_TIME));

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
  /** The ring of its shield, where it is in the air, if it has one. */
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

/** How many arcs there are at most. */
const ARCS = 11;
/** How many of them run along the ring of a shield, as a share, if there is one. */
const ON_RING = 0.72;
/** How many of those on the tank are brushes of light, as a share. The rest run over its hull. */
const BRUSHES = 0.75;

/** The barrels of a tank, each from where it turns to its tip. */
function barrelsOf({ tank, type }: Stage): [Point, Point][] {
  return (type === "triple" ? [...SIDE_BARRELS, MIDDLE_BARREL] : [MIDDLE_BARREL]).map((barrel) => {
    const turned = (barrelAngle(tank.angle, barrel) * Math.PI) / 180;
    const root = { x: tank.x + barrel.dx, y: tank.y - TANK_HEIGHT };
    const length = barrel.length ?? TURRET_LENGTH;
    return [root, { x: root.x + Math.cos(turned) * length, y: root.y - Math.sin(turned) * length }];
  });
}

/** A point of the outline of a tank, by chance, on the field. */
function edgeOf({ tank, type }: Stage, random: () => number): Point {
  const { outline } = shapeOf(type, tank.angle);
  const { x, y } = outline[Math.floor(random() * outline.length)];
  return { x: tank.x + x, y: tank.y + y };
}

/** An arc over the plates of a tank, from one edge of it to another: not too near, and not all the way across. */
function hullLine(random: () => number, stage: Stage): Point[] {
  const from = edgeOf(stage, random);
  let to = edgeOf(stage, random);
  for (let tries = 0; tries < 6 && Math.abs(Math.hypot(to.x - from.x, to.y - from.y) - 11) > 5; tries++)
    to = edgeOf(stage, random);
  return bowed(random, from, to, 1 + random() * 2.5, 0.3);
}

/** A brush: a few hairs of light that leave a point of the tank, often the tip of a barrel, and end in the air. */
function brushLines(random: () => number, stage: Stage): Point[][] {
  const { tank } = stage;
  const barrels = barrelsOf(stage);
  const root = random() < 0.4 ? barrels[Math.floor(random() * barrels.length)][1] : edgeOf(stage, random);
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
export function arcsOf(stage: Stage, strike: Pick<Struck, "id" | "x">, age: number) {
  const dense = arcLevel(age);
  if (dense <= 0) return [];
  const seed = Math.round(strike.x * 7919) + strike.id * 131;
  const arcs: Arc[] = [];
  for (let i = 0; i < ARCS; i++) {
    // Each arc goes out and comes again elsewhere at moments of its own
    const life = 55 + 55 * hash(seed, i, 3);
    const at = age / life + hash(seed, i, 4);
    const slot = Math.floor(at);
    const random = createRandom((hash(seed + i * 977, slot, 5) * 2 ** 32) | 0);
    if (random() > dense * 0.95) continue;
    const level = (0.55 + 0.45 * random()) * (1 - 0.55 * (at - slot)) * (0.6 + 0.4 * dense);
    const brush = random() < BRUSHES;
    if (stage.ring && stage.ring.arcs.length > 0 && random() < ON_RING)
      arcs.push({ points: ringLine(random, stage.ring), level, width: 1 });
    else if (brush) for (const points of brushLines(random, stage)) arcs.push({ points, level, width: 0.5 });
    else arcs.push({ points: hullLine(random, stage), level, width: 1 });
  }
  return arcs;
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
 * Draws the light on a tank that was struck, on what is near it, on its edges, and its arcs.
 *
 * @param age How long ago the bolt began, in milliseconds: the light comes with its bright stroke.
 * @param pixel A pixel of the screen in pixels of the field.
 * @param soft Whether less motion is asked for: then it only glows, with one slow pulse.
 */
export function drawStruck(
  context: CanvasRenderingContext2D,
  stage: Stage,
  strike: Pick<Struck, "id" | "x">,
  age: number,
  pixel: number,
  soft: boolean
) {
  const { tank } = stage;
  const core = Math.max(1.1 * pixel, 0.62);
  if (soft) {
    const level = calmLevel(age);
    drawLight(context, tank.x, tank.y - 7, 38, "90, 130, 255", 0.5 * level);
    drawRim(context, stage, 0.45 * level, core);
    return;
  }
  const dense = arcLevel(age);
  if (dense <= 0) return;
  const arcs = arcsOf(stage, strike, age);
  // The light of the tank is that of the arcs that are seen
  const lit = Math.min(1, arcs.reduce((sum, { level, width }) => sum + level * width, 0) / 5);
  drawLight(context, tank.x, tank.y - 7, 44, "80, 120, 255", 0.45 * (0.45 * dense + 0.55 * lit));
  drawRim(context, stage, 0.9 * (0.6 * dense + 0.4 * lit), core);
  drawArcs(context, arcs, core);
}
