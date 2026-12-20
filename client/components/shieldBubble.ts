/**
 * The shields as bubbles of energy (issue 475): a glowing rim, bands of light that drift down over it, and a net of
 * six-sided cells on the thick ones, in the colour of the shield of the original (docs/ORIGINAL.md, "Shields"). The
 * Mag Deflector has no bubble, as in the original: its two bars are the poles of a magnet, with field lines between
 * them. Only the look: where a shield is and what it does are those of the game (`shieldRing`, `deflectorBars`).
 *
 * A hit sends sparks of electricity round the rim from where it struck; a Force Shield that throws a projectile back
 * dents there and wobbles like jelly; a shield grows out of its tank as it goes up, flickers when it is weak and
 * bursts into pieces as it comes down. They were chosen on a trial page (PR 477). What is random in them comes from
 * `hash` with the id of the tank and a key of the event, so every screen shows the same.
 *
 * The bubble is drawn around the ring of the game, as large as its outside, and only where the sky is: the dirt is
 * never drawn over. The light comes from the upper left, as on the tanks.
 *
 * What is drawn each frame for each of up to ten tanks is kept cheap: the gradients and the net of cells are made once
 * for each canvas, size and colour, and drawn moved to the bubble.
 */

import { Sky, TankState } from "../../shared/protocol";
import { TANK_HEIGHT, widthOf } from "../../shared/sim/field";
import { Terrain } from "../../shared/sim/terrain";
import { hash } from "./stormCloud";

/** What is drawn of one shield in a frame. */
export interface ShieldStage {
  tank: TankState;
  look: { shape: "ring" | "bars"; thick: 1 | 2; color: [number, number, number] };
  /** The ring of the game, for a shield with one: its middle, the radius of the middle of its line and its width. */
  ring: { middle: { x: number; y: number }; radius: number; width: number } | null;
  /** The bars of a Mag Deflector, as the game draws them. */
  bars: [number, number][][] | null;
  terrain: Terrain;
  /** The height of the field: the sky is above the dirt of each column. */
  height: number;
  sky: Sky | undefined;
  /** How large a pixel of the screen is, in pixels of the field. */
  pixel: number;
  /** Whether the page asks for little motion (prefers-reduced-motion). */
  soft: boolean;
}

/** What happens to a shield at a moment, on a clock in milliseconds. */
export interface ShieldMoment {
  /** The time, for what drifts. */
  time: number;
  /** How much of the shield is left, from 0 to 1. */
  left: number;
  /** From 0 to 1 while it goes up; 1 once it is up. */
  grow: number;
  /** From 0 to 1 while it comes down; 0 while it is up. */
  fall: number;
  /** The hits on it: from which angle (clockwise from the right, as the canvas turns) and how long ago. */
  hits: { angle: number; age: number; key: number }[];
  /** A projectile that it throws back: from which angle it came, and how long after it touched. */
  bounce: { angle: number; age: number; key: number } | null;
}

/** How long a hit is seen, in milliseconds. */
export const HIT_TIME = 650;
/** How long a projectile presses into a Force Shield before it springs back, in milliseconds. */
export const BOUNCE_PRESS = 200;
/** How long a Force Shield wobbles after it threw a projectile back, in milliseconds. */
const WOBBLE_TIME = 1600;
/** How long a shield takes to go up and to come down, in milliseconds. */
export const GROW_TIME = 900;
export const FALL_TIME = 1000;

