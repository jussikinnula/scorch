/*
 * The weapons in flight as pictures of what they are (issue 374), in place of the same white dot for all. The shapes are
 * in projectileShapes.ts. Each is painted once for a size and a direction, with the light always from above, and then
 * only placed. Which way a projectile flies is worked out from the places it was told at; the flight, the hit and the
 * damage know nothing of this.
 */
import { onPicturesLost } from "../lostPictures";
import { BombIcon, SHOTS_INTERVAL, ShotState } from "../../shared/protocol";
import { findWeapon } from "../../shared/weapons";
import { funkyIndex } from "./fireFilm";
import type { ShapeAsked, ShapePainted } from "./projectile.worker";
import { keptOf } from "../kept";
import { CASE, Kind, Rgb, Shape, shapeOf, Surface } from "../projectileShapes";

type Way = { x: number; y: number };

/** What is kept of a projectile while it flies. */
export interface Flight {
  /** The direction it had at the telling before and at the latest one, in radians, y down. */
  from: number;
  to: number;
  /** How far it has turned over, in radians, as a ball does along its way. */
  turned: number;
  turning: number;
  /** A warhead of a weapon that has split. */
  warhead: boolean;
  /** Since when it has been on the ground, on the clock of the field. */
  landed?: number;
}

export interface Flights {
  of: Map<number, Flight>;
  /** When the latest telling that was followed was. */
  at: number;
  /** The cases of the MIRVs that have just opened. */
  cases: { x: number; y: number; angle: number; speed: Way; at: number }[];
}
export const noFlights = (): Flights => ({ of: new Map(), at: -Infinity, cases: [] });

/** How long the two halves of the case of a MIRV are seen as they fall away, in milliseconds. */
export const CASE_TIME = 650;
const FULL = 2 * Math.PI;
/** The shortest way round from one direction to another. */
const round = (from: number, to: number) => {
  const turn = (((to - from) % FULL) + FULL + Math.PI) % FULL;
  return turn - Math.PI;
};

/**
 * Follows the projectiles from one telling of the server to the next: which way each flies, and which are the warheads
 * of a weapon that has split. The server does not tell that: two or more new ones of the same weapon and the same
 * player at once are warheads, and so is the one they came from.
 *
 * @param barrelOf The direction of the barrel of a player, for a projectile that has only been told once.
 */
export function followFlights(
  flights: Flights,
  action: { shots: ShotState[]; previous: ShotState[]; at: number },
  barrelOf: (owner: number) => number | undefined,
  fieldWidth: number
) {
  if (action.at === flights.at) return;
  flights.at = action.at;
  const { shots, previous, at } = action;
  for (const id of [...flights.of.keys()]) if (!shots.some((shot) => shot.id === id)) flights.of.delete(id);

  for (const shot of shots) {
    const before = previous.find(({ id }) => id === shot.id);
    // One that was not there at the last telling is a new one, also if it has the number of an older one
    const was = before && flights.of.get(shot.id);
    let to = was?.to;
    let gone = 0;
    if (before) {
      const [dx, dy] = [shot.x - before.x, shot.y - before.y];
      // What comes in from the other side of the field flies on as it did
      if (Math.abs(dx) < fieldWidth / 2) {
        gone = Math.hypot(dx, dy);
        if (gone > 0.5) to = Math.atan2(dy, dx);
        if (dx < 0) gone = -gone;
      }
    }
    const near = to === undefined ? nearest(flights, previous, shot) : undefined;
    to ??= near?.to ?? barrelOf(shot.owner) ?? -Math.PI / 2;
    flights.of.set(shot.id, {
      from: was?.to ?? to,
      to,
      turned: was ? was.turned + was.turning : 0,
      turning: gone,
      warhead: was?.warhead ?? near?.warhead ?? false,
      landed: shot.landed ? (was?.landed ?? at) : undefined
    });
  }

  // What has split since the last telling
  const fresh = shots.filter(
    (shot) => findWeapon(shot.weapon)?.kind === "mirv" && !previous.some(({ id }) => id === shot.id)
  );
  for (const shot of fresh) {
    const own = (other: ShotState) => other.weapon === shot.weapon && other.owner === shot.owner;
    const together = fresh.filter(own);
    if (together.length < 2 || together[0] !== shot) continue;
    for (const each of together) flights.of.get(each.id)!.warhead = true;
    const whole = shots
      .filter((other) => own(other) && !fresh.includes(other) && !flights.of.get(other.id)!.warhead)
      .sort((a, b) => Math.hypot(a.x - shot.x, a.y - shot.y) - Math.hypot(b.x - shot.x, b.y - shot.y))[0];
    if (!whole) continue;
    const flight = flights.of.get(whole.id)!;
    flight.warhead = true;
    const before = previous.find(({ id }) => id === whole.id)!;
    const seconds = SHOTS_INTERVAL / 1000;
    flights.cases.push({
      x: whole.x,
      y: whole.y,
      angle: flight.to,
      speed: { x: (whole.x - before.x) / seconds, y: (whole.y - before.y) / seconds },
      at
    });
  }
}

