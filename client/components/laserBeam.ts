/**
 * The beam of a Laser (issue 460), our own look: the original's was not measured. A white-hot core in a red glow that
 * falls off softly, a little wider where it leaves the barrel, with a faint red light on the land and the sky beside
 * it. It shoots out from the turret, burns and thins to a thread. Where it goes through the dirt, the edges of its way
 * glow as hot rock and cool after it; where it goes through a tank, a bright spot throws sparks. Only how it looks:
 * where it goes, how long it is shown (BEAM_TIME) and what it does are decided in shared/sim/shots.ts. It is worked
 * out from its place and its age, so that every screen shows the same.
 *
 * Red and straight, it is told apart from lightning (storm.ts), which is forked and pale, from the blue beam of a
 * destroyed tank (plasmaBeam.ts), which comes down from the sky, and from the arcs of a struck tank (electric.ts).
 *
 * No shadowBlur: a soft light along a long line costs some phones their frame rate. The glow is a picture painted
 * once for each colour, of a round end and a slice of the middle, and stretched along the beam.
 */
import type { TankState } from "../../shared/protocol";
import { TANK_HEIGHT, widthOf } from "../../shared/sim/field";
import type { Terrain } from "../../shared/sim/terrain";
import { drawLight } from "./electric";
import { clamp, fireColor, rise, type Rgb } from "./fireFilm";
import { hash, wrappedNoise } from "./stormCloud";

/** How long a beam is shown, in milliseconds: what the round waits for (explosionsUntil in Field.tsx). */
export const BEAM_TIME = 450;
/** How long the dirt it went through glows and cools after the beam is gone, in milliseconds. Nothing waits for it. */
export const LASER_LINGER = 900;
/** How long the beam takes to reach the edge of the field, and how long before its end it starts to thin, in ms. */
const COMES = 70;
const THINS = 230;

/** A look of the beam: how wide and how bright each of its parts is, in pixels of the field. */
export interface LaserLook {
  /** The flat look the game had before issue 460: a red line with a white one in it, a shadowBlur and nothing else. */
  flat?: boolean;
  /** How wide the white-hot core is. */
  core: number;
  /** How far the red glow reaches to each side of the core, and how strong it is, from 0 to 1. */
  glow: number;
  glowLevel: number;
  /** The colour of the glow. */
  color: Rgb;
  /** How far the faint light on the land and the sky reaches to each side, and how strong it is. */
  light: number;
  lightLevel: number;
  /** How many times wider than the glow it is where it leaves the barrel. */
  muzzle: number;
  /** How hot the dirt it goes through glows, from 0 to 1, and how wide that glow is to each side of the core. */
  dirt: number;
  dirtWide: number;
  /** How many sparks a tank it goes through throws over the time of the beam. */
  sparks: number;
}

const NOW: LaserLook = {
  flat: true,
  core: 2.5,
  glow: 3.5,
  glowLevel: 1,
  color: [255, 59, 59],
  light: 0,
  lightLevel: 0,
  muzzle: 1,
  dirt: 0,
  dirtWide: 0,
  sparks: 0
};

/** The looks tried on the trial page (client/views/LaserTrial.tsx), beside the look of before. */
export const LASER_LOOKS: { name: string; look: LaserLook }[] = [
  { name: "0 · Now", look: NOW },
  {
    name: "A · White-hot",
    look: {
      core: 2.6,
      glow: 11,
      glowLevel: 0.95,
      color: [255, 44, 36],
      light: 46,
      lightLevel: 0.3,
      muzzle: 1.9,
      dirt: 1,
      dirtWide: 4.5,
      sparks: 14
    }
  },
  {
    name: "B · Soft glow",
    look: {
      core: 2.2,
      glow: 18,
      glowLevel: 0.8,
      color: [255, 58, 48],
      light: 72,
      lightLevel: 0.36,
      muzzle: 2.2,
      dirt: 0.85,
      dirtWide: 5,
      sparks: 10
    }
  },
  {
    name: "C · Thin ruby",
    look: {
      core: 1.8,
      glow: 8,
      glowLevel: 1,
      color: [228, 16, 34],
      light: 32,
      lightLevel: 0.22,
      muzzle: 1.6,
      dirt: 1,
      dirtWide: 3.5,
      sparks: 18
    }
  },
  {
    name: "D · Searing",
    look: {
      core: 3.4,
      glow: 22,
      glowLevel: 0.95,
      color: [255, 72, 52],
      light: 96,
      lightLevel: 0.4,
      muzzle: 2.6,
      dirt: 1,
      dirtWide: 6,
      sparks: 22
    }
  }
];

