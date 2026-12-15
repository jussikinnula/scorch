import { TankType } from "../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS } from "../shared/sim/field";
import { barrelAngle, MIDDLE_BARREL, SIDE_BARRELS } from "../shared/sim/shots";
import { paintBarrel, paintBody, TankLook } from "./tankPaint";

/** A look of the tanks on trial (issue 303), and whether what is between the wheels is seen through, as it is now. */
export interface TankTrial {
  look: TankLook;
  open: boolean;
}

/** The names of the tank types, as the players see them. */
export const TANK_NAMES: Record<TankType, string> = {
  tank: "Tank",
  heavy: "Heavy tank",
  car: "Armoured car",
  halftrack: "Half-track",
  hover: "Hovercraft",
  bunker: "Bunker",
  triple: "Triple turret"
};

const H = TANK_HEIGHT;

/** How much of the light of the colour of a tank its dark parts keep: our own value. */
export const DARK_PART = 0.55;

/** The colour of a tank with each of its parts kept at a share of its light, given as rgb(). */
function scaled(color: string, share: number) {
  const parts = [1, 3, 5].map((at) => Math.round(parseInt(color.slice(at, at + 2), 16) * share));
  return `rgb(${parts.join(", ")})`;
}

/**
 * The colour of the dark parts of a tank, its wheels and treads: a darker shade of the colour of the tank, given as
 * rgb(). It is a solid colour, so that every part is still in the hue of the player. The original has them in one grey
 * for every player; SCORCH keeps them in the hue of the player (issue 229).
 */
export function darkPart(color: string) {
  return scaled(color, DARK_PART);
}

/**
 * The shades a tank is drawn in, all of them solid and in the hue of its player, from light to deep: where the light
 * falls on the top of it, its colour, the sides turned away, the treads and wheels, and the deepest gaps and slits.
 * Our own values.
 */
export function tankTones(color: string) {
  const light = [1, 3, 5].map((at) => {
    const part = parseInt(color.slice(at, at + 2), 16);
    return Math.round(part + (255 - part) * 0.38);
  });
  return {
    light: `rgb(${light.join(", ")})`,
    base: color,
    shade: scaled(color, 0.78),
    dark: darkPart(color),
    deep: scaled(color, 0.32)
  };
}

type Tones = ReturnType<typeof tankTones>;
type Point = [number, number];

/**
 * The pictures of the tanks, after the icons of the original (issue 229, "Tank icons" in docs/ORIGINAL.md), with the
 * barrel to the right: '#' is the body, 'o' the wheels and treads, '.' nothing. Each fills the box of its type, a column
 * the width of the type over the columns and a row TANK_HEIGHT over the rows, and is drawn smooth: its steps become
 * slopes. Where the original does not fit the box, the picture follows the box: the barrel turns at the middle of the top,
 * so the body reaches up to that point under every barrel, or the barrel would float over it. In the original the barrel
 * of the Tank and of the Armoured car rises from the hull beside the sloped plate, the two of them a V; here the barrel
 * turns three rows higher, so the arm of the V under it is body, a post from the hull to the top. The bar of the
 * Half-track reaches on to the middle, and the turret of the Triple turret is wide enough for all three barrels and
 * steps up to the back less steeply. The Bunker (9 pixels in the original, 7/9 of a tank here) and the
 * Half-track (7 pixels, a whole tank here) are squeezed and stretched to their widths. Each is drawn after the icon of
 * the original it is most like: Tank 4, Heavy tank 5, Armoured car 3, Half-track 6, Hovercraft 2, Bunker 1 and Triple
 * turret 7, from the left in the player setup of the original.
 */
export const TANK_PLANS: Record<TankType, readonly string[]> = {
  tank: ["..#.#....", "..###....", "...##....", "########.", "#########", "#o.o.o.o#", ".ooooooo."],
  heavy: ["..######...", "....###....", "###########", "#o.o.o.o.o#", ".ooooooooo."],
  car: ["...#.#.....", "...###.....", "....##.....", "###########", "#o.o.o.o.o#", ".ooooooooo."],
  halftrack: [".###...", "..#....", "..#####", ".##o.o#", "##.ooo."],
  hover: ["...###...", "#..###..#", "##.###.##", "#########"],
  bunker: ["...###...", ".#######.", ".#######.", "#########", "#########"],
  triple: [".#####...", "#######..", "########.", "#########", "#o.o.o.o#", ".ooooooo."]
};

