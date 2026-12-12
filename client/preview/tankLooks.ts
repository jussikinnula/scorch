/**
 * The trial of tanks in the look of the original (issue 229, the page #/tanks): the outlines of the seven icons of the
 * original, and four ways of drawing our tank types after them, beside the pictures the game has now. Only the trial
 * page uses this file: the game does not change until a look is chosen.
 *
 * Every picture fills the box of its type (TANK_WIDTHS by TANK_HEIGHT), where the tank is hit, and its barrels turn
 * about the top of the box as the simulation has them: the picture follows the box, not the other way round.
 */
import { TankType } from "../../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS } from "../../shared/sim/field";
import { Barrel, barrelAngle, MIDDLE_BARREL, SIDE_BARRELS } from "../../shared/sim/shots";
import { RING_INSIDE, RING_MIDDLE } from "../components/Field";
import { drawBarrels, drawTankBody, tankTones } from "../tanks";

/** The ways a tank is drawn on the trial page: the current pictures and four after the original. */
export type TankLook = "current" | "a" | "b" | "c" | "d";

export const TANK_LOOKS: { id: TankLook; name: string; about: string }[] = [
  { id: "current", name: "Current", about: "As the game is now (issue 143): our own pictures." },
  {
    id: "a",
    name: "A · Pixels",
    about:
      "The outline and the proportions of the original, in flat colours: the body in the colour of the player and the wheels and treads in the grey of the original. Drawn in its pixels, each a whole number of pixels of the screen, and the barrel a line of them."
  },
  {
    id: "b",
    name: "B · Pixels, shaded",
    about:
      "The same pixels, lit from above as ours: a lighter top, a darker underside, and the wheels and treads in a dark shade of the colour of the player."
  },
  {
    id: "c",
    name: "C · Smooth",
    about:
      "The outline of the original, smooth at the resolution of the screen: its steps become slopes. Flat colours and grey wheels as in the original, and a thin barrel."
  },
  {
    id: "d",
    name: "D · Smooth, shaded",
    about:
      "The smooth outline of C with the shading of B and the barrels of the game now: the outline of the original with the light and the tube barrels of ours."
  }
];

/**
 * Which icon of the original each type is drawn after, 1 to 7 from the left in the player setup of the original. Checked
 * from captures, not assumed: see "Tank icons" in docs/ORIGINAL.md. Tank, Heavy tank, Armoured car and Triple turret
 * are clear by their looks, widths and roles; the other three are the closest of what is left.
 */
export const ORIGINAL_ICON: Record<TankType, number> = {
  tank: 4,
  heavy: 5,
  car: 3,
  halftrack: 6,
  hover: 2,
  bunker: 1,
  triple: 7
};

/**
 * The seven icons of the original, traced from a capture of its player setup (640x480, where its pixels are square):
 * '#' is the body, 'o' what is grey on the field (the wheels and the treads; in the picker they are in the colour of the
 * player too), and '+' the barrel, at the angle the picker draws it. Only the comparison on the trial page draws them.
 */
export const ORIGINAL_TRACES: readonly (readonly string[])[] = [
  ["..........+.", ".........+..", "....###.+...", "..#######...", "..#######...", ".#########..", ".#########.."],
  [
    ".........+..",
    "........+...",
    ".......+....",
    ".......+....",
    "......+.....",
    ".....+......",
    "....###.....",
    ".#..###..#..",
    ".##.###.##..",
    ".#########.."
  ],
  [
    "......+.....",
    ".....+......",
    ".....+......",
    "....+.......",
    ".#.+........",
    ".##.........",
    "..##........",
    "###########.",
    "#o.o.o.o.o#.",
    ".ooooooooo.."
  ],
  [
    "......+.....",
    "......+.....",
    ".....+......",
    "..#.+.......",
    "..##........",
    "...##.......",
    ".########...",
    ".#########..",
    ".#o.o.o.o#..",
    "..ooooooo..."
  ],
  [
    ".........+..",
    "........+...",
    "........+...",
    ".......+....",
    "......+.....",
    "..######....",
    "....###.....",
    "###########.",
    "#o.o.o.o.o#.",
    ".ooooooooo.."
  ],
  [
    "........+...",
    ".......+....",
    "......+.....",
    "......+.....",
    ".....+......",
    "...##.......",
    "....#.......",
    "....#####...",
    "...##o.o#...",
    "..##.ooo...."
  ],
  [
    ".......+....",
    "......+.....",
    "......+.....",
    ".....+......",
    "..###.......",
    ".#####......",
    ".#######....",
    ".#########..",
    ".#o.o.o.o#..",
    "..ooooooo..."
  ]
];

