/**
 * Looks of the explosions to choose from (issue 257), tried on the page #/blasts: the plain explosions (a Missile,
 * the warheads of a MIRV and of a Death's Head, a tank that blows up as a Missile), the Baby Nuke and the Nuke, and
 * the Funky Bomb, with the look of the game now ("now") beside them. Only the look: the radius of each ball, how
 * long it is seen and when it is at its largest are those of the game (explosionTime, EXPLOSION_GROWTH), so the
 * crater, the damage and the turns do not change. What is drawn after a ball is gone (smoke, dust, sparks) is drawn
 * from what the field already knows and keeps no turn waiting.
 *
 * Everything comes from the explosion as the server tells it (where, how large, which weapon and which bomb) and the
 * time since the screen learned of it, so every screen draws the same.
 */
import type { ExplosionScale } from "../../shared/protocol";
import { EXPLOSION_GROWTH, explosionTime, isFunkyLast } from "../../shared/sim/shots";
import { groundAt, Terrain } from "../../shared/sim/terrain";
import { findWeapon } from "../../shared/weapons";

/** The looks of a plain explosion. */
export type PlainLook = "now" | "bands" | "hot" | "fireball" | "debris";
/** The looks of a Baby Nuke and a Nuke, and of the Plasma Blast and the last ball of a Funky Bomb. */
export type NukeLook = "now" | "plasma" | "glow" | "fireball";
/** The looks of the balls of a Funky Bomb. */
export type FunkyLook = "now" | "waves" | "neon" | "fireworks";

export interface BlastLook {
  plain: PlainLook;
  nuke: NukeLook;
  funky: FunkyLook;
  /** Calmer, as with prefers-reduced-motion. */
  soft?: boolean;
}

export const BLAST_NOW: BlastLook = { plain: "now", nuke: "now", funky: "now" };

export type Explosion = { x: number; y: number; radius: number; weapon: string; part?: number; at: number };

/** Which of the three kinds of look an explosion is drawn in. */
export type BlastKind = "plain" | "nuke" | "funky" | "other";

/** The weapons whose ball is drawn as a plain explosion: those of fire. The others keep the look they have. */
const PLAIN_KINDS = new Set(["blast", "mirv", "roller", "leapfrog", "sandhog"]);

export function blastKind(explosion: Pick<Explosion, "weapon">): BlastKind {
  const { weapon } = explosion;
  if (weapon === "baby-nuke" || weapon === "nuke" || weapon === "plasma-blast") return "nuke";
  const kind = findWeapon(weapon)?.kind;
  if (kind === "funky") return "funky";
  return kind && PLAIN_KINDS.has(kind) ? "plain" : "other";
}

/** The look an explosion is drawn in: the last ball of a Funky Bomb is a ball of plasma, as a nuke's. */
export function blastLookOf(
  explosion: Explosion,
  look: BlastLook,
  scale: ExplosionScale
): { kind: "plain"; look: PlainLook } | { kind: "nuke"; look: NukeLook } | { kind: "funky"; look: FunkyLook } | null {
  const kind = blastKind(explosion);
  if (kind === "plain") return { kind, look: look.plain };
  if (kind === "nuke") return { kind, look: look.nuke };
  if (kind === "funky") {
    if (!isFunkyLast(explosion, scale)) return { kind, look: look.funky };
    const last: Record<FunkyLook, NukeLook> = { now: "now", waves: "plasma", neon: "glow", fireworks: "plasma" };
    return { kind: "nuke", look: last[look.funky] };
  }
  return null;
}

/** How long a ball is seen, in milliseconds, as the game has it: the last ball of a Funky Bomb lingers as plasma. */
export function ballTime(explosion: Explosion, scale: ExplosionScale) {
  return explosionTime(explosion.radius, explosion.weapon, isFunkyLast(explosion, scale));
}

/** How long, after its ball is gone, what an explosion leaves (smoke, dust, sparks) is still drawn, in milliseconds. */
const LINGERS = {
  plain: { now: 0, bands: 0, hot: 350, fireball: 1100, debris: 1600 },
  nuke: { now: 0, plasma: 0, glow: 2000, fireball: 2800 },
  funky: { now: 0, waves: 0, neon: 300, fireworks: 800 }
} as const;