/** The flight of the projectile that a new one came from: the nearest of the same weapon and player. */
function nearest(flights: Flights, previous: ShotState[], shot: ShotState): Flight | undefined {
  let found: Flight | undefined;
  let least = 120;
  for (const other of previous) {
    const distance = Math.hypot(other.x - shot.x, other.y - shot.y);
    if (other.weapon !== shot.weapon || other.owner !== shot.owner || distance > least) continue;
    const flight = flights.of.get(other.id);
    if (flight) [found, least] = [flight, distance];
  }
  return found;
}

/** Which way a projectile points right now: it turns evenly from its last direction to the new one. */
export function headingOf(flight: Flight, at: number, now: number) {
  const progress = Math.min(1, Math.max(0, (now - at) / SHOTS_INTERVAL));
  return flight.from + round(flight.from, flight.to) * progress;
}

// Painting

const light = (() => {
  const [x, y, z] = [-0.3, -0.8, 0.52];
  const size = Math.hypot(x, y, z);
  return { x: x / size, y: y / size, z: z / size };
})();

/** The colour of a surface under the light, for a shape that is turned by an angle. */
function lit({ nx: sx, ny: sy, nz, color, gloss, glow }: Surface, cos: number, sin: number, out: Float64Array) {
  const nx = sx * cos - sy * sin;
  const ny = sx * sin + sy * cos;
  const toward = nx * light.x + ny * light.y + nz * light.z;
  // The sky from above, a little light from the ground, and darker towards the edge
  const sky = 0.3 + 0.95 * Math.max(0, toward) + 0.12 * Math.max(0, ny) + 0.1 * (1 - nz) * Math.max(0, -ny);
  const half = 2 * toward * nz - light.z;
  const gleam = gloss * 170 * Math.pow(Math.max(0, half), 14) + gloss * 40 * Math.pow(Math.max(0, toward), 6);
  const shade = Math.max(sky, glow * 1.1);
  for (let i = 0; i < 3; i++) out[i] = color[i] * shade + gleam;
}

interface Picture {
  canvas: HTMLCanvasElement;
  /** Where the point of the projectile is on it, and how many of its pixels a pixel of the field is. */
  x: number;
  y: number;
  scale: number;
}

/**
 * The pixels of a shape turned by an angle: red, green, blue and alpha, and where its point is on them.
 *
 * @param fine How many points across a pixel its colour is taken from: more where the pixels are few.
 */
export function paintShape(shape: Shape, angle: number, phase: number, scale: number, fine = scale < 2.5 ? 3 : 2) {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const { back, ahead, half } = shape;
  // The corners of the box of the shape, turned, with room for the edge
  const edge = 0.5 + 1 / scale;
  const corners = [-back, ahead].flatMap((x) => [-half, half].map((y) => [x * cos - y * sin, x * sin + y * cos]));
  const left = Math.floor((Math.min(...corners.map(([x]) => x)) - edge) * scale);
  const top = Math.floor((Math.min(...corners.map(([, y]) => y)) - edge) * scale);
  const wide = Math.max(1, Math.ceil((Math.max(...corners.map(([x]) => x)) + edge) * scale) - left);
  const high = Math.max(1, Math.ceil((Math.max(...corners.map(([, y]) => y)) + edge) * scale) - top);
  const values = new Uint8ClampedArray(wide * high * 4);
  const cover = new Float32Array(wide * high);
  const color = new Float64Array(3);
  const parts = [...shape.parts].reverse();
  for (let row = 0; row < high; row++) {
    for (let column = 0; column < wide; column++) {
      let [r, g, b, n] = [0, 0, 0, 0];
      for (let i = 0; i < fine * fine; i++) {
        const px = (left + column + ((i % fine) + 0.5) / fine) / scale;
        const py = (top + row + (Math.floor(i / fine) + 0.5) / fine) / scale;
        const x = px * cos + py * sin;
        const y = -px * sin + py * cos;
        if (x < -back - 0.5 || x > ahead + 0.5 || y < -half - 0.5 || y > half + 0.5) continue;
        let surface: Surface | null = null;
        for (const part of parts) if ((surface = part(x, y, phase))) break;
        if (!surface) continue;
        lit(surface, cos, sin, color);
        r += color[0];
        g += color[1];
        b += color[2];
        n++;
      }
      if (n === 0) continue;
      const at = row * wide + column;
      cover[at] = n / (fine * fine);
      values.set([r / n, g / n, b / n, 255 * cover[at]], at * 4);
    }
  }
  outline(values, cover, wide, high, scale);
  return { values, wide, high, left, top };
}

