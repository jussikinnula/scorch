/*
 * The weapons in flight as pictures of what they are (issue 374), in place of the same white dot for all. The shapes are
 * in projectileShapes.ts. Each is painted once for a size and a direction, with the light always from above, and then
 * only placed. Which way a projectile flies is worked out from the places it was told at; the flight, the hit and the
 * damage know nothing of this.
 */
import { SHOTS_INTERVAL, ShotState } from "../../shared/protocol";
import { findWeapon } from "../../shared/weapons";
import { FINE_ICONS } from "../fineIcons";
import { CASE, Humour, Rgb, Shape, shapeOf, ShapeOptions, Surface } from "../projectileShapes";

/** How the shapes are painted: as lit metal, as a drawing with an edge, or as the icons of the shop. */
export type ProjectileStyle = "metal" | "drawn" | "shop";

/** The choices of the trial page. */
export interface ProjectileLook extends ShapeOptions {
  style: ProjectileStyle;
  /** How many times the size of the shapes. */
  size: number;
  humour: Humour;
  /** The flame behind what has an engine: none, a small one, or a large one that throws light. */
  fire: "none" | "small" | "glow";
  /** What Bomb Icon Small draws: the pictures at half the size, or the dot of now. */
  small: "half" | "dot";
}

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
function lit(surface: Surface, cos: number, sin: number, style: ProjectileStyle, out: Float64Array) {
  const { color, gloss, glow } = surface;
  const nx = surface.nx * cos - surface.ny * sin;
  const ny = surface.nx * sin + surface.ny * cos;
  const toward = nx * light.x + ny * light.y + surface.nz * light.z;
  let shade: number;
  let gleam = 0;
  if (style === "shop") shade = 1;
  else if (style === "drawn") {
    shade = toward > 0.82 ? 1.2 : toward > 0.18 ? 1 : 0.64;
    if (gloss > 0.5 && toward > 0.955) gleam = 110;
  } else {
    // The sky from above, a little light from the ground, and darker towards the edge
    shade = 0.3 + 0.95 * Math.max(0, toward) + 0.12 * Math.max(0, ny) + 0.1 * (1 - surface.nz) * Math.max(0, -ny);
    const half = 2 * toward * surface.nz - light.z;
    gleam = gloss * 170 * Math.pow(Math.max(0, half), 14) + gloss * 40 * Math.pow(Math.max(0, toward), 6);
  }
  shade = Math.max(shade, glow * 1.1);
  for (let i = 0; i < 3; i++) out[i] = color[i] * shade + gleam;
}

export interface Picture {
  canvas: HTMLCanvasElement;
  /** Where the point of the projectile is on it, and how many of its pixels a pixel of the field is. */
  x: number;
  y: number;
  scale: number;
}

/** The pixels of a shape turned by an angle: red, green, blue and alpha, and where its point is on them. */
export function paintShape(shape: Shape, angle: number, phase: number, scale: number, style: ProjectileStyle) {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const { back, ahead, half } = shape;
  // The corners of the box of the shape, turned, with room for the edge
  const edge = (style === "metal" ? 0.5 : 0.75) + 1 / scale;
  const corners = [-back, ahead].flatMap((x) => [-half, half].map((y) => [x * cos - y * sin, x * sin + y * cos]));
  const left = Math.floor((Math.min(...corners.map(([x]) => x)) - edge) * scale);
  const top = Math.floor((Math.min(...corners.map(([, y]) => y)) - edge) * scale);
  const wide = Math.max(1, Math.ceil((Math.max(...corners.map(([x]) => x)) + edge) * scale) - left);
  const high = Math.max(1, Math.ceil((Math.max(...corners.map(([, y]) => y)) + edge) * scale) - top);
  const fine = scale < 2.5 ? 3 : 2;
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
        lit(surface, cos, sin, style, color);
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
  outline(values, cover, wide, high, scale, style);
  return { values, wide, high, left, top };
}

/**
 * An edge around a picture, so that it is seen over every sky: a soft dark one around lit metal, a black line around a
 * drawing, and a light one around the black icons of the shop.
 */
function outline(
  values: Uint8ClampedArray,
  cover: Float32Array,
  wide: number,
  high: number,
  scale: number,
  style: ProjectileStyle
) {
  const reach = Math.max(0.8, (style === "metal" ? 0.35 : 0.6) * scale);
  const around = Math.ceil(reach);
  const tone = style === "shop" ? 245 : style === "metal" ? 12 : 18;
  const strength = style === "metal" ? 0.5 : 0.95;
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
      const under = most * strength * (1 - own);
      const alpha = own + under;
      if (alpha <= 0) continue;
      for (let i = 0; i < 3; i++) values[at * 4 + i] = (values[at * 4 + i] * own + tone * under) / alpha;
      values[at * 4 + 3] = 255 * alpha;
    }
  }
}

