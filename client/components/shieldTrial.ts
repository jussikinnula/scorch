/**
 * Drafts of the shields as bubbles (issue 475), for the trial page #/shields: how each of the five shields looks, how
 * a hit on one looks, how a Force Shield throws a projectile back, and how a weak shield, one going up and one coming
 * down look. Only the look: where a shield is and what it does are those of the game (`shieldRing`, `deflectorBars`).
 *
 * The bubble is drawn around the ring of the game, as large as its outside, and only where the sky is: the dirt is
 * never drawn over (docs/ORIGINAL.md, "Shields"). The light comes from the upper left, as on the tanks.
 *
 * What is random comes from `hash` with the id of the tank and the time of the event, so every screen shows the same.
 */

import { Sky, TankState } from "../../shared/protocol";
import { TANK_HEIGHT, widthOf } from "../../shared/sim/field";
import { Terrain } from "../../shared/sim/terrain";
import { hash } from "./stormCloud";

/** How a bubble looks. "now" is the ring the game draws now. */
export type BubbleLook = "now" | "glass" | "energy" | "globe" | "soap";
/** How a hit on a shield looks. */
export type HitLook = "now" | "ripple" | "crackle" | "cells" | "shock";
/** How a Force Shield throws a projectile back. */
export type BounceLook = "now" | "membrane" | "trampoline" | "jelly";
/** How a weak shield, one going up and one coming down look. */
export type LifeLook = "now" | "flicker" | "scan" | "static";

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

/** What happens to a shield at a moment, on the clock of the page, in milliseconds. */
export interface ShieldMoment {
  /** The time, for what drifts and shimmers. */
  time: number;
  /** How much of the shield is left, from 0 to 1. */
  left: number;
  /** From 0 to 1 while it goes up; 1 once it is up. */
  grow: number;
  /** From 0 to 1 while it comes down; 0 while it is up. */
  fall: number;
  /** The hits on it: from which angle (clockwise from the right, as the canvas turns) and how long ago. */
  hits: { angle: number; age: number; key: number }[];
  /** A projectile that it throws back: from which angle it comes, and how long after it touched (before: negative). */
  bounce: { angle: number; age: number; key: number } | null;
}

export interface ShieldLooks {
  bubble: BubbleLook;
  hit: HitLook;
  bounce: BounceLook;
  life: LifeLook;
}