/**
 * The pictures of our types after the original, with the barrel to the right: '#' the body, 'o' the wheels and treads,
 * '.' nothing. Each is the body of its icon without the barrel, and fills the box of its type, so a column is the width
 * of the type over the columns, and a row TANK_HEIGHT over the rows. Where the original does not fit the box, the
 * picture follows the box: the barrel turns at the middle of the top, so what holds it is moved under that point (a
 * pixel on the Tank, and from the back to the middle on the Armoured car, two pixels behind it as in the original), and
 * the Bunker (9 pixels in the original, 7/9 of a tank here) and the Half-track (7 pixels, a whole tank here) are
 * squeezed and stretched to their widths.
 */
export const PLANS: Record<TankType, readonly string[]> = {
  tank: ["..#......", "..##.....", "...##....", "########.", "#########", "#o.o.o.o#", ".ooooooo."],
  heavy: ["..######...", "....###....", "###########", "#o.o.o.o.o#", ".ooooooooo."],
  car: ["...#.......", "...##......", "....##.....", "###########", "#o.o.o.o.o#", ".ooooooooo."],
  halftrack: [".##....", "..#....", "..#####", ".##o.o#", "##.ooo."],
  hover: ["...###...", "#..###..#", "##.###.##", "#########"],
  bunker: ["...###...", ".#######.", ".#######.", "#########", "#########"],
  triple: [".###.....", "#####....", "#######..", "#########", "#o.o.o.o#", ".ooooooo."]
};

/** The grey of the wheels and the treads of every tank of the original, on the field (121, 121, 121). */
export const ORIGINAL_GREY = "#797979";

/** The rows of the picture of a type, turned to face the way its barrel points, as the original turns its icons. */
export function planFacing(type: TankType, angle: number): string[] {
  const rows = [...PLANS[type]];
  return angle > 90 ? rows.map((row) => [...row].reverse().join("")) : rows;
}

/** The barrels of a type: three for the triple turret, one for the others. */
const barrelsOf = (type: TankType): readonly Barrel[] =>
  type === "triple" ? [...SIDE_BARRELS, MIDDLE_BARREL] : [MIDDLE_BARREL];

/**
 * Where the picture of a type falls in the pixels of the canvas when its pixels are each a whole number of pixels of
 * the screen. The canvas is scaled from the field and not turned.
 */
function pixelGrid(context: CanvasRenderingContext2D, rows: readonly string[], type: TankType, x: number, y: number) {
  const m = context.getTransform();
  const columns = rows[0].length;
  const width = Math.max(1, Math.round((TANK_WIDTHS[type] / columns) * m.a));
  const height = Math.max(1, Math.round((TANK_HEIGHT / rows.length) * m.d));
  const left = Math.round(m.a * x + m.e - (columns * width) / 2);
  const bottom = Math.round(m.d * y + m.f);
  return { m, columns, width, height, left, bottom, top: bottom - rows.length * height };
}

type Tones = ReturnType<typeof tankTones>;

/** The tone of a pixel of the body in look B: lit where nothing of the body is over it, darker where nothing is under. */
function shadeOf(rows: readonly string[], row: number, column: number, tones: Tones) {
  if (rows[row - 1]?.[column] !== "#") return tones.light;
  if (rows[row + 1]?.[column] !== "#" && rows[row + 1]?.[column] !== "o") return tones.shade;
  return tones.base;
}