export function lingerOf(explosion: Explosion, look: BlastLook, scale: ExplosionScale) {
  const chosen = blastLookOf(explosion, look, scale);
  if (!chosen) return 0;
  return (LINGERS[chosen.kind] as Record<string, number>)[chosen.look] ?? 0;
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

type Rgb = [number, number, number];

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

const hex = (color: string): Rgb => {
  const value = color.replace("#", "");
  const full = value.length === 3 ? [...value].map((c) => c + c).join("") : value;
  return [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16)) as Rgb;
};

// ---------------------------------------------------------------------------------------------------------------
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
/** A soft round light of a colour, to be added to what is under it: the most in the middle, nothing at its edge. */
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

/** Adds the light of a glow around a place, as large as the radius given. */
function drawGlow(context: CanvasRenderingContext2D, x: number, y: number, radius: number, color: Rgb, level: number) {
  if (level <= 0.01 || radius <= 0) return;
  // Laid over and not added: adding light costs a 4K screen its frame rate where the light is large
  context.globalAlpha = clamp(level) * 0.8;
  context.drawImage(glowPicture(color), x - radius, y - radius, 2 * radius, 2 * radius);
  context.globalAlpha = 1;
}

/** The stages of a ball of fire, from the hottest to smoke: each is a picture of the whole ball. */
const FIRE_STAGES: Rgb[][] = [
  [
    [150, 24, 8],
    [236, 82, 26],
    [255, 160, 48],
    [255, 226, 120],
    [255, 251, 232]
  ],
  [
    [96, 18, 8],
    [210, 60, 22],
    [255, 130, 34],
    [255, 205, 90]
  ],
  [
    [52, 18, 14],
    [150, 40, 22],
    [232, 92, 32],
    [255, 150, 60]
  ],
  [
    [38, 33, 31],
    [62, 55, 50],
    [92, 82, 74]
  ]
];
const FIRE_SIZE = 192;
let firePictures: HTMLCanvasElement[] | null = null;

/** The pictures of the stages of a ball of fire: a round, billowing ball whose edge is torn by the noise. */
function fireBalls() {
  if (firePictures) return firePictures;
  firePictures = FIRE_STAGES.map((stops, stage) => {
    const picture = canvasOf(FIRE_SIZE);
    const context = picture.getContext("2d");
    if (!context) return picture;
    const image = context.createImageData(FIRE_SIZE, FIRE_SIZE);
    const smoke = stage === FIRE_STAGES.length - 1;
    for (let j = 0; j < FIRE_SIZE; j++) {
      for (let i = 0; i < FIRE_SIZE; i++) {
        const u = ((i + 0.5) / FIRE_SIZE) * 2 - 1;
        const v = ((j + 0.5) / FIRE_SIZE) * 2 - 1;
        const distance = Math.hypot(u, v);
        const billows = clouds(u * 3 + 7, v * 3 + 7, 11 + stage);
        // Billows push the edge in and out, and make the hot middle uneven
        const edge = distance * (1 + (billows - 0.5) * 0.42);
        const alpha = smoothstepDown(edge, 0.8, 1) * (smoke ? 0.55 + 0.45 * billows : 1);
        const heat = clamp(1 - edge * 0.95 + (billows - 0.5) * 0.55);
        const [red, green, blue] = ramp(stops, heat);
        image.data.set([red, green, blue, Math.round(255 * alpha)], (j * FIRE_SIZE + i) * 4);
      }
    }
    context.putImageData(image, 0, 0);
    return picture;
  });
  return firePictures;
}

/** 1 below `from`, 0 above `to`, and smooth between them. */
function smoothstepDown(value: number, from: number, to: number) {
  return 1 - smooth(clamp((value - from) / (to - from)));
}

const SMOKE_SIZE = 96;
const smokes = new Map<string, HTMLCanvasElement>();
/** A soft puff of smoke or dust of a colour. */
function puffPicture(color: Rgb) {
  const key = color.join();
  let made = smokes.get(key);
  if (made) return made;
  made = canvasOf(SMOKE_SIZE);
  const context = made.getContext("2d");
  if (context) {
    const image = context.createImageData(SMOKE_SIZE, SMOKE_SIZE);
    for (let j = 0; j < SMOKE_SIZE; j++) {
      for (let i = 0; i < SMOKE_SIZE; i++) {
        const u = ((i + 0.5) / SMOKE_SIZE) * 2 - 1;
        const v = ((j + 0.5) / SMOKE_SIZE) * 2 - 1;
        const puff = clouds(u * 2.5 + 3, v * 2.5 + 3, 31);
        const edge = Math.hypot(u, v) * (1 + (puff - 0.5) * 0.6);
        const alpha = smoothstepDown(edge, 0.3, 1) * (0.6 + 0.4 * puff);
        const shade = 0.85 + 0.3 * (puff - 0.5) - v * 0.12;
        image.data.set(
          [color[0] * shade, color[1] * shade, color[2] * shade, Math.round(255 * alpha)],
          (j * SMOKE_SIZE + i) * 4
        );
      }
    }
    context.putImageData(image, 0, 0);
  }
  smokes.set(key, made);
  return made;
}

