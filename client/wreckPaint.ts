import { onPicturesLost } from "./lostPictures";
import { TankType } from "../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS } from "../shared/sim/field";
import {
  Allowance,
  DEEP,
  drawBarrel,
  isRough,
  lightAhead,
  lightSheet,
  linear,
  Lit,
  litColor,
  MATERIALS,
  noise,
  picture,
  shapeTank,
  Sheet,
  sizeOn
} from "./tankPaint";
import { keptOf } from "./kept";
import { Point, TANK_PLANS, TANK_SHAPES } from "./tanks";

/*
 * What is left of a tank that was destroyed (issue 299): the tank itself (tankPaint.ts), bent, torn and burnt, so that
 * each type is still told from the others. Our own, chosen on a trial page (PR 313). A wreck stays in the box of its tank.
 */

/** The three wrecks: burnt out but nearly whole, blown open, and fallen in. */
export type WreckLook = "burnt" | "open" | "heap";
export const WRECK_LOOKS: WreckLook[] = ["burnt", "open", "heap"];

/** A wreck: which of the three, whether its turret is still on it, and how many plates were torn off its hull. */
export interface Wreck {
  look: WreckLook;
  turret: boolean;
  plates: number;
}

interface Ruin {
  /** How far its turret has tipped towards the front, in degrees, and where it has slid to, in pixels of the field. */
  tip: number;
  slid: Point;
  /** How high the hull still stands, as a share of its height, and how uneven it is on top. */
  stands: number;
  sag: number;
  /** How deep the hole that is torn in the middle of the hull is, as a share of its height. */
  hole: number;
  /** How burnt it is, from 0 to 1. */
  burnt: number;
  /** How far down the barrel hangs, in degrees under the horizon, and how much of it is left. */
  barrel: { down: number; left: number };
}

/** The shapes of the wrecks: all values of our own. */
const RUINS: Record<WreckLook, Ruin> = {
  burnt: { tip: 4, slid: [0.3, 1.1], stands: 0.95, sag: 0.5, hole: 0, burnt: 0.8, barrel: { down: 9, left: 0.85 } },
  open: { tip: 15, slid: [2.4, 1.9], stands: 0.9, sag: 0.9, hole: 0.5, burnt: 0.86, barrel: { down: 24, left: 0.8 } },
  heap: { tip: -24, slid: [-3.4, 4.6], stands: 0.6, sag: 1.5, hole: 0.3, burnt: 0.95, barrel: { down: 12, left: 0.5 } }
};

/** Where the hull of a type starts, and the middle of its turret, in pixels of the field from the top left of its box. */
export function turretOf(type: TankType) {
  const { from, to, top } = TANK_SHAPES[type].turret;
  return { top, from, to, middle: [(from + to) / 2, top / 2] as Point };
}

/** Where a point of a sheet is in it, or -1 when it is outside of it or there is nothing there. */
function at(sheet: Sheet, x: number, y: number) {
  const column = Math.floor((sheet.flipped ? sheet.width - x : x) * sheet.scale);
  const row = Math.floor(y * sheet.scale);
  if (column < 0 || row < 0 || column >= sheet.wide || row >= sheet.high) return -1;
  const index = row * sheet.wide + column;
  return sheet.on[index] ? index : -1;
}

/**
 * Shapes the wreck of a tank of a type: each point of it is taken from where it was on the whole tank, its turret
 * turned and slid as one piece, and its hull sunk and torn under that.
 *
 * Without its turret there is a hole where that was, and where a plate was torn off the dark inside is seen.
 *
 * @param only Only the turret, where it was, for one that was blown off.
 */
