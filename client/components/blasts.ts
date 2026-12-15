/**
 * How the explosions are drawn (issue 257): the style of the original, smooth and lit, chosen among looks tried on a
 * page of their own in PR 260.
 *
 * - A plain explosion (a Missile, the warheads of a MIRV and of a Death's Head, a roller, a tank that blows up as a
 *   Missile) is the original's ball of reds that run outwards from black to red, blended smoothly, with a faint red
 *   light around it.
 * - A Baby Nuke, a Nuke, the Plasma Blast and the last ball of a Funky Bomb are the original's plasma, drawn finer
 *   and smooth and hotter, with a shock ring when it goes off, a red light on the field, shreds at its end and smoke
 *   that drifts up after it.
 * - The balls of a Funky Bomb are the measured waves of its four hues, blended smoothly, with a soft light.
 *
 * Only the look: the radius of each ball, how long it is seen (explosionTime) and when it is at its largest
 * (EXPLOSION_GROWTH) are those of the game, so the crater, the damage and the turns do not change. The smoke after a
 * nuke is drawn from what the field already knows and keeps no turn waiting. Everything comes from the explosion as
 * the server tells it and the time since the screen learned of it, so every screen draws the same.
 */
import type { ExplosionScale } from "../../shared/protocol";
import { EXPLOSION_GROWTH, explosionTime, isFunkyLast } from "../../shared/sim/shots";
import { findWeapon } from "../../shared/weapons";
import {
  BITS_LINGER,
  BlastLook,
  drawBits,
  drawFire,
  FireLook,
  FUNKY_FIRES,
  FUNKY_WISP_LINGER,
  NUKE_FIRES,
  PLAIN_FIRES,
  WISP_LINGER
} from "./fire";

export type Explosion = { x: number; y: number; radius: number; weapon: string; part?: number; at: number };

/** Which look an explosion is drawn in: the others (riot weapons, diggers, charges) keep the look they had. */
export type BlastKind = "plain" | "nuke" | "funky" | "other";

/** The weapons whose ball is drawn as a plain explosion: those of fire. */
const PLAIN_KINDS = new Set(["blast", "mirv", "roller", "leapfrog", "sandhog"]);

/** The kind of look of an explosion. The last ball of a Funky Bomb is a ball of plasma, as a nuke's. */
export function blastKind(
  explosion: Pick<Explosion, "weapon" | "radius" | "part">,
  scale: ExplosionScale = "normal"
): BlastKind {
  const { weapon } = explosion;
  if (weapon === "baby-nuke" || weapon === "nuke" || weapon === "plasma-blast") return "nuke";
  const kind = findWeapon(weapon)?.kind;
  if (kind === "funky") return isFunkyLast(explosion, scale) ? "nuke" : "funky";
  return kind && PLAIN_KINDS.has(kind) ? "plain" : "other";
}

/** How long a ball is seen, in milliseconds, as the game has it: the last ball of a Funky Bomb lingers as plasma. */
export function ballTime(explosion: Pick<Explosion, "weapon" | "radius" | "part">, scale: ExplosionScale) {
  return explosionTime(explosion.radius, explosion.weapon, isFunkyLast(explosion, scale));
}

/** How long the smoke of a nuke is still drawn after its ball is gone, in milliseconds. Our own value. */
export const SMOKE_LINGER = 2000;

/** How long after its ball is gone something of an explosion is still drawn, in milliseconds. */
export function lingerOf(
  explosion: Pick<Explosion, "weapon" | "radius" | "part">,
  scale: ExplosionScale,
  trial?: BlastLook
) {
  const kind = blastKind(explosion, scale);
  if (kind === "nuke") return SMOKE_LINGER;
  if (kind === "plain" && trial?.plain) return WISP_LINGER;
  if (kind === "funky" && trial?.funky) return FUNKY_WISP_LINGER;
  return 0;
}