/** Draws a tank in pixels of the original, looks A and B, with its barrels. */
function drawPixels(
  context: CanvasRenderingContext2D,
  type: TankType,
  x: number,
  y: number,
  angle: number,
  color: string,
  shaded: boolean
) {
  const rows = planFacing(type, angle);
  const grid = pixelGrid(context, rows, type, x, y);
  const tones = tankTones(color);
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  // The barrels first, a line of pixels each from the middle of the top of the box, as long as the simulation has them
  context.fillStyle = color;
  const middle = grid.left + Math.floor(grid.columns / 2) * grid.width;
  for (const barrel of barrelsOf(type)) {
    const turned = (barrelAngle(angle, barrel) * Math.PI) / 180;
    const across = (Math.cos(turned) * barrel.length * grid.m.a) / grid.width;
    const up = (Math.sin(turned) * barrel.length * grid.m.d) / grid.height;
    const shift = Math.round((barrel.dx * grid.m.a) / grid.width);
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(across), Math.abs(up))));
    for (let step = 1; step <= steps; step++) {
      const column = shift + Math.round((across * step) / steps);
      const row = Math.round((up * step) / steps);
      context.fillRect(middle + column * grid.width, grid.top - row * grid.height, grid.width, grid.height);
    }
  }
  rows.forEach((line, row) => {
    [...line].forEach((cell, column) => {
      if (cell === ".") return;
      if (cell === "o") context.fillStyle = shaded ? tones.dark : ORIGINAL_GREY;
      else context.fillStyle = shaded ? shadeOf(rows, row, column, tones) : color;
      context.fillRect(grid.left + column * grid.width, grid.top + row * grid.height, grid.width, grid.height);
    });
  });
  context.restore();
}