/** The rows of the picture of a type, turned to face the way its barrel points, as the original turns its icons. */
export function planFacing(type: TankType, angle: number): string[] {
  const rows = [...TANK_PLANS[type]];
  return angle > 90 ? rows.map((row) => [...row].reverse().join("")) : rows;
}

/**
 * The outlines of the cells of a picture that are of a kind, as closed lists of corners in columns and rows. Each is
 * walked with the cells on its right; where two cells meet only at a corner, they are walked as two outlines.
 */
export function outlines(rows: readonly string[], kind = "#"): Point[][] {
  const filled = (row: number, column: number) => rows[row]?.[column] === kind;
  const edges = new Map<string, Point[]>();
  const add = (from: Point, to: Point) => {
    const key = from.join(",");
    edges.set(key, [...(edges.get(key) ?? []), to]);
  };
  rows.forEach((line, row) => {
    [...line].forEach((_, column) => {
      if (!filled(row, column)) return;
      if (!filled(row - 1, column)) add([column, row], [column + 1, row]);
      if (!filled(row, column + 1)) add([column + 1, row], [column + 1, row + 1]);
      if (!filled(row + 1, column)) add([column + 1, row + 1], [column, row + 1]);
      if (!filled(row, column - 1)) add([column, row + 1], [column, row]);
    });
  });
  const loops: Point[][] = [];
  for (;;) {
    const start = [...edges.entries()].find(([, ends]) => ends.length > 0);
    if (!start) break;
    const first = start[0].split(",").map(Number) as Point;
    const loop: Point[] = [first];
    let at = first;
    let heading: Point | null = null;
    for (;;) {
      const ends = edges.get(at.join(",")) ?? [];
      if (ends.length === 0) break;
      // At a corner where two cells meet diagonally, turn right first, so that each cell keeps its own outline
      let pick = 0;
      if (heading && ends.length > 1) {
        const [hx, hy] = heading;
        const turn = (to: Point) => hx * (to[1] - at[1]) - hy * (to[0] - at[0]);
        pick = ends.reduce((best, to, i) => (turn(to) > turn(ends[best]) ? i : best), 0);
      }
      const [to] = ends.splice(pick, 1);
      heading = [to[0] - at[0], to[1] - at[1]];
      if (to[0] === first[0] && to[1] === first[1]) break;
      loop.push(to);
      at = to;
    }
    loops.push(loop);
  }
  return loops;
}

/** The corners of an outline where it turns, without those in the middle of a straight side. */
function corners(loop: Point[]): Point[] {
  return loop.filter((point, i) => {
    const before = loop[(i + loop.length - 1) % loop.length];
    const after = loop[(i + 1) % loop.length];
    return (point[0] - before[0]) * (after[1] - point[1]) !== (point[1] - before[1]) * (after[0] - point[0]);
  });
}

/**
 * An outline made smooth: a corner between two sides of a single pixel, a step of a stair, is cut half a cell along
 * each, so that the stair becomes a slope; the other corners, those of the long sides, are only rounded a little. Then
 * the cuts are rounded once more. Our own way, chosen on the trial page of issue 229.
 */
export function smooth(loop: Point[]): Point[] {
  const cutCorners = (points: Point[], share: (longer: number) => number) =>
    points.flatMap((point, i) => {
      const before = points[(i + points.length - 1) % points.length];
      const after = points[(i + 1) % points.length];
      const lengths = [before, after].map((other) => Math.hypot(other[0] - point[0], other[1] - point[1]));
      const cut = share(Math.max(...lengths));
      return [before, after].map((other, side): Point => {
        // Two cuts that met in the middle of a side leave two points in one place: nothing to cut there
        if (lengths[side] === 0) return point;
        const along = Math.min(cut, lengths[side] / 2) / lengths[side];
        return [point[0] + (other[0] - point[0]) * along, point[1] + (other[1] - point[1]) * along];
      });
    });
  const stairs = cutCorners(corners(loop), (longer) => (longer <= 1 ? 0.5 : 0.15));
  return cutCorners(stairs, () => 0.12);
}