/** The fire that an explosion is drawn as in the looks that are tried (issue 301), or null when it is drawn as now. */
function fireOf(kind: BlastKind, weapon: string, trial?: BlastLook): FireLook | null {
  if (kind === "plain" && trial?.plain) return PLAIN_FIRES[trial.plain];
  if (kind === "funky" && trial?.funky) return FUNKY_FIRES[trial.funky];
  // The Plasma Blast is no fire: it stays plasma
  if (kind === "nuke" && trial?.nuke && weapon !== "plasma-blast") return NUKE_FIRES[trial.nuke];
  return null;
}

/** A number from 0 up to 1 that looks like chance but is always the same for the same numbers. */
export function hash(...numbers: number[]) {
  let value = 0;
  for (const [index, number] of numbers.entries()) value += number * (12.9898 + index * 78.233);
  const sine = Math.sin(value) * 43758.5453;
  return sine - Math.floor(sine);
}

/** The seed of an explosion: the same on every screen. */
const seedOf = (explosion: Explosion) =>
  hash(Math.round(explosion.x), Math.round(explosion.y), explosion.radius, (explosion.part ?? -1) + 2);

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const smooth = (t: number) => t * t * (3 - 2 * t);
const easeOut = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);

export type Rgb = [number, number, number];

/** A colour of a ramp of colours at a place from 0 to 1, the stops evenly apart. */
function ramp(stops: Rgb[], at: number): Rgb {
  const place = clamp(at) * (stops.length - 1);
  const low = Math.min(stops.length - 2, Math.floor(place));
  const t = place - low;
  const [a, b] = [stops[low], stops[low + 1]];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

const css = ([red, green, blue]: Rgb, alpha = 1) =>
  `rgba(${Math.round(red)}, ${Math.round(green)}, ${Math.round(blue)}, ${alpha})`;

const hex = (color: string): Rgb => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16)) as Rgb;

/** 1 below `from`, 0 above `to`, and smooth between them. */
const fallOff = (value: number, from: number, to: number) => 1 - smooth(clamp((value - from) / (to - from)));

// Pictures drawn once and only placed in each frame

function canvasOf(size: number) {
  return Object.assign(document.createElement("canvas"), { width: size, height: size });
}

/** Smooth noise from 0 to 1: a value by chance at the corners of squares, changing smoothly between them. */
function noise(x: number, y: number, seed: number) {
  const [column, row] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [smooth(x - column), smooth(y - row)];
  const corner = (dx: number, dy: number) => hash(column + dx, row + dy, seed);
  const top = corner(0, 0) + (corner(1, 0) - corner(0, 0)) * u;
  const bottom = corner(0, 1) + (corner(1, 1) - corner(0, 1)) * u;
  return top + (bottom - top) * v;
}

/** Noise of several sizes on top of each other. */
function clouds(x: number, y: number, seed: number) {
  return (noise(x, y, seed) * 4 + noise(x * 2, y * 2, seed + 1) * 2 + noise(x * 4, y * 4, seed + 2)) / 7;
}

const glows = new Map<string, HTMLCanvasElement>();
/** A soft round light of a colour: the most in the middle, nothing at its edge. */
function glowPicture(exact: Rgb) {
  // In steps of 16, so that the light of a Funky Bomb, whose colour runs with its waves, is a few pictures
  const color = exact.map((part) => Math.min(255, Math.round(part / 16) * 16)) as Rgb;
  const key = color.join();
  let made = glows.get(key);
  if (made) return made;
  made = canvasOf(128);
  const context = made.getContext("2d");
  if (context) {
    const light = context.createRadialGradient(64, 64, 0, 64, 64, 64);
    light.addColorStop(0, css(color, 1));
    light.addColorStop(0.25, css(color, 0.55));
    light.addColorStop(0.6, css(color, 0.16));
    light.addColorStop(1, css(color, 0));
    context.fillStyle = light;
    context.fillRect(0, 0, 128, 128);
  }
  glows.set(key, made);
  return made;
}