/** The look of the beam in the game. */
export const LASER_LOOK = LASER_LOOKS[1].look;

/** A beam, as the field keeps it: from the end of the turret to far past the edge of the field. */
export interface LaserBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * How the beam is at an age, in milliseconds: how much of its way it has come (0 to 1), how wide and how bright it
 * is (0 to 1). When less motion is asked for, it is all there at once, as wide all the time, and fades steadily.
 */
export function laserAt(age: number, soft = false) {
  if (age < 0 || age >= BEAM_TIME) return { reach: 1, wide: 0, level: 0 };
  if (soft) return { reach: 1, wide: 1, level: rise(age, 0, 90) * (1 - age / BEAM_TIME) };
  const ends = clamp((age - (BEAM_TIME - THINS)) / THINS);
  // A little wider as it reaches the edge, then even, and at last a thread that goes out: no flash
  const swells = 1 + 0.18 * Math.exp(-(((age - COMES) / 70) ** 2));
  return {
    reach: Math.min(1, age / COMES) ** 0.6,
    wide: swells * (1 - ends) ** 1.4 + 0.05 * (1 - ends),
    level: 1 - ends ** 2
  };
}

/**
 * How hot the dirt on its way is at an age, from 0 to 1: it heats as the beam burns and cools for LASER_LINGER after
 * it. When less motion is asked for, it fades steadily from when it is hot.
 */
export function dirtHeat(age: number, soft = false) {
  if (age < 0 || age >= BEAM_TIME + LASER_LINGER) return 0;
  const heats = rise(age, 0, 120);
  if (soft) return heats * (1 - age / (BEAM_TIME + LASER_LINGER));
  return heats * (1 - rise(age, BEAM_TIME * 0.6, BEAM_TIME + LASER_LINGER)) ** 1.3;
}

/** How far the beam goes before it is out of the field, in pixels of the field: nothing is drawn past that. */
export function laserLength(beam: LaserBeam, field: { width: number; height: number }) {
  const full = Math.hypot(beam.x2 - beam.x1, beam.y2 - beam.y1);
  if (full === 0) return 0;
  const [dx, dy] = [(beam.x2 - beam.x1) / full, (beam.y2 - beam.y1) / full];
  const margin = 24;
  const out = (from: number, way: number, size: number) =>
    way > 0 ? (size + margin - from) / way : way < 0 ? (-margin - from) / way : Infinity;
  return Math.max(0, Math.min(full, out(beam.x1, dx, field.width), out(beam.y1, dy, field.height)));
}

const STEP = 2;

/**
 * Where the beam goes through the dirt: from how far to how far along it, in pixels of the field, as far as it is in
 * the field. Walked a couple of pixels at a time, so it costs as much as the beam is long, and no more.
 */
export function dirtCrossings(beam: LaserBeam, terrain: Terrain, length: number) {
  const full = Math.hypot(beam.x2 - beam.x1, beam.y2 - beam.y1) || 1;
  const [dx, dy] = [(beam.x2 - beam.x1) / full, (beam.y2 - beam.y1) / full];
  const parts: [number, number][] = [];
  let from: number | null = null;
  for (let along = 0; along <= length; along += STEP) {
    const [x, y] = [beam.x1 + dx * along, beam.y1 + dy * along];
    const column = terrain[Math.round(x)];
    let inDirt = false;
    if (column) for (let i = 0; i + 1 < column.length; i += 2) if (y >= column[i] && y < column[i + 1]) inDirt = true;
    if (inDirt && from === null) from = along;
    if (!inDirt && from !== null) {
      parts.push([from, along]);
      from = null;
    }
  }
  if (from !== null) parts.push([from, length]);
  return parts;
}

