/**
 * How the explosions are drawn. Those of fire look photographed, chosen among looks tried on a page of their own in
 * PR 310 (issue 301), in place of the original's rings of colours, smooth and lit, of issue 257.
 *
 * - A plain explosion (a Missile, the warheads of a MIRV and of a Death's Head, a roller, a tank that blows up as a
 *   Missile) is black smoke with fire between its billows, with a faint light around it and a few embers.
 * - The balls of a Funky Bomb burn so too, and the smoke of each bomb has one of its four measured hues.
 * - A Baby Nuke, a Nuke and the last ball of a Funky Bomb are a larger and slower ball of fire, with a shock ring when
 *   it goes off and a red light on the field.
 * - The Plasma Blast is no fire: a cloud of violet and pink plasma that wells out of the tank (plasmaCloud.ts).
 *
 * Only the look: the radius of each ball, how long it is seen (explosionTime) and when it is at its largest
 * (EXPLOSION_GROWTH) are those of the game, so the crater, the damage and the turns do not change. What is left of a
 * ball after it is drawn from what the field already knows and keeps no turn waiting. Everything comes from the
 * explosion as the server tells it and the time since the screen learned of it, so every screen draws the same.
 */
import { onPicturesLost } from "../lostPictures";
import type { ExplosionScale, TankState } from "../../shared/protocol";
import {
  blastRadius,
  EXPLOSION_GROWTH,
  explosionTime,
  FUNKY_LAST,
  isFunkyLast,
  SCALE_FACTORS
} from "../../shared/sim/shots";
import { findWeapon, WEAPONS } from "../../shared/weapons";
import { EMBERS_LINGER, drawEmbers, drawFire, FUNKY_WISP_LINGER, prepareFilms, WISP_LINGER } from "./fire";
import { FireKind, FUNKY_HUES, funkyIndex, Rgb } from "./fireFilm";
import { cloudLevel, drawPlasmaCloud } from "./plasmaCloud";

export type Explosion = { x: number; y: number; radius: number; weapon: string; part?: number; at: number };

/** Which look an explosion is drawn in: the others (riot weapons, diggers, charges) keep the look they had. */
export type BlastKind = "plain" | "nuke" | "funky" | "plasma" | "other";

/** The weapons whose ball is drawn as a plain explosion: those of fire. */
const PLAIN_KINDS = new Set(["blast", "mirv", "roller", "leapfrog", "sandhog"]);

/** The kind of look of an explosion. The last ball of a Funky Bomb is as a nuke's, and the Plasma Blast is its own. */
export function blastKind(
  explosion: Pick<Explosion, "weapon" | "radius" | "part">,
  scale: ExplosionScale = "normal"
): BlastKind {
  const { weapon } = explosion;
  if (weapon === "plasma-blast") return "plasma";
  if (weapon === "baby-nuke" || weapon === "nuke") return "nuke";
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
  return { nuke: SMOKE_LINGER, plain: WISP_LINGER, funky: FUNKY_WISP_LINGER, plasma: 0, other: 0 }[
    blastKind(explosion, scale)
  ];
}

/** The fire that an explosion is drawn as, or null when it is none, as the Plasma Blast. */
const fireOf = (kind: BlastKind): FireKind | null => (kind === "other" || kind === "plasma" ? null : kind);

/** How large the balls of a Funky Bomb are, of its radius: the first, and the smallest and the largest of its bombs. */
const FUNKY_SIZES = [1, 0.6, 1.2];

/** How large the fire of a tank that blows up is: about the tank itself, so that it is not taken for a weapon. */
export const WRECK_BALL = 17;

/**
 * The balls of fire that can come at a Scale: which fire, and how large. That of a tank that blows up is among them:
 * it is smaller than that of any weapon, so on a large screen its pictures are of a size that no weapon has, and they
 * were made on the page while the tanks blew up (issue 508).
 */
export function ballsOfFire(scale: ExplosionScale): { kind: FireKind; radius: number }[] {
  const wreck: { kind: FireKind; radius: number } = { kind: "plain", radius: WRECK_BALL };
  const weapons = WEAPONS.flatMap((weapon): { kind: FireKind; radius: number }[] => {
    const radius = blastRadius(weapon) * SCALE_FACTORS[scale];
    const fire = fireOf(blastKind({ weapon: weapon.id, radius }, scale));
    if (!fire) return [];
    if (fire !== "funky") return [{ kind: fire, radius }];
    const bombs = FUNKY_SIZES.map((size) => ({ kind: fire, radius: radius * size }));
    return [...bombs, { kind: "nuke", radius: radius * FUNKY_LAST }];
  });
  return [...weapons, wreck];
}

