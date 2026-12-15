/**
 * The parachute of a tank as cloth in the air (issue 312), our own: the original has a flat white canopy with three
 * lines, there at once and gone at once (docs/ORIGINAL.md, "Parachutes"). The canopy is a shape in three dimensions,
 * a dome of gores that billow between their seams, lit from above as the tanks are. It is shaped and lit once for
 * each look and size, then coloured and copied, and only moved from frame to frame: it opens, breathes, sways, leans
 * with the wind, and after the landing sinks together or is pulled into the tank. Only how it looks: when a parachute opens and how fast the
 * tank comes down are not changed.
 */
import type { Sky } from "../../shared/protocol";
import { SKY_LIGHT } from "./skyLight";

/**
 * How wide the parachute of a tank is and how high it stands over the body, in pixels of the field: the
 * 17 by 10 pixels of the original, as measured (docs/ORIGINAL.md, "Parachutes"), at the two pixels of the
 * field for one of the original, as the shields are. A tank of SCORCH is larger than that scale makes
 * it, so the parachute is smaller against the tank than in the original, and as large on the field.
 */
export const PARACHUTE_WIDTH = 34;
export const PARACHUTE_HEIGHT = 20;
/** How much of that height is the canopy at its tips: the lines hang from there. */
export const CANOPY_HEIGHT = 8;

/** The looks of the canopy on trial. */
export const CANOPY_LOOKS = ["panels", "round", "below", "billowed"] as const;
export type CanopyLook = (typeof CANOPY_LOOKS)[number];

/** What the cloth is coloured with: white as in the original, or with some of the colour of the player. */
export const CANOPY_COLOURS = ["white", "canvas", "gores", "band", "whole"] as const;
export type CanopyColour = (typeof CANOPY_COLOURS)[number];

/** How a parachute is drawn: its canopy, its cloth and its lines. */
export interface ParachuteStyle {
  look: CanopyLook;
  colour: CanopyColour;
  /** Three lines as in the original, or one from each seam of the canopy. */
  lines: "three" | "seams";
}

export const LANDINGS = ["gone", "sinks", "pulled"] as const;
export type Landing = (typeof LANDINGS)[number];

/** How a parachute moves. */
export interface ParachuteMotion {
  /** Whether it opens when the fall begins, and is not there whole at once. */
  opens: boolean;
  /** How much it sways and breathes on the way down: not at all, a little or more. */
  sway: 0 | 1 | 2;
  /** Whether it leans with the wind. */
  leans: boolean;
  /** What it does after the landing: gone at once, it sinks together to a side, or the tank pulls it in. */
  landing: Landing;
}

/**
 * A canopy: how many gores are seen from the front, how far each billows out between its seams (a share of the
 * radius), how high the hem rises between the seams and how high the dome is (pixels of the field), from how far
 * below it is seen (radians), and how much the cloth is creased.
 */
interface Canopy {
  gores: number;
  puff: number;
  scallop: number;
  height: number;
  tilt: number;
  creases: number;
}

const CANOPIES: Record<CanopyLook, Canopy> = {
  // The shape of the original in cloth: two wide panels, whose hem rises between the three lines
  panels: { gores: 2, puff: 0.05, scallop: 2.2, height: 8, tilt: 0, creases: 1 },
  // A round canopy of many gores, seen from the side
  round: { gores: 6, puff: 0.09, scallop: 1.5, height: 8, tilt: 0, creases: 0.6 },
  // The same seen a little from below: the far side of the hem hangs lower, and the shadow inside is seen
  below: { gores: 6, puff: 0.09, scallop: 1.1, height: 7.6, tilt: 0.2, creases: 0.6 },
  // Few gores that billow far out, as those of a cargo parachute
  billowed: { gores: 4, puff: 0.2, scallop: 2, height: 7.4, tilt: 0.1, creases: 0.4 }
};

