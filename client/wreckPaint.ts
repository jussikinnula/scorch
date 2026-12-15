import { TankType } from "../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS } from "../shared/sim/field";
import {
  Allowance,
  DEEP,
  drawBarrel,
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
import { Point, TANK_PLANS } from "./tanks";

/*
 * What is left of a tank that was destroyed (issue 299): the tank itself (tankPaint.ts), bent, torn and burnt, so that
 * each type is still told from the others. On trial on the page #/wrecks. A wreck stays in the box of its tank.
 */

/** The wrecks on trial: burnt out but whole, blown open, and fallen in. */
export type WreckLook = "burnt" | "open" | "heap";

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

/** The row of the picture of each type where its turret or its gun mount ends and its hull starts. */
const HULL_ROW: Record<TankType, number> = { tank: 3, heavy: 2, car: 3, halftrack: 2, hover: 2, bunker: 1, triple: 3 };

/** Where the hull of a type starts, and the middle of its turret, in pixels of the field from the top left of its box. */
export function turretOf(type: TankType) {
  const rows = TANK_PLANS[type];
  const cell = TANK_WIDTHS[type] / rows[0].length;
  const top = (HULL_ROW[type] * TANK_HEIGHT) / rows.length;
  const columns = rows.slice(0, HULL_ROW[type]).flatMap((row) => [...row].flatMap((c, i) => (c === "#" ? [i] : [])));
  // The ducts of the Hovercraft stand beside its turret, and stay on its hull
  const own = type === "hover" ? columns.filter((column) => column >= 3 && column <= 5) : columns;
  const [from, to] = [Math.min(...own) * cell, (Math.max(...own) + 1) * cell];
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
 * @param turret Whether the turret is still on it. Without it there is a hole where it was.
 * @param only Only the turret, where it was, for one that was blown off.
 */
export function shapeWreck(
  type: TankType,
  flipped: boolean,
  scale: number,
  look: WreckLook,
  turret: boolean,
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
    take(index, found);
  });
  return wreck;
}

/** Shapes and lights a wreck, as lightTank does a whole tank. */
export function lightWreck(
  type: TankType,
  flipped: boolean,
  look: WreckLook,
  turret: boolean,
  only: boolean,
  scale: number,
  fine = scale < 2.5 ? 4 : scale < 5 ? 3 : 2
): Lit {
  const sheet = shapeWreck(type, flipped, scale * fine, look, turret, only);
  return lightSheet(sheet, fine, TANK_WIDTHS[type] * 5 + TANK_PLANS[type].length, RUINS[look].burnt);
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

/** The picture of a wreck, or of only its turret where it was on the tank. */
function wreckPicture(
  type: TankType,
  flipped: boolean,
  look: WreckLook,
  turret: boolean,
  only: boolean,
  color: string,
  scale: number,
  allowance?: Allowance
) {
  const name = ["wreck", type, flipped, look, turret, only].join("|");
  const light = (size: number, fine?: number) => lightWreck(type, flipped, look, turret, only, size, fine);
  return picture(name, light, color, scale, allowance);
}

/**
 * Draws the wreck of a tank with its middle bottom at (x, y), on a whole pixel of the canvas as the tanks are.
 *
 * @param angle The angle its barrel had: over 90 the tank faced left.
 * @param turret Whether the turret is still on it.
 */
export function drawWreck(
  context: CanvasRenderingContext2D,
  type: TankType,
  x: number,
  y: number,
  color: string,
  angle: number,
  look: WreckLook,
  turret: boolean,
  allowance?: Allowance
) {
  const flipped = angle > 90;
  const scale = sizeOn(context);
  const width = TANK_WIDTHS[type];
  if (turret) {
    const { slid, tip, barrel } = RUINS[look];
    const way = flipped ? -1 : 1;
    const { middle } = turretOf(type);
    // Where the barrel turned, carried along with the turret
    const turn = (tip * Math.PI) / 180;
    const [dx, dy] = [width / 2 - middle[0], 1 - middle[1]];
    const root: Point = [
      x + way * (middle[0] + slid[0] + dx * Math.cos(turn) - dy * Math.sin(turn) - width / 2),
      y - TANK_HEIGHT + middle[1] + slid[1] + dx * Math.sin(turn) + dy * Math.cos(turn)
    ];
    // Down towards the ground, and no lower than it
    const down = (barrel.down * Math.PI) / 180;
    context.save();
    context.lineCap = "round";
    // The three of a Triple turret are bent apart, and one of them is broken off shorter
    for (const [bent, part] of type === "triple" ? TRIPLE : [[0, 1]]) {
      const hangs = down + bent;
      const long = Math.min(18 * barrel.left * part, (y - 1.8 - root[1]) / Math.sin(Math.max(0.05, hangs)));
      const end: Point = [root[0] + way * Math.cos(hangs) * long, root[1] + Math.sin(hangs) * long];
      drawBarrel(context, root, end, burntColor(color));
    }
    context.restore();
  }
  const image = wreckPicture(type, flipped, look, turret, false, color, scale, allowance);
  if (!image) return;
  const { a, d, e, f } = context.getTransform();
  const [wide, high] = [Math.ceil(width * scale), Math.ceil(TANK_HEIGHT * scale)];
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.drawImage(image, Math.round(a * (x - width / 2) + e), Math.round(d * y + f) - high, wide, high);
  context.restore();
}

const turrets = new Map<string, HTMLCanvasElement>();
/** How far a turret with its barrel reaches from its middle, in pixels of the field. */
const REACH = 24;

/** The picture of a turret that was blown off with its barrel, with its middle in the middle of it. */
function turretPicture(type: TankType, flipped: boolean, color: string, scale: number) {
  const key = [type, flipped, color, scale].join("|");
  const known = turrets.get(key);
  if (known) return known;
  const image = wreckPicture(type, flipped, "burnt", true, true, color, scale);
  const made = document.createElement("canvas");
  made.width = made.height = Math.ceil(2 * REACH * scale);
  const context = made.getContext("2d");
  if (!image || !context) return null;
  const width = TANK_WIDTHS[type];
  const { middle } = turretOf(type);
  const across = flipped ? width - middle[0] : middle[0];
  context.scale(scale, scale);
  context.translate(REACH, REACH);
  context.lineCap = "round";
  // Its barrel has come down in line with it, so that the two lie flat on the ground together
  const up = ((flipped ? 176 : 4) * Math.PI) / 180;
  const root: Point = [width / 2 - across, 1 - middle[1]];
  drawBarrel(context, root, [root[0] + Math.cos(up) * 15, root[1] - Math.sin(up) * 15], burntColor(color));
  context.drawImage(image, -across, -middle[1], width, TANK_HEIGHT);
  if (turrets.size > TURRETS_KEPT) turrets.clear();
  turrets.set(key, made);
  return made;
}
const TURRETS_KEPT = 60;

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
  context.save();
  context.translate(x, y);
  context.rotate(turned);
  context.imageSmoothingEnabled = true;
  context.drawImage(image, -REACH, -REACH, 2 * REACH, 2 * REACH);
  context.restore();
}

const scraps = new Map<string, HTMLCanvasElement>();
const SCRAPS_KEPT = 200;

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
    const image = wreckPicture(type, false, "burnt", true, false, color, scale);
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
    if (scraps.size > SCRAPS_KEPT) scraps.clear();
    scraps.set(key, cut);
  }
  context.save();
  context.translate(scrap.x, scrap.y);
  context.rotate(scrap.turned);
  context.drawImage(cut, -size, -size, 2 * size, 2 * size);
  context.restore();
}