/** Into how many directions a turn is cut: between two of them a picture is turned as it is placed. */
export const WAYS = 48;
/** How many pictures are kept at the most. They are small, and a flight needs about twenty. */
const KEPT = 2500;
const pictures = new Map<string, Picture | null>();
/** How many pictures have been painted, for the trial page and the tests. */
export const painted = { count: 0, ms: 0 };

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
    if (pictures.size >= KEPT) pictures.clear();
    const from = performance.now();
    picture = make();
    painted.count++;
    painted.ms += performance.now() - from;
    pictures.set(key, picture);
  }
  return picture;
}

const shapes = new Map<string, Shape | null>();
type Kind = Parameters<typeof shapeOf>[2];
/** The shape of a weapon by the look, made once. */
function shapeFor(weapon: string, look: ShapeOptions, kind: Kind) {
  const key = `${weapon}|${look.humour}|${look.dirt}|${typeof kind === "object" ? kind.part % 6 : kind}`;
  let shape = shapes.get(key);
  if (shape === undefined) shapes.set(key, (shape = shapeOf(weapon, look, kind)));
  return { key, shape };
}

/**
 * The icons of the shop that are a picture of the thing itself, and how they fly: those that point stay along the
 * flight, and those that do not stay upright or turn over. The other icons are a drawing of what the weapon does.
 */
const ICONS: Record<string, "points" | "upright" | "turns"> = {
  "baby-missile": "points",
  missile: "points",
  "baby-nuke": "points",
  nuke: "points",
  "funky-bomb": "turns",
  "deaths-head": "upright",
  napalm: "upright",
  "hot-napalm": "upright",
  "baby-roller": "turns",
  roller: "turns",
  "heavy-roller": "turns",
  "riot-bomb": "turns",
  "heavy-riot-bomb": "turns",
  "dirt-clod": "turns",
  "dirt-ball": "turns",
  "ton-of-dirt": "turns",
  "liquid-dirt": "upright"
};
/** How many pixels of the field a pixel of an icon is in flight. In the original's size it would be two. */
const ICON_SIZE = 1.5;
/** The middle of an icon, around which it turns: that of its cell, but for a few that are drawn beside it. */
const ICON_MIDDLE: Record<string, readonly [number, number]> = {
  "baby-roller": [7, 6],
  roller: [8, 5],
  "heavy-roller": [7.5, 6],
  "riot-bomb": [8.5, 6.5],
  "heavy-riot-bomb": [8.5, 6.5],
  "dirt-clod": [7, 5],
  "ton-of-dirt": [7.5, 6.5]
};

/** An icon of the shop as a picture, with a light edge, so that its black is seen at night too. */
function paintIcon(weapon: string, scale: number): Picture | null {
  const s = scale * ICON_SIZE;
  const size = Math.ceil(19 * s);
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [size, size];
  const context = canvas.getContext("2d");
  if (!context || typeof Path2D === "undefined") return null;
  const [mx, my] = ICON_MIDDLE[weapon] ?? [7.5, 5.5];
  context.setTransform(s, 0, 0, s, size / 2 - mx * s, size / 2 - my * s);
  context.lineJoin = "round";
  for (const pass of ["edge", "icon"] as const) {
    for (const shape of FINE_ICONS[weapon]) {
      const path = new Path2D(shape.d);
      if (shape.fill) {
        context.fillStyle = shape.fill;
        context.strokeStyle = "#f5f5f0";
        context.lineWidth = 0.9;
        if (pass === "edge") context.stroke(path);
        else context.fill(path, "evenodd");
      }
      if (shape.stroke) {
        context.setLineDash(pass === "icon" && shape.dash ? shape.dash.split(" ").map(Number) : []);
        context.lineDashOffset = shape.offset ?? 0;
        context.strokeStyle = pass === "edge" ? "#f5f5f0" : shape.stroke;
        context.lineWidth = (shape.width ?? 1) + (pass === "edge" ? 0.9 : 0);
        context.stroke(path);
      }
    }
  }
  return { canvas, x: size / 2, y: size / 2, scale };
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
  scale: number,
  style: ProjectileStyle
): { picture: Picture | null; rest: number } {
  const way = Math.round((angle / FULL) * WAYS);
  const index = ((way % WAYS) + WAYS) % WAYS;
  const picture = kept(`${key}|${style}|${scale}|${index}|${phase}`, () => {
    const { values, wide, high, left, top } = paintShape(shape, (index * FULL) / WAYS, phase, scale, style);
    const canvas = toCanvas(values, wide, high);
    return canvas && { canvas, x: -left, y: -top, scale };
  });
  return { picture, rest: angle - (way * FULL) / WAYS };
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
function flamePicture(style: ProjectileStyle): Picture | null {
  return kept(`flame|${style === "metal"}`, () => {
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
        let alpha = Math.min(1, inside * 2.2) * Math.min(1, (1 - t) * 2.4);
        let [r, g, b] = [255, 90 + 190 * heat, 20 + 230 * Math.max(0, heat - 0.35)];
        if (style !== "metal") {
          // A drawn flame: yellow in red, with an edge
          [r, g, b] = heat > 0.42 ? [255, 226, 90] : [240, 80, 24];
          alpha = Math.min(1, inside * 9);
        }
        values.set([r, g, b, 255 * alpha], (row * wide + column) * 4);
      }
    }
    const canvas = toCanvas(values, wide, high);
    return canvas && { canvas, x: wide, y: high / 2, scale: wide };
  });
}