const RADIUS = PARACHUTE_WIDTH / 2;
/** How far round from its top the dome goes: a little past its widest, so that the skirt turns in. */
const SKIRT = 1.64;
/** Where the light comes from: above, a little from the left and from the viewer, as on the tanks. Right, up, towards the viewer. */
const LIGHT = [-0.28, 0.86, 0.42];
/** The colour the cloth goes towards in its shadows: the blue of the sky is in them. */
const SHADOW = [0.42, 0.46, 0.58];
/** How much of what is behind the cloth is seen through it. */
const SHEER = 0.05;
/** The cloth of each colouring that is not the player's: white as in the original, or unbleached. */
const WHITE = [1, 1, 1];
const CANVAS = [0.93, 0.89, 0.78];

/** A canopy shaped and lit, in pixels of a size: for each pixel its light, how much of it is coloured cloth, and how much it covers. */
export interface LitCanopy {
  wide: number;
  high: number;
  /** Where the picture is against the middle of the hem, in pixels of the field: its left and its top (upwards is negative). */
  left: number;
  top: number;
  scale: number;
  /** Light, share of the colour, cover: three values a pixel. */
  values: Float32Array;
}

/** A crease of the cloth at a place on a gore: between -1 and 1, the same each time. */
function crease(around: number, down: number) {
  return (
    Math.sin(around * 23 + 2.4 * Math.sin(down * 6 + around * 3)) * 0.6 + Math.sin(around * 57 + down * 9 + 1.3) * 0.4
  );
}

/**
 * Shapes a canopy and lights it. Every point of the cloth, all the way round, is put where it is seen, and the one
 * nearest to the viewer is kept: so the far side shows from the inside where the hem lets it be seen.
 *
 * @param scale How many pixels of the picture a pixel of the field is.
 * @param fine How many points across each pixel are looked at, for smooth edges.
 */