type Colour = [number, number, number];
const rgba = ([r, g, b]: Colour, alpha: number) =>
  `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
const mix = (a: Colour, b: Colour, share: number): Colour => [
  a[0] + (b[0] - a[0]) * share,
  a[1] + (b[1] - a[1]) * share,
  a[2] + (b[2] - a[2]) * share
];
const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeOutBack = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const TAU = Math.PI * 2;

/** The light of the sky on the glass: white by day, warm at sunset, cool and faint at night. */
function skyLight(sky: Sky | undefined): { light: Colour; strength: number; night: boolean } {
  if (sky === "sunset") return { light: [255, 196, 150], strength: 0.85, night: false };
  if (sky === "stars" || sky === "black" || sky === "cavern")
    return { light: [190, 210, 255], strength: 0.45, night: true };
  if (sky === "storm") return { light: [220, 228, 240], strength: 0.6, night: false };
  return { light: [255, 255, 255], strength: 1, night: false };
}

/**
 * Cuts the drawing to the sky around a point: column by column, from the top of the box down to the dirt, and between
 * the pieces of dirt of a column with a tunnel or a ceiling. So nothing of a bubble is drawn over the dirt.
 */
function clipToSky(context: CanvasRenderingContext2D, stage: ShieldStage, x: number, y: number, reach: number) {
  const { terrain, height } = stage;
  const top = y - reach;
  const bottom = y + reach;
  context.beginPath();
  for (let column = Math.floor(x - reach); column <= Math.ceil(x + reach); column++) {
    const pairs = terrain[column];
    if (!pairs) {
      context.rect(column, top, 1, bottom - top);
      continue;
    }
    let from = top;
    for (let i = 0; i + 1 < pairs.length; i += 2) {
      const [start, end] = [pairs[i], pairs[i + 1]];
      if (end <= from) continue;
      if (start >= bottom) break;
      if (start > from) context.rect(column, from, 1, start - from);
      from = Math.max(from, end);
    }
    if (from < Math.min(bottom, height)) context.rect(column, from, 1, Math.min(bottom, height) - from);
  }
  context.clip();
}

/** The outline of a bubble, whose radius may change with the angle (a dent, a wobble). */
function outline(x: number, y: number, radius: (angle: number) => number, steps = 72) {
  const path = new Path2D();
  for (let step = 0; step <= steps; step++) {
    const angle = (step / steps) * TAU;
    const r = Math.max(0.5, radius(angle));
    const [px, py] = [x + Math.cos(angle) * r, y + Math.sin(angle) * r];
    if (step === 0) path.moveTo(px, py);
    else path.lineTo(px, py);
  }
  path.closePath();
  return path;
}

/** How far apart two angles are, from -π to π. */
const turn = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** The shape of a bubble in a frame: its middle and its radius at each angle, from a dent, a wobble or its growing. */
interface Shape {
  x: number;
  y: number;
  /** The radius of the outside of the ring of the game. */
  size: number;
  radius: (angle: number) => number;
  /** Whether it is round: the gradients can then be drawn as circles. */
  round: boolean;
}

/** The dent of a projectile that a Force Shield throws back, and its wobble after it, by the look. */
function bounceShape(look: BounceLook, size: number, bounce: ShieldMoment["bounce"], soft: boolean) {
  if (!bounce || look === "now" || bounce.age < 0) return null;
  const t = bounce.age;
  const settings = {
    membrane: { press: 170, deep: 0.38, wide: 0.55, ring: 0.028, damp: 230, squash: 0 },
    trampoline: { press: 280, deep: 0.55, wide: 0.85, ring: 0.018, damp: 420, squash: 0.14 },
    jelly: { press: 200, deep: 0.42, wide: 0.6, ring: 0.024, damp: 520, squash: 0.06 }
  }[look];
  const { press, deep, wide, ring, damp, squash } = settings;
  let depth: number;
  let wobble = 0;
  if (t < press) depth = Math.sin((t / press) * (Math.PI / 2)) * deep * size;
  else {
    const after = t - press;
    // It springs out past where it was and back, less each time: a membrane, not a wall
    depth = soft
      ? deep * size * Math.max(0, 1 - after / 160)
      : deep * size * Math.exp(-after / damp) * Math.cos(after * ring);
    wobble = soft ? 0 : Math.exp(-after / damp);
    if (!soft && after > 1600) return null;
    if (soft && after > 200) return null;
  }
  const pressed = t < press ? t / press : Math.max(0, 1 - (t - press) / 300);
  return (angle: number, base: number) => {
    const off = turn(angle, bounce.angle);
    let r = base - depth * Math.exp(-((off / wide) ** 2));
    // The whole bubble is squashed along the way of the projectile, and bulges across it
    if (squash) r += size * squash * pressed * (Math.sin(off) ** 2 - Math.cos(off) ** 2 * 0.6);
    if (look === "jelly" && wobble > 0) {
      const after = t - press;
      r +=
        size *
        wobble *
        (0.09 * Math.cos(2 * off) * Math.sin(after * 0.019) + 0.05 * Math.cos(3 * off) * Math.sin(after * 0.031));
    }
    return r;
  };
}

/** A hit that makes the whole bubble shake (the look "shock"). */
function shockShape(hits: ShieldMoment["hits"], size: number, soft: boolean) {
  const shaking = hits.filter(({ age }) => age >= 0 && age < 900);
  if (soft || shaking.length === 0) return null;
  return (angle: number, base: number) =>
    shaking.reduce(
      (r, { angle: from, age }) =>
        r - size * 0.12 * Math.exp(-age / 180) * Math.sin(age * 0.035) * Math.cos(turn(angle, from)),
      base
    );
}

/** The shape of a bubble in a frame. */
function shapeOf(stage: ShieldStage, looks: ShieldLooks, moment: ShieldMoment): Shape | null {
  const { ring } = stage;
  if (!ring) return null;
  const size = ring.radius + ring.width / 2;
  const x = ring.middle.x;
  let y = ring.middle.y;
  let scale = 1;
  if (looks.life !== "now" && moment.grow < 1) {
    // It grows out of the tank
    const g = clamp(moment.grow);
    scale = stage.soft ? g : looks.life === "flicker" ? Math.max(0, easeOutBack(g)) : easeOut(g);
    if (looks.life === "scan") scale = 1;
    y = ring.middle.y + (1 - Math.min(1, scale)) * (TANK_HEIGHT / 2 - 3);
  }
  if (looks.life !== "now" && moment.fall > 0) {
    const f = clamp(moment.fall);
    if (looks.life === "flicker") scale = 1 + 0.12 * f;
    else if (looks.life === "scan") scale = 1 - 0.85 * f * f;
    else scale = 1 - f ** 2.2;
  }
  // Only a Force Shield throws projectiles back
  const dent = stage.tank.deflects ? bounceShape(looks.bounce, size, moment.bounce, stage.soft) : null;
  const shake = looks.hit === "shock" ? shockShape(moment.hits, size, stage.soft) : null;
  const base = size * scale;
  const radius = (angle: number) => {
    let r = base;
    if (dent) r = dent(angle, r);
    if (shake) r = shake(angle, r);
    return r;
  };
  return { x, y, size: base, radius, round: !dent && !shake };
}

/** The glint of the sun on the glass, and its faint reflection on the far side. */
function drawGlint(context: CanvasRenderingContext2D, shape: Shape, light: Colour, strength: number, alpha: number) {
  const { x, y, size } = shape;
  const [gx, gy] = [x - size * 0.4, y - size * 0.42];
  context.save();
  context.translate(gx, gy);
  context.rotate(-Math.PI / 4);
  context.scale(1, 0.5);
  const glint = context.createRadialGradient(0, 0, 0, 0, 0, size * 0.34);
  glint.addColorStop(0, rgba(light, 0.85 * strength * alpha));
  glint.addColorStop(0.35, rgba(light, 0.35 * strength * alpha));
  glint.addColorStop(1, rgba(light, 0));
  context.fillStyle = glint;
  context.beginPath();
  context.arc(0, 0, size * 0.34, 0, TAU);
  context.fill();
  context.restore();
  // The light that comes through and lights the inside of the far side: a thin crescent at the lower right
  context.strokeStyle = rgba(light, 0.28 * strength * alpha);
  context.lineWidth = Math.max(0.6, size * 0.06);
  context.lineCap = "round";
  context.beginPath();
  context.arc(x, y, size * 0.8, Math.PI * 0.08, Math.PI * 0.42);
  context.stroke();
}

/** The body of a bubble: clear in the middle and denser to its edge, where it is seen through more of itself. */
function drawBody(
  context: CanvasRenderingContext2D,
  shape: Shape,
  path: Path2D,
  colour: Colour,
  inner: number,
  edge: number
) {
  const { x, y, size } = shape;
  const body = context.createRadialGradient(x - size * 0.2, y - size * 0.25, size * 0.1, x, y, size * 1.02);
  body.addColorStop(0, rgba(colour, inner * 0.4));
  body.addColorStop(0.6, rgba(colour, inner));
  body.addColorStop(0.88, rgba(colour, edge * 0.55));
  body.addColorStop(1, rgba(colour, edge));
  context.fillStyle = body;
  context.fill(path);
}

/** A net of six-sided cells over the bubble, as seen on a sphere: smaller and closer together towards its edge. */
function drawCells(
  context: CanvasRenderingContext2D,
  shape: Shape,
  colour: Colour,
  alpha: number,
  light?: (cx: number, cy: number) => number
) {
  const { x, y, size } = shape;
  const cell = size * 0.2;
  context.lineWidth = Math.max(0.35, size * 0.022);
  for (let row = -6; row <= 6; row++) {
    for (let col = -6; col <= 6; col++) {
      // A flat hexagonal net, laid on the sphere: a point at distance d from the middle moves to the sphere's edge
      const fx = (col + (row % 2 ? 0.5 : 0)) * cell * Math.sqrt(3);
      const fy = row * cell * 1.5;
      const d = Math.hypot(fx, fy) / (size * 1.4);
      if (d >= 1) continue;
      const bend = Math.sin((d * Math.PI) / 2) / Math.max(d, 1e-6);
      const [cx, cy] = [x + fx * bend * 0.72, y + fy * bend * 0.72];
      const shrink = Math.cos((d * Math.PI) / 2) * 0.75 + 0.25;
      const lit = light ? light(cx, cy) : 0;
      const a = alpha * (0.35 + 0.65 * (1 - d)) + lit;
      if (a <= 0.01) continue;
      context.beginPath();
      for (let corner = 0; corner <= 6; corner++) {
        const angle = (corner / 6) * TAU + Math.PI / 6;
        const r = cell * 0.92 * shrink;
        const [px, py] = [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
        if (corner === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      if (lit > 0.02) {
        context.fillStyle = rgba(colour, Math.min(0.75, lit));
        context.fill();
      }
      context.strokeStyle = rgba(colour, Math.min(1, a));
      context.stroke();
    }
  }
}

/** Lines of latitude and longitude, as on a globe tipped towards the one who looks: the far halves fainter. */
function drawGlobe(context: CanvasRenderingContext2D, shape: Shape, colour: Colour, alpha: number, spin: number) {
  const { x, y, size } = shape;
  const tilt = 0.38;
  context.lineWidth = Math.max(0.4, size * 0.03);
  // Latitudes: ellipses, flattened by the tilt, nearer halves below
  for (const lat of [-0.55, -0.2, 0.2, 0.55]) {
    const r = size * Math.cos(lat * (Math.PI / 2));
    const cy = y + size * Math.sin(lat * (Math.PI / 2)) * Math.cos(tilt * 1.2);
    for (const [from, to, a] of [
      [Math.PI, TAU, 0.35],
      [0, Math.PI, 1]
    ] as const) {
      context.strokeStyle = rgba(colour, alpha * a);
      context.beginPath();
      context.ellipse(x, cy, r, r * tilt, 0, from, to);
      context.stroke();
    }
  }
  // Longitudes: ellipses through the poles, turning slowly
  for (let n = 0; n < 4; n++) {
    const phase = spin + (n * Math.PI) / 4;
    const across = Math.cos(phase);
    const front = Math.sin(phase) > 0;
    context.strokeStyle = rgba(colour, alpha * (front ? 0.9 : 0.3));
    context.beginPath();
    context.ellipse(x, y, Math.abs(across) * size, size, 0, 0, TAU);
    context.stroke();
  }
}

/** The rim of a soap bubble: the colours of a thin film, turning slowly round it, in the hue of the shield. */
function drawFilm(
  context: CanvasRenderingContext2D,
  shape: Shape,
  path: Path2D,
  colour: Colour,
  alpha: number,
  spin: number
) {
  const { x, y, size } = shape;
  const film = context.createConicGradient
    ? context.createConicGradient(spin, x, y)
    : context.createLinearGradient(x - size, y - size, x + size, y + size);
  const hues: Colour[] = [
    [255, 120, 200],
    [255, 220, 120],
    [120, 255, 200],
    [120, 180, 255],
    [230, 130, 255],
    [255, 120, 200]
  ];
  hues.forEach((hue, at) => film.addColorStop(at / (hues.length - 1), rgba(mix(hue, colour, 0.45), alpha)));
  context.save();
  context.clip(path);
  context.strokeStyle = film;
  context.lineWidth = size * 0.22;
  context.stroke(path);
  context.restore();
}

/** The field lines of a magnet between two poles over the tank: arcs from one end of the bars to the other. */
function drawFieldLines(
  context: CanvasRenderingContext2D,
  stage: ShieldStage,
  looks: ShieldLooks,
  colour: Colour,
  alpha: number,
  time: number
) {
  const { tank } = stage;
  const half = widthOf(tank) / 2;
  const base = tank.y - TANK_HEIGHT - 3;
  const flow = stage.soft ? 0 : time / 900;
  context.lineCap = "round";
  // The poles: the bars of the original, kept
  if (stage.bars) {
    context.strokeStyle = rgba(colour, alpha);
    context.lineWidth = 2;
    context.beginPath();
    for (const bar of stage.bars)
      bar.forEach(([px, py], at) => (at === 0 ? context.moveTo(px, py) : context.lineTo(px, py)));
    context.stroke();
  }
  const top = base - 10;
  if (looks.bubble === "glass" || looks.bubble === "soap") {
    // A low dome of glass over the poles
    const dome = context.createRadialGradient(tank.x, top + 6, 1, tank.x, top + 6, half + 7);
    dome.addColorStop(0, rgba(colour, 0.02 * alpha));
    dome.addColorStop(0.8, rgba(colour, 0.12 * alpha));
    dome.addColorStop(1, rgba(colour, 0));
    context.fillStyle = dome;
    context.beginPath();
    context.ellipse(tank.x, top + 6, half + 7, 13, 0, Math.PI, TAU);
    context.fill();
  }
  const lines = looks.bubble === "globe" ? 5 : 4;
  for (let n = 0; n < lines; n++) {
    const reach = (n + 1) / lines;
    const rx = half + 2 + reach * 5;
    const ry = 4 + reach * 11;
    if (looks.bubble === "globe") {
      // Lines that turn round the axis between the poles: an ellipse seen at an angle, the far half fainter
      const phase = flow + (n * Math.PI) / lines;
      const lean = Math.sin(phase);
      context.lineWidth = 0.7;
      context.strokeStyle = rgba(colour, alpha * (Math.cos(phase) > 0 ? 0.85 : 0.3));
      context.beginPath();
      context.ellipse(tank.x, base - 2, rx, Math.abs(lean) * ry + 1, 0, Math.PI, TAU);
      context.stroke();
      continue;
    }
    context.lineWidth = looks.bubble === "energy" ? 1 : 0.7;
    context.strokeStyle = rgba(colour, alpha * (0.85 - reach * 0.45));
    if (looks.bubble === "energy" && !stage.soft) {
      // Dashes that flow from the north pole to the south one along each line
      context.setLineDash([2.5, 2.5]);
      context.lineDashOffset = -flow * 12 - n * 1.3;
    }
    context.beginPath();
    context.ellipse(tank.x, base - 2, rx, ry, 0, Math.PI, TAU);
    context.stroke();
    context.setLineDash([]);
  }
}

/** The light of a shield: dimmer the less of it is left, as the original darkens it; it flickers when it is weak. */
function strengthOf(looks: ShieldLooks, moment: ShieldMoment, soft: boolean, key: number) {
  const left = clamp(moment.left);
  // The original goes from white to dark grey; a bubble fades rather than darkens, so that the sky shows through
  let alpha = 0.3 + 0.7 * left;
  if (looks.life === "flicker" && left < 0.35 && !soft) {
    const step = Math.floor(moment.time / 55);
    const out = hash(key, step, 4751) < 0.35 * (1 - left / 0.35) + 0.1;
    alpha *= out ? 0.15 : 0.7 + 0.3 * hash(key, step, 4752);
  }
  return alpha;
}

/** A projectile, drawn as a small hot shell with a short trail: on its way in, or thrown back. */
function drawShell(context: CanvasRenderingContext2D, x: number, y: number, angle: number, size: number) {
  const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
  const trail = context.createLinearGradient(x, y, x - dx * size * 6, y - dy * size * 6);
  trail.addColorStop(0, "rgba(255, 230, 170, 0.8)");
  trail.addColorStop(1, "rgba(255, 160, 80, 0)");
  context.strokeStyle = trail;
  context.lineWidth = size * 0.9;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(x, y);
  context.lineTo(x - dx * size * 6, y - dy * size * 6);
  context.stroke();
  context.fillStyle = "#fff6dd";
  context.beginPath();
  context.arc(x, y, size * 0.75, 0, TAU);
  context.fill();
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

/** How long each look of a hit is seen, in milliseconds. */
export const HIT_TIME: Record<HitLook, number> = { now: 0, ripple: 1000, crackle: 650, cells: 900, shock: 1000 };

/** What a hit on a bubble shows, by the look. */
function drawHit(
  context: CanvasRenderingContext2D,
  stage: ShieldStage,
  shape: Shape,
  look: HitLook,
  colour: Colour,
  hit: ShieldMoment["hits"][number]
) {
  const { age, angle, key } = hit;
  if (age < 0 || age > HIT_TIME[look] || look === "now") return;
  const { x, y, size } = shape;
  const r = shape.radius(angle);
  const [px, py] = [x + Math.cos(angle) * r, y + Math.sin(angle) * r];
  const life = age / HIT_TIME[look];
  const hot: Colour = mix(colour, [255, 255, 255], 0.6);
  const { soft } = stage;
  context.save();
  context.globalCompositeOperation = "lighter";
  // A flash where it struck, in every look
  const flash = clamp(1 - age / 160);
  if (flash > 0) {
    const glow = context.createRadialGradient(px, py, 0, px, py, size * 0.45);
    glow.addColorStop(0, rgba([255, 255, 255], 0.9 * flash));
    glow.addColorStop(0.3, rgba(colour, 0.6 * flash));
    glow.addColorStop(1, rgba(colour, 0));
    context.fillStyle = glow;
    context.beginPath();
    context.arc(px, py, size * 0.45, 0, TAU);
    context.fill();
  }
  if (look === "ripple") {
    // Rings that run out over the bubble from where it struck, and light the rim as they pass
    context.save();
    context.clip(outline(x, y, shape.radius));
    context.lineWidth = Math.max(0.5, size * 0.05);
    for (let n = 0; n < 3; n++) {
      const run = soft ? 0.5 + n * 0.25 : clamp(life * 1.5 - n * 0.18, 0, 1.4);
      if (run <= 0) continue;
      const fade = soft ? 1 - life : (1 - life) * (1 - n * 0.25);
      context.strokeStyle = rgba(hot, 0.75 * fade);
      context.beginPath();
      context.arc(px, py, run * size * 2, 0, TAU);
      context.stroke();
    }
    context.restore();
    const spread = soft ? 0.6 : 0.2 + life * 2.4;
    context.strokeStyle = rgba(hot, 0.8 * (1 - life));
    context.lineWidth = Math.max(0.8, size * 0.08) * (1 - life * 0.6);
    context.beginPath();
    context.arc(x, y, size, angle - spread, angle + spread);
    context.stroke();
  } else if (look === "crackle") {
    // Sparks of electricity that run round the rim from the hit, and a few into the bubble, jumping every 40 ms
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
          [size * 0.04, [255, 255, 255] as Colour, 0.9]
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
      context.strokeStyle = rgba([255, 255, 255], 0.7 * (1 - life));
      context.lineWidth = Math.max(0.35, size * 0.035);
      jagged(context, points, key * 13 + n, step, size * 0.07);
    }
  } else if (look === "cells") {
    // The cells of the net light up round the hit, a wave of them running out and fading
    const wave = soft ? size * 0.9 : life * size * 2.6;
    context.save();
    context.clip(outline(x, y, shape.radius));
    drawCells(context, shape, hot, 0, (cx, cy) => {
      const d = Math.hypot(cx - px, cy - py);
      const near = Math.exp(-(((d - wave) / (size * 0.35)) ** 2));
      const middle = Math.exp(-((d / (size * 0.45)) ** 2)) * (1 - life);
      return (near * 0.8 + middle * 0.6) * (1 - life);
    });
    context.restore();
  } else if (look === "shock") {
    // The whole bubble shakes (its shape), a bright wave runs round the rim to the far side, and sparks fly off
    const around = soft ? 0.8 : life * Math.PI;
    context.strokeStyle = rgba(hot, 0.9 * (1 - life));
    context.lineWidth = Math.max(0.6, size * 0.07);
    for (const side of [-1, 1]) {
      const a = angle + side * around;
      context.beginPath();
      context.arc(x, y, shape.radius(a), Math.min(a, a - side * 0.35), Math.max(a, a - side * 0.35));
      context.stroke();
    }
    if (!soft) {
      for (let n = 0; n < 9; n++) {
        const a = angle + (hash(key, n, 21) - 0.5) * 2.2;
        const speed = size * (1.2 + hash(key, n, 22) * 1.6);
        const t = age / 1000;
        const sx = px + Math.cos(a) * speed * t;
        const sy = py + Math.sin(a) * speed * t + 60 * t * t;
        context.fillStyle = rgba([255, 240, 200], 0.9 * (1 - life));
        context.beginPath();
        context.arc(sx, sy, Math.max(0.35, size * 0.04), 0, TAU);
        context.fill();
      }
    }
  }
  context.restore();
}

/** A projectile on its way in to a hit, so that it is seen where it came from. */
function drawIncoming(context: CanvasRenderingContext2D, shape: Shape, hit: ShieldMoment["hits"][number]) {
  if (hit.age >= 0 || hit.age < -450) return;
  const distance = shape.size + (-hit.age / 1000) * 160;
  const x = shape.x + Math.cos(hit.angle) * distance;
  const y = shape.y + Math.sin(hit.angle) * distance;
  drawShell(context, x, y, hit.angle + Math.PI, Math.max(1.2, shape.size * 0.09));
}

/** How fast a projectile flies in to a Force Shield and out again, in pixels of the field each millisecond. */
const FLIGHT = 0.16;

/** The projectile that a Force Shield throws back: on its way in, in the dent, and flung out. */
function drawThrown(
  context: CanvasRenderingContext2D,
  shape: Shape,
  look: BounceLook,
  bounce: NonNullable<ShieldMoment["bounce"]>
) {
  const { angle, age } = bounce;
  const press = { now: 0, membrane: 170, trampoline: 280, jelly: 200 }[look];
  const shell = Math.max(1.2, shape.size * 0.09);
  let distance: number;
  let heading = angle + Math.PI;
  if (age < 0) distance = shape.size + -age * FLIGHT;
  else if (age < press) distance = shape.radius(angle);
  else {
    // Flung out faster than it came: the stretch gives back what it took
    const out = look === "now" ? 1 : look === "trampoline" ? 1.6 : 1.3;
    distance = shape.size + (age - press) * FLIGHT * out;
    heading = angle;
  }
  if (age > press + 900) return;
  drawShell(context, shape.x + Math.cos(angle) * distance, shape.y + Math.sin(angle) * distance, heading, shell);
}

/** The bubble as it bursts (the look "flicker"), or its pieces. */
function drawBurst(context: CanvasRenderingContext2D, shape: Shape, colour: Colour, fall: number, key: number) {
  for (let n = 0; n < 14; n++) {
    const a = (n / 14) * TAU + hash(key, n, 31) * 0.4;
    const out = shape.size * (1 + fall * (0.6 + hash(key, n, 32) * 0.8));
    const [sx, sy] = [shape.x + Math.cos(a) * out, shape.y + Math.sin(a) * out + 30 * fall * fall];
    context.strokeStyle = rgba(colour, 0.9 * (1 - fall));
    context.lineWidth = Math.max(0.5, shape.size * 0.06);
    context.beginPath();
    context.arc(shape.x, shape.y, out, a - 0.12, a + 0.12);
    context.stroke();
    context.fillStyle = rgba([255, 255, 255], 0.8 * (1 - fall));
    context.beginPath();
    context.arc(sx, sy, Math.max(0.3, shape.size * 0.035), 0, TAU);
    context.fill();
  }
}

/** The ring the game draws now, in its shade: white when whole and darker the less is left, as in the original. */
function drawNowRing(
  context: CanvasRenderingContext2D,
  stage: ShieldStage,
  shape: Shape,
  colour: Colour,
  left: number,
  path: Path2D
) {
  const shade = (50 + 205 * clamp(left)) / 255;
  context.strokeStyle = rgba(colour.map((part) => part * shade) as Colour, 1);
  context.lineWidth = stage.ring!.width;
  context.stroke(shape.round ? circle(shape.x, shape.y, stage.ring!.radius) : path);
}

const circle = (x: number, y: number, r: number) => {
  const path = new Path2D();
  path.arc(x, y, Math.max(0.5, r), 0, TAU);
  return path;
};

/**
 * Draws a shield of a draft: its bubble, what happens to it and the projectiles of the trial. The ring of the game
 * and the bars of a Mag Deflector stay where they are; the dirt is not drawn over.
 */
export function drawShieldDraft(
  context: CanvasRenderingContext2D,
  stage: ShieldStage,
  looks: ShieldLooks,
  moment: ShieldMoment
) {
  const { tank, look } = stage;
  const colour = look.color;
  const key = tank.id * 101 + 7;
  const { light, strength, night } = skyLight(stage.sky);
  // A shield that is down is not drawn, but a projectile flying at it is
  const down = moment.grow <= 0 || moment.fall >= 1;
  const nowLife = looks.life === "now";
  const hidden = down || (nowLife && (moment.grow < 1 || moment.fall > 0));

  context.save();
  const middle = stage.ring?.middle ?? { x: tank.x, y: tank.y - TANK_HEIGHT };
  // Wide enough for a projectile on its way in and out, too
  const reach = 90;
  clipToSky(context, stage, middle.x, middle.y, reach);
  const alpha = strengthOf(looks, moment, stage.soft, key);

  if (look.shape === "bars") {
    if (!hidden) {
      if (looks.bubble === "now") {
        context.strokeStyle = rgba(colour.map((part) => (part * (50 + 205 * clamp(moment.left))) / 255) as Colour, 1);
        context.lineWidth = 2;
        context.lineCap = "round";
        context.lineJoin = "round";
        context.beginPath();
        for (const bar of stage.bars ?? [])
          bar.forEach(([px, py], at) => (at === 0 ? context.moveTo(px, py) : context.lineTo(px, py)));
        context.stroke();
      } else {
        const grow = nowLife ? 1 : clamp(moment.grow) * (1 - clamp(moment.fall));
        context.globalAlpha = grow;
        drawFieldLines(context, stage, looks, colour, alpha * (night ? 1 : 0.9), moment.time);
        context.globalAlpha = 1;
      }
    }
    context.restore();
    return;
  }

  const shape = shapeOf(stage, looks, moment);
  if (!shape) {
    context.restore();
    return;
  }
  const path = outline(shape.x, shape.y, shape.radius);
  const spin = stage.soft ? 0.6 : moment.time / 2600;

  if (!hidden) {
    context.save();
    if (looks.life === "scan" && moment.grow < 1) {
      // It is drawn from the ground up, a bright line where it has got to
      const line = shape.y + shape.size - 2 * shape.size * clamp(moment.grow);
      context.beginPath();
      context.rect(shape.x - shape.size * 2, line, shape.size * 4, shape.size * 4);
      context.clip();
    }
    let a = alpha;
    if (!nowLife && moment.fall > 0) {
      const f = clamp(moment.fall);
      a *= looks.life === "flicker" ? 1 - f ** 0.5 : looks.life === "scan" ? 1 - f : 1 - f * 0.4;
    }
    if (!nowLife && moment.grow < 1 && looks.life !== "scan") a *= clamp(moment.grow * 2);

    if (looks.bubble === "now") {
      drawNowRing(context, stage, shape, colour, moment.left, path);
    } else {
      const thick = look.thick === 2;
      const tint = mix(colour, light, 0.25);
      if (looks.bubble === "glass") {
        drawBody(context, shape, path, tint, 0.03 * a, (thick ? 0.42 : 0.3) * a);
        context.strokeStyle = rgba(colour, 0.9 * a);
        context.lineWidth = Math.max(0.5, stage.ring!.width * (thick ? 0.55 : 0.5));
        context.stroke(path);
        if (thick) {
          context.strokeStyle = rgba(colour, 0.45 * a);
          context.lineWidth = Math.max(0.4, stage.ring!.width * 0.25);
          context.stroke(outline(shape.x, shape.y, (angle) => shape.radius(angle) - stage.ring!.width * 0.9));
        }
        drawGlint(context, shape, light, strength, a);
      } else if (looks.bubble === "energy") {
        context.save();
        context.globalCompositeOperation = night ? "lighter" : "source-over";
        drawBody(context, shape, path, colour, 0.05 * a, (night ? 0.55 : 0.4) * a);
        context.restore();
        context.save();
        context.clip(path);
        if (thick) drawCells(context, shape, colour, 0.22 * a);
        // Bands of light that drift down over it, as over a field of force
        for (let n = 0; n < 2; n++) {
          const at = ((spin * 0.9 + n * 0.5) % 1) * 2 - 1;
          const by = shape.y + at * shape.size;
          const band = context.createLinearGradient(0, by - shape.size * 0.25, 0, by + shape.size * 0.25);
          band.addColorStop(0, rgba(colour, 0));
          band.addColorStop(0.5, rgba(mix(colour, [255, 255, 255], 0.5), 0.22 * a));
          band.addColorStop(1, rgba(colour, 0));
          context.fillStyle = band;
          context.fillRect(shape.x - shape.size, by - shape.size * 0.25, shape.size * 2, shape.size * 0.5);
        }
        context.restore();
        context.strokeStyle = rgba(mix(colour, [255, 255, 255], 0.35), 0.95 * a);
        context.lineWidth = Math.max(0.5, stage.ring!.width * (thick ? 0.6 : 0.45));
        context.stroke(path);
        drawGlint(context, shape, light, strength * 0.7, a);
      } else if (looks.bubble === "globe") {
        drawBody(context, shape, path, tint, 0.02 * a, (thick ? 0.3 : 0.22) * a);
        context.save();
        context.clip(path);
        drawGlobe(context, shape, colour, (thick ? 0.55 : 0.4) * a, spin);
        context.restore();
        context.strokeStyle = rgba(colour, 0.95 * a);
        context.lineWidth = Math.max(0.5, stage.ring!.width * (thick ? 0.6 : 0.45));
        context.stroke(path);
        // A shadow of the sphere on its lower side, which gives it depth
        const shade = context.createRadialGradient(
          shape.x - shape.size * 0.35,
          shape.y - shape.size * 0.4,
          shape.size * 0.5,
          shape.x,
          shape.y,
          shape.size * 1.05
        );
        shade.addColorStop(0, "rgba(0, 0, 0, 0)");
        shade.addColorStop(1, `rgba(0, 0, 0, ${(night ? 0.05 : 0.16) * a})`);
        context.fillStyle = shade;
        context.fill(path);
        drawGlint(context, shape, light, strength, a);
      } else if (looks.bubble === "soap") {
        drawBody(context, shape, path, tint, 0.015 * a, 0.12 * a);
        drawFilm(context, shape, path, colour, (thick ? 0.5 : 0.36) * a, spin * 2);
        context.strokeStyle = rgba(colour, 0.7 * a);
        context.lineWidth = Math.max(0.4, stage.ring!.width * (thick ? 0.45 : 0.3));
        context.stroke(path);
        // The window that a soap bubble shows, and a small second glint
        context.save();
        context.clip(path);
        context.fillStyle = rgba(light, 0.45 * strength * a);
        const [wx, wy, ws] = [shape.x - shape.size * 0.5, shape.y - shape.size * 0.52, shape.size * 0.22];
        context.beginPath();
        context.roundRect?.(wx - ws * 0.6, wy - ws * 0.5, ws * 1.2, ws, ws * 0.25);
        context.fill();
        context.beginPath();
        context.arc(shape.x + shape.size * 0.5, shape.y + shape.size * 0.48, shape.size * 0.06, 0, TAU);
        context.fill();
        context.restore();
      }
      // A Super Mag has the field lines of a magnet running over its bubble, from pole to pole
      if (tank.laserproof) {
        context.save();
        context.clip(path);
        context.strokeStyle = rgba(mix(colour, [255, 255, 255], 0.3), 0.45 * a);
        context.lineWidth = Math.max(0.4, shape.size * 0.035);
        const flow = stage.soft ? 0 : moment.time / 1400;
        for (let n = 1; n <= 3; n++) {
          const rx = shape.size * (0.25 + n * 0.22) * (0.85 + 0.15 * Math.sin(flow + n));
          context.beginPath();
          context.ellipse(shape.x, shape.y, rx, shape.size, 0, 0, TAU);
          context.stroke();
        }
        context.restore();
      }
    }
    if (looks.life === "scan" && moment.grow < 1) {
      context.restore();
      context.save();
      const line = shape.y + shape.size - 2 * shape.size * clamp(moment.grow);
      const half = Math.sqrt(Math.max(0, shape.size ** 2 - (line - shape.y) ** 2));
      context.strokeStyle = rgba(mix(colour, [255, 255, 255], 0.6), 0.9);
      context.lineWidth = Math.max(0.6, shape.size * 0.06);
      context.beginPath();
      context.moveTo(shape.x - half, line);
      context.lineTo(shape.x + half, line);
      context.stroke();
    }
    // A weak shield: gaps that wander round its rim (scan), or a static over it (static)
    if (moment.left < 0.35 && !stage.soft && moment.fall === 0) {
      const weak = 1 - moment.left / 0.35;
      if (looks.life === "scan") {
        context.globalCompositeOperation = "destination-out";
        context.strokeStyle = `rgba(0, 0, 0, ${0.9 * weak})`;
        context.lineWidth = shape.size * 0.5;
        context.setLineDash([shape.size * 0.5 * weak + 1, shape.size * 0.7]);
        context.lineDashOffset = moment.time / 30;
        context.stroke(path);
        context.setLineDash([]);
        context.globalCompositeOperation = "source-over";
      } else if (looks.life === "static") {
        const step = Math.floor(moment.time / 70);
        context.fillStyle = rgba(mix(colour, [255, 255, 255], 0.5), 0.7 * weak);
        for (let n = 0; n < 26; n++) {
          const a = hash(key, step, n * 3) * TAU;
          const d = Math.sqrt(hash(key, step, n * 3 + 1)) * shape.size;
          const s = Math.max(0.4, shape.size * 0.05);
          context.fillRect(shape.x + Math.cos(a) * d, shape.y + Math.sin(a) * d, s, s);
        }
        if (hash(key, step, 99) < 0.3 * weak) {
          context.strokeStyle = rgba([255, 255, 255], 0.6 * weak);
          context.lineWidth = Math.max(0.4, shape.size * 0.04);
          context.stroke(
            outline(
              shape.x,
              shape.y,
              (angle) => shape.radius(angle) + (hash(key, step, Math.round(angle * 9)) - 0.5) * 2
            )
          );
        }
      }
    }
    context.restore();
  }

  // Going up: a bright ring runs out of the tank (static); coming down: it bursts (flicker) or falls in to a spark (static)
  if (!nowLife && !stage.soft) {
    if (looks.life === "static" && moment.grow > 0 && moment.grow < 1) {
      context.strokeStyle = rgba(mix(colour, [255, 255, 255], 0.6), 0.9 * (1 - moment.grow));
      context.lineWidth = Math.max(0.6, shape.size * 0.08);
      context.beginPath();
      context.arc(shape.x, shape.y, shape.size * easeOut(moment.grow) * 1.05, 0, TAU);
      context.stroke();
    }
    if (looks.life === "flicker" && moment.fall > 0 && moment.fall < 1)
      drawBurst(context, shape, colour, moment.fall, key);
    if (looks.life === "static" && moment.fall > 0.7 && moment.fall < 1) {
      const f = (moment.fall - 0.7) / 0.3;
      const spark = context.createRadialGradient(shape.x, shape.y, 0, shape.x, shape.y, 6);
      spark.addColorStop(0, rgba([255, 255, 255], 1 - f));
      spark.addColorStop(1, rgba(colour, 0));
      context.fillStyle = spark;
      context.beginPath();
      context.arc(shape.x, shape.y, 6, 0, TAU);
      context.fill();
    }
  }

  for (const hit of moment.hits) {
    drawIncoming(context, shape, hit);
    if (!hidden) drawHit(context, stage, shape, looks.hit, colour, hit);
  }
  if (moment.bounce && tank.deflects) {
    drawThrown(context, shape, looks.bounce, moment.bounce);
    // Where it is struck it flares, in every look but the ring of now
    const { age, angle } = moment.bounce;
    if (looks.bounce !== "now" && age >= 0 && age < 400 && !hidden) {
      const r = shape.radius(angle);
      const [px, py] = [shape.x + Math.cos(angle) * r, shape.y + Math.sin(angle) * r];
      const flare = 1 - age / 400;
      context.save();
      context.globalCompositeOperation = "lighter";
      const glow = context.createRadialGradient(px, py, 0, px, py, shape.size * 0.6);
      glow.addColorStop(0, rgba(mix(colour, [255, 255, 255], 0.5), 0.7 * flare));
      glow.addColorStop(1, rgba(colour, 0));
      context.fillStyle = glow;
      context.beginPath();
      context.arc(px, py, shape.size * 0.6, 0, TAU);
      context.fill();
      context.restore();
    }
  }
  context.restore();
}
