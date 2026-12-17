/**
 * How the explosions are drawn. Those of fire look photographed, chosen among looks tried on a page of their own in
 * PR 310 (issue 301), in place of the original's rings of colours, smooth and lit, of issue 257.
 *
 * - A plain explosion (a Missile, the warheads of a MIRV and of a Death's Head, a roller, a tank that blows up as a
 *   Missile) is black smoke with fire between its billows, with a faint light around it and a few embers.
 * - The balls of a Funky Bomb burn so too, and the smoke of each bomb has one of its four measured hues.
 * - A Baby Nuke, a Nuke and the last ball of a Funky Bomb are a larger and slower ball of fire, with a shock ring when
 *   it goes off and a red light on the field.
 * - The Plasma Blast is the original's plasma, drawn finer and smooth and hotter, with the shock ring and the light,
 *   and shreds at its end.
 *
 * Only the look: the radius of each ball, how long it is seen (explosionTime) and when it is at its largest
 * (EXPLOSION_GROWTH) are those of the game, so the crater, the damage and the turns do not change. What is left of a
 * ball after it is drawn from what the field already knows and keeps no turn waiting. Everything comes from the
 * explosion as the server tells it and the time since the screen learned of it, so every screen draws the same.
 */
import type { ExplosionScale } from "../../shared/protocol";
import {
  blastRadius,
  EXPLOSION_GROWTH,
  explosionTime,
  FUNKY_LAST,
  isFunkyLast,
  SCALE_FACTORS
} from "../../shared/sim/shots";
import { findWeapon, WEAPONS } from "../../shared/weapons";
import { EMBERS_LINGER, drawEmbers, drawFire, FUNKY_WISP_LINGER, filmOf, prepareFilms, WISP_LINGER } from "./fire";
import { DyeId, DYES, FireKind, Rgb } from "./fireFilm";

export type Explosion = { x: number; y: number; radius: number; weapon: string; part?: number; at: number };

/** Which look an explosion is drawn in: the others (riot weapons, diggers, charges) keep the look they had. */
export type BlastKind = "plain" | "nuke" | "funky" | "other";

/** The weapons whose ball is drawn as a plain explosion: those of fire. */
const PLAIN_KINDS = new Set(["blast", "mirv", "roller", "leapfrog", "sandhog"]);

/** The kind of look of an explosion. The last ball of a Funky Bomb is as a nuke's. */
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

/** How long a ball is seen, in milliseconds, as the game has it: the last ball of a Funky Bomb lingers. */
export function ballTime(explosion: Pick<Explosion, "weapon" | "radius" | "part">, scale: ExplosionScale) {
  return explosionTime(explosion.radius, explosion.weapon, isFunkyLast(explosion, scale));
}

/** How long the smoke of a nuke is still drawn after its ball is gone, in milliseconds. Our own value. */
export const SMOKE_LINGER = 2000;

/** How long after its ball is gone something of an explosion is still drawn, in milliseconds. */
export function lingerOf(explosion: Pick<Explosion, "weapon" | "radius" | "part">, scale: ExplosionScale) {
  return { nuke: SMOKE_LINGER, plain: WISP_LINGER, funky: FUNKY_WISP_LINGER, other: 0 }[blastKind(explosion, scale)];
}

/** The fire that an explosion is drawn as, or null when it is none: the Plasma Blast stays plasma. */
const fireOf = (kind: BlastKind, weapon: string): FireKind | null =>
  kind === "other" || weapon === "plasma-blast" ? null : kind;

/** How large the balls of a Funky Bomb are, of its radius: the first, and the smallest and the largest of its bombs. */
const FUNKY_SIZES = [1, 0.6, 1.2];

/** The balls of fire that can come at a Scale: which fire, and how large. */
export function ballsOfFire(scale: ExplosionScale): { kind: FireKind; radius: number }[] {
  return WEAPONS.flatMap((weapon): { kind: FireKind; radius: number }[] => {
    const radius = blastRadius(weapon) * SCALE_FACTORS[scale];
    const fire = fireOf(blastKind({ weapon: weapon.id, radius }, scale), weapon.id);
    if (!fire) return [];
    if (fire !== "funky") return [{ kind: fire, radius }];
    const bombs = FUNKY_SIZES.map((size) => ({ kind: fire, radius: radius * size }));
    return [...bombs, { kind: "nuke", radius: radius * FUNKY_LAST }];
  });
}

/**
 * Makes the pictures of the explosions before they are needed (fire.ts). Returns what stops it.
 *
 * @param smoke The colour of the smoke that explosions leave under this sky.
 * @param pixels Pixels of the screen for a pixel of the field.
 */
export const prepareBlasts = (scale: ExplosionScale, smoke: Rgb, pixels: number) =>
  prepareFilms(ballsOfFire(scale), smoke, pixels);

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