/** How dark the edge around a picture is (0 to 255), and how strong. */
const EDGE = { tone: 12, strength: 0.5 };
/** A soft dark edge around a picture, so that it is seen over every sky. */
function outline(values: Uint8ClampedArray, cover: Float32Array, wide: number, high: number, scale: number) {
  const reach = Math.max(0.8, 0.35 * scale);
  const around = Math.ceil(reach);
  for (let row = 0; row < high; row++) {
    for (let column = 0; column < wide; column++) {
      const at = row * wide + column;
      if (cover[at] >= 1) continue;
      let most = 0;
      for (let dy = -around; dy <= around; dy++) {
        for (let dx = -around; dx <= around; dx++) {
          const [x, y] = [column + dx, row + dy];
          if (x < 0 || y < 0 || x >= wide || y >= high) continue;
          const near = Math.min(1, Math.max(0, reach + 0.5 - Math.hypot(dx, dy)));
          most = Math.max(most, near * cover[y * wide + x]);
        }
      }
      const own = cover[at];
      const under = most * EDGE.strength * (1 - own);
      const alpha = own + under;
      if (alpha <= 0) continue;
      for (let i = 0; i < 3; i++) values[at * 4 + i] = (values[at * 4 + i] * own + EDGE.tone * under) / alpha;
      values[at * 4 + 3] = 255 * alpha;
    }
  }
}

/** Into how many directions a turn is cut: between two of them a picture is turned as it is placed. */
export const WAYS = 48;
/** The direction of each of them, in radians. */
export const wayAngle = (index: number) => (index * FULL) / WAYS;
/**
 * How many pictures are kept at the most. They are small, and a flight needs about twenty. Beyond it the ones used
 * the longest ago are let go, never those in flight, and the shape of one that is let go is painted beside the page
 * again when it is next fired.
 */
const KEPT = 2500;
const pictures = keptOf<string, Picture | null>(KEPT);
onPicturesLost(() => pictures.clear());

function toCanvas(values: Uint8ClampedArray, wide: number, high: number) {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [wide, high];
  const context = canvas.getContext("2d");
  if (!context || typeof ImageData === "undefined") return null;
  const image = new ImageData(wide, high);
  image.data.set(values);
  context.putImageData(image, 0, 0);
  return canvas;
}

function kept(key: string, make: () => Picture | null) {
  let picture = pictures.get(key);
  if (picture === undefined) {
    picture = make();
    pictures.set(key, picture);
  }
  return picture;
}

/** The name a picture of a shape is kept under. */
const pictureKey = (key: string, scale: number, index: number, phase: number) => `${key}|${scale}|${index}|${phase}`;
/** The name all the pictures of a shape at a size are asked for under. */
const shapeKey = (key: string, scale: number) => `${key}|${scale}`;

/**
 * The worker that paints the pictures of the shapes beside the page (projectile.worker.ts), the shapes it was asked
 * for, and the pixels it has painted that were not needed yet. A projectile needs a new picture for each direction it
 * turns to, and on a slow screen ten in flight paint for a good part of every frame (issue 508). A picture that is
 * needed before the worker has made it is painted by the page, as all of them are where there is no worker. `done`
 * are the shapes it has painted all the pictures of: when one of those is needed and is no longer there, because it
 * was let go after a long while unused, the shape is asked for again.
 */