export function shapeWreck(
  type: TankType,
  flipped: boolean,
  scale: number,
  { look, turret, plates }: Wreck,
  only = false
): Sheet {
  const whole = shapeTank(type, flipped, scale);
  const wreck = new Sheet(whole.width, TANK_HEIGHT, scale, flipped);
  const { top, from, to, middle } = turretOf(type);
  const ruin = RUINS[look];
  const seed = TANK_WIDTHS[type] + TANK_PLANS[type].join("").length * 3;
  const deep = MATERIALS.indexOf(DEEP);
  const turn = only ? 0 : (ruin.tip * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const slid: Point = only ? [0, 0] : ruin.slid;
  const take = (index: number, from: number, higher = 0) => {
    wreck.on[index] = 1;
    wreck.z[index] = whole.z[from] + higher;
    wreck.of[index] = whole.of[from];
  };
  // Where the plates were: along the upper part of the hull, over its wheels
  const gaps = Array.from({ length: plates }, (_, i) => [
    ((i + 0.25 + 0.5 * noise(i * 2.3, 1, seed + 3)) / plates) * whole.width,
    top + 1.2 + 1.8 * noise(i * 3.1, 2, seed + 4),
    1.6 + 1.2 * noise(i * 1.7, 3, seed + 5)
  ]);
  wreck.each(0, 0, whole.width, TANK_HEIGHT, (x, y, index) => {
    if (turret || only) {
      const [dx, dy] = [x - middle[0] - slid[0], y - middle[1] - slid[1]];
      const [sx, sy] = [middle[0] + dx * cos + dy * sin, middle[1] - dx * sin + dy * cos];
      const found = sx >= from - 0.2 && sx <= to + 0.2 && sy < top ? at(whole, sx, sy) : -1;
      if (found >= 0) return take(index, found, only ? 0 : 0.8);
    }
    if (only) return;
    // How far the top of the hull has sunk here, less and less towards the ground it stands on
    const height = TANK_HEIGHT - top;
    const bumps = noise(x * 0.32, 3, seed) * 0.7 + noise(x * 1.5, 7, seed + 1) * 0.3;
    const sunk = height * (1 - ruin.stands) + ruin.sag * bumps;
    const up = Math.max(0, TANK_HEIGHT - y);
    const sy = TANK_HEIGHT - (up * height) / Math.max(0.5, height - sunk);
    const found = at(whole, x, sy);
    // What stood beside the turret sinks with the hull; the turret itself is not there any more
    if (found < 0 || (sy < top && x >= from - 0.2 && x <= to + 0.2)) return;
    // Torn open in the middle, with jagged edges: what is seen in it is the dark inside, and the sky over that
    const wide = (turret ? 0.2 : 0.17) * whole.width;
    const aside = Math.abs(x - (turret ? whole.width * 0.42 : middle[0])) / wide;
    const hole = turret ? ruin.hole : Math.max(0.3, ruin.hole);
    const jag = (noise(x * 1.1, 11, seed + 2) - 0.5) * 0.5;
    const depth = height * hole * Math.max(0, 1 - aside * aside + jag);
    const into = sy - top;
    if (hole > 0 && aside < 1.25 && into < depth * 0.55) return;
    if (hole > 0 && aside < 1.25 && into < depth) {
      wreck.on[index] = 1;
      wreck.z[index] = -1.6;
      wreck.of[index] = deep;
      return;
    }
    if (gaps.some(([gx, gy, size]) => ((x - gx) / size) ** 2 + ((sy - gy) / (size * 0.6)) ** 2 < 0.7 + jag)) {
      take(index, found);
      wreck.z[index] -= 2.2;
      wreck.of[index] = deep;
      return;
    }
    take(index, found);
  });
  return wreck;
}

/** Shapes and lights a wreck, as lightTank does a whole tank. */
export function lightWreck(
  type: TankType,
  flipped: boolean,
  wreck: Wreck,
  only: boolean,
  scale: number,
  fine = scale < 2.5 ? 4 : scale < 5 ? 3 : 2
): Lit {
  const sheet = shapeWreck(type, flipped, scale * fine, wreck, only);
  return lightSheet(sheet, fine, TANK_WIDTHS[type] * 5 + TANK_PLANS[type].length, RUINS[wreck.look].burnt);
}

/** How the barrels of a Triple turret hang on its wreck: how far from the middle one, in radians, and how long. */
const TRIPLE = [
  [-0.3, 0.6],
  [0.22, 1],
  [0, 0.9]
];

/** The colour of a barrel that was in the fire, as a hex colour. */
function burntColor(color: string) {
  const parts = litColor(linear(color), 0.2, 0.13, 0);
  return `#${parts.map((part) => part.toString(16).padStart(2, "0")).join("")}`;
}

/** The name a wreck, or only its turret, is kept under (tankPaint.ts), and what the worker is told to shape and light. */
function wreckOrder(type: TankType, flipped: boolean, wreck: Wreck, only: boolean) {
  const name = ["wreck", type, flipped, wreck.look, wreck.turret, wreck.plates, only].join("|");
  return { name, order: { of: "wreck", type, flipped, wreck, only } as const };
}

/** The picture of a wreck, or of only its turret where it was on the tank. */
function wreckPicture(
  type: TankType,
  flipped: boolean,
  wreck: Wreck,
  only: boolean,
  color: string,
  scale: number,
  allowance?: Allowance
) {
  const { name, order } = wreckOrder(type, flipped, wreck, only);
  const light = (size: number, fine?: number) => lightWreck(type, flipped, wreck, only, size, fine);
  return picture(name, light, color, scale, allowance, order);
}

const WRECKS_KEPT = 120;
const wrecks = keptOf<string, HTMLCanvasElement>(WRECKS_KEPT);
onPicturesLost(() => wrecks.clear());
/** How far the barrel of a wreck reaches out of the box of its tank to the front, in pixels of the field. */
const OUT = 12;

/** Draws the barrels of a wreck, with the top left corner of the box of its tank at (0, 0). */
function drawWreckBarrels(
  context: CanvasRenderingContext2D,
  type: TankType,
  flipped: boolean,
  look: WreckLook,
  color: string
) {
  const { slid, tip, barrel } = RUINS[look];
  const width = TANK_WIDTHS[type];
  const way = flipped ? -1 : 1;
  const { middle } = turretOf(type);
  // Where the barrel turned, carried along with the turret
  const turn = (tip * Math.PI) / 180;
  const [dx, dy] = [width / 2 - middle[0], 1 - middle[1]];
  const root: Point = [
    width / 2 + way * (middle[0] + slid[0] + dx * Math.cos(turn) - dy * Math.sin(turn) - width / 2),
    middle[1] + slid[1] + dx * Math.sin(turn) + dy * Math.cos(turn)
  ];
  // Down towards the ground, and no lower than it
  const down = (barrel.down * Math.PI) / 180;
  context.lineCap = "round";
  // The three of a Triple turret are bent apart, and one of them is broken off shorter
  for (const [bent, part] of type === "triple" ? TRIPLE : [[0, 1]]) {
    const hangs = down + bent;
    const long = Math.min(18 * barrel.left * part, (TANK_HEIGHT - 1.8 - root[1]) / Math.sin(Math.max(0.05, hangs)));
    const end: Point = [root[0] + way * Math.cos(hangs) * long, root[1] + Math.sin(hangs) * long];
    drawBarrel(context, root, end, burntColor(color));
  }
}

/** The picture of a wreck with its barrels, with room for them on the side they point to. */
function wreckWithBarrels(
  type: TankType,
  flipped: boolean,
  wreck: Wreck,
  color: string,
  scale: number,
  allowance?: Allowance
) {
  const key = [type, flipped, wreck.look, wreck.turret, wreck.plates, color, scale].join("|");
  const known = wrecks.get(key);
  if (known) return known;
  const image = wreckPicture(type, flipped, wreck, false, color, scale, allowance);
  const made = document.createElement("canvas");
  const [wide, high] = [Math.ceil(TANK_WIDTHS[type] * scale), Math.ceil(TANK_HEIGHT * scale)];
  const out = Math.ceil(OUT * scale);
  [made.width, made.height] = [wide + out, high];
  const context = made.getContext("2d");
  if (!image || !context) return null;
  const left = flipped ? out : 0;
  context.setTransform(scale, 0, 0, scale, left, 0);
  if (wreck.turret) drawWreckBarrels(context, type, flipped, wreck.look, color);
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.drawImage(image, left, 0, wide, high);
  // Put together from a rough picture, while the fine one is not shaped and lit yet, it is not kept
  if (isRough(image)) return made;
  wrecks.set(key, made);
  return made;
}

/**
 * Draws the wreck of a tank with its middle bottom at (x, y), on a whole pixel of the canvas as the tanks are.
 *
 * @param angle The angle its barrel had: over 90 the tank faced left.
 */
export function drawWreck(
  context: CanvasRenderingContext2D,
  type: TankType,
  x: number,
  y: number,
  color: string,
  angle: number,
  wreck: Wreck,
  allowance?: Allowance
) {
  const flipped = angle > 90;
  const scale = sizeOn(context);
  const image = wreckWithBarrels(type, flipped, wreck, color, scale, allowance);
  if (!image) return;
  const before = context.getTransform();
  const left = x - TANK_WIDTHS[type] / 2 - (flipped ? OUT : 0);
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.drawImage(image, Math.round(before.a * left + before.e), Math.round(before.d * y + before.f) - image.height);
  context.setTransform(before);
}

/** What the turret and the plates that fly are cut from: the tank, burnt but with nothing torn off. */
const WHOLE: Wreck = { look: "burnt", turret: true, plates: 0 };

/**
 * Paints the pictures that a tank needs when it blows up. They are shaped and lit beside the page where that can be,
 * all of them at once, and painted when that is done; else one for each of the allowance that is left.
 */
export function prepareWreck(
  context: CanvasRenderingContext2D,
  type: TankType,
  angle: number,
  color: string,
  wreck: Wreck,
  allowance: Allowance
) {
  const flipped = angle > 90;
  const scale = sizeOn(context);
  // Whether one may be painted now: when it is shaped and lit, or when this frame is to do that itself
  const now = (of: Wreck, way: boolean, only: boolean) => {
    const { name, order } = wreckOrder(type, way, of, only);
    return lightAhead(name, order, scale) ?? allowance.left > 0;
  };
  if (now(wreck, flipped, false)) wreckWithBarrels(type, flipped, wreck, color, scale, allowance);
  if (wreck.plates > 0 && now(WHOLE, false, false)) wreckPicture(type, false, WHOLE, false, color, scale, allowance);
  if (!wreck.turret && now(WHOLE, flipped, true)) turretPicture(type, flipped, color, scale, allowance);
}

const TURRETS_KEPT = 60;
const turrets = keptOf<string, HTMLCanvasElement>(TURRETS_KEPT);
onPicturesLost(() => turrets.clear());
/** How far a turret with its barrel reaches from its middle, along and across it, in pixels of the field. */
const REACH = 24;
const THICK = 8;

/** The picture of a turret that was blown off with its barrel, with its middle in the middle of it. */
function turretPicture(type: TankType, flipped: boolean, color: string, scale: number, allowance?: Allowance) {
  const key = [type, flipped, color, scale].join("|");
  const known = turrets.get(key);
  if (known) return known;
  const image = wreckPicture(type, flipped, WHOLE, true, color, scale, allowance);
  const made = document.createElement("canvas");
  [made.width, made.height] = [Math.ceil(2 * REACH * scale), Math.ceil(2 * THICK * scale)];
  const context = made.getContext("2d");
  if (!image || !context) return null;
  const width = TANK_WIDTHS[type];
  const { middle } = turretOf(type);
  const across = flipped ? width - middle[0] : middle[0];
  context.scale(scale, scale);
  context.translate(REACH, THICK);
  context.lineCap = "round";
  // Its barrel has come down in line with it, so that the two lie flat on the ground together
  const up = ((flipped ? 176 : 4) * Math.PI) / 180;
  const root: Point = [width / 2 - across, 1 - middle[1]];
  drawBarrel(context, root, [root[0] + Math.cos(up) * 15, root[1] - Math.sin(up) * 15], burntColor(color));
  context.drawImage(image, -across, -middle[1], width, TANK_HEIGHT);
  turrets.set(key, made);
  return made;
}

/** Draws a picture turned around its middle. The canvas is turned back and not saved, which is slow for this many at 4K. */
function drawTurned(
  context: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  x: number,
  y: number,
  turned: number,
  wide: number,
  high: number
) {
  const before = context.getTransform();
  context.translate(x, y);
  context.rotate(turned);
  context.drawImage(image, -wide, -high, 2 * wide, 2 * high);
  context.setTransform(before);
}

/** Draws a turret that was blown off with its barrel, with its middle at (x, y), turned by an angle in radians. */
export function drawTurret(
  context: CanvasRenderingContext2D,
  type: TankType,
  x: number,
  y: number,
  turned: number,
  color: string,
  angle: number
) {
  const image = turretPicture(type, angle > 90, color, sizeOn(context));
  if (!image) return;
  context.imageSmoothingEnabled = true;
  drawTurned(context, image, x, y, turned, REACH, THICK);
}

const SCRAPS_KEPT = 200;
const scraps = keptOf<string, HTMLCanvasElement>(SCRAPS_KEPT);
onPicturesLost(() => scraps.clear());

/** Draws a plate torn off a tank, cut from its burnt picture, with its middle at (x, y). */
export function drawScrap(
  context: CanvasRenderingContext2D,
  type: TankType,
  scrap: { x: number; y: number; turned: number; size: number; which: number },
  color: string
) {
  const scale = sizeOn(context);
  const { size, which } = scrap;
  const key = [type, color, scale, size, which].join("|");
  let cut = scraps.get(key);
  if (!cut) {
    const image = wreckPicture(type, false, WHOLE, false, color, scale);
    if (!image) return;
    cut = document.createElement("canvas");
    cut.width = cut.height = Math.ceil(2 * size * scale);
    const own = cut.getContext("2d");
    if (!own) return;
    const half = cut.width / 2;
    // A crooked plate of four or five corners, longer than it is high
    const corners = 4 + (which % 2);
    own.beginPath();
    for (let i = 0; i < corners; i++) {
      const way = ((i + 0.6 * noise(which * 3.7, i * 1.9, 5)) / corners) * 2 * Math.PI;
      const far = 0.6 + 0.4 * noise(which * 2.3, i * 2.7, 9);
      own.lineTo(half + Math.cos(way) * far * half, half + Math.sin(way) * far * half * 0.62);
    }
    own.closePath();
    own.clip();
    // From the hull, where every type has plates
    const hull = turretOf(type).top + size;
    const from = size + noise(which * 5.1, 2, 13) * (TANK_WIDTHS[type] - 2 * size);
    own.drawImage(image, half - from * scale, half - hull * scale, TANK_WIDTHS[type] * scale, TANK_HEIGHT * scale);
    scraps.set(key, cut);
  }
  drawTurned(context, cut, scrap.x, scrap.y, scrap.turned, size, size);
}