const css = ([red, green, blue]: Rgb, alpha = 1) =>
  `rgba(${Math.round(red)}, ${Math.round(green)}, ${Math.round(blue)}, ${alpha})`;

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
function glowPicture(color: Rgb) {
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
export function drawGlow(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: Rgb,
  level: number
) {
  if (level <= 0.01 || radius <= 0) return;
  // Laid over and not added: adding light costs a 4K screen its frame rate where the light is large
  context.globalAlpha = clamp(level) * 0.8;
  context.drawImage(glowPicture(color), x - radius, y - radius, 2 * radius, 2 * radius);
  context.globalAlpha = 1;
}

/** How many units of the field past its radius a crater can reach: see `margin` in `drawBlast`. */
export const CRATER_EDGE = 2;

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

/** The colour of the light of each fire on what is around it, and how strong it is at most. */
const LIGHTS: Record<FireKind, { color: Rgb; level: number }> = {
  plain: { color: [255, 130, 40], level: 0.32 },
  funky: { color: [255, 130, 40], level: 0.38 },
  nuke: { color: [255, 96, 26], level: 0.6 }
};
const PLASMA_LIGHT: Rgb = [255, 70, 20];

/** The light of a bomb of a Funky Bomb in one of the looks of the trial: as strong as that of its fire, in its hue. */
export function dyedLight(dye: DyeId, part: number): Rgb {
  const { hues, light } = DYES[dye];
  return LIGHTS.funky.color.map((each, i) =>
    Math.round(each + (hues[filmOf("funky", 0, part).hue][i] - each) * light)
  ) as Rgb;
}

/** How much slower the colours of the plasma run when less motion is asked for (prefers-reduced-motion). */
export const CALM = 6;
/** How long the plasma takes to break into shreds at its end, in milliseconds: about 0.3 s was measured. */
export const SHRED_TIME = 350;

/**
 * Draws an explosion in its look, if it has one of these: returns whether it did. Those it does not draw (riot
 * weapons, diggers, charges) the field draws as before.
 *
 * @param pixel A pixel of the screen, in pixels of the field.
 * @param soft Calmer, as with prefers-reduced-motion: no shock ring, slower colours, and smoke that does not climb.
 * @param smoke Whether a nuke leaves its own smoke: not on the skies where every explosion leaves smoke that the wind blows (smoke.ts).
 * @param tint The colour of the smoke that explosions leave under this sky, which a fire ends in.
 * @param dye How the hues of a Funky Bomb are brought out, on the trial page (issue 383).
 */
export function drawBlast(
  context: CanvasRenderingContext2D,
  explosion: Explosion,
  now: number,
  scale: ExplosionScale,
  pixel: number,
  soft: boolean,
  smoke = true,
  tint: Rgb = SMOKE,
  dye?: DyeId
) {
  const kind = blastKind(explosion, scale);
  if (kind === "other") return false;
  const time = now - explosion.at;
  const lasts = ballTime(explosion, scale);
  const end = lasts + lingerOf(explosion, scale);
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

  if (kind === "nuke") {
    if (!soft) drawShock(context, explosion, time, pixel);
    if (smoke) drawSmoke(context, explosion, lasts * 0.7, time, end, soft);
  }

  const fire = fireOf(kind, explosion.weapon);
  if (fire) {
    const seed = seedOf(explosion);
    // Its light dies down as the fire does, before the ball is gone
    const { color, level } = LIGHTS[fire];
    const own = dye && fire === "funky" ? dyedLight(dye, explosion.part ?? 0) : color;
    drawGlow(context, x, y, radius * (fire === "nuke" ? 1.6 : 2), own, level * smooth(clamp((0.8 - age) / 0.7)));
    // What it throws comes out from behind it
    if (fire !== "nuke" && !soft)
      drawEmbers(context, { x, y, full: explosion.radius, seed }, time, lasts + EMBERS_LINGER);
    // After the ball its last smoke hangs and thins, until the smoke that the wind takes is seen
    const wisp = clamp((time - lasts) / (fire === "funky" ? FUNKY_WISP_LINGER : WISP_LINGER));
    const ball = { x, y, radius, full: explosion.radius, margin, age, seed, part: explosion.part ?? 0 };
    if (wisp < 1) drawFire(context, fire, ball, pixel, soft, tint, wisp, dye);
  } else if (shown) {
    const shred = clamp((time - (lasts - SHRED_TIME)) / SHRED_TIME);
    drawGlow(context, x, y, radius * 1.6, PLASMA_LIGHT, 0.7 * (1 - shred));
    drawPlasma(context, x, y, radius, explosion.radius, now / calm, shred, margin);
  }

  context.restore();
  return true;
}