type Point = [number, number];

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
      const key = at.join(",");
      const ends = edges.get(key) ?? [];
      if (ends.length === 0) break;
      // At a corner where two cells meet diagonally, turn right first, so that each cell keeps its own outline
      let pick = 0;
      if (heading && ends.length > 1) {
        const turn = (to: Point) => {
          const [dx, dy] = [to[0] - at[0], to[1] - at[1]];
          return heading![0] * dy - heading![1] * dx;
        };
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
 * the cuts are rounded once more.
 */
export function smooth(loop: Point[]): Point[] {
  const cutCorners = (points: Point[], share: (shorter: number) => number) =>
    points.flatMap((point, i) => {
      const before = points[(i + points.length - 1) % points.length];
      const after = points[(i + 1) % points.length];
      const lengths = [before, after].map((other) => Math.hypot(other[0] - point[0], other[1] - point[1]));
      const cut = share(Math.max(...lengths));
      return [before, after].map((other, side): Point => {
        const along = Math.min(cut, lengths[side] / 2) / lengths[side];
        return [point[0] + (other[0] - point[0]) * along, point[1] + (other[1] - point[1]) * along];
      });
    });
  const stairs = cutCorners(corners(loop), (longer) => (longer <= 1 ? 0.5 : 0.15));
  return cutCorners(stairs, () => 0.12);
}

/** The smooth body of a picture as a path in pixels of the field, with its middle bottom at (x, y). */
function bodyPath(rows: readonly string[], type: TankType, x: number, y: number) {
  const width = TANK_WIDTHS[type] / rows[0].length;
  const height = TANK_HEIGHT / rows.length;
  const path = new Path2D();
  for (const loop of outlines(rows)) {
    smooth(loop).forEach(([column, row], i) => {
      const [px, py] = [x - TANK_WIDTHS[type] / 2 + column * width, y - TANK_HEIGHT + row * height];
      if (i === 0) path.moveTo(px, py);
      else path.lineTo(px, py);
    });
    path.closePath();
  }
  return path;
}

/**
 * Draws the wheels and treads of a smooth picture: the lowest row of 'o' as a band with round ends, and each 'o' over
 * it as a wheel that stands on the band.
 */
function drawGear(
  context: CanvasRenderingContext2D,
  rows: readonly string[],
  type: TankType,
  x: number,
  y: number,
  fill: string,
  hub?: string
) {
  const width = TANK_WIDTHS[type] / rows[0].length;
  const height = TANK_HEIGHT / rows.length;
  const left = x - TANK_WIDTHS[type] / 2;
  const top = y - TANK_HEIGHT;
  context.fillStyle = fill;
  rows.forEach((line, row) => {
    const below = rows[row + 1] ?? "";
    [...line].forEach((cell, column) => {
      if (cell !== "o") return;
      if (below[column] === "o") {
        // A wheel, from the top of its pixel to the middle of the band under it
        context.beginPath();
        context.roundRect(left + column * width, top + row * height, width, height * 1.5, width / 2);
        context.fill();
        if (hub) {
          context.save();
          context.fillStyle = hub;
          context.beginPath();
          context.arc(left + (column + 0.5) * width, top + (row + 0.8) * height, width * 0.18, 0, 2 * Math.PI);
          context.fill();
          context.restore();
        }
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

/** Draws a tank in the smooth outline of the original, looks C and D, with its barrels. */
function drawSmooth(
  context: CanvasRenderingContext2D,
  type: TankType,
  x: number,
  y: number,
  angle: number,
  color: string,
  shaded: boolean
) {
  const rows = planFacing(type, angle);
  const tones = tankTones(color);
  if (shaded) drawBarrels(context, type, x, y, angle, color);
  else {
    // A thin barrel, one pixel of the original thick, in the colour of the tank
    context.save();
    context.strokeStyle = color;
    context.lineWidth = TANK_HEIGHT / 7;
    context.lineCap = "round";
    for (const barrel of barrelsOf(type)) {
      const turned = (barrelAngle(angle, barrel) * Math.PI) / 180;
      context.beginPath();
      context.moveTo(x + barrel.dx, y - TANK_HEIGHT);
      context.lineTo(
        x + barrel.dx + Math.cos(turned) * barrel.length,
        y - TANK_HEIGHT - Math.sin(turned) * barrel.length
      );
      context.stroke();
    }
    context.restore();
  }
  drawGear(context, rows, type, x, y, shaded ? tones.dark : ORIGINAL_GREY, shaded ? tones.shade : undefined);
  const path = bodyPath(rows, type, x, y);
  if (!shaded) {
    context.fillStyle = color;
    context.fill(path);
    return;
  }
  // Lit from above: a light rim where the outline faces up, a darker one where it faces down, the colour between
  const rim = TANK_HEIGHT / 12;
  const [left, top, size] = [x - TANK_WIDTHS[type], y - TANK_HEIGHT * 2, TANK_WIDTHS[type] * 2];
  context.save();
  context.clip(path);
  context.fillStyle = tones.light;
  context.fillRect(left, top, size, size);
  context.translate(0, rim);
  context.clip(path);
  context.translate(0, -rim);
  context.fillStyle = tones.shade;
  context.fillRect(left, top, size, size);
  context.translate(0, -rim);
  context.clip(path);
  context.translate(0, rim);
  context.fillStyle = tones.base;
  context.fillRect(left, top, size, size);
  context.restore();
}

/**
 * Draws a tank of a type in a look, with its middle bottom at (x, y), its barrels at the angle (0 is right and 180
 * left) and, when it has one, its shield, as the field draws them: the barrels, the shield and then the body.
 */
export function drawTankLook(
  context: CanvasRenderingContext2D,
  look: TankLook,
  type: TankType,
  x: number,
  y: number,
  angle: number,
  color: string,
  shield = false
) {
  if (shield) {
    // A whole shield, white, in the ring the field draws (a thin one, without the dirt it leaves out)
    context.save();
    context.strokeStyle = "#fff";
    context.lineWidth = 2;
    context.beginPath();
    context.arc(x, y - RING_MIDDLE, RING_INSIDE + 1, 0, 2 * Math.PI);
    context.stroke();
    context.restore();
  }
  if (look === "current") {
    drawBarrels(context, type, x, y, angle, color);
    drawTankBody(context, type, x, y, color);
  } else if (look === "a" || look === "b") drawPixels(context, type, x, y, angle, color, look === "b");
  else drawSmooth(context, type, x, y, angle, color, look === "d");
}