/** Traces the smooth body of a picture as the path of the canvas, with the middle of its bottom at (x, y). */
function traceBody(
  context: CanvasRenderingContext2D,
  loops: readonly Point[][],
  rows: readonly string[],
  type: TankType,
  x: number,
  y: number
) {
  const [width, height] = [TANK_WIDTHS[type] / rows[0].length, H / rows.length];
  context.beginPath();
  for (const loop of loops) {
    loop.forEach(([column, row], i) => {
      const [px, py] = [x - TANK_WIDTHS[type] / 2 + column * width, y - H + row * height];
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    });
    context.closePath();
  }
}

/**
 * Draws the wheels and treads of a picture: the lowest row of 'o' as a band with round ends, and each 'o' over it as a
 * wheel that stands on the band, with a hub.
 */
function drawGear(
  context: CanvasRenderingContext2D,
  rows: readonly string[],
  type: TankType,
  x: number,
  y: number,
  tones: Tones
) {
  const [width, height] = [TANK_WIDTHS[type] / rows[0].length, H / rows.length];
  const [left, top] = [x - TANK_WIDTHS[type] / 2, y - H];
  rows.forEach((line, row) => {
    const below = rows[row + 1] ?? "";
    [...line].forEach((cell, column) => {
      if (cell !== "o") return;
      context.fillStyle = tones.dark;
      if (below[column] === "o") {
        // A wheel, from the top of its pixel to the middle of the band under it
        context.beginPath();
        context.roundRect(left + column * width, top + row * height, width, height * 1.5, width / 2);
        context.fill();
        context.fillStyle = tones.shade;
        context.beginPath();
        context.arc(left + (column + 0.5) * width, top + (row + 0.8) * height, width * 0.18, 0, 2 * Math.PI);
        context.fill();
      } else if (line[column - 1] !== "o") {
        // A band, from this pixel to the last one of the row next to it
        let end = column;
        while (line[end + 1] === "o") end++;
        context.beginPath();
        context.roundRect(left + column * width, top + row * height, (end - column + 1) * width, height, height / 2);
        context.fill();
      }
    });
  });
}

/** How thick the light edge on the top of a tank and the darker one under it are, in pixels of the field: our own value. */
const RIM = H / 12;

function along(
  context: CanvasRenderingContext2D,
  from: Point,
  to: Point,
  start: number,
  end: number,
  width: number,
  stroke: string,
  shift: Point = [0, 0]
) {
  const [fx, fy] = from;
  const [dx, dy] = [to[0] - fx, to[1] - fy];
  context.strokeStyle = stroke;
  context.lineWidth = width;
  context.beginPath();
  context.moveTo(fx + dx * start + shift[0], fy + dy * start + shift[1]);
  context.lineTo(fx + dx * end + shift[0], fy + dy * end + shift[1]);
  context.stroke();
}

/**
 * Draws the barrels of a tank as tubes: a dark edge, the colour of the player, a gleam along the side the light falls
 * on, and a thicker muzzle at the end. They turn about the top of the turret, at the top of the box of the tank, and
 * are drawn before the body, which covers their roots. A triple turret has two more side by side with the middle one
 * in its wide turret, turned outwards as their missiles fly (SIDE_BARRELS): each missile leaves from the tip of its own.
 *
 * @param angle In degrees: 0 points right and 180 left.
 */