let painter: Worker | null | undefined;
const asked = new Set<string>();
const done = new Set<string>();
const beside = new Map<string, ShapePainted>();

function painterOf() {
  if (painter !== undefined) return painter;
  painter = null;
  if (typeof Worker === "undefined") return null;
  try {
    const worker = new Worker(new URL("./projectile.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<ShapePainted>) => {
      const name = pictureKey(data.key, data.scale, data.index, data.phase);
      if (data.last) done.add(shapeKey(data.key, data.scale));
      if (pictures.has(name)) return;
      if (beside.size >= KEPT) beside.clear();
      beside.set(name, data);
    };
    worker.onerror = () => {
      painter = null;
      worker.terminate();
    };
    painter = worker;
  } catch {
    painter = null;
  }
  return painter;
}

/** Has all the pictures of a shape at a size painted beside the page, once, where that can be. */
function paintAhead(key: string, weapon: string | null, kind: Kind, scale: number) {
  const name = shapeKey(key, scale);
  if (asked.has(name)) return;
  if (asked.size > 200) {
    asked.clear();
    done.clear();
  }
  asked.add(name);
  painterOf()?.postMessage({ key, weapon, kind, scale } satisfies ShapeAsked);
}

const shapes = new Map<string, Shape | null>();
/** The shape of one of the projectiles of a weapon, made once, and for the bombs of a Funky Bomb once for each hue. */
export function shapeFor(weapon: string, kind: Kind) {
  const key = `${weapon}|${typeof kind === "object" ? funkyIndex(kind.part) : kind}`;
  let shape = shapes.get(key);
  if (shape === undefined) shapes.set(key, (shape = shapeOf(weapon, kind)));
  return { key, shape };
}

/** Places a picture at a point of the field, turned by an angle and as many times its size. */
function place(context: CanvasRenderingContext2D, picture: Picture, x: number, y: number, turn: number, size: number) {
  context.save();
  context.translate(x, y);
  if (turn) context.rotate(turn);
  context.scale(size / picture.scale, size / picture.scale);
  context.drawImage(picture.canvas, -picture.x, -picture.y);
  context.restore();
}

/** The picture of a shape for a direction, and how much it is still to be turned. */
function pictureOf(
  key: string,
  shape: Shape,
  angle: number,
  phase: number,
  scale: number
): { picture: Picture | null; rest: number } {
  const way = Math.round((angle / FULL) * WAYS);
  const index = ((way % WAYS) + WAYS) % WAYS;
  const name = pictureKey(key, scale, index, phase);
  const rest = angle - (way * FULL) / WAYS;
  // Being painted beside the page and not there yet: a coarse one stands in for it until it is
  const coarse = roughScale(scale);
  const all = shapeKey(key, scale);
  if (painter && coarse < scale && asked.has(all) && !done.has(all) && !pictures.has(name) && !beside.has(name)) {
    const rough = kept(`rough|${name}`, () => pictured(paintShape(shape, wayAngle(index), phase, coarse, 2), coarse));
    return { picture: rough, rest };
  }
  const picture = kept(name, () => {
    // Painted beside the page already, or else now
    const made = beside.get(name);
    beside.delete(name);
    // Painted beside the page once and let go since: the next frame asks for the pictures of the shape again
    if (!made && done.delete(all)) asked.delete(all);
    return pictured(made ?? paintShape(shape, wayAngle(index), phase, scale), scale);
  });
  return { picture, rest };
}

/**
 * The size a picture is painted in on the page while the worker paints the real one: a third across, and so a ninth
 * of the pixels, but no coarser than a pixel of the field. Ten shots fired at once on a 4K screen each needed a picture
 * in the same frame, before the worker had any, and the page painted them in full (issue 508). It is seen for the few
 * frames that the worker takes, on what flies. Where a pixel of the field is less than two of the picture it is the
 * size itself, and the page paints the picture as it is: that would save little and show more.
 */
export const roughScale = (scale: number) => (scale < 2 ? scale : Math.max(1, scale / 3));

/** What was painted, as a picture to place. */
function pictured({ values, wide, high, left, top }: ReturnType<typeof paintShape>, scale: number): Picture | null {
  const canvas = toCanvas(values, wide, high);
  return canvas && { canvas, x: -left, y: -top, scale };
}

/** A round light that fades outwards, in a colour. */
function glowPicture([r, g, b]: Rgb): Picture | null {
  return kept(`glow|${r}|${g}|${b}`, () => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const context = canvas.getContext("2d");
    if (!context) return null;
    const fade = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [at, alpha] of [
      [0, 0.9],
      [0.25, 0.45],
      [0.6, 0.12],
      [1, 0]
    ])
      fade.addColorStop(at, `rgba(${r},${g},${b},${alpha})`);
    context.fillStyle = fade;
    context.fillRect(0, 0, 64, 64);
    return { canvas, x: 32, y: 32, scale: 32 };
  });
}