/** Between which sizes the pictures grow on a small screen, and from how small a field on. Our own values. */
export const SMALL_FIELD = 0.75;
export const GROWTH_MOST = 2.2;
/**
 * How many times larger than usual the projectiles are drawn on a small field, so that a missile can be told from a
 * nuke on a phone.
 *
 * @param cssPixel How many pixels of the field a pixel of the page is.
 */
export const projectileGrowth = (cssPixel: number) => Math.min(GROWTH_MOST, Math.max(1, SMALL_FIELD * cssPixel));

/** Which of the projectiles of a weapon one is, as the shapes know them. */
const kindOf = (shot: ShotState, flight: Flight): Kind =>
  shot.part !== undefined ? { part: shot.part } : flight.warhead ? "warhead" : "whole";

/**
 * Where the tail of a projectile starts: behind it, so that the colour of its player is seen and not covered by it.
 * That of what is round starts in its middle.
 */
export function tailOf(shot: ShotState, flight: Flight, { look, at, now, growth }: ProjectileView): Way {
  const { shape } = shapeFor(shot.weapon, look, kindOf(shot, flight));
  const icon = look.style === "shop" && ICONS[shot.weapon] && ICONS[shot.weapon] !== "points";
  if (!shape || shape.tumbles || icon) return { x: shot.x, y: shot.y };
  const back = shape.back * 0.9 * look.size * growth;
  const heading = headingOf(flight, at, now);
  return { x: shot.x - Math.cos(heading) * back, y: shot.y - Math.sin(heading) * back };
}

/** Whether a projectile has a picture. The tracers have none, and stay a dot. */
export const isPictured = (shot: ShotState, flight: Flight, look: ProjectileLook) =>
  shapeFor(shot.weapon, look, kindOf(shot, flight)).shape !== null;

/** The height a roller is told at over the ground it rolls on (ROLLER_HEIGHT in shared/sim/shots.ts). */
const ROLLS_AT = 3;

export interface ProjectileView {
  look: ProjectileLook;
  /** The time of the last telling and the clock of the field, in milliseconds. */
  at: number;
  now: number;
  /** How many pixels of the canvas a pixel of the field is, and how many times the usual size they are drawn. */
  scale: number;
  growth: number;
  soft: boolean;
}

/**
 * Draws a projectile as its picture. False when it has none, and is to be a dot: the tracers.
 */