export function lightCanopy(
  look: CanopyLook,
  colour: CanopyColour,
  scale: number,
  fine = scale >= 2.5 ? 2 : 3
): LitCanopy {
  const { gores, puff, scallop, height, tilt, creases } = CANOPIES[look];
  const [sinTilt, cosTilt] = [Math.sin(tilt), Math.cos(tilt)];
  const reach = RADIUS * (1 + puff) + 1;
  const [left, top] = [-reach, -(height + 1.5)];
  const bottom = RADIUS * sinTilt * (1 + puff) + 1;
  const wide = Math.ceil(2 * reach * scale);
  const high = Math.ceil((bottom - top) * scale);
  const [w, h] = [wide * fine, high * fine];
  const per = scale * fine;
  const depth = new Float32Array(w * h).fill(-Infinity);
  const light = new Float32Array(w * h);
  const share = new Float32Array(w * h);

  const span = Math.PI / gores;
  const drop = 1 - Math.cos(SKIRT);
  // More points than pixels, so that none is left out
  const around = Math.ceil(2 * Math.PI * reach * per * 1.6);
  const down = Math.ceil((RADIUS + height) * per * 1.6);
  // How far towards the hem the cloth of a gore goes at its middle, where the hem rises
  const cut = scallop / (RADIUS * SKIRT * 0.6);
  for (let i = 0; i < around; i++) {
    const phi = -Math.PI / 2 + ((i + 0.5) / around) * 2 * Math.PI;
    const [sin, cos] = [Math.sin(phi), Math.cos(phi)];
    const at = (phi + Math.PI / 2) / span;
    const gore = Math.floor(at);
    const across = at - gore - 0.5;
    const bulge = Math.cos(Math.PI * across);
    const bulgeAround = (-Math.PI * Math.sin(Math.PI * across)) / span;
    const end = 1 - cut * bulge;
    for (let j = 0; j < down; j++) {
      const t = (j + 0.5) / down;
      if (t > end) break;
      const theta = t * SKIRT;
      const [sinTheta, cosTheta] = [Math.sin(theta), Math.cos(theta)];
      // The gores billow more the further from the top they are
      const out = puff * t ** 1.3;
      const outDown = puff * 1.3 * t ** 0.3;
      const r = RADIUS * sinTheta;
      const rho = r * (1 + out * bulge);
      const z = (height * (cosTheta - Math.cos(SKIRT))) / drop;
      // How the point moves along the gore and round the dome: the cloth faces across both
      const rhoDown = RADIUS * cosTheta * SKIRT * (1 + out * bulge) + r * outDown * bulge;
      const zDown = (-height * sinTheta * SKIRT) / drop;
      const rhoAround = r * out * bulgeAround;
      const a = [rhoDown * sin, zDown, rhoDown * cos];
      const b = [rho * cos + rhoAround * sin, 0, -rho * sin + rhoAround * cos];
      let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const length = Math.hypot(n[0], n[1], n[2]) || 1;
      n = n.map((part) => part / length);
      // Outwards: away from the pole of the dome
      if (n[0] * sin + n[2] * cos + n[1] * 0.2 < 0) n = n.map((part) => -part);

      const x = rho * sin;
      const far = rho * cos;
      const px = Math.floor((x - left) * per);
      const py = Math.floor((-(z * cosTilt + far * sinTilt) - top) * per);
      if (px < 0 || py < 0 || px >= w || py >= h) continue;
      const near = far * cosTilt - z * sinTilt;
      const spot = py * w + px;
      if (near <= depth[spot]) continue;
      depth[spot] = near;

      const lit = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
      const seenOutside = -n[1] * sinTilt + n[2] * cosTilt >= 0;
      let value: number;
      if (seenOutside) {
        // The light of the sun, and that of the whole sky, of which the cloth sees less the more it faces down
        value = 0.4 + 0.2 * (0.5 + 0.5 * n[1]) + 0.56 * lit;
        // The hem is a doubled edge, which catches the light
        if (end - t < 0.035) value += 0.12;
        // The folds between the gores are in shadow, the deeper the further they billow
        value *= 1 - Math.min(0.3, puff * 2.2) * (1 - bulge) ** 2 * t;
      } else {
        // The inside is in shadow, but for the light that comes through the cloth
        value = 0.02 + 0.24 * lit + 0.1 * t;
      }
      // The seams, a tape sewn over where two gores meet
      const width = rho * span;
      if (width > 1.2) {
        const tape = Math.max(0, 1 - (0.5 - Math.abs(across)) * width * 2.6);
        value *= 1 - 0.2 * tape * Math.min(1, (width - 1.2) / 2);
      }
      value *= 1 + 0.035 * creases * crease(phi, t) * t;
      light[spot] = value;
      share[spot] =
        colour === "whole" ? 1 : colour === "gores" ? gore % 2 : colour === "band" ? (t > 0.8 && t < 0.93 ? 1 : 0) : 0;
    }
  }

  const values = new Float32Array(wide * high * 3);
  for (let y = 0; y < high; y++) {
    for (let x = 0; x < wide; x++) {
      let [sum, coloured, count] = [0, 0, 0];
      for (let dy = 0; dy < fine; dy++) {
        for (let dx = 0; dx < fine; dx++) {
          const spot = (y * fine + dy) * w + x * fine + dx;
          if (depth[spot] === -Infinity) continue;
          sum += light[spot];
          coloured += share[spot];
          count++;
        }
      }
      if (count === 0) continue;
      values.set([sum / count, coloured / count, count / (fine * fine)], (y * wide + x) * 3);
    }
  }
  return { wide, high, left, top, scale, values };
}

/** The parts of a colour written as #rrggbb, from 0 to 1. */
const parts = (color: string) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16) / 255);

/**
 * The colour of cloth in a light, from 0 to 255: its own colour where the light is full, and towards the blue of
 * the shadow where it is not. The sky over the field dims and tints it as it does the ground, but less.
 */
export function clothColor(base: readonly number[], light: number, sky?: Sky): number[] {
  const gain = sky ? SKY_LIGHT[sky][1] : [1, 1, 1];
  const lit = Math.max(0, Math.min(1.04, light));
  return base.map((part, i) => {
    const shaded = part * (SHADOW[i] + (1 - SHADOW[i]) * lit);
    return Math.round(255 * Math.min(1, shaded * (0.35 + 0.65 * Math.min(1.05, gain[i]))));
  });
}

/** The pictures of the canopies, by their look, colouring, size, colour and sky. */
const litCanopies = new Map<string, LitCanopy>();
const pictures = new Map<string, { canvas: HTMLCanvasElement; lit: LitCanopy } | null>();
const KEPT = 120;

