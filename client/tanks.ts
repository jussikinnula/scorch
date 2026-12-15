import { TankType } from "../shared/protocol";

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

/** The light shade of the colour of a tank, as rgb(), for the light edge of a dent: our own value. */
export function lightPart(color: string) {
  const parts = [1, 3, 5].map((at) => {
    const part = parseInt(color.slice(at, at + 2), 16);
    return Math.round(part + (255 - part) * 0.38);
  });
  return `rgb(${parts.join(", ")})`;
}

/** A point of an outline, across and down. */
export type Point = [number, number];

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