export function drawProjectile(
  context: CanvasRenderingContext2D,
  shot: ShotState,
  flight: Flight,
  { look, at, now, scale, growth, soft }: ProjectileView
): boolean {
  const weapon = findWeapon(shot.weapon);
  const kind = kindOf(shot, flight);
  const { key, shape } = shapeFor(shot.weapon, look, kind);
  if (!shape) return false;
  // What has spilled or pours out is seen by itself: nothing flies any more
  if (shot.landed && (weapon?.kind === "napalm" || weapon?.kind === "liquid")) return true;

  const digs = !!shot.landed && (weapon?.kind === "digger" || weapon?.kind === "sandhog");
  const size = growth * look.size * (digs ? 0.6 : 1);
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

  // Brown missiles are asked for in place of the lumps that the shop shows
  const shown = look.style === "shop" && kind === "whole" ? ICONS[shot.weapon] : undefined;
  const icon = look.dirt === "missile" && (weapon?.kind === "dirt" || weapon?.kind === "liquid") ? undefined : shown;

  const glows = shape.light;
  if (glows && look.style !== "shop") {
    const picture = glowPicture(glows.color);
    const breath = soft ? 1 : 0.9 + 0.1 * Math.sin(now / 45 + shot.id);
    if (picture) {
      const alpha = context.globalAlpha;
      context.globalAlpha = alpha * glows.strength * (look.fire === "glow" ? 1 : 0.6) * breath;
      context.globalCompositeOperation = "lighter";
      const [gx, gy] = [x + Math.cos(angle) * glows.x * size, y + Math.sin(angle) * glows.x * size];
      place(context, picture, gx, gy, 0, glows.reach * size);
      context.globalCompositeOperation = "source-over";
      context.globalAlpha = alpha;
    }
  }
  if (shape.flame && look.fire !== "none" && !shot.landed && (!icon || icon === "points")) {
    const { x: root, width, length } = shape.flame;
    const large = look.fire === "glow";
    const flicker = soft ? 1 : 0.85 + 0.2 * Math.sin(now / 23 + shot.id * 2) + 0.12 * Math.sin(now / 11 + shot.id);
    const [fx, fy] = [x + Math.cos(heading) * root * size, y + Math.sin(heading) * root * size];
    const light = large && look.style !== "shop" && glowPicture([255, 170, 80]);
    if (light) {
      context.globalAlpha = 0.5 * flicker;
      context.globalCompositeOperation = "lighter";
      place(context, light, fx - Math.cos(heading) * 2, fy - Math.sin(heading) * 2, 0, width * 2.6 * size);
      context.globalCompositeOperation = "source-over";
      context.globalAlpha = 1;
    }
    const picture = flamePicture(look.style);
    if (picture) {
      const long = length * (large ? 1 : 0.6) * flicker * size;
      context.save();
      context.translate(fx, fy);
      context.rotate(heading);
      context.scale(long / picture.scale, (width * 1.15 * size * 2) / picture.scale);
      context.drawImage(picture.canvas, -picture.x, -picture.y);
      context.restore();
    }
  }

  if (icon) {
    const picture = kept(`icon|${shot.weapon}|${sharp}`, () => paintIcon(shot.weapon, sharp));
    if (!picture) return false;
    // The nose of an icon that points is 4.5 of its pixels ahead of its middle
    const ahead = icon === "points" ? 4.6 * ICON_SIZE * size : 0;
    const turn = icon === "points" ? heading : icon === "turns" ? turned : 0;
    place(context, picture, x - Math.cos(heading) * ahead, y - Math.sin(heading) * ahead, turn, size);
    return true;
  }
  const phases = shape.phases;
  const phase = phases && !soft ? (Math.floor(now / 35) % phases) / phases : 0;
  const { picture, rest } = pictureOf(key, shape, angle, phase, sharp, look.style);
  if (!picture) return false;
  place(context, picture, x, y, rest, size);
  return true;
}

/** The two halves of the case of a MIRV that has opened: they fall away, turning over, and fade. */
export function drawCases(
  context: CanvasRenderingContext2D,
  flights: Flights,
  { look, now, scale, growth }: Omit<ProjectileView, "at" | "soft">
) {
  flights.cases = flights.cases.filter((each) => now - each.at < CASE_TIME);
  const size = growth * look.size;
  const sharp = Math.max(0.5, Math.ceil(scale * size * 4) / 4);
  for (const { x, y, angle, speed, at } of flights.cases) {
    const t = Math.max(0, now - at) / 1000;
    for (const side of [-1, 1]) {
      const [ox, oy] = [-Math.sin(angle) * side, Math.cos(angle) * side];
      const turn = angle + (side === 1 ? Math.PI : 0) + side * t * 7;
      const { picture, rest } = pictureOf("case", CASE, turn, 0, sharp, look.style);
      if (!picture) continue;
      context.globalAlpha = Math.min(1, (2 * (CASE_TIME / 1000 - t)) / (CASE_TIME / 1000));
      const px = x + speed.x * t * 0.55 + ox * (2 + 42 * t);
      const py = y + speed.y * t * 0.55 + oy * (2 + 42 * t) + 130 * t * t;
      place(context, picture, px, py, rest, size);
    }
    context.globalAlpha = 1;
  }
}

/**
 * Draws a weapon in flight by itself, e.g. beside its name: pointing the way told, with its nose or middle at the
 * point.
 */
export function drawWeapon(
  context: CanvasRenderingContext2D,
  weapon: string,
  x: number,
  y: number,
  heading: number,
  view: Omit<ProjectileView, "at">,
  kind: { warhead?: boolean; part?: number } = {}
) {
  const flight: Flight = { from: heading, to: heading, turned: heading * 45, turning: 0, warhead: !!kind.warhead };
  const shot: ShotState = { id: 1, owner: 0, weapon, x, y, ...(kind.part === undefined ? {} : { part: kind.part }) };
  return drawProjectile(context, shot, flight, { ...view, at: view.now });
}