function picture(style: ParachuteStyle, color: string, scale: number, sky?: Sky) {
  const shape = [style.look, style.colour, scale].join("|");
  // Only the cloth in the colour of the player differs from one player to the next
  const own = style.colour === "white" || style.colour === "canvas" ? "" : color;
  const key = [shape, own, sky].join("|");
  const had = pictures.get(key);
  if (had !== undefined) return had;
  let lit = litCanopies.get(shape);
  if (!lit) {
    lit = lightCanopy(style.look, style.colour, scale);
    if (litCanopies.size > KEPT) litCanopies.clear();
    litCanopies.set(shape, lit);
  }
  if (pictures.size > KEPT) pictures.clear();
  const canvas = typeof document === "undefined" ? null : document.createElement("canvas");
  const context = canvas?.getContext("2d");
  if (!canvas || !context) {
    pictures.set(key, null);
    return null;
  }
  [canvas.width, canvas.height] = [lit.wide, lit.high];
  const image = context.createImageData(lit.wide, lit.high);
  const cloth = style.colour === "canvas" ? CANVAS : WHITE;
  // Dyed cloth is a little paler than the paint of the tank
  const dyed = parts(color).map((part) => part * 0.9 + 0.1);
  for (let at = 0; at < lit.wide * lit.high; at++) {
    const [light, share, cover] = [0, 1, 2].map((i) => lit.values[at * 3 + i]);
    if (cover === 0) continue;
    const base = cloth.map((part, i) => part + (dyed[i] - part) * share);
    image.data.set([...clothColor(base, light, sky), Math.round(255 * cover * (1 - SHEER))], at * 4);
  }
  context.putImageData(image, 0, 0);
  const made = { canvas, lit };
  pictures.set(key, made);
  return made;
}

/** A parachute that is seen: when it opened and, once its tank is down, when it landed, on the clock of `Parachutes`. */
export interface Chute {
  opened: number;
  landed?: number;
}

/** The parachutes that are seen on a field, by the id of the tank, and their clock in seconds. */
export interface Parachutes {
  time: number;
  of: Map<number, Chute>;
}

export const noParachutes = (): Parachutes => ({ time: 0, of: new Map() });

/** How long a parachute takes to open, and to sink together after the landing, in seconds. Our own values. */
export const OPEN_TIME = 0.24;
export const SINK_TIME = 0.75;
/** How long a tank takes to pull its parachute in. */
export const PULL_TIME = 0.42;
/** How long a parachute is seen after the landing. */
export const landingTime = (landing: Landing, soft = false) =>
  landing === "gone" ? 0 : soft ? SOFT_TIME : landing === "pulled" ? PULL_TIME : SINK_TIME;
/** The same with less motion asked for: it only fades in and out. */
const SOFT_TIME = 0.2;

/**
 * Brings the parachutes that are seen up to date: a tank that hangs under one has it, and one that has come down
 * keeps it while it sinks together, when it does.
 *
 * @param hanging The tanks that come down under a parachute right now.
 * @param seconds The time since the last frame.
 */
export function followParachutes(
  chutes: Parachutes,
  hanging: ReadonlySet<number>,
  seconds: number,
  landing: Landing,
  soft = false
) {
  chutes.time += seconds;
  for (const id of hanging) {
    const chute = chutes.of.get(id);
    if (!chute || chute.landed !== undefined) chutes.of.set(id, { opened: chutes.time });
  }
  for (const [id, chute] of chutes.of) {
    if (hanging.has(id)) continue;
    chute.landed ??= chutes.time;
    if (chutes.time - chute.landed >= landingTime(landing, soft)) chutes.of.delete(id);
  }
}

/** How a parachute is held at a moment. */
export interface Pose {
  /** How wide and how high the canopy is against its full size. */
  wide: number;
  high: number;
  /** How far it is turned about the top of the tank, in radians: to the right is positive. */
  lean: number;
  /** How long the lines are against their full length, and how slack they hang, from 0 to 1. */
  reach: number;
  slack: number;
  /** How much of it is seen, from 0 to 1. */
  alpha: number;
}