type Colour = [number, number, number];
const rgba = ([r, g, b]: Colour, alpha: number) =>
  `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
const WHITE: Colour = [255, 255, 255];
const mix = (a: Colour, b: Colour, share: number): Colour => [
  a[0] + (b[0] - a[0]) * share,
  a[1] + (b[1] - a[1]) * share,
  a[2] + (b[2] - a[2]) * share
];
const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeOutBack = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const TAU = Math.PI * 2;

/** Whether the sky is dark: there the bubble glows, its light added to what is behind it. */
const isNight = (sky: Sky | undefined) => sky === "stars" || sky === "black" || sky === "cavern";

/** The light of the sky in the glint: white by day, warm at sunset, cool and faint at night. */
function skyLight(sky: Sky | undefined): { light: Colour; strength: number } {
  if (sky === "sunset") return { light: [255, 196, 150], strength: 0.6 };
  if (isNight(sky)) return { light: [190, 210, 255], strength: 0.32 };
  if (sky === "storm") return { light: [220, 228, 240], strength: 0.42 };
  return { light: WHITE, strength: 0.7 };
}

/**
 * Cuts the drawing to the sky in a box around a point: under the top of the box down to the dirt of each column, as
 * one outline, and the holes of a column with a tunnel or a ceiling as boxes of their own. So nothing of a bubble is
 * drawn over the dirt. Columns of the same height are one step of the outline.
 */
function clipToSky(context: CanvasRenderingContext2D, stage: ShieldStage, x: number, y: number, reach: number) {
  const { terrain, height } = stage;
  const top = y - reach;
  const bottom = Math.min(y + reach, height);
  const [from, to] = [Math.floor(x - reach), Math.ceil(x + reach)];
  context.beginPath();
  context.moveTo(from, top);
  context.lineTo(to + 1, top);
  let last = NaN;
  const holes: [number, number, number][] = [];
  for (let column = to; column >= from; column--) {
    const pairs = terrain[column] ?? [];
    // Where the sky under the top of the box ends in this column, and the sky further down in it
    let ground = bottom;
    let below = top;
    for (let i = 0; i + 1 < pairs.length; i += 2) {
      const [start, end] = [pairs[i], pairs[i + 1]];
      if (end <= below) continue;
      if (start >= bottom) break;
      if (ground === bottom) ground = Math.max(top, start);
      else if (start > below) holes.push([column, below, start - below]);
      below = Math.max(below, end);
    }
    if (ground !== bottom && below < bottom) holes.push([column, below, bottom - below]);
    if (ground !== last) {
      if (!Number.isNaN(last)) context.lineTo(column + 1, last);
      context.lineTo(column + 1, ground);
      last = ground;
    }
  }
  context.lineTo(from, last);
  context.closePath();
  for (const [column, start, length] of holes) context.rect(column, start, 1, length);
  context.clip();
}

/** The outline of a bubble round (0, 0), whose radius may change with the angle (a dent, a wobble). */
function outline(radius: (angle: number) => number, steps = 72) {
  const path = new Path2D();
  for (let step = 0; step <= steps; step++) {
    const angle = (step / steps) * TAU;
    const r = Math.max(0.5, radius(angle));
    if (step === 0) path.moveTo(r, 0);
    else path.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
  }
  path.closePath();
  return path;
}

/** A circle round (0, 0), made once for each radius. */
const circles = new Map<number, Path2D>();
function circle(radius: number) {
  let path = circles.get(radius);
  if (!path) {
    path = new Path2D();
    path.arc(0, 0, radius, 0, TAU);
    circles.set(radius, path);
  }
  return path;
}

/** How far apart two angles are, from -π to π. */
const turn = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/**
 * The shape of a bubble in a frame: its middle, how large it is against the ring of the game (it grows and shrinks),
 * and its radius at each angle, from a dent or a wobble, as large as the ring.
 */
interface Shape {
  x: number;
  y: number;
  /** The radius of the outside of the ring of the game. */
  ring: number;
  /** How large it is drawn against the ring. */
  scale: number;
  /** The radius at an angle, against the ring. Without a dent or a wobble it is round. */
  radius: ((angle: number) => number) | null;
}

/** The radius of a shape at an angle, in pixels of the field from its middle. */
const radiusAt = (shape: Shape, angle: number) => (shape.radius ? shape.radius(angle) : shape.ring) * shape.scale;

/** The dent of a projectile that a Force Shield throws back, and the wobble of jelly after it. */
function bounceShape(size: number, bounce: ShieldMoment["bounce"], soft: boolean) {
  if (!bounce || bounce.age < 0) return null;
  const t = bounce.age;
  const [deep, wide, ring, damp, squash] = [0.42, 0.6, 0.024, 520, 0.06];
  let depth: number;
  let wobble = 0;
  if (t < BOUNCE_PRESS) depth = Math.sin((t / BOUNCE_PRESS) * (Math.PI / 2)) * deep * size;
  else {
    const after = t - BOUNCE_PRESS;
    if (after > (soft ? 200 : WOBBLE_TIME)) return null;
    // It springs out past where it was and back, less each time: a membrane, not a wall
    depth = soft
      ? deep * size * Math.max(0, 1 - after / 160)
      : deep * size * Math.exp(-after / damp) * Math.cos(after * ring);
    wobble = soft ? 0 : Math.exp(-after / damp);
  }
  const pressed = t < BOUNCE_PRESS ? t / BOUNCE_PRESS : Math.max(0, 1 - (t - BOUNCE_PRESS) / 300);
  return (angle: number) => {
    const off = turn(angle, bounce.angle);
    let r = size - depth * Math.exp(-((off / wide) ** 2));
    // The whole bubble is squashed along the way of the projectile, and bulges across it
    r += size * squash * pressed * (Math.sin(off) ** 2 - Math.cos(off) ** 2 * 0.6);
    if (wobble > 0) {
      // And then it wobbles like jelly, in two and three waves round it
      const after = t - BOUNCE_PRESS;
      r +=
        size *
        wobble *
        (0.09 * Math.cos(2 * off) * Math.sin(after * 0.019) + 0.05 * Math.cos(3 * off) * Math.sin(after * 0.031));
    }
    return r;
  };
}

/** The shape of a bubble in a frame. */
function shapeOf(stage: ShieldStage, moment: ShieldMoment): Shape | null {
  const { ring } = stage;
  if (!ring) return null;
  const size = ring.radius + ring.width / 2;
  let y = ring.middle.y;
  let scale = 1;
  if (moment.grow < 1) {
    // It grows out of the tank, a little past its size and back
    const g = clamp(moment.grow);
    scale = stage.soft ? g : Math.max(0, easeOutBack(g));
    y = ring.middle.y + (1 - Math.min(1, scale)) * (TANK_HEIGHT / 2 - 3);
  }
  // As it bursts it swells a little
  if (moment.fall > 0) scale = 1 + 0.12 * clamp(moment.fall);
  // Only a Force Shield throws projectiles back
  const radius = stage.tank.deflects ? bounceShape(size, moment.bounce, stage.soft) : null;
  return { x: ring.middle.x, y, ring: size, scale: Math.max(0.001, scale), radius };
}

/** What a bubble is drawn with, made once for each canvas, colour and size. */
interface Kit {
  body: CanvasGradient;
  band: CanvasGradient;
  glint: CanvasGradient;
  crescent: string;
  rim: string;
  cells: Path2D | null;
  net: CanvasGradient | null;
  lines: string;
}

const kits = new WeakMap<CanvasRenderingContext2D, Map<string, Kit>>();

/** The six-sided cells of a net laid on a sphere of a size round (0, 0): smaller and closer together to its edge. */
function cellNet(size: number, keep?: (cx: number, cy: number) => boolean) {
  const path = new Path2D();
  const cell = size * 0.2;
  for (let row = -6; row <= 6; row++) {
    for (let col = -6; col <= 6; col++) {
      // A flat hexagonal net, laid on the sphere: a point at distance d from the middle moves to the sphere's edge
      const fx = (col + (row % 2 ? 0.5 : 0)) * cell * Math.sqrt(3);
      const fy = row * cell * 1.5;
      const d = Math.hypot(fx, fy) / (size * 1.4);
      if (d >= 1) continue;
      const bend = Math.sin((d * Math.PI) / 2) / Math.max(d, 1e-6);
      const [cx, cy] = [fx * bend * 0.72, fy * bend * 0.72];
      if (keep && !keep(cx, cy)) continue;
      const r = cell * 0.92 * (Math.cos((d * Math.PI) / 2) * 0.75 + 0.25);
      for (let corner = 0; corner <= 6; corner++) {
        const angle = (corner / 6) * TAU + Math.PI / 6;
        if (corner === 0) path.moveTo(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);
        else path.lineTo(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);
      }
    }
  }
  return path;
}

function kitOf(context: CanvasRenderingContext2D, colour: Colour, size: number, thick: boolean, sky: Sky | undefined) {
  const night = isNight(sky);
  const name = `${colour.join(",")} ${size} ${thick} ${sky}`;
  let made = kits.get(context);
  if (!made) kits.set(context, (made = new Map()));
  const kept = made.get(name);
  if (kept) return kept;
  const { light, strength } = skyLight(sky);
  // Clear in the middle and denser to its edge, where it is seen through more of itself
  const edge = night ? 0.55 : 0.4;
  const body = context.createRadialGradient(-size * 0.2, -size * 0.25, size * 0.1, 0, 0, size * 1.02);
  body.addColorStop(0, rgba(colour, 0.02));
  body.addColorStop(0.6, rgba(colour, 0.05));
  body.addColorStop(0.88, rgba(colour, edge * 0.55));
  body.addColorStop(1, rgba(colour, edge));
  const band = context.createLinearGradient(0, -size * 0.25, 0, size * 0.25);
  band.addColorStop(0, rgba(colour, 0));
  band.addColorStop(0.5, rgba(mix(colour, WHITE, 0.5), 0.22));
  band.addColorStop(1, rgba(colour, 0));
  const glint = context.createRadialGradient(0, 0, 0, 0, 0, size * 0.34);
  glint.addColorStop(0, rgba(light, 0.85 * strength));
  glint.addColorStop(0.35, rgba(light, 0.35 * strength));
  glint.addColorStop(1, rgba(light, 0));
  let net: CanvasGradient | null = null;
  if (thick) {
    // The cells are fainter to the edge of the bubble
    net = context.createRadialGradient(0, 0, 0, 0, 0, size);
    net.addColorStop(0, rgba(colour, 0.22));
    net.addColorStop(1, rgba(colour, 0.09));
  }
  const kit: Kit = {
    body,
    band,
    glint,
    crescent: rgba(light, 0.28 * strength),
    rim: rgba(mix(colour, WHITE, 0.35), 0.95),
    cells: thick ? cellNet(size) : null,
    net,
    lines: rgba(mix(colour, WHITE, 0.3), 0.45)
  };
  made.set(name, kit);
  return kit;
}

/**
 * The bubble of energy, drawn round (0, 0) in pixels of the field against the ring, with the canvas moved and scaled
 * to the bubble. Its strength (how much is left) is the alpha of the canvas.
 */
function drawEnergy(context: CanvasRenderingContext2D, stage: ShieldStage, shape: Shape, path: Path2D, time: number) {
  const { look, tank } = stage;
  const size = shape.ring;
  const thick = look.thick === 2;
  const kit = kitOf(context, look.color, size, thick, stage.sky);
  const spin = stage.soft ? 0.6 : time / 2600;
  if (isNight(stage.sky)) {
    context.globalCompositeOperation = "lighter";
    context.fillStyle = kit.body;
    context.fill(path);
    context.globalCompositeOperation = "source-over";
  } else {
    context.fillStyle = kit.body;
    context.fill(path);
  }
  context.save();
  context.clip(path);
  if (kit.cells && kit.net) {
    context.strokeStyle = kit.net;
    context.lineWidth = Math.max(0.35, size * 0.022);
    context.stroke(kit.cells);
  }
  // Bands of light that drift down over it, as over a field of force
  context.fillStyle = kit.band;
  for (let n = 0; n < 2; n++) {
    const at = (((spin * 0.9 + n * 0.5) % 1) * 2 - 1) * size;
    context.translate(0, at);
    context.fillRect(-size, -size * 0.25, size * 2, size * 0.5);
    context.translate(0, -at);
  }
  // A Super Mag has the field lines of a magnet running over its bubble, from pole to pole
  if (tank.laserproof) {
    const flow = stage.soft ? 0 : time / 1400;
    context.strokeStyle = kit.lines;
    context.lineWidth = Math.max(0.4, size * 0.035);
    context.beginPath();
    for (let n = 1; n <= 3; n++) {
      const rx = size * (0.25 + n * 0.22) * (0.85 + 0.15 * Math.sin(flow + n));
      context.moveTo(rx, 0);
      context.ellipse(0, 0, rx, size, 0, 0, TAU);
    }
    context.stroke();
  }
  context.restore();
  context.strokeStyle = kit.rim;
  context.lineWidth = Math.max(0.5, stage.ring!.width * (thick ? 0.6 : 0.45));
  context.stroke(path);
  // The glint of the sky on its upper left, and the light that comes through on the inside of its far side
  context.save();
  context.translate(-size * 0.4, -size * 0.42);
  context.rotate(-Math.PI / 4);
  context.scale(1, 0.5);
  context.fillStyle = kit.glint;
  context.fill(circle(size * 0.34));
  context.restore();
  context.strokeStyle = kit.crescent;
  context.lineWidth = Math.max(0.6, size * 0.06);
  context.lineCap = "round";
  context.beginPath();
  context.arc(0, 0, size * 0.8, Math.PI * 0.08, Math.PI * 0.42);
  context.stroke();
}

/** The field lines of a magnet between two poles over the tank: arcs from one end of the bars to the other. */
function drawFieldLines(context: CanvasRenderingContext2D, stage: ShieldStage, colour: Colour, time: number) {
  const { tank } = stage;
  const half = widthOf(tank) / 2;
  const base = tank.y - TANK_HEIGHT - 5;
  const flow = stage.soft ? 0 : time / 900;
  context.lineCap = "round";
  // The poles: the bars of the original, kept
  if (stage.bars) {
    context.strokeStyle = rgba(colour, 1);
    context.lineWidth = 2;
    context.beginPath();
    for (const bar of stage.bars)
      bar.forEach(([px, py], at) => (at === 0 ? context.moveTo(px, py) : context.lineTo(px, py)));
    context.stroke();
  }
  const lines = 4;
  context.lineWidth = 1;
  if (!stage.soft) context.setLineDash([2.5, 2.5]);
  for (let n = 0; n < lines; n++) {
    const reach = (n + 1) / lines;
    context.strokeStyle = rgba(colour, 0.85 - reach * 0.45);
    // Dashes that flow from the north pole to the south one along each line
    context.lineDashOffset = -flow * 12 - n * 1.3;
    context.beginPath();
    context.ellipse(tank.x, base, half + 2 + reach * 5, 4 + reach * 11, 0, Math.PI, TAU);
    context.stroke();
  }
  context.setLineDash([]);
}

/** How strong a shield looks: fainter the less of it is left, as the original darkens it; it flickers when weak. */
function strengthOf(moment: ShieldMoment, soft: boolean, key: number) {
  const left = clamp(moment.left);
  // As light as the grey of the original, from 50 to 255 (`shieldShade`): a bubble fades rather than darkens
  let alpha = (50 + 205 * left) / 255;
  if (left < 0.35 && !soft) {
    const step = Math.floor(moment.time / 55);
    const out = hash(key, step, 4751) < 0.35 * (1 - left / 0.35) + 0.1;
    alpha *= out ? 0.15 : 0.7 + 0.3 * hash(key, step, 4752);
  }
  return alpha;
}

/** A jagged line from one point to another, the same for the same key and moment. */
function jagged(
  context: CanvasRenderingContext2D,
  points: { x: number; y: number }[],
  key: number,
  step: number,
  rough: number
) {
  context.beginPath();
  points.forEach((point, at) => {
    const jitter = at === 0 || at === points.length - 1 ? 0 : rough;
    const px = point.x + (hash(key, step, at * 2) - 0.5) * 2 * jitter;
    const py = point.y + (hash(key, step, at * 2 + 1) - 0.5) * 2 * jitter;
    if (at === 0) context.moveTo(px, py);
    else context.lineTo(px, py);
  });
  context.stroke();
}

/** A hit on a bubble, drawn in pixels of the field: a flash, and sparks of electricity round the rim from it. */
function drawHit(
  context: CanvasRenderingContext2D,
  stage: ShieldStage,
  shape: Shape,
  colour: Colour,
  hit: ShieldMoment["hits"][number]
) {
  const { age, angle, key } = hit;
  if (age < 0 || age > HIT_TIME) return;
  const { x, y } = shape;
  const size = shape.ring * shape.scale;
  const r = radiusAt(shape, angle);
  const [px, py] = [x + Math.cos(angle) * r, y + Math.sin(angle) * r];
  const life = age / HIT_TIME;
  const { soft } = stage;
  context.save();
  context.globalCompositeOperation = "lighter";
  const flash = clamp(1 - age / 160);
  if (flash > 0) {
    const glow = context.createRadialGradient(px, py, 0, px, py, size * 0.45);
    glow.addColorStop(0, rgba(WHITE, 0.9 * flash));
    glow.addColorStop(0.3, rgba(colour, 0.6 * flash));
    glow.addColorStop(1, rgba(colour, 0));
    context.fillStyle = glow;
    context.beginPath();
    context.arc(px, py, size * 0.45, 0, TAU);
    context.fill();
  }
  // Sparks that run round the rim from the hit, and a few into the bubble, jumping every 40 ms
  const step = soft ? 0 : Math.floor(age / 40);
  const reach = soft ? 1.1 : 0.4 + easeOut(clamp(life * 1.6)) * 2.4;
  context.lineJoin = "round";
  for (const side of [-1, 1]) {
    for (let n = 0; n < 2; n++) {
      const length = reach * (0.7 + 0.3 * hash(key, n, side + 3));
      const points = Array.from({ length: 9 }, (_, at) => {
        const a = angle + side * (at / 8) * length;
        const rr = size * (1 + (n ? -0.06 : 0.04));
        return { x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr };
      });
      for (const [width, tone, a] of [
        [size * 0.12, colour, 0.35],
        [size * 0.04, WHITE, 0.9]
      ] as const) {
        context.strokeStyle = rgba(tone, a * (1 - life));
        context.lineWidth = Math.max(0.4, width);
        jagged(context, points, key * 7 + n * 2 + side, step, size * 0.09);
      }
    }
  }
  for (let n = 0; n < 3; n++) {
    const a = angle + Math.PI + (hash(key, n, 11) - 0.5) * 1.4;
    const deep = size * (0.35 + 0.4 * hash(key, n, 12)) * (soft ? 1 : easeOut(clamp(life * 2)));
    const end = { x: px + Math.cos(a) * deep, y: py + Math.sin(a) * deep };
    const points = Array.from({ length: 5 }, (_, at) => ({
      x: px + (end.x - px) * (at / 4),
      y: py + (end.y - py) * (at / 4)
    }));
    context.strokeStyle = rgba(WHITE, 0.7 * (1 - life));
    context.lineWidth = Math.max(0.35, size * 0.035);
    jagged(context, points, key * 13 + n, step, size * 0.07);
  }
  context.restore();
}

/** Where a Force Shield is struck by a projectile it throws back, it flares. */
function drawFlare(context: CanvasRenderingContext2D, shape: Shape, colour: Colour, bounce: ShieldMoment["bounce"]) {
  if (!bounce || bounce.age < 0 || bounce.age >= 400) return;
  const r = radiusAt(shape, bounce.angle);
  const [px, py] = [shape.x + Math.cos(bounce.angle) * r, shape.y + Math.sin(bounce.angle) * r];
  const flare = 1 - bounce.age / 400;
  const size = shape.ring * shape.scale;
  context.save();
  context.globalCompositeOperation = "lighter";
  const glow = context.createRadialGradient(px, py, 0, px, py, size * 0.6);
  glow.addColorStop(0, rgba(mix(colour, WHITE, 0.5), 0.7 * flare));
  glow.addColorStop(1, rgba(colour, 0));
  context.fillStyle = glow;
  context.beginPath();
  context.arc(px, py, size * 0.6, 0, TAU);
  context.fill();
  context.restore();
}

/** The bubble as it comes down: it bursts into pieces. */
function drawBurst(context: CanvasRenderingContext2D, shape: Shape, colour: Colour, fall: number, key: number) {
  const size = shape.ring * shape.scale;
  for (let n = 0; n < 14; n++) {
    const a = (n / 14) * TAU + hash(key, n, 31) * 0.4;
    const out = size * (1 + fall * (0.6 + hash(key, n, 32) * 0.8));
    const [sx, sy] = [shape.x + Math.cos(a) * out, shape.y + Math.sin(a) * out + 30 * fall * fall];
    context.strokeStyle = rgba(colour, 0.9 * (1 - fall));
    context.lineWidth = Math.max(0.5, size * 0.06);
    context.beginPath();
    context.arc(shape.x, shape.y, out, a - 0.12, a + 0.12);
    context.stroke();
    context.fillStyle = rgba(WHITE, 0.8 * (1 - fall));
    context.beginPath();
    context.arc(sx, sy, Math.max(0.3, size * 0.035), 0, TAU);
    context.fill();
  }
}

/** How far round a bubble the sky is looked at for the dirt, past its outside: room for the light of its rim. */
const CLEAR = 3;

/**
 * Draws the shield of a tank: a bubble, or the poles of a Mag Deflector, and what happens to it. The ring of the game
 * and the bars of a Mag Deflector stay where they are; the dirt is not drawn over.
 */
export function drawShield(context: CanvasRenderingContext2D, stage: ShieldStage, moment: ShieldMoment) {
  const { tank, look } = stage;
  if (moment.grow <= 0 || moment.fall >= 1) return;
  const colour = look.color;
  const key = tank.id * 101 + 7;
  const struck = moment.hits.length > 0 || moment.bounce !== null;
  const middle = stage.ring?.middle ?? { x: tank.x, y: tank.y - TANK_HEIGHT - 8 };
  const outside = stage.ring ? stage.ring.radius + stage.ring.width : widthOf(tank) / 2 + 12;

  context.save();
  // The sky round it is looked at only as far as is drawn: the light of a hit reaches a little past the rim, and the
  // pieces of a burst fly further
  const reach = moment.fall > 0 ? outside * 2.6 + 30 : outside * (struck ? 1.6 : 1);
  clipToSky(context, stage, middle.x, middle.y, reach + CLEAR);
  const alpha = strengthOf(moment, stage.soft, key);

  if (look.shape === "bars") {
    context.globalAlpha = alpha * clamp(moment.grow) * (1 - clamp(moment.fall));
    drawFieldLines(context, stage, colour, moment.time);
    context.restore();
    return;
  }

  const shape = shapeOf(stage, moment)!;
  context.save();
  let a = alpha * clamp(moment.grow * 2);
  if (moment.fall > 0) a *= 1 - clamp(moment.fall) ** 0.5;
  context.globalAlpha = a;
  context.translate(shape.x, shape.y);
  context.scale(shape.scale, shape.scale);
  const path = shape.radius ? outline(shape.radius) : circle(shape.ring);
  drawEnergy(context, stage, shape, path, moment.time);
  context.restore();

  if (moment.fall > 0 && !stage.soft) drawBurst(context, shape, colour, clamp(moment.fall), key);
  for (const hit of moment.hits) drawHit(context, stage, shape, colour, hit);
  if (tank.deflects) drawFlare(context, shape, colour, moment.bounce);
  context.restore();
}