// ---------------------------------------------------------------------------------------------------------------
// Bands of colour that run outwards, as the balls of the original are drawn, but smooth

/** The reds of a nuke at Medium and Large and of the other balls of the original: up from black to red and back. */
const RED_SHADES = [
  0x00, 0x0c, 0x18, 0x24, 0x34, 0x41, 0x4d, 0x5d, 0x69, 0x75, 0x86, 0x92, 0x9e, 0xae, 0xba, 0xc7, 0xd7, 0xe3, 0xef, 0xff
];
const REDS: Rgb[] = [...RED_SHADES, ...[...RED_SHADES].reverse()].map((red) => [red, 0, 0]);
/** The same waves, hotter: from black through red and orange to yellow and back. */
const HOT: Rgb[] = (() => {
  const up = Array.from({ length: 20 }, (_, i) =>
    ramp(
      [
        [0, 0, 0],
        [120, 8, 0],
        [230, 40, 6],
        [255, 120, 20],
        [255, 210, 90]
      ],
      i / 19
    )
  );
  return [...up, ...[...up].reverse()];
})();
/** The waves of a Funky Bomb, as measured: each hue from black to full and back, in steps of a fifth. */
const FUNKY_HUES = ["#ff8228", "#ff00ff", "#ff3030", "#ff0079"].map(hex);
const FUNKY_WAVES: Rgb[] = [...FUNKY_HUES]
  .reverse()
  .flatMap((hue) =>
    [0, 0.2, 0.4, 0.6, 0.8, 1, 1, 0.8, 0.6, 0.4, 0.2, 0].map(
      (light) => [hue[0] * light, hue[1] * light, hue[2] * light] as Rgb
    )
  );

