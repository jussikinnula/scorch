/**
 * The parachute of a tank as cloth in the air (issue 312), our own: the original has a flat white canopy with three
 * lines, there at once and gone at once (docs/ORIGINAL.md, "Parachutes"). The canopy is a shape in three dimensions,
 * a round dome of gores that billow between their seams, seen a little from below and lit from above as the tanks
 * are. Every other gore is in the colour of the player. It is shaped and lit once for each size, then coloured and
 * copied, and only moved from frame to frame: it opens, breathes, sways, leans with the wind, and after the landing
 * the tank pulls it in. Only how it looks: when a parachute opens and how fast the tank comes down are not changed.
 */
import { onPicturesLost } from "../lostPictures";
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

/** How many gores of the canopy are seen from the front: as many again are on the far side. */
export const GORES = 6;
/** How far a gore billows out between its seams, as a share of the radius, and how high the hem rises there, in pixels of the field. */
const PUFF = 0.09;
const SCALLOP = 1.1;
/** How high the dome is, in pixels of the field, and from how far below it is seen, in radians: so the far side of the hem hangs lower. */
const DOME = 7.6;
const TILT = 0.2;
/** How much the cloth is creased. */
const CREASES = 0.6;

const RADIUS = PARACHUTE_WIDTH / 2;
/** How far round from its top the dome goes: a little past its widest, so that the skirt turns in. */
const SKIRT = 1.64;
/** Where the light comes from: above, a little from the left and from the viewer, as on the tanks. Right, up, towards the viewer. */
const LIGHT = [-0.28, 0.86, 0.42];
/** The colour the cloth goes towards in its shadows: the blue of the sky is in them. */
const SHADOW = [0.42, 0.46, 0.58];
/** How much of what is behind the cloth is seen through it. */
const SHEER = 0.05;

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
 * Shapes the canopy and lights it. Every point of the cloth, all the way round, is put where it is seen, and the one
 * nearest to the viewer is kept: so the far side shows from the inside under the near hem.
 *
 * @param scale How many pixels of the picture a pixel of the field is.
 * @param fine How many points across each pixel are looked at, for smooth edges.
 */