/**
 * Makes the pictures of the explosions before they are needed (fire.ts). Returns what stops it.
 *
 * @param smoke The colour of the smoke that explosions leave under this sky.
 * @param pixels Pixels of the screen for a pixel of the field.
 * @param view Which view of the field they are for: each keeps its own (fire.ts).
 */
export const prepareBlasts = (scale: ExplosionScale, smoke: Rgb, pixels: number, view?: string) =>
  prepareFilms(ballsOfFire(scale), smoke, pixels, view);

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
onPicturesLost(() => glows.clear());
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

// What a nuke leaves

const SMOKE: Rgb = [52, 40, 38];
const SMOKE_PUFFS = 4;
const PUFF_SIZE = 96;
let puff: HTMLCanvasElement | null = null;
onPicturesLost(() => (puff = null));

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

/**
 * The colour of the light of each fire on what is around it, and how strong it is at most. Without a colour it is
 * that of the hue of the bomb, of a Funky Bomb.
 */
const LIGHTS: Record<FireKind, { color: Rgb | null; level: number }> = {
  plain: { color: [255, 130, 40], level: 0.32 },
  funky: { color: null, level: 0.38 },
  nuke: { color: [255, 96, 26], level: 0.6 }
};
/** The light of a Plasma Blast on what is around it: violet. */
const PLASMA_LIGHT: Rgb = [190, 90, 255];

/**
 * Draws an explosion in its look, if it has one of these: returns whether it did. Those it does not draw (riot
 * weapons, diggers, charges) the field draws as before.
 *
 * @param pixel A pixel of the screen, in pixels of the field.
 * @param soft Calmer, as with prefers-reduced-motion: no shock ring, slower plasma, and smoke that does not climb.
 * @param smoke Whether a nuke leaves its own smoke: not on the skies where every explosion leaves smoke that the wind blows (smoke.ts).
 * @param tint The colour of the smoke that explosions leave under this sky, which a fire ends in.
 * @param tanks The tanks on the field, which the threads of a Plasma Blast reach for.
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
  tanks: readonly TankState[] = []
) {
  const kind = blastKind(explosion, scale);
  if (kind === "other") return false;
  const time = now - explosion.at;
  const lasts = ballTime(explosion, scale);
  const end = lasts + lingerOf(explosion, scale);
  if (time < 0 || time >= end) return true;
  const age = time / lasts;
  // The ball grows to its full size as the game's does, and is at its largest when its crater opens
  const radius = Math.max(1, explosion.radius * Math.min(1, age / EXPLOSION_GROWTH));
  const { x, y } = explosion;
  // How far past its radius the ball is solid: the crater is cut in columns a unit wide that reach a unit past the
  // radius, and its edge is smoothed by another, and a pixel of the screen more. Without it, a thin ring of the sky
  // of the crater showed around the ball.
  const margin = CRATER_EDGE * (radius / explosion.radius) + pixel;
  context.save();

  if (kind === "nuke") {
    if (!soft) drawShock(context, explosion, time, pixel);
    if (smoke) drawSmoke(context, explosion, lasts * 0.7, time, end, soft);
  }

  const fire = fireOf(kind);
  if (fire) {
    const seed = seedOf(explosion);
    // Its light dies down as the fire does, before the ball is gone
    const { color, level } = LIGHTS[fire];
    const light = color ?? FUNKY_HUES[funkyIndex(explosion.part ?? 0)];
    drawGlow(context, x, y, radius * (fire === "nuke" ? 1.6 : 2), light, level * smooth(clamp((0.8 - age) / 0.7)));
    // What it throws comes out from behind it
    if (fire !== "nuke" && !soft)
      drawEmbers(context, { x, y, full: explosion.radius, seed }, time, lasts + EMBERS_LINGER);
    // After the ball its last smoke hangs and thins, until the smoke that the wind takes is seen
    const wisp = clamp((time - lasts) / (fire === "funky" ? FUNKY_WISP_LINGER : WISP_LINGER));
    const ball = { x, y, radius, full: explosion.radius, margin, age, seed, part: explosion.part ?? 0 };
    if (wisp < 1) drawFire(context, fire, ball, pixel, soft, tint, wisp);
  } else if (kind === "plasma" && age < 1) {
    drawGlow(context, x, y, radius * 1.5, PLASMA_LIGHT, 0.4 * cloudLevel(age));
    drawPlasmaCloud(context, explosion, radius, time, lasts, pixel, soft, tanks);
  }

  context.restore();
  return true;
}