/** The colour of the waves at a distance from the middle, at a moment: as the bands run, but blended smoothly. */
function waveColor(palette: Rgb[], distance: number, width: number, now: number, pace: number, first: number): Rgb {
  const place = (((distance / width - now / pace + first) % palette.length) + palette.length) % palette.length;
  const low = Math.floor(place);
  const t = place - low;
  const [a, b] = [palette[low], palette[(low + 1) % palette.length]];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/**
 * A ball of smooth bands: the colours of the waves at each band, blended into each other, with a soft edge.
 *
 * @param width How wide a band is, in pixels of the field.
 * @param pace How long a colour stays in one band, in milliseconds.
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
  alpha: number
) {
  if (radius <= 0.5) return;
  const fill = context.createRadialGradient(x, y, 0, x, y, radius);
  // Two stops a band, so the blend follows the waves; at most 64
  const steps = Math.min(64, Math.max(4, Math.ceil((2 * radius) / width)));
  for (let step = 0; step <= steps; step++) {
    const at = step / steps;
    const edge = at > 0.94 ? smoothstepDown(at, 0.94, 1) : 1;
    fill.addColorStop(at, css(waveColor(palette, at * radius, width, now, pace, first), alpha * edge));
  }
  context.fillStyle = fill;
  context.beginPath();
  context.arc(x, y, radius, 0, 2 * Math.PI);
  context.fill();
}

// ---------------------------------------------------------------------------------------------------------------
// Plasma, smooth

const PLASMA_SIZE = 128;
let plasma: { clouds: Uint8Array; shreds: Uint8Array } | null = null;

/** The clouds of the plasma and, of their own, where it breaks up first at its end. */
function plasmaClouds() {
  if (plasma) return plasma;
  const made = { clouds: new Uint8Array(PLASMA_SIZE ** 2), shreds: new Uint8Array(PLASMA_SIZE ** 2) };
  for (let j = 0; j < PLASMA_SIZE; j++) {
    for (let i = 0; i < PLASMA_SIZE; i++) {
      const [u, v] = [i / 32, j / 32];
      const value =
        (noise(u, v, 1) * 4 + noise(u * 2, v * 2, 2) * 2 + noise(u * 4, v * 4, 3) + noise(u * 8, v * 8, 4) * 0.5) / 7.5;
      made.clouds[j * PLASMA_SIZE + i] = Math.round(value * 255);
      made.shreds[j * PLASMA_SIZE + i] = Math.round(clouds(u * 3.5, v * 3.5, 9) * 255);
    }
  }
  plasma = made;
  return made;
}

/** The plasma's palette, as the game's: black, dark red and a bright red, three times over. Hotter: to orange. */
function plasmaPalette(now: number, hot: boolean) {
  const colors: Rgb[] = [];
  for (let value = 0; value < 256; value++) {
    const place = (((value + now * 0.1) % 256) + 256) % 256;
    const heat = 0.5 - 0.5 * Math.cos((place / 256) * 3 * 2 * Math.PI);
    colors.push(
      hot
        ? [255 * Math.pow(heat, 0.5), 150 * heat ** 3.2, 40 * heat ** 6]
        : [255 * Math.pow(heat, 0.55), 28 * heat ** 3, 18 * heat ** 3]
    );
  }
  return colors;
}

let plasmaCanvas: HTMLCanvasElement | null = null;

/**
 * A ball of plasma, smooth: the clouds of the game's plasma whose colours run, drawn smoothly from a finer picture,
 * with a soft edge, and at its end torn into shreds that go out, as the last ball of a Funky Bomb was seen to.
 *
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
  hot: boolean,
  alpha: number
) {
  const { clouds: values, shreds } = plasmaClouds();
  plasmaCanvas ??= canvasOf(PLASMA_SIZE);
  const picture = plasmaCanvas.getContext("2d");
  if (!picture || radius <= 0.5) return;
  const palette = plasmaPalette(now, hot);
  // The picture is as large as the full ball, and the ball shows the middle of it: it does not stretch as it grows
  const side = Math.max(2 * full, 160);
  const inPicture = (radius / side) * PLASMA_SIZE;
  const soft = Math.max(1.2, inPicture * 0.06);
  const cut = shred * 280;
  const image = picture.createImageData(PLASMA_SIZE, PLASMA_SIZE);
  const middle = PLASMA_SIZE / 2;
  for (let j = 0; j < PLASMA_SIZE; j++) {
    for (let i = 0; i < PLASMA_SIZE; i++) {
      const distance = Math.hypot(i + 0.5 - middle, j + 0.5 - middle);
      if (distance > inPicture) continue;
      const index = j * PLASMA_SIZE + i;
      const edge = clamp((inPicture - distance) / soft);
      // The edge goes first as it breaks up, the middle last, and the shreds go by their own noise
      const left = clamp((shreds[index] * 0.75 + (1 - distance / inPicture) * 64 - cut) / 20);
      const [red, green, blue] = palette[values[index]];
      image.data.set([red, green, blue, Math.round(255 * edge * left)], index * 4);
    }
  }
  picture.putImageData(image, 0, 0);
  context.save();
  context.globalAlpha = alpha;
  context.imageSmoothingEnabled = true;
  context.drawImage(plasmaCanvas, x - side / 2, y - side / 2, side, side);
  context.restore();
}

// ---------------------------------------------------------------------------------------------------------------
// What flies out and what is left

/** Clods of dirt thrown up by a blast: each flies, falls and lies where it lands until it fades. */
function drawDebris(
  context: CanvasRenderingContext2D,
  explosion: Explosion,
  seed: number,
  time: number,
  end: number,
  color: Rgb,
  ground: Ground
) {
  const count = Math.round(8 + explosion.radius / 3);
  const gravity = 900;
  const fade = clamp((end - time) / 500);
  if (fade <= 0) return;
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI * (0.12 + 0.76 * hash(seed, i, 1));
    const speed = Math.sqrt(2 * gravity * explosion.radius * (0.4 + 1.4 * hash(seed, i, 2)));
    const [vx, vy] = [Math.cos(angle) * speed, Math.sin(angle) * speed];
    const size = 2.5 + 3 * hash(seed, i, 3);
    // Where it is: on its arc, or where it landed
    const start = explosion.radius * 0.3;
    const at = (t: number) => [
      explosion.x + Math.cos(angle) * start + vx * t,
      explosion.y + Math.sin(angle) * start + vy * t + (gravity / 2) * t * t
    ];
    const seconds = time / 1000;
    let [px, py] = at(seconds);
    for (let t = 0.02; t < seconds; t += 0.02) {
      const [nx, ny] = at(t);
      if (vy + gravity * t > 0 && ny >= ground.top(nx)) {
        [px, py] = [nx, ground.top(nx)];
        break;
      }
    }
    const shade = 0.6 + 0.5 * hash(seed, i, 4);
    context.fillStyle = css([color[0] * shade, color[1] * shade, color[2] * shade], fade);
    context.fillRect(px - size / 2, py - size, size, size);
  }
}