export function lightCanopy(scale: number, fine = scale >= 2.5 ? 2 : 3): LitCanopy {
  const [sinTilt, cosTilt] = [Math.sin(TILT), Math.cos(TILT)];
  const reach = RADIUS * (1 + PUFF) + 1;
  const [left, top] = [-reach, -(DOME + 1.5)];
  const bottom = RADIUS * sinTilt * (1 + PUFF) + 1;
  const wide = Math.ceil(2 * reach * scale);
  const high = Math.ceil((bottom - top) * scale);
  const [w, h] = [wide * fine, high * fine];
  const per = scale * fine;
  const depth = new Float32Array(w * h).fill(-Infinity);
  const light = new Float32Array(w * h);
  const share = new Float32Array(w * h);

  const span = Math.PI / GORES;
  const drop = 1 - Math.cos(SKIRT);
  // More points than pixels, so that none is left out
  const around = Math.ceil(2 * Math.PI * reach * per * 1.6);
  const down = Math.ceil((RADIUS + DOME) * per * 1.6);
  // How far towards the hem the cloth of a gore goes at its middle, where the hem rises
  const cut = SCALLOP / (RADIUS * SKIRT * 0.6);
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
      const out = PUFF * t ** 1.3;
      const outDown = PUFF * 1.3 * t ** 0.3;
      const r = RADIUS * sinTheta;
      const rho = r * (1 + out * bulge);
      const z = (DOME * (cosTheta - Math.cos(SKIRT))) / drop;
      // How the point moves along the gore and round the dome: the cloth faces across both
      const rhoDown = RADIUS * cosTheta * SKIRT * (1 + out * bulge) + r * outDown * bulge;
      const zDown = (-DOME * sinTheta * SKIRT) / drop;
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
        // The folds between the gores are in shadow
        value *= 1 - PUFF * 2.2 * (1 - bulge) ** 2 * t;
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
      value *= 1 + 0.035 * CREASES * crease(phi, t) * t;
      light[spot] = value;
      // Every other gore is in the colour of the player, all the way round
      share[spot] = gore % 2;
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

/** The cloth of the gores in the colour of a player: dyed cloth is a little paler than the paint of the tank. */
export const dyed = (color: string) => parts(color).map((part) => part * 0.9 + 0.1);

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

/** The canopy lit at each size, and its pictures by size, colour and sky. */
const litCanopies = new Map<number, LitCanopy>();
const pictures = new Map<string, { canvas: HTMLCanvasElement; lit: LitCanopy } | null>();
onPicturesLost(() => pictures.clear());
const KEPT = 120;

function picture(color: string, scale: number, sky?: Sky) {
  const key = [scale, color, sky].join("|");
  const had = pictures.get(key);
  if (had !== undefined) return had;
  let lit = litCanopies.get(scale);
  if (!lit) {
    lit = lightCanopy(scale);
    if (litCanopies.size > KEPT) litCanopies.clear();
    litCanopies.set(scale, lit);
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
  const own = dyed(color);
  for (let at = 0; at < lit.wide * lit.high; at++) {
    const [light, share, cover] = [0, 1, 2].map((i) => lit.values[at * 3 + i]);
    if (cover === 0) continue;
    // White as in the original, and the colour of the player
    const base = own.map((part) => 1 + (part - 1) * share);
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

/** How long a parachute takes to open, and a tank to pull it in after the landing, in seconds. Our own values. */
export const OPEN_TIME = 0.24;
export const PULL_TIME = 0.42;
/** The same with less motion asked for: it only fades in and out. */
export const SOFT_TIME = 0.2;

/**
 * Brings the parachutes that are seen up to date: a tank that hangs under one has it, and one that has come down
 * keeps it for the moment in which it pulls it in. A tank that is destroyed has none, so that none is left over
 * its wreck.
 *
 * @param hanging The tanks that come down under a parachute right now.
 * @param alive The tanks that are not destroyed.
 * @param seconds The time since the last frame.
 */
export function followParachutes(
  chutes: Parachutes,
  hanging: ReadonlySet<number>,
  alive: ReadonlySet<number>,
  seconds: number,
  soft = false
) {
  chutes.time += seconds;
  for (const id of hanging) {
    const chute = chutes.of.get(id);
    if (alive.has(id) && (!chute || chute.landed !== undefined)) chutes.of.set(id, { opened: chutes.time });
  }
  for (const [id, chute] of chutes.of) {
    if (!alive.has(id)) {
      chutes.of.delete(id);
      continue;
    }
    if (hanging.has(id)) continue;
    chute.landed ??= chutes.time;
    if (chutes.time - chute.landed >= (soft ? SOFT_TIME : PULL_TIME)) chutes.of.delete(id);
  }
}

/** How a parachute is held at a moment. */
export interface Pose {
  /** How wide and how high the canopy is against its full size. */
  wide: number;
  high: number;
  /** How far it is turned about the top of the tank, in radians: to the right is positive. */
  lean: number;
  /** How long the lines are against their full length. */
  reach: number;
  /** How much of it is seen, from 0 to 1. */
  alpha: number;
}

/** The parachute of the original: whole, straight and still. */
export const STILL: Pose = { wide: 1, high: 1, lean: 0, reach: 1, alpha: 1 };

/** How far the strongest wind leans a parachute, in radians, and the wind that leans it about three quarters of that. */
export const LEAN_MOST = 0.3;
const LEAN_WIND = 90;
/** How far a parachute sways to each side, in radians, and how much it breathes: a little. */
export const SWAY = 0.045;
const BREATH = 0.018;
const SWAY_SECONDS = 1.5;
const BREATH_SECONDS = 0.8;

const ease = (t: number) => t * t * (3 - 2 * t);

/**
 * How a parachute is held: it opens from a narrow bundle and fills past its size for a moment, breathes and sways a
 * little at a pace of its own and leans with the wind. After the landing the tank pulls the lines in: the canopy is
 * drawn together, comes down to the top of the tank and goes into it. With less motion asked for it neither sways
 * nor leans: it only fades in and out.
 *
 * @param time The clock of the parachutes (`Parachutes`), in seconds.
 * @param wind The wind as it is shown, which follows a change smoothly.
 */
export function poseOf(chute: Chute, id: number, time: number, wind: number, soft = false): Pose {
  const age = Math.max(0, time - chute.opened);
  const pose = { ...STILL };
  if (soft) {
    pose.alpha = Math.min(1, age / SOFT_TIME);
    if (chute.landed !== undefined) pose.alpha *= Math.max(0, 1 - (time - chute.landed) / SOFT_TIME);
    return pose;
  }
  const open = Math.min(1, age / OPEN_TIME);
  if (open < 1) {
    // Past its size and back, as the air fills it
    const filled = 1 + 2.2 * (open - 1) ** 3 + 1.2 * (open - 1) ** 2;
    pose.wide = 0.16 + 0.84 * filled;
    pose.high = 1.5 - 0.5 * ease(open);
    pose.reach = 0.8 + 0.2 * ease(open);
  }
  const phase = id * 2.4;
  const settled = Math.min(1, age / 0.4);
  const breath = BREATH * settled * Math.sin((2 * Math.PI * age) / BREATH_SECONDS + phase);
  pose.wide *= 1 + breath;
  pose.high *= 1 - 1.4 * breath;
  const sway =
    SWAY *
    settled *
    (Math.sin((2 * Math.PI * age) / SWAY_SECONDS + phase) + 0.3 * Math.sin((2 * Math.PI * age) / 0.62 + phase * 1.7));
  pose.lean = LEAN_MOST * Math.tanh(wind / LEAN_WIND) * ease(open) + sway;
  if (chute.landed !== undefined) {
    const pulled = Math.min(1, (time - chute.landed) / PULL_TIME);
    pose.lean *= 1 - ease(pulled);
    pose.reach *= 1 - pulled ** 1.5;
    pose.wide *= 1 - 0.88 * ease(Math.min(1, pulled * 1.25));
    // The cloth stands up as it is drawn together, and is flat when it goes in
    pose.high *=
      1 + 0.5 * Math.sin(Math.PI * Math.min(1, pulled * 1.4)) - 0.75 * ease(Math.max(0, (pulled - 0.6) / 0.4));
    pose.alpha = 1 - Math.max(0, (pulled - 0.85) / 0.15);
  }
  return pose;
}

/** How large a pixel of the field is on a canvas, in steps of a hundredth so that the pictures are found again. */
function sizeOn(context: CanvasRenderingContext2D) {
  const { a, b } = context.getTransform();
  return Math.max(0.5, Math.round(Math.hypot(a, b) * 100) / 100);
}

/**
 * Where the lines meet the hem, against the middle of the hem: to the right, down, and whether on the far side. One
 * from each seam all the way round, where the original has three: our own.
 */
export function lineEnds(): { x: number; y: number; far: boolean }[] {
  const rim = RADIUS * Math.sin(SKIRT);
  return Array.from({ length: 2 * GORES }, (_, k) => {
    const phi = -Math.PI / 2 + (k * Math.PI) / GORES;
    return { x: rim * Math.sin(phi), y: -rim * Math.cos(phi) * Math.sin(TILT), far: Math.cos(phi) < -1e-9 };
  });
}

/** How thick a line is, in pixels of the field. */
const LINE = 0.32;

/**
 * Draws the parachute of a tank: the lines from the top of the tank to the hem, and the canopy over the far ones.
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
  pose: Pose = STILL,
  sky?: Sky
) {
  if (pose.alpha <= 0) return;
  const scale = sizeOn(context);
  const made = picture(color, scale, sky);
  const hang = (PARACHUTE_HEIGHT - CANOPY_HEIGHT) * pose.reach;
  const ends = lineEnds().map((end) => ({ ...end, x: end.x * pose.wide, y: end.y * pose.high - hang }));
  context.save();
  context.translate(x, y);
  context.rotate(pose.lean);
  context.globalAlpha *= pose.alpha;
  context.lineCap = "round";
  const lines = (far: boolean) => {
    // A thin dark line under each, so that it is seen on a light sky too
    for (const [stroke, width] of [
      [`rgba(20, 24, 34, ${far ? 0.1 : 0.22})`, LINE + 0.4],
      [`rgba(226, 226, 216, ${far ? 0.45 : 0.9})`, LINE]
    ] as const) {
      context.strokeStyle = stroke;
      context.lineWidth = Math.max(width, 0.7 / scale);
      context.beginPath();
      for (const end of ends) {
        if (end.far !== far) continue;
        context.moveTo(0, 0);
        context.lineTo(end.x, end.y);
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