/** A tongue of flame that points to the left from its root: 1 long and 1 wide. */
function flamePicture(): Picture | null {
  return kept("flame", () => {
    const [wide, high] = [96, 48];
    const values = new Uint8ClampedArray(wide * high * 4);
    for (let row = 0; row < high; row++) {
      for (let column = 0; column < wide; column++) {
        const t = 1 - (column + 0.5) / wide;
        const across = Math.abs((row + 0.5) / high - 0.5) * 2;
        const half = Math.pow(1 - t, 0.75) * (0.62 + 0.75 * Math.sqrt(t)) * 0.82;
        const inside = half > 0 ? 1 - across / half : 0;
        if (inside <= 0) continue;
        const heat = inside * (1.15 - t);
        const alpha = Math.min(1, inside * 2.2) * Math.min(1, (1 - t) * 2.4);
        const [r, g, b] = [255, 90 + 190 * heat, 20 + 230 * Math.max(0, heat - 0.35)];
        values.set([r, g, b, 255 * alpha], (row * wide + column) * 4);
      }
    }
    const canvas = toCanvas(values, wide, high);
    return canvas && { canvas, x: wide, y: high / 2, scale: wide };
  });
}

/** How many times the size of their shapes the projectiles are drawn: a Missile is 12 pixels of the field long. */
export const PROJECTILE_SIZE = 0.75;
/** Between which sizes the pictures grow on a small screen, and from how small a field on. Our own values. */
const SMALL_FIELD = 0.75;
export const GROWTH_MOST = 2.2;

/**
 * How many times the size of their shapes the projectiles are drawn by the Bomb Icon, or null when they are not drawn
 * as pictures: only Big has them, as Small is a dot that does not tell the weapon. They are larger on a small field, so
 * that a missile can be told from a nuke on a phone.
 *
 * @param cssPixel How many pixels of the field a pixel of the page is.
 */
export function pictureSize(icon: BombIcon, cssPixel: number) {
  if (icon !== "big") return null;
  return PROJECTILE_SIZE * Math.min(GROWTH_MOST, Math.max(1, SMALL_FIELD * cssPixel));
}

/** Which of the projectiles of a weapon one is, as the shapes know them. */
const kindOf = (shot: ShotState, flight: Flight): Kind =>
  shot.part !== undefined ? { part: shot.part } : flight.warhead ? "warhead" : "whole";

/** Whether a projectile has a picture. The tracers have none, and stay a dot. */
export const isPictured = (shot: ShotState, flight: Flight) =>
  shapeFor(shot.weapon, kindOf(shot, flight)).shape !== null;

/** The height a roller is told at over the ground it rolls on (ROLLER_HEIGHT in shared/sim/shots.ts). */
const ROLLS_AT = 3;

export interface ProjectileView {
  /** The time of the last telling and the clock of the field, in milliseconds. */
  at: number;
  now: number;
  /** How many pixels of the canvas a pixel of the field is. */
  scale: number;
  /** How many times the size of their shapes they are drawn (pictureSize). */
  size: number;
  soft: boolean;
}

/**
 * Draws a projectile as its picture. False when it has none, and is to be a dot: the tracers.
 */