/** Sparks that fly out of a ball and fall, with short tails, white-hot to the colour given. */
function drawSparks(
  context: CanvasRenderingContext2D,
  explosion: Explosion,
  seed: number,
  time: number,
  end: number,
  count: number,
  reach: number,
  colorOf: (i: number) => Rgb,
  twinkle: boolean
) {
  const fall = 260;
  const life = end;
  context.save();
  context.globalCompositeOperation = "lighter";
  context.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const angle = 2 * Math.PI * ((i + hash(seed, i, 5) * 0.8) / count);
    const distance = reach * (0.55 + 0.5 * hash(seed, i, 6));
    const own = life * (0.6 + 0.4 * hash(seed, i, 7));
    if (time > own) continue;
    const place = (t: number) => {
      const out = distance * easeOut(clamp(t / (own * 0.45)));
      const seconds = t / 1000;
      return [
        explosion.x + Math.cos(angle) * out,
        explosion.y + Math.sin(angle) * out + (fall / 2) * seconds * seconds
      ];
    };
    const [x, y] = place(time);
    const [tx, ty] = place(Math.max(0, time - 45));
    let alpha = 1 - time / own;
    if (twinkle && time > own * 0.5) alpha *= hash(seed, i, Math.floor(time / 70)) > 0.35 ? 1 : 0.15;
    const color = colorOf(i);
    const hot = clamp(1 - time / (own * 0.35));
    const lit: Rgb = [
      color[0] + (255 - color[0]) * hot,
      color[1] + (255 - color[1]) * hot,
      color[2] + (255 - color[2]) * hot
    ];
    context.strokeStyle = css(lit, alpha);
    context.lineWidth = 2.6;
    context.beginPath();
    context.moveTo(tx, ty);
    context.lineTo(x, y);
    context.stroke();
    context.fillStyle = css([255, 255, 255], alpha * 0.9);
    context.fillRect(x - 1.2, y - 1.2, 2.4, 2.4);
  }
  context.restore();
}

/** Smoke that rises from where a ball was, grows and thins. */
function drawSmoke(
  context: CanvasRenderingContext2D,
  explosion: Explosion,
  seed: number,
  from: number,
  time: number,
  end: number,
  puffs: number,
  color: Rgb,
  rise: number,
  soft: boolean
) {
  if (time < from || time >= end) return;
  const t = (time - from) / (end - from);
  const picture = puffPicture(color);
  for (let i = 0; i < puffs; i++) {
    const dx = (hash(seed, i, 8) - 0.5) * explosion.radius * 0.9;
    const dy = (hash(seed, i, 9) - 0.5) * explosion.radius * 0.5;
    const up = soft ? 0 : rise * (0.6 + 0.6 * hash(seed, i, 10)) * easeOut(t);
    const size = explosion.radius * (0.4 + 0.25 * hash(seed, i, 11)) * (1 + (soft ? 0.2 : 0.45) * t);
    context.globalAlpha = 0.75 * Math.min(1, t * 6) * (1 - t) ** 1.5;
    context.drawImage(picture, explosion.x + dx - size, explosion.y + dy - up - size, 2 * size, 2 * size);
  }
  context.globalAlpha = 1;
}

/** Dust raised along the ground under a blast, that spreads and settles. */
function drawDust(
  context: CanvasRenderingContext2D,
  explosion: Explosion,
  time: number,
  end: number,
  color: Rgb,
  ground: Ground,
  wide: number
) {
  const t = clamp(time / end);
  if (t >= 1) return;
  const floor = Math.min(ground.top(explosion.x), explosion.y + explosion.radius);
  const width = explosion.radius * (0.7 + wide * easeOut(t));
  const height = explosion.radius * (0.18 + 0.22 * easeOut(t));
  // A puff squashed flat: a picture drawn once costs less than a gradient made in every frame
  context.globalAlpha = 0.55 * Math.min(1, t * 8) * (1 - t) ** 1.3;
  context.drawImage(puffPicture(color), explosion.x - width, floor - height, 2 * width, 2 * height);
  context.globalAlpha = 1;
}