export function drawBarrels(
  context: CanvasRenderingContext2D,
  type: TankType,
  x: number,
  y: number,
  angle: number,
  color: string,
  trial?: TankTrial
) {
  const t = tankTones(color);
  context.save();
  context.lineCap = "round";
  // The middle barrel last, over the other two
  for (const barrel of type === "triple" ? [...SIDE_BARRELS, MIDDLE_BARREL] : [MIDDLE_BARREL]) {
    const turned = (barrelAngle(angle, barrel) * Math.PI) / 180;
    const [cos, sin] = [Math.cos(turned), Math.sin(turned)];
    const root: Point = [x + barrel.dx, y - H];
    const end: Point = [root[0] + cos * barrel.length, root[1] - sin * barrel.length];
    if (trial) {
      paintBarrel(context, root, end, color, trial.look);
      continue;
    }
    // The side of the tube that faces up, where the light falls
    const up: Point = cos >= 0 ? [-sin * 0.55, -cos * 0.55] : [sin * 0.55, cos * 0.55];
    // One tube from end to end, with no darker muzzle at its tip: that looked like a cap on it
    along(context, root, end, 0, 1, 3.6, t.deep);
    along(context, root, end, 0, 1, 2.2, t.base);
    along(context, root, end, 0.15, 0.9, 0.7, t.light, up);
  }
  context.restore();
}

/**
 * Draws the body of a tank of a type, with its middle bottom at (x, y). It fills the box of its width
 * (TANK_WIDTHS) by TANK_HEIGHT, which is where it is hit, and has the top of its turret at the top of
 * the box, where the barrel turns. The barrel is drawn by the caller.
 *
 * The pictures are our own (issue 143): each is in shades of the colour of the player, lit from above, with its
 * tracks, wheels, plates and hatches, in the outline the old pictures had, which stays as wide as the tanks of
 * the original.
 */

/**
 * Draws the body of a tank of a type, with its middle bottom at (x, y). It fills the box of its width (TANK_WIDTHS)
 * by TANK_HEIGHT, which is where it is hit, and has the top of what holds the barrel at the top of the box, where the
 * barrel turns. The barrel is drawn by the caller.
 *
 * The pictures are after the icons of the original (issue 229, TANK_PLANS), smooth, in shades of the colour of the
 * player and lit from above: a light edge where the outline faces up, a darker one where it faces down, and the wheels
 * and treads in the dark shade. As in the original, the tank faces the way its barrel points.
 *
 * @param angle The angle of the barrel, in degrees: over 90 the tank faces left.
 * @param marks Draws what is on the body, such as its dents, with the body as the clip.
 */
export function drawTankBody(
  context: CanvasRenderingContext2D,
  type: TankType,
  x: number,
  y: number,
  color: string,
  angle = 90,
  marks?: (context: CanvasRenderingContext2D) => void,
  trial?: TankTrial
) {
  const rows = planFacing(type, angle);
  if (trial) {
    paintBody(context, type, x, y, color, angle, trial.look, trial.open);
    if (!marks) return;
    context.save();
    traceBody(context, outlines(rows).map(smooth), rows, type, x, y);
    context.clip();
    marks(context);
    context.restore();
    return;
  }
  const tones = tankTones(color);
  drawGear(context, rows, type, x, y, tones);
  const loops = outlines(rows).map(smooth);
  const [left, top, width] = [x - TANK_WIDTHS[type] / 2, y - H, TANK_WIDTHS[type]];
  // The light, then the body moved down over it leaves a light edge on top; the shade, then the body moved up over
  // that leaves a darker edge under; the colour fills the rest. Each is clipped to the body, so it stays in the box
  context.save();
  traceBody(context, loops, rows, type, x, y);
  context.clip();
  context.fillStyle = tones.light;
  context.fillRect(left, top, width, H);
  context.translate(0, RIM);
  traceBody(context, loops, rows, type, x, y);
  context.translate(0, -RIM);
  context.clip();
  context.fillStyle = tones.shade;
  context.fillRect(left, top, width, H);
  context.translate(0, -RIM);
  traceBody(context, loops, rows, type, x, y);
  context.translate(0, RIM);
  context.clip();
  context.fillStyle = tones.base;
  context.fillRect(left, top, width, H);
  marks?.(context);
  context.restore();
}