export function drawProjectile(
  context: CanvasRenderingContext2D,
  shot: ShotState,
  flight: Flight,
  { at, now, scale, size: usual, soft }: ProjectileView
): boolean {
  const weapon = findWeapon(shot.weapon);
  const { key, shape } = shapeFor(shot.weapon, kindOf(shot, flight));
  if (!shape) return false;
  // What has spilled or pours out is seen by itself: nothing flies any more
  if (shot.landed && (weapon?.kind === "napalm" || weapon?.kind === "liquid")) return true;

  const digs = !!shot.landed && (weapon?.kind === "digger" || weapon?.kind === "sandhog");
  const size = usual * (digs ? 0.6 : 1);
  const progress = Math.min(1, Math.max(0, (now - at) / SHOTS_INTERVAL));
  const heading = headingOf(flight, at, now);
  const { x } = shot;
  let { y } = shot;
  if (shot.landed && weapon?.kind === "roller") {
    // A ball that is larger than the server knows rolls on the ground, not in it
    const settled = Math.min(1, (now - (flight.landed ?? now)) / 80);
    y -= (shape.half * size - ROLLS_AT) * settled;
  }
  // A picture is painted for a size in steps, not anew for each pixel that a window grows by
  const sharp = Math.max(0.5, Math.ceil(scale * size * 4) / 4);
  const turned = (flight.turned + flight.turning * progress) / (shot.landed ? shape.half * size : 45);
  const angle = shape.tumbles ? turned : heading;

  const glows = shape.light;
  if (glows) {
    const picture = glowPicture(glows.color);
    const breath = soft ? 1 : 0.9 + 0.1 * Math.sin(now / 45 + shot.id);
    if (picture) {
      const alpha = context.globalAlpha;
      context.globalAlpha = alpha * glows.strength * breath;
      context.globalCompositeOperation = "lighter";
      const [gx, gy] = [x + Math.cos(angle) * glows.x * size, y + Math.sin(angle) * glows.x * size];
      place(context, picture, gx, gy, 0, glows.reach * size);
      context.globalCompositeOperation = "source-over";
      context.globalAlpha = alpha;
    }
  }
  if (shape.flame && !shot.landed) {
    const { x: root, width, length } = shape.flame;
    const flicker = soft ? 1 : 0.85 + 0.2 * Math.sin(now / 23 + shot.id * 2) + 0.12 * Math.sin(now / 11 + shot.id);
    const [fx, fy] = [x + Math.cos(heading) * root * size, y + Math.sin(heading) * root * size];
    const light = glowPicture([255, 170, 80]);
    if (light) {
      context.globalAlpha = 0.5 * flicker;
      context.globalCompositeOperation = "lighter";
      place(context, light, fx - Math.cos(heading) * 2, fy - Math.sin(heading) * 2, 0, width * 2.6 * size);
      context.globalCompositeOperation = "source-over";
      context.globalAlpha = 1;
    }
    const picture = flamePicture();
    if (picture) {
      const long = length * flicker * size;
      context.save();
      context.translate(fx, fy);
      context.rotate(heading);
      context.scale(long / picture.scale, (width * 1.15 * size * 2) / picture.scale);
      context.drawImage(picture.canvas, -picture.x, -picture.y);
      context.restore();
    }
  }

  const phases = shape.phases;
  const phase = phases && !soft ? (Math.floor(now / 35) % phases) / phases : 0;
  paintAhead(key, shot.weapon, kindOf(shot, flight), sharp);
  const { picture, rest } = pictureOf(key, shape, angle, phase, sharp);
  if (!picture) return false;
  place(context, picture, x, y, rest, size);
  return true;
}

/** The two halves of the case of a MIRV that has opened: they fall away, turning over, and fade. */
export function drawCases(
  context: CanvasRenderingContext2D,
  flights: Flights,
  { now, scale, size }: Omit<ProjectileView, "at" | "soft">
) {
  flights.cases = flights.cases.filter((each) => now - each.at < CASE_TIME);
  const sharp = Math.max(0.5, Math.ceil(scale * size * 4) / 4);
  if (flights.cases.length > 0) paintAhead("case", null, "whole", sharp);
  for (const { x, y, angle, speed, at } of flights.cases) {
    const t = Math.max(0, now - at) / 1000;
    for (const side of [-1, 1]) {
      const [ox, oy] = [-Math.sin(angle) * side, Math.cos(angle) * side];
      const turn = angle + (side === 1 ? Math.PI : 0) + side * t * 7;
      const { picture, rest } = pictureOf("case", CASE, turn, 0, sharp);
      if (!picture) continue;
      context.globalAlpha = Math.min(1, (2 * (CASE_TIME / 1000 - t)) / (CASE_TIME / 1000));
      const px = x + speed.x * t * 0.55 + ox * (2 + 42 * t);
      const py = y + speed.y * t * 0.55 + oy * (2 + 42 * t) + 130 * t * t;
      place(context, picture, px, py, rest, size);
    }
    context.globalAlpha = 1;
  }
}