/** Where the beam goes through the body of a tank: how far along it, and the point in the middle of its way through. */
export function tanksCrossed(beam: LaserBeam, tanks: readonly TankState[], length: number) {
  const full = Math.hypot(beam.x2 - beam.x1, beam.y2 - beam.y1) || 1;
  const [dx, dy] = [(beam.x2 - beam.x1) / full, (beam.y2 - beam.y1) / full];
  const crossed: { id: number; along: number; x: number; y: number }[] = [];
  for (const tank of tanks) {
    const half = widthOf(tank) / 2;
    // Where the line goes in and out of the box of the body (slabs)
    let [enter, leave] = [-Infinity, Infinity];
    for (const [from, way, low, high] of [
      [beam.x1, dx, tank.x - half, tank.x + half],
      [beam.y1, dy, tank.y - TANK_HEIGHT, tank.y]
    ]) {
      if (way === 0) {
        if (from < low || from > high) [enter, leave] = [1, 0];
        continue;
      }
      const [a, b] = [(low - from) / way, (high - from) / way];
      enter = Math.max(enter, Math.min(a, b));
      leave = Math.min(leave, Math.max(a, b));
    }
    // Not the tank that fired it, whose turret it starts at
    if (leave < enter || leave < 6 || enter > length) continue;
    const along = (Math.max(0, enter) + leave) / 2;
    crossed.push({ id: tank.id, along, x: beam.x1 + dx * along, y: beam.y1 + dy * along });
  }
  return crossed;
}

// The pictures it is drawn of

/** How long the round end of a picture is, and how high it is across, in its pixels. */
const CAP = 32;
const ACROSS = 64;
const glows = new Map<string, HTMLCanvasElement>();

/**
 * A soft light of a colour as a picture: a round end, CAP wide, and a column of its middle after it, which is
 * stretched along the beam. Bright in the middle and falling off softly to nothing at its edge.
 */
function glowPicture(color: Rgb, falls: number) {
  const key = `${color.join()} ${falls}`;
  const had = glows.get(key);
  if (had) return had;
  const canvas = Object.assign(document.createElement("canvas"), { width: CAP + 1, height: ACROSS });
  const paint = canvas.getContext("2d");
  if (paint) {
    const pixels = paint.createImageData(CAP + 1, ACROSS);
    for (let row = 0; row < ACROSS; row++) {
      const across = Math.abs((row + 0.5) / (ACROSS / 2) - 1);
      for (let column = 0; column <= CAP; column++) {
        const before = Math.max(0, 1 - (column + 0.5) / CAP);
        const out = Math.min(1, Math.hypot(before, across));
        const alpha = (1 - out) ** falls * (1 - 0.25 * out);
        const at = (row * (CAP + 1) + column) * 4;
        [pixels.data[at], pixels.data[at + 1], pixels.data[at + 2]] = color;
        pixels.data[at + 3] = 255 * clamp(alpha);
      }
    }
    paint.putImageData(pixels, 0, 0);
  }
  glows.set(key, canvas);
  return canvas;
}

/**
 * Lays a glow around the line from 0 to length on the x axis of the context, reaching half as told to each side and
 * past each end, as a light around a line does. Three pictures: the two round ends and the middle stretched between.
 */
function drawStrip(context: CanvasRenderingContext2D, picture: HTMLCanvasElement, length: number, half: number) {
  if (half <= 0) return;
  context.drawImage(picture, 0, 0, CAP, ACROSS, -half, -half, half, 2 * half);
  if (length > 0) context.drawImage(picture, CAP, 0, 1, ACROSS, 0, -half, length, 2 * half);
  context.save();
  context.translate(length, 0);
  context.scale(-1, 1);
  context.drawImage(picture, 0, 0, CAP, ACROSS, -half, -half, half, 2 * half);
  context.restore();
}

/** How long the picture of hot rock is, along the beam: it repeats along a long way through the dirt. */
const ROCK = 128;
const ROCK_ACROSS = 16;
/** How many steps of heat the hot rock is painted in: each is painted once. */
const HEATS = 12;
const rocks = new Map<number, HTMLCanvasElement>();

/**
 * The glowing edges of the way through the dirt at a step of heat: hottest next to the core, reaching unevenly into
 * the rock, in the colour of fire, from yellow hot to dark red.
 */