/** The light of a blast around it, as large as the radius given. */
function drawGlow(context: CanvasRenderingContext2D, x: number, y: number, radius: number, color: Rgb, level: number) {
  if (level <= 0.01 || radius <= 0) return;
  // Laid over and not added: adding light costs a 4K screen its frame rate where the light is large
  context.globalAlpha = clamp(level) * 0.8;
  context.drawImage(glowPicture(color), x - radius, y - radius, 2 * radius, 2 * radius);
  context.globalAlpha = 1;
}

// Bands of colour that run outwards, as the balls of the original are drawn, but smooth

/** The twenty reds of the original, measured, from black to pure red: up and back down. */
const RED_SHADES = [
  0x00, 0x0c, 0x18, 0x24, 0x34, 0x41, 0x4d, 0x5d, 0x69, 0x75, 0x86, 0x92, 0x9e, 0xae, 0xba, 0xc7, 0xd7, 0xe3, 0xef, 0xff
];
export const REDS: Rgb[] = [...RED_SHADES, ...[...RED_SHADES].reverse()].map((red) => [red, 0, 0]);
/** The same waves, hotter: from black through red and orange to yellow and back. Of the nukes at Medium and Large. */
export const HOT: Rgb[] = (() => {
  const stops: Rgb[] = [
    [0, 0, 0],
    [120, 8, 0],
    [230, 40, 6],
    [255, 120, 20],
    [255, 210, 90]
  ];
  const up = Array.from({ length: 20 }, (_, i) => ramp(stops, i / 19));
  return [...up, ...[...up].reverse()];
})();
/** The waves of a Funky Bomb, as measured: each hue from black to full and back, in steps of a fifth. */
const FUNKY_HUES = ["#ff8228", "#ff00ff", "#ff3030", "#ff0079"].map(hex);
export const FUNKY_WAVES: Rgb[] = [...FUNKY_HUES]
  .reverse()
  .flatMap((hue) =>
    [0, 0.2, 0.4, 0.6, 0.8, 1, 1, 0.8, 0.6, 0.4, 0.2, 0].map(
      (light) => [hue[0] * light, hue[1] * light, hue[2] * light] as Rgb
    )
  );

/**
 * The colour of the waves at a distance from the middle, at a moment: as the bands of the original run outwards, a
 * band of a colour after a band of the next, but blended smoothly from one to the next.
 *
 * @param width How wide a band is, in pixels of the field.
 * @param pace How long a colour stays in one band, in milliseconds.
 * @param first At which colour of the waves the ball is: balls that go off together differ.
 */