/** The parachute of the original: whole, straight and still. */
export const STILL: Pose = { wide: 1, high: 1, lean: 0, reach: 1, slack: 0, alpha: 1 };

/** How far the strongest wind leans a parachute, in radians, and the wind that leans it about three quarters of that. */
export const LEAN_MOST = 0.3;
const LEAN_WIND = 90;
/** How far a parachute sways to each side, in radians, and how much it breathes, a little and more. */
const SWAY = [0, 0.045, 0.11];
const BREATH = [0, 0.018, 0.04];
const SWAY_SECONDS = 1.5;
const BREATH_SECONDS = 0.8;
/** How far a parachute tips over as it sinks together, in radians. */
const TIP = 1.05;

const ease = (t: number) => t * t * (3 - 2 * t);

/**
 * How a parachute is held: it opens from a narrow bundle and fills past its size for a moment, breathes and sways at
 * a pace of its own, leans with the wind, and after the landing either tips over to the side it leaned to, goes
 * slack and fades, or is pulled into the tank. With less motion asked for it neither sways nor tips: it only fades in and out.
 *
 * @param wind The wind as it is shown, which follows a change smoothly.
 */
export function poseOf(
  chute: Chute,
  id: number,
  time: number,
  wind: number,
  motion: ParachuteMotion,
  soft = false
): Pose {
  const age = Math.max(0, time - chute.opened);
  const pose = { ...STILL };
  if (soft) {
    if (motion.opens) pose.alpha = Math.min(1, age / SOFT_TIME);
    if (chute.landed !== undefined) pose.alpha *= Math.max(0, 1 - (time - chute.landed) / SOFT_TIME);
    return pose;
  }
  const open = motion.opens ? Math.min(1, age / OPEN_TIME) : 1;
  if (open < 1) {
    // Past its size and back, as the air fills it
    const filled = 1 + 2.2 * (open - 1) ** 3 + 1.2 * (open - 1) ** 2;
    pose.wide = 0.16 + 0.84 * filled;
    pose.high = 1.5 - 0.5 * ease(open);
    pose.reach = 0.8 + 0.2 * ease(open);
  }
  const phase = id * 2.4;
  const settled = Math.min(1, age / 0.4);
  const breath = BREATH[motion.sway] * settled * Math.sin((2 * Math.PI * age) / BREATH_SECONDS + phase);
  pose.wide *= 1 + breath;
  pose.high *= 1 - 1.4 * breath;
  const sway =
    SWAY[motion.sway] *
    settled *
    (Math.sin((2 * Math.PI * age) / SWAY_SECONDS + phase) + 0.3 * Math.sin((2 * Math.PI * age) / 0.62 + phase * 1.7));
  const leant = motion.leans ? LEAN_MOST * Math.tanh(wind / LEAN_WIND) * ease(open) : 0;
  pose.lean = leant + sway;
  if (chute.landed !== undefined && motion.landing === "pulled") {
    // The tank pulls the lines in: the canopy is drawn together, comes down to the top of the tank and goes into it
    const pulled = Math.min(1, (time - chute.landed) / PULL_TIME);
    pose.lean *= 1 - ease(pulled);
    pose.reach *= 1 - pulled ** 1.5;
    pose.wide *= 1 - 0.88 * ease(Math.min(1, pulled * 1.25));
    pose.high *=
      1 + 0.5 * Math.sin(Math.PI * Math.min(1, pulled * 1.4)) - 0.75 * ease(Math.max(0, (pulled - 0.6) / 0.4));
    pose.alpha = 1 - Math.max(0, (pulled - 0.85) / 0.15);
  } else if (chute.landed !== undefined) {
    const sunk = Math.min(1, (time - chute.landed) / SINK_TIME);
    // To the side it leaned to, or with no wind each tank to a side of its own
    const side = Math.abs(leant) > 0.02 ? Math.sign(leant) : id % 2 === 0 ? 1 : -1;
    pose.lean += side * TIP * sunk ** 1.6;
    pose.high *= 1 - 0.62 * ease(sunk);
    pose.wide *= 1 - 0.18 * sunk;
    pose.reach *= 1 - 0.3 * ease(sunk);
    pose.slack = sunk;
    pose.alpha = 1 - ease(Math.max(0, (sunk - 0.5) / 0.5));
  }
  return pose;
}