function rockPicture(step: number) {
  const had = rocks.get(step);
  if (had) return had;
  const canvas = Object.assign(document.createElement("canvas"), { width: ROCK, height: ROCK_ACROSS });
  const paint = canvas.getContext("2d");
  if (paint) {
    const heat = step / (HEATS - 1);
    const [red, green, blue] = fireColor(0.42 + 0.56 * heat);
    const pixels = paint.createImageData(ROCK, ROCK_ACROSS);
    for (let column = 0; column < ROCK; column++) {
      const lump = wrappedNoise(461, column / 10.67, 0.5, 12) * 0.55 + wrappedNoise(462, column / 4, 0.5, 32) * 0.45;
      // Some of it glows far into the rock, and some hardly at all
      const reach = 0.25 + 0.9 * lump ** 2;
      for (let row = 0; row < ROCK_ACROSS; row++) {
        const across = Math.abs((row + 0.5) / (ROCK_ACROSS / 2) - 1);
        const grain = 0.8 + 0.4 * hash(column, row, 463);
        const alpha = clamp((0.2 + 1.1 * lump) * grain * Math.exp(-((across / reach) ** 1.6)));
        const at = (row * ROCK + column) * 4;
        [pixels.data[at], pixels.data[at + 1], pixels.data[at + 2]] = [red, green, blue];
        pixels.data[at + 3] = 255 * alpha;
      }
    }
    paint.putImageData(pixels, 0, 0);
  }
  rocks.set(step, canvas);
  return canvas;
}

/** Draws the way through the dirt as hot rock, on the x axis of the context, as hot as told. */
function drawHotRock(
  context: CanvasRenderingContext2D,
  parts: [number, number][],
  heat: number,
  wide: number,
  length: number
) {
  if (heat <= 0.01 || wide <= 0) return;
  const picture = rockPicture(Math.round(clamp(heat) * (HEATS - 1)));
  context.globalAlpha = clamp(heat * 1.7);
  for (const [from, to] of parts) {
    const end = Math.min(to, length);
    for (let at = Math.floor(from / ROCK) * ROCK; at < end; at += ROCK) {
      const [start, stop] = [Math.max(at, from), Math.min(at + ROCK, end)];
      if (stop <= start) continue;
      context.drawImage(picture, start - at, 0, stop - start, ROCK_ACROSS, start, -wide, stop - start, 2 * wide);
    }
  }
  context.globalAlpha = 1;
}

/** The sparks that a tank the beam goes through throws, each a short streak that falls. */
function drawSparks(
  context: CanvasRenderingContext2D,
  at: { x: number; y: number },
  way: { x: number; y: number },
  age: number,
  count: number,
  seed: number
) {
  if (count <= 0) return;
  const seconds = age / 1000;
  const every = BEAM_TIME / 1000 / count;
  const until = (BEAM_TIME - THINS * 0.5) / 1000;
  context.save();
  context.lineCap = "round";
  for (let k = Math.max(0, Math.ceil((seconds - 0.6) / every)); k * every < Math.min(seconds, until); k++) {
    const time = seconds - k * every;
    const life = 0.22 + 0.32 * hash(seed, k, 1);
    if (time >= life) continue;
    // Mostly on along the beam and up, spread around it
    const turn = (hash(seed, k, 2) - 0.5) * 2.4;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const speed = 70 + 120 * hash(seed, k, 3);
    const vx = (way.x * cos - way.y * sin) * speed;
    const vy = (way.x * sin + way.y * cos) * speed - 60;
    const x = at.x + vx * time;
    const y = at.y + vy * time + 160 * time * time;
    const [fx, fy] = [vx, vy + 320 * time];
    const left = 1 - time / life;
    const [red, green, blue] = fireColor(0.55 + 0.45 * left).map(Math.round);
    context.globalAlpha = Math.min(1, left * 2);
    context.strokeStyle = `rgb(${red}, ${green}, ${blue})`;
    context.lineWidth = 0.7 + 0.7 * hash(seed, k, 4);
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x - fx * 0.03, y - fy * 0.03);
    context.stroke();
  }
  context.restore();
}

/** The look of before issue 460: a red glow that fades around a white line that thins. */
function drawFlat(context: CanvasRenderingContext2D, beam: LaserBeam, age: number) {
  const left = 1 - age / BEAM_TIME;
  if (left <= 0) return;
  context.save();
  context.lineCap = "round";
  context.shadowColor = "#ff2a2a";
  context.shadowBlur = 16;
  for (const [color, width] of [
    ["#ff3b3b", 7],
    ["#fff", 2.5]
  ] as const) {
    context.globalAlpha = left;
    context.strokeStyle = color;
    context.lineWidth = Math.max(1, width * left);
    context.beginPath();
    context.moveTo(beam.x1, beam.y1);
    context.lineTo(beam.x2, beam.y2);
    context.stroke();
  }
  context.restore();
}