/** The thin ring of the shock that runs out from a blast in its first moment. */
function drawShock(
  context: CanvasRenderingContext2D,
  explosion: Explosion,
  time: number,
  length: number,
  pixel: number
) {
  if (time >= length) return;
  const t = time / length;
  const radius = explosion.radius * (0.35 + 0.8 * easeOut(t));
  context.save();
  context.globalCompositeOperation = "lighter";
  context.strokeStyle = `rgba(255, 244, 220, ${0.5 * (1 - t) ** 1.5})`;
  context.lineWidth = Math.max(pixel * 1.5, explosion.radius * 0.035);
  context.beginPath();
  context.arc(explosion.x, explosion.y, radius, 0, 2 * Math.PI);
  context.stroke();
  context.strokeStyle = `rgba(255, 210, 160, ${0.25 * (1 - t)})`;
  context.lineWidth = explosion.radius * 0.12;
  context.stroke();
  context.restore();
}

/**
 * A ball of fire: pictures of the ball in its stages, from white-hot to smoke, laid over each other and turned
 * slowly in two layers, so that it seems to roll.
 *
 * @param heat Where it is in its stages, from 0 (white-hot) to 3 (smoke).
 */
function drawFireball(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  heat: number,
  time: number,
  seed: number,
  alpha: number,
  soft: boolean
) {
  if (radius <= 0.5 || alpha <= 0) return;
  const pictures = fireBalls();
  const stage = clamp(heat, 0, pictures.length - 1);
  const low = Math.min(pictures.length - 2, Math.floor(stage));
  // Two stages are blended only while one turns into the next: each picture of a large ball is costly to lay over
  const blend = smooth(clamp((stage - low - 0.3) / 0.4));
  const spin = soft ? 0.00004 : 0.0003;
  // A large ball rolls in one layer: a second one over a nuke costs a 4K screen its frame rate
  const layers = [
    { angle: seed * 6.283 + time * spin, size: 1 },
    { angle: -seed * 3.1 - time * spin * 1.4, size: 0.82 }
  ].slice(0, radius > 100 ? 1 : 2);
  for (const layer of layers) {
    context.save();
    context.translate(x, y);
    context.rotate(layer.angle);
    const side = 2 * radius * layer.size;
    if (layer.size < 1) {
      // The inner layer only in the nearer stage: a large ball is costly to blend
      context.globalAlpha = alpha * 0.8;
      context.drawImage(pictures[blend < 0.5 ? low : low + 1], -side / 2, -side / 2, side, side);
    } else {
      context.globalAlpha = alpha * (1 - blend);
      if (context.globalAlpha > 0.01) context.drawImage(pictures[low], -side / 2, -side / 2, side, side);
      context.globalAlpha = alpha * blend;
      if (context.globalAlpha > 0.01) context.drawImage(pictures[low + 1], -side / 2, -side / 2, side, side);
    }
    context.restore();
  }
}

// ---------------------------------------------------------------------------------------------------------------

/** What a blast needs to know of the field around it. */
export interface Ground {
  /** The top of the dirt in a column, in pixels of the field. */
  top: (x: number) => number;
  /** The colour of the dirt. */
  dirt: Rgb;
}

export function groundOf(terrain: Terrain, height: number, dirt: string, ceiling = false): Ground {
  return { top: (x) => groundAt(terrain, x, height, ceiling), dirt: hex(dirt) };
}

const SMOKE: Rgb = [70, 64, 60];
const FIRE_LIGHT: Rgb = [255, 140, 50];
const RED_LIGHT: Rgb = [255, 40, 10];

/**
 * Draws an explosion in the look chosen for it, if that is not the game's own ("now"): returns whether it did.
 *
 * @param pixel A pixel of the screen, in pixels of the field.
 */