/** How large a pixel of the field is on a canvas, in steps of a hundredth so that the pictures are found again. */
function sizeOn(context: CanvasRenderingContext2D) {
  const { a, b } = context.getTransform();
  return Math.max(0.5, Math.round(Math.hypot(a, b) * 100) / 100);
}

/**
 * Where the lines meet the hem, against the middle of the hem: to the right, down, and whether on the far side.
 * Three as in the original, from the tips and the middle of the front, or one from each seam all the way round.
 */
export function lineEnds(style: ParachuteStyle): { x: number; y: number; far: boolean }[] {
  const { gores, tilt } = CANOPIES[style.look];
  const rim = RADIUS * Math.sin(SKIRT);
  const every = Array.from({ length: 2 * gores }, (_, k) => {
    const phi = -Math.PI / 2 + (k * Math.PI) / gores;
    const far = Math.cos(phi) < -1e-9;
    return { x: rim * Math.sin(phi), y: -rim * Math.cos(phi) * Math.sin(tilt), far, k };
  });
  // Seen from the side the far lines are behind the near ones
  const seen = every.filter((end) => !end.far || tilt > 0);
  if (style.lines === "seams") return seen;
  return seen.filter(({ k }) => k === 0 || k === gores || k === gores / 2);
}

/**
 * Draws the parachute of a tank: the lines from the top of the tank to the hem, and the canopy over them.
 *
 * @param x The middle of the tank.
 * @param y The top of its body, where the lines meet.
 * @param color The colour of the player.
 */
export function drawParachute(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  style: ParachuteStyle,
  pose: Pose = STILL,
  sky?: Sky
) {
  if (pose.alpha <= 0) return;
  const scale = sizeOn(context);
  const made = picture(style, color, scale, sky);
  const hang = (PARACHUTE_HEIGHT - CANOPY_HEIGHT) * pose.reach;
  const ends = lineEnds(style).map((end) => ({ ...end, x: end.x * pose.wide, y: end.y * pose.high - hang }));
  context.save();
  context.translate(x, y);
  context.rotate(pose.lean);
  context.globalAlpha *= pose.alpha;
  context.lineCap = "round";
  const thick = style.lines === "three" ? 0.55 : 0.32;
  const lines = (far: boolean) => {
    const some = ends.filter((end) => end.far === far);
    // A thin dark line under each, so that it is seen on a light sky too
    for (const [stroke, width] of [
      [`rgba(20, 24, 34, ${far ? 0.1 : 0.22})`, thick + 0.4],
      [`rgba(226, 226, 216, ${far ? 0.45 : 0.9})`, thick]
    ] as const) {
      context.strokeStyle = stroke;
      context.lineWidth = Math.max(width, 0.7 / scale);
      context.beginPath();
      for (const end of some) {
        context.moveTo(0, 0);
        // A slack line hangs in a bow
        const bow = pose.slack * 0.32 * Math.hypot(end.x, end.y);
        context.quadraticCurveTo(end.x / 2 - Math.sign(end.x || 1) * bow * 0.3, end.y / 2 + bow, end.x, end.y);
      }
      context.stroke();
    }
  };
  lines(true);
  if (made) {
    const { canvas, lit } = made;
    context.save();
    context.translate(0, -hang);
    context.scale(pose.wide, pose.high);
    context.drawImage(canvas, lit.left, lit.top, lit.wide / lit.scale, lit.high / lit.scale);
    context.restore();
  }
  lines(false);
  context.restore();
}

/**
 * A parachute on trial (issue 312, the page #/parachutes): its look, or that of now, and how it moves. The page can
 * slow the fall down, and hold tanks in the air under their parachutes.
 */
export interface ParachuteTrial extends Omit<ParachuteStyle, "look">, ParachuteMotion {
  look: CanopyLook | "now";
  /** How fast the time of the field goes: 1 is as in the game. */
  speed?: number;
  /** The tanks that hang in the air under a parachute without coming down. */
  hang?: ReadonlySet<number>;
}