export function waveColor(
  palette: Rgb[],
  distance: number,
  width: number,
  now: number,
  pace: number,
  first: number
): Rgb {
  const place = (((distance / width - now / pace + first) % palette.length) + palette.length) % palette.length;
  const low = Math.floor(place);
  const t = place - low;
  const [a, b] = [palette[low], palette[(low + 1) % palette.length]];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** How many units of the field past its radius a crater can reach: see `margin` in `drawBlast`. */
export const CRATER_EDGE = 2;

/**
 * A ball of smooth bands: the colours of the waves at each band, blended into each other. It is solid out to its radius
 * and the margin, and its soft edge lies outside that: an edge that faded inside the radius would let the sky of the
 * crater show through as a thin ring around the ball.
 */
function drawWaves(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  palette: Rgb[],
  width: number,
  now: number,
  pace: number,
  first: number,
  alpha: number,
  margin: number
) {
  if (radius <= 0.5 || alpha <= 0) return;
  const solid = radius + margin;
  const outer = solid + Math.max(1, radius * 0.05);
  const fill = context.createRadialGradient(x, y, 0, x, y, outer);
  // Two stops a band, so that the blend follows the waves; at most 64
  const steps = Math.min(64, Math.max(4, Math.ceil((2 * radius) / width)));
  for (let step = 0; step <= steps; step++) {
    const at = (step / steps) * solid;
    fill.addColorStop(at / outer, css(waveColor(palette, at, width, now, pace, first), alpha));
  }
  fill.addColorStop(1, css(waveColor(palette, solid, width, now, pace, first), 0));
  context.fillStyle = fill;
  context.beginPath();
  context.arc(x, y, outer, 0, 2 * Math.PI);
  context.fill();
}

// Plasma, smooth

const PLASMA_SIZE = 128;
let plasma: { clouds: Uint8Array; shreds: Uint8Array; distances: Float32Array } | null = null;

/** The clouds of the plasma, where it breaks up first at its end, and how far each pixel is from the middle. */
function plasmaClouds() {
  if (plasma) return plasma;
  const made = {
    clouds: new Uint8Array(PLASMA_SIZE ** 2),
    shreds: new Uint8Array(PLASMA_SIZE ** 2),
    distances: new Float32Array(PLASMA_SIZE ** 2)
  };
  const middle = PLASMA_SIZE / 2;
  for (let j = 0; j < PLASMA_SIZE; j++) {
    for (let i = 0; i < PLASMA_SIZE; i++) {
      const [u, v] = [i / 32, j / 32];
      const value =
        (noise(u, v, 1) * 4 + noise(u * 2, v * 2, 2) * 2 + noise(u * 4, v * 4, 3) + noise(u * 8, v * 8, 4) * 0.5) / 7.5;
      const index = j * PLASMA_SIZE + i;
      made.clouds[index] = Math.round(value * 255);
      made.shreds[index] = Math.round(clouds(u * 3.5, v * 3.5, 9) * 255);
      made.distances[index] = Math.hypot(i + 0.5 - middle, j + 0.5 - middle);
    }
  }
  plasma = made;
  return made;
}

/**
 * The colour of a value of the plasma's clouds at a moment, as the game's palette: black, dark red and a bright red,
 * three times over the values, turning as the time passes so that black veins and bright patches wander. Hotter
 * than the original's: the brightest run to orange, with no white.
 */
export function plasmaColor(value: number, now: number): Rgb {
  const place = (((value + now * 0.1) % 256) + 256) % 256;
  const heat = 0.5 - 0.5 * Math.cos((place / 256) * 3 * 2 * Math.PI);
  return [255 * Math.pow(heat, 0.5), 150 * heat ** 3.2, 40 * heat ** 6];
}

/**
 * The edge of a ball of plasma in its picture: solid out to its radius, the margin and half a pixel of the picture more
 * (which the smoothing blurs), and soft only outside that.
 *
 * @param radius The radius of the ball in pixels of the picture.
 * @param margin How far past the radius it is solid, in pixels of the picture.
 */
export function plasmaBall(radius: number, margin: number) {
  return { radius, solid: radius + margin + 0.5, soft: Math.max(1, radius * 0.03) };
}

/**
 * How solid the plasma is at a pixel of its picture.
 *
 * @param distance How far the pixel is from the centre, in pixels of the picture.
 * @param shreds The noise of the shreds at the pixel, from 0 to 255.
 * @param shred How far the ball has broken up, from 0 (whole: no pixel of it is missing) to 1 (gone).
 */
export function plasmaOpacity(ball: ReturnType<typeof plasmaBall>, distance: number, shreds: number, shred: number) {
  const { radius, solid, soft } = ball;
  if (distance >= solid + soft) return 0;
  const edge = clamp((solid + soft - distance) / soft);
  const left = clamp((shreds * 0.75 + (1 - Math.min(distance, radius) / radius) * 64 - (shred * 300 - 20)) / 20);
  return edge * left;
}

let plasmaCanvas: HTMLCanvasElement | null = null;
let plasmaImage: ImageData | null = null;

/**
 * A ball of plasma: the clouds whose colours run, drawn smoothly from a finer picture, with a soft edge, and at its
 * end torn into shreds that go out, the edge first, as the last ball of a Funky Bomb was seen to.
 *
 * @param full The radius of the ball when it is full: the picture does not stretch as the ball grows.
 * @param shred How far it has broken up, from 0 (whole) to 1 (gone).
 */
function drawPlasma(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  full: number,
  now: number,
  shred: number,
  margin: number
) {
  const { clouds: values, shreds, distances } = plasmaClouds();
  plasmaCanvas ??= canvasOf(PLASMA_SIZE);
  const picture = plasmaCanvas.getContext("2d");
  if (!picture || radius <= 0.5) return;
  plasmaImage ??= picture.createImageData(PLASMA_SIZE, PLASMA_SIZE);
  // Each pixel is written as one number, red in its lowest byte: an array for each pixel costs a phone its frame rate
  const pixels = new Uint32Array(plasmaImage.data.buffer);
  const palette = Array.from({ length: 256 }, (_, value) => {
    const [red, green, blue] = plasmaColor(value, now);
    return (Math.round(blue) << 16) | (Math.round(green) << 8) | Math.round(red);
  });
  // The picture is a little larger than the ball, so that its soft edge can lie outside the radius: an edge that
  // faded inside it would let the sky of the crater show through as a thin ring around the ball
  const side = Math.max(2 * (full * 1.04 + 4 * margin), 160);
  const inPicture = (radius / side) * PLASMA_SIZE;
  const ball = plasmaBall(inPicture, (margin / side) * PLASMA_SIZE);
  const outside = ball.solid + ball.soft;
  for (let index = 0; index < pixels.length; index++) {
    const distance = distances[index];
    // Most of the picture is either outside the ball or solid inside it, and needs nothing worked out
    if (distance >= outside) pixels[index] = 0;
    else if (shred === 0 && distance <= ball.solid) pixels[index] = (0xff000000 | palette[values[index]]) >>> 0;
    else {
      const opacity = plasmaOpacity(ball, distance, shreds[index], shred);
      pixels[index] = ((Math.round(255 * opacity) << 24) | palette[values[index]]) >>> 0;
    }
  }
  picture.putImageData(plasmaImage, 0, 0);
  context.imageSmoothingEnabled = true;
  context.drawImage(plasmaCanvas, x - side / 2, y - side / 2, side, side);
}

// What a nuke leaves

const SMOKE: Rgb = [52, 40, 38];
const SMOKE_PUFFS = 4;
const PUFF_SIZE = 96;
let puff: HTMLCanvasElement | null = null;

/** A soft, uneven puff of dark smoke. */
function puffPicture() {
  if (puff) return puff;
  puff = canvasOf(PUFF_SIZE);
  const context = puff.getContext("2d");
  if (context) {
    const image = context.createImageData(PUFF_SIZE, PUFF_SIZE);
    for (let j = 0; j < PUFF_SIZE; j++) {
      for (let i = 0; i < PUFF_SIZE; i++) {
        const u = ((i + 0.5) / PUFF_SIZE) * 2 - 1;
        const v = ((j + 0.5) / PUFF_SIZE) * 2 - 1;
        const lumps = clouds(u * 2.5 + 3, v * 2.5 + 3, 31);
        const edge = Math.hypot(u, v) * (1 + (lumps - 0.5) * 0.6);
        const shade = 0.85 + 0.3 * (lumps - 0.5) - v * 0.12;
        const at = (j * PUFF_SIZE + i) * 4;
        image.data[at] = SMOKE[0] * shade;
        image.data[at + 1] = SMOKE[1] * shade;
        image.data[at + 2] = SMOKE[2] * shade;
        image.data[at + 3] = Math.round(255 * fallOff(edge, 0.3, 1) * (0.6 + 0.4 * lumps));
      }
    }
    context.putImageData(image, 0, 0);
  }
  return puff;
}

/**
 * How much of the smoke of a nuke is seen, from 0 to 1, by how far it is in its time (from 0 to 1): it rises soon
 * and thins slowly to nothing.
 */
export const smokeLevel = (t: number) => (t <= 0 || t >= 1 ? 0 : 0.75 * Math.min(1, t * 6) * (1 - t) ** 1.5);

/** Smoke that rises from where a ball was, grows and thins. Calm, it only thins where it is. */
function drawSmoke(
  context: CanvasRenderingContext2D,
  explosion: Explosion,
  from: number,
  time: number,
  end: number,
  soft: boolean
) {
  if (time < from || time >= end) return;
  const t = (time - from) / (end - from);
  const seed = seedOf(explosion);
  const picture = puffPicture();
  context.globalAlpha = smokeLevel(t);
  for (let i = 0; i < SMOKE_PUFFS; i++) {
    const dx = (hash(seed, i, 8) - 0.5) * explosion.radius * 0.9;
    const dy = (hash(seed, i, 9) - 0.5) * explosion.radius * 0.5;
    const up = soft ? 0 : explosion.radius * 1.2 * (0.6 + 0.6 * hash(seed, i, 10)) * easeOut(t);
    const size = explosion.radius * (0.4 + 0.25 * hash(seed, i, 11)) * (1 + (soft ? 0.2 : 0.45) * t);
    context.drawImage(picture, explosion.x + dx - size, explosion.y + dy - up - size, 2 * size, 2 * size);
  }
  context.globalAlpha = 1;
}

/** How long the ring of the shock of a nuke runs out, in milliseconds. Our own value. */
export const SHOCK_TIME = 420;

/** The thin ring of the shock that runs out from a blast in its first moment. */
function drawShock(context: CanvasRenderingContext2D, explosion: Explosion, time: number, pixel: number) {
  if (time >= SHOCK_TIME) return;
  const t = time / SHOCK_TIME;
  const radius = explosion.radius * (0.35 + 0.8 * easeOut(t));
  context.strokeStyle = `rgba(255, 244, 220, ${0.5 * (1 - t) ** 1.5})`;
  context.lineWidth = Math.max(pixel * 1.5, explosion.radius * 0.035);
  context.beginPath();
  context.arc(explosion.x, explosion.y, radius, 0, 2 * Math.PI);
  context.stroke();
  context.strokeStyle = `rgba(255, 210, 160, ${0.25 * (1 - t)})`;
  context.lineWidth = explosion.radius * 0.12;
  context.stroke();
}

const RED_LIGHT: Rgb = [255, 40, 10];
const NUKE_LIGHT: Rgb = [255, 70, 20];

/** How long a colour stays in one band, in milliseconds: the measured pace of the reds, and our own of the Funky Bomb. */
export const RED_PACE = 15;
export const FUNKY_PACE_MS = 60;
/** How much slower the colours run when less motion is asked for (prefers-reduced-motion). */
export const CALM = 6;
/** How wide a band of a ball of a Funky Bomb is, in pixels of the field: 4 on the 640 of the original. */
const FUNKY_BAND = 8;
/** How long a nuke takes to break into shreds at its end, in milliseconds: about 0.3 s was measured. */
export const SHRED_TIME = 350;

/**
 * Draws an explosion in its look, if it has one of these: returns whether it did. Those it does not draw (riot
 * weapons, diggers, charges) the field draws as before.
 *
 * @param pixel A pixel of the screen, in pixels of the field.
 * @param soft Calmer, as with prefers-reduced-motion: no shock ring, slower colours, and smoke that does not climb.
 * @param smoke Whether a nuke leaves its own smoke: not on the skies where every explosion leaves smoke that the wind blows (smoke.ts).
 * @param trial The looks that are tried on the page #/blasts (issue 301): the game gives none.
 */
export function drawBlast(
  context: CanvasRenderingContext2D,
  explosion: Explosion,
  now: number,
  scale: ExplosionScale,
  pixel: number,
  soft: boolean,
  smoke = true,
  trial?: BlastLook
) {
  const kind = blastKind(explosion, scale);
  if (kind === "other") return false;
  const time = now - explosion.at;
  const lasts = ballTime(explosion, scale);
  const end = lasts + lingerOf(explosion, scale, trial);
  if (time < 0 || time >= end) return true;
  const age = time / lasts;
  const shown = age < 1;
  // The ball grows to its full size as the game's does, and is at its largest when its crater opens
  const radius = Math.max(1, explosion.radius * Math.min(1, age / EXPLOSION_GROWTH));
  const { x, y } = explosion;
  const calm = soft ? CALM : 1;
  // How far past its radius the ball is solid: the crater is cut in columns a unit wide that reach a unit past the
  // radius, and its edge is smoothed by another, and a pixel of the screen more. Without it, a thin ring of the sky
  // of the crater showed around the ball.
  const margin = CRATER_EDGE * (radius / explosion.radius) + pixel;
  context.save();

  const fire = fireOf(kind, explosion.weapon, trial);
  if (fire) {
    const seed = seedOf(explosion);
    const part = explosion.part ?? 0;
    if (kind === "nuke") {
      if (!soft) drawShock(context, explosion, time, pixel);
      if (smoke) drawSmoke(context, explosion, lasts * 0.7, time, end, soft);
    }
    // Its light dies down as the fire does, before the ball is gone
    const light = fire.light * smooth(clamp((0.8 - age) / 0.7));
    drawGlow(context, x, y, radius * (kind === "nuke" ? 1.6 : 2), fire.glow(part), light);
    // What it throws comes out from behind it
    if (kind !== "nuke" && !soft && trial?.bits)
      drawBits(context, { x, y, full: explosion.radius, seed }, time, lasts + BITS_LINGER, trial.bits, [74, 56, 42]);
    // After the ball its last smoke hangs and thins, until the smoke that the wind takes is seen
    const wisp = clamp((time - lasts) / (kind === "funky" ? FUNKY_WISP_LINGER : WISP_LINGER));
    const ball = { x, y, radius, full: explosion.radius, margin, age, seed, part };
    if (wisp < 1) drawFire(context, fire, ball, pixel, soft, trial?.smoke, wisp);
    context.restore();
    return true;
  }

  if (kind === "plain" && shown) {
    // The original's ball: rings of reds that run outwards, solid nearly until it is gone
    const fade = clamp((1 - age) / 0.12);
    drawGlow(context, x, y, radius * 1.9, RED_LIGHT, 0.35 * fade);
    drawWaves(context, x, y, radius, REDS, Math.max(1.5, explosion.radius / 20), now, RED_PACE * calm, 0, fade, margin);
  }

  if (kind === "nuke") {
    const shred = clamp((time - (lasts - SHRED_TIME)) / SHRED_TIME);
    if (!soft) drawShock(context, explosion, time, pixel);
    if (smoke) drawSmoke(context, explosion, lasts * 0.7, time, end, soft);
    if (shown) {
      drawGlow(context, x, y, radius * 1.6, NUKE_LIGHT, 0.7 * (1 - shred));
      // At Medium and Large the original's nukes are rings and not plasma; the Plasma Blast stays plasma
      if (scale === "normal" || explosion.weapon === "plasma-blast")
        drawPlasma(context, x, y, radius, explosion.radius, now / calm, shred, margin);
      else drawWaves(context, x, y, radius, HOT, explosion.radius / 20, now, RED_PACE * calm, 0, 1 - shred, margin);
    }
  }

  if (kind === "funky" && shown) {
    // Each ball is at a place of its own in the waves; the first is at the start of them
    const first = explosion.part === undefined ? 0 : (explosion.part + 1) * 7;
    const pace = FUNKY_PACE_MS * calm;
    const fade = clamp((1 - age) / 0.1);
    const light = waveColor(FUNKY_WAVES, radius * 0.7, FUNKY_BAND, now, pace, first);
    drawGlow(context, x, y, radius * 2, light, 0.35 * fade);
    drawWaves(context, x, y, radius, FUNKY_WAVES, FUNKY_BAND, now, pace, first, fade, margin);
  }

  context.restore();
  return true;
}