export function drawBlast(
  context: CanvasRenderingContext2D,
  explosion: Explosion,
  now: number,
  look: BlastLook,
  scale: ExplosionScale,
  ground: Ground,
  pixel: number
) {
  const chosen = blastLookOf(explosion, look, scale);
  if (!chosen || chosen.look === "now") return false;
  const time = now - explosion.at;
  const lasts = ballTime(explosion, scale);
  const end = lasts + lingerOf(explosion, look, scale);
  if (time < 0 || time >= end) return true;
  const soft = !!look.soft;
  const seed = seedOf(explosion);
  const age = time / lasts;
  const growing = Math.min(1, age / EXPLOSION_GROWTH);
  const full = explosion.radius;
  const shown = age < 1;
  const { x, y } = explosion;

  if (chosen.kind === "plain") {
    const width = Math.max(1.5, full / 20);
    // The pace of the original's reds, slower when less motion is asked for
    const pace = soft ? 90 : 15;
    switch (chosen.look) {
      case "bands": {
        // The original's balls: rings of reds that run outwards, solid until gone; smooth, with a soft red light
        if (!shown) return true;
        const radius = Math.max(1, full * growing);
        const fade = clamp((1 - age) / 0.12);
        drawGlow(context, x, y, radius * 1.9, RED_LIGHT, 0.35 * fade);
        drawWaves(context, x, y, radius, REDS, width, now, pace, 0, fade);
        return true;
      }
      case "hot": {
        // The same rings in the colours of fire, with a heart that is hot at first and cools, and a few sparks
        if (shown) {
          const radius = Math.max(1, full * easeOut(growing));
          const fade = clamp((1 - age) / 0.15);
          drawGlow(context, x, y, radius * 2.3, FIRE_LIGHT, 0.55 * fade * (1 - age * 0.6));
          drawWaves(context, x, y, radius, HOT, width * 1.4, now, pace, 0, fade);
          const heart = context.createRadialGradient(x, y, 0, x, y, radius * 0.6);
          const hot = clamp(1 - age * 1.6);
          heart.addColorStop(0, `rgba(255, 246, 214, ${0.9 * hot * fade})`);
          heart.addColorStop(1, "rgba(255, 190, 80, 0)");
          context.fillStyle = heart;
          context.beginPath();
          context.arc(x, y, radius * 0.6, 0, 2 * Math.PI);
          context.fill();
        }
        if (!soft)
          drawSparks(
            context,
            explosion,
            seed,
            time,
            end,
            Math.round(6 + full / 6),
            full * 1.25,
            () => [255, 120, 30],
            false
          );
        return true;
      }
      case "fireball":
      case "debris": {
        const debris = chosen.look === "debris";
        if (debris && !soft) {
          drawShock(context, explosion, time, 260, pixel);
          drawDust(context, explosion, time, end, ground.dirt, ground, 1.8);
        }
        drawSmoke(
          context,
          explosion,
          seed,
          lasts * 0.45,
          time,
          end,
          3 + Math.round(full / 30),
          SMOKE,
          full * 1.6,
          soft
        );
        if (shown) {
          const radius = Math.max(1, full * easeOut(growing));
          const fade = clamp((1 - age) / 0.35);
          drawGlow(context, x, y, radius * 2.4, FIRE_LIGHT, 0.6 * (1 - age) ** 1.5);
          drawFireball(context, x, y, radius, age * 3.2, time, seed, fade, soft);
        }
        if (debris && !soft) drawDebris(context, explosion, seed, time, end, ground.dirt, ground);
        return true;
      }
    }
  }

  if (chosen.kind === "nuke") {
    const plasmaBall = scale === "normal" || explosion.weapon === "plasma-blast";
    const width = full / 20;
    const pace = soft ? 90 : 15;
    // At the end it breaks up into shreds in about 0.3 seconds, as measured for the last ball of a Funky Bomb
    const shred = clamp((time - (lasts - 350)) / 350);
    switch (chosen.look) {
      case "plasma":
      case "glow": {
        const glow = chosen.look === "glow";
        if (glow) {
          if (!soft) drawShock(context, explosion, time, 420, pixel);
          drawSmoke(context, explosion, seed, lasts * 0.7, time, end, 4, [52, 40, 38], full * 1.2, soft);
        }
        if (!shown) return true;
        const radius = Math.max(1, full * growing);
        drawGlow(
          context,
          x,
          y,
          radius * (glow ? 2 : 1.6),
          glow ? [255, 70, 20] : RED_LIGHT,
          (glow ? 0.6 : 0.3) * (1 - shred)
        );
        if (plasmaBall) drawPlasma(context, x, y, radius, full, soft ? now / 5 : now, shred, glow, 1);
        else drawWaves(context, x, y, radius, glow ? HOT : REDS, width, now, pace, 0, 1 - shred);
        return true;
      }
      case "fireball": {
        if (!soft) {
          drawShock(context, explosion, time, 500, pixel);
          drawDust(context, explosion, time, end, ground.dirt, ground, 2.2);
        }
        // The cloud rises from the ball as it cools, and stays a while
        drawSmoke(context, explosion, seed, lasts * 0.4, time, end, 5, [60, 50, 46], full * 1.8, soft);
        if (shown) {
          const radius = Math.max(1, full * easeOut(growing));
          const lift = soft ? 0 : full * 0.25 * smooth(clamp((age - 0.3) / 0.7));
          drawGlow(context, x, y - lift, radius * 1.9, [255, 150, 70], 0.75 * (1 - age) ** 1.2);
          drawFireball(context, x, y - lift, radius, age * 3.1, time, seed, clamp((1 - age) / 0.3), soft);
        }
        return true;
      }
    }
  }

  if (chosen.kind === "funky") {
    const width = 8;
    const pace = soft ? 360 : 60;
    // Each ball is at a place of its own in the waves; the first is at the start of them
    const first = explosion.part === undefined ? 0 : (explosion.part + 1) * 7;
    const hue = FUNKY_HUES[(explosion.part ?? 0) % FUNKY_HUES.length];
    switch (chosen.look) {
      case "waves": {
        if (!shown) return true;
        const radius = Math.max(1, full * growing);
        const fade = clamp((1 - age) / 0.1);
        drawGlow(context, x, y, radius * 2, waveColor(FUNKY_WAVES, radius * 0.7, width, now, pace, first), 0.35 * fade);
        drawWaves(context, x, y, radius, FUNKY_WAVES, width, now, pace, first, fade);
        return true;
      }
      case "neon": {
        if (!shown) return true;
        const radius = Math.max(1, full * easeOut(growing));
        const fade = clamp((1 - age) / 0.2);
        context.fillStyle = `rgba(30, 0, 40, ${0.45 * fade})`;
        context.beginPath();
        context.arc(x, y, radius, 0, 2 * Math.PI);
        context.fill();
        context.save();
        context.globalCompositeOperation = "lighter";
        // Rings born at the middle that run out to the edge, one hue after another
        const every = soft ? 400 : 110;
        const speed = full / (soft ? 900 : 380);
        for (let born = Math.floor(time / every); born >= 0; born--) {
          const ring = (time - born * every) * speed;
          if (ring > radius) break;
          const color = FUNKY_HUES[(born + (explosion.part ?? 0)) % FUNKY_HUES.length];
          const alpha = fade * (0.35 + 0.65 * (ring / Math.max(1, radius)));
          context.strokeStyle = css(color, alpha * 0.3);
          context.lineWidth = Math.max(pixel * 4, full * 0.14);
          context.beginPath();
          context.arc(x, y, ring, 0, 2 * Math.PI);
          context.stroke();
          context.strokeStyle = css(color, alpha);
          context.lineWidth = Math.max(pixel * 1.5, full * 0.04);
          context.stroke();
        }
        context.strokeStyle = css(hue, fade);
        context.lineWidth = Math.max(pixel * 1.5, full * 0.05);
        context.beginPath();
        context.arc(x, y, radius, 0, 2 * Math.PI);
        context.stroke();
        context.restore();
        drawGlow(context, x, y, radius * 2, hue, 0.45 * fade);
        return true;
      }
      case "fireworks": {
        const many = explosion.part === undefined;
        if (shown) {
          const radius = Math.max(1, full * easeOut(growing));
          const fade = (1 - age) ** 1.4;
          // A see-through ball in its hue shows how far it reaches
          const ball = context.createRadialGradient(x, y, 0, x, y, radius);
          ball.addColorStop(0, css(hue, 0.55 * fade));
          ball.addColorStop(0.85, css(hue, 0.3 * fade));
          ball.addColorStop(1, css(hue, 0));
          context.fillStyle = ball;
          context.beginPath();
          context.arc(x, y, radius, 0, 2 * Math.PI);
          context.fill();
          drawGlow(context, x, y, radius * 2.2, hue, 0.7 * fade);
          drawGlow(context, x, y, radius * 0.7, [255, 255, 255], 0.8 * clamp(1 - age * 2.5));
        }
        if (soft) return true;
        drawSparks(
          context,
          explosion,
          seed,
          time,
          end,
          Math.round(14 + full * 0.6),
          full * 1.15,
          (i) => (many ? FUNKY_HUES[i % FUNKY_HUES.length] : hue),
          true
        );
        return true;
      }
    }
  }
  return true;
}