/**
 * Draws the beam of a Laser at an age, in milliseconds, and the dirt it went through as that cools after it.
 *
 * @param pixel A pixel of the screen in pixels of the field: the core is never thinner than that.
 * @param soft Whether less motion is asked for: then it is all there at once, fades steadily and throws no sparks.
 */
export function drawLaser(
  context: CanvasRenderingContext2D,
  beam: LaserBeam,
  age: number,
  field: { width: number; height: number; terrain: Terrain; tanks?: readonly TankState[] },
  pixel: number,
  soft: boolean,
  look: LaserLook = LASER_LOOK
) {
  if (age < 0) return;
  if (look.flat) {
    drawFlat(context, beam, age);
    return;
  }
  if (age >= BEAM_TIME + LASER_LINGER) return;
  const length = laserLength(beam, field);
  if (length <= 0) return;
  const full = Math.hypot(beam.x2 - beam.x1, beam.y2 - beam.y1);
  const way = { x: (beam.x2 - beam.x1) / full, y: (beam.y2 - beam.y1) / full };
  const { reach, wide, level } = laserAt(age, soft);
  const reached = length * reach;
  const heat = look.dirt * dirtHeat(age, soft);
  const parts = heat > 0.01 ? dirtCrossings(beam, field.terrain, length) : [];

  context.save();
  context.translate(beam.x1, beam.y1);
  context.rotate(Math.atan2(way.y, way.x));
  context.imageSmoothingEnabled = true;
  const rock = look.dirtWide * (soft ? 1 : 0.7 + 0.3 * Math.max(wide, 0.4));
  if (level <= 0) drawHotRock(context, parts, heat, rock, reached);
  else {
    // Laid over and not added: adding light costs a 4K screen its frame rate where the light is large
    context.globalAlpha = look.lightLevel * level;
    drawStrip(context, glowPicture(look.color, 1.6), reached, look.light);
    const glow = look.glow * (0.35 + 0.65 * wide);
    context.globalAlpha = look.glowLevel * level;
    drawStrip(context, glowPicture(look.color, 1.3), reached, glow);
    // Wider where it leaves the barrel
    const muzzle = glow * look.muzzle;
    drawStrip(context, glowPicture(look.color, 1.3), Math.min(reached, muzzle * 2.5), muzzle);
    // The dirt glows at the edges of its way, as far as it has come: over the glow, under the core
    drawHotRock(context, parts, heat, rock, reached);
    // The white-hot core, with a pale rose rim
    context.globalAlpha = 0.9 * level;
    drawStrip(context, glowPicture([255, 196, 180], 1), reached, look.core * 1.6 * Math.max(wide, 0.3));
    context.globalAlpha = level;
    context.strokeStyle = "#fff";
    context.lineCap = "round";
    context.lineWidth = Math.max(pixel * 1.1, look.core * wide);
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(reached, 0);
    context.stroke();
  }
  context.restore();

  const at = (along: number) => ({ x: beam.x1 + way.x * along, y: beam.y1 + way.y * along });
  // Where it goes into the dirt and out of it, the rock is the hottest
  for (const [from, to] of parts)
    for (const end of [from, to])
      if (end > 0 && end < length - STEP && end <= reached) {
        const { x, y } = at(end);
        drawLight(context, x, y, look.dirtWide * 3, "255, 120, 40", 0.5 * heat);
      }
  if (level <= 0) return;
  // The head of the beam as it shoots out
  if (reach < 1) {
    const { x, y } = at(reached);
    drawLight(context, x, y, look.glow * 2, "255, 210, 190", 0.6);
  }
  // A bright spot where it goes through a tank, and sparks from it
  for (const tank of field.tanks ? tanksCrossed(beam, field.tanks, reached) : []) {
    drawLight(context, tank.x, tank.y, look.glow * 3.5, "255, 60, 40", 0.45 * level);
    drawLight(context, tank.x, tank.y, look.core * 5, "255, 236, 220", 0.7 * level);
    if (!soft) drawSparks(context, tank, way, age, look.sparks, Math.round(tank.x * 131 + tank.y * 17) ^ 0x1a5e);
  }
}
