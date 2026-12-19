import { TankType } from "../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS } from "../shared/sim/field";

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

/** A corner of an outline, and how far along each of its sides it is rounded off. */
export type Corner = [number, number, number?];

/** A wheel, or a roller of a track: its middle across and down, and its radius. */
export type Circle = [number, number, number];

/** The points of an outline, with its corners rounded off along a curve, as far as each asks. */
export function rounded(corners: Corner[]): Point[] {
  return corners.flatMap(([x, y, r = 0], i): Point[] => {
    if (r <= 0) return [[x, y]];
    const [bx, by] = corners[(i + corners.length - 1) % corners.length];
    const [ax, ay] = corners[(i + 1) % corners.length];
    const [before, after] = [Math.hypot(bx - x, by - y), Math.hypot(ax - x, ay - y)];
    const [t1, t2] = [Math.min(r, before / 2) / before, Math.min(r, after / 2) / after];
    const from = [x + (bx - x) * t1, y + (by - y) * t1];
    const to = [x + (ax - x) * t2, y + (ay - y) * t2];
    return [0, 1, 2, 3, 4].map((k): Point => {
      const t = k / 4;
      const [a, b, c] = [(1 - t) * (1 - t), 2 * t * (1 - t), t * t];
      return [a * from[0] + b * x + c * to[0], a * from[1] + b * y + c * to[1]];
    });
  });
}

/** A circle as an outline. */
export function circle([cx, cy, r]: Circle, count = 20): Point[] {
  return Array.from({ length: count }, (_, i): Point => {
    const turn = (i / count) * Math.PI * 2;
    return [cx + Math.cos(turn) * r, cy + Math.sin(turn) * r];
  });
}

/** The outline around circles, as a band stretched tight around them: a track around its wheels. */
export function around(circles: readonly Circle[], grow = 0): Point[] {
  const points = circles.flatMap(([x, y, r]) => circle([x, y, r + grow], 16));
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (from: Point[]) => {
    const kept: Point[] = [];
    for (const point of from) {
      while (kept.length >= 2 && cross(kept[kept.length - 2], kept[kept.length - 1], point) <= 0) kept.pop();
      kept.push(point);
    }
    return kept.slice(0, -1);
  };
  return [...half(points), ...half([...points].reverse())];
}

/** Whether a point is inside an outline, counted by the sides that a line from it to the right crosses. */
export function inside(loop: readonly Point[], x: number, y: number) {
  let crossings = 0;
  loop.forEach(([x1, y1], i) => {
    const [x2, y2] = loop[(i + 1) % loop.length];
    if (y1 > y !== y2 > y && x < x1 + ((x2 - x1) * (y - y1)) / (y2 - y1)) crossings++;
  });
  return crossings % 2 === 1;
}

/** The shape of a type, facing right, in pixels of the field from the top left of its box. */
export interface TankShape {
  /** The outlines of the body: the hull, the turret and what is on them. */
  body: Point[][];
  /** The outlines of what it runs on: its tracks and its wheels, or its skirt. */
  gear: Point[][];
  /** The wheels of its tracks, and those it runs on, from the back to the front. */
  wheels: Circle[];
  /** Its turret, or what holds its gun: from where to where across, and where its hull starts under it. */
  turret: { from: number; to: number; top: number };
}

/** A track around its wheels: the outline of the track, as thick as it is. */
const tracked = (wheels: Circle[], thick: number) => around(wheels, thick);
/** The skirt of the Hovercraft, its bags of rubber along the bottom. */
const skirt = (top: number) =>
  rounded([
    [0, 12, 0.4],
    [0.4, top, 1.2],
    [27.6, top, 1.2],
    [28, 12, 0.4]
  ]);
const row = (xs: number[], y: number, r: number) => xs.map((x): Circle => [x, y, r]);
/** `count` points spaced evenly between `from` and `to`, which are not among them: a step apart, as the ends are. */
const spaced = (from: number, to: number, count: number) =>
  Array.from({ length: count }, (_, i) => from + ((to - from) * (i + 1)) / (count + 1));

// The wheels of the types that have them, from the back to the front: of a track, the idler or the sprocket first and
// last. Their middles are spaced evenly, the ends included, and they do not overlap, so that they read as a row
const MEDIUM: Circle[] = [[1.8, 9.4, 1.25], ...row(spaced(1.8, 26.3, 5), 9.2, 1.95), [26.3, 9.5, 1.2]];
const HEAVY: Circle[] = [[2.0, 8.9, 1.35], ...row(spaced(2.0, 31.7, 6), 9.3, 1.9), [31.7, 8.5, 1.5]];
const CAR: Circle[] = [[4.6, 9.1, 2.9], ...row(spaced(4.6, 29.4, 2), 9.7, 2.3), [29.4, 9.1, 2.9]];
// The idler, the road wheels and the sprocket of the track; then the front wheel
const HALF: Circle[] = [
  [1.8, 9.2, 1.25],
  ...row(spaced(1.8, 18.4, 4), 9.75, 1.45),
  [18.4, 8.8, 1.35],
  [25.0, 9.8, 2.2]
];
const ANTI_AIR: Circle[] = [[1.6, 9.3, 1.2], ...row(spaced(1.6, 26.6, 6), 9.8, 1.45), [26.6, 9.6, 1.05]];

/**
 * The shapes of the tanks (issue 390), each drawn after a tank of the real world that it is most like, in the box
 * where it is hit and with its gun where the barrel turns, at the middle of the top of the box; and so that its type
 * is still told by its outline and it is still like the icon of the original it was first drawn after (issue 229). What
 * each is drawn after, and what of it is our own, is in docs/ORIGINAL.md under "Tank icons". Every picture is our own.
 */
export const TANK_SHAPES: Record<TankType, TankShape> = {
  // After a medium tank of the Second World War with large road wheels and sloped armour (the T-34-85)
  tank: {
    body: [
      rounded([
        [0.3, 7.2],
        [0.4, 6.0, 0.3],
        [2.4, 4.6, 0.4],
        [19.2, 4.6, 0.4],
        [27.7, 7.4, 0.5],
        [27.6, 8.0, 0.3],
        [1.0, 8.0]
      ]),
      rounded([
        [6.4, 4.7],
        [6.6, 2.6, 1.4],
        [8.2, 1.0, 0.9],
        [9.0, 0.9],
        [9.3, 0.1, 0.3],
        [11.5, 0.1, 0.3],
        [11.9, 0.3],
        [15.6, 0.2, 0.8],
        [17.8, 1.2, 0.8],
        [18.4, 3.0, 0.6],
        [17.8, 4.7]
      ])
    ],
    gear: [tracked(MEDIUM, 0.8)],
    wheels: MEDIUM,
    turret: { from: 6.4, to: 18.6, top: 4.7 }
  },
  // After a heavy tank with a long turret (the Tiger II); its interleaved road wheels are drawn as one even row
  heavy: {
    body: [
      rounded([
        [0.4, 8.4],
        [0.3, 4.7, 0.3],
        [1.0, 4.2, 0.3],
        [24.2, 4.1, 0.3],
        [33.7, 7.3, 0.4],
        [32.6, 8.6, 0.3]
      ]),
      rounded([
        [5.4, 4.2],
        [4.7, 3.4, 0.2],
        [4.8, 1.0, 0.4],
        [6.0, 0.5, 0.4],
        [19.2, 0.4, 0.4],
        [21.6, 3.8, 0.4],
        [20.8, 4.2]
      ]),
      rounded([
        [8.2, 0.8],
        [8.6, 0.0, 0.3],
        [10.6, 0.0, 0.3],
        [11.0, 0.8]
      ])
    ],
    gear: [tracked(HEAVY, 0.8)],
    wheels: HEAVY,
    turret: { from: 4.7, to: 22.2, top: 4.2 }
  },
  // After an armoured car on eight wheels with a tall turret that rocks on its trunnions (the Panhard EBR)
  car: {
    body: [
      rounded([
        [0, 6.3, 0.2],
        [3.4, 4.8, 0.4],
        [30.6, 4.8, 0.4],
        [34, 6.3, 0.2],
        [34, 7.3, 0.2],
        [31.2, 8.6, 0.3],
        [2.8, 8.6, 0.3],
        [0, 7.3, 0.2]
      ]),
      rounded([
        [11.4, 4.9],
        [12.0, 2.6, 0.3],
        [21.8, 2.6, 0.3],
        [22.6, 4.9]
      ]),
      rounded([
        [12.6, 2.8],
        [12.8, 0.6, 0.4],
        [14.4, 0, 0.4],
        [20.2, 0, 0.4],
        [22.4, 1.2, 0.5],
        [22.0, 2.8]
      ])
    ],
    gear: CAR.map((wheel) => circle(wheel)),
    wheels: CAR,
    turret: { from: 11.4, to: 22.6, top: 4.9 }
  },
  // After a half-track with a short gun on top of its fighting compartment (the Sd.Kfz. 251/9)
  halftrack: {
    body: [
      rounded([
        [1.4, 8.6],
        [0.3, 6.0],
        [1.0, 3.4, 0.2],
        [11.6, 3.4],
        [11.8, 1.4, 0.3],
        [13.0, 0, 0.4],
        [16.4, 0, 0.4],
        [17.2, 1.4],
        [17.4, 3.4],
        [18.2, 3.4],
        [28, 6.0, 0.3],
        [28, 7.6, 0.3],
        [22.6, 7.8],
        [21.8, 8.6]
      ])
    ],
    gear: [tracked(HALF.slice(0, -1), 0.7), circle(HALF[HALF.length - 1])],
    wheels: HALF,
    turret: { from: 11.6, to: 17.4, top: 3.4 }
  },
  // After a landing hovercraft with its ducted fans at the back and its bridge at the front (the LCAC)
  hover: {
    body: [
      rounded([
        [0, 9.0, 0.3],
        [0.3, 7.2, 0.3],
        [27.7, 7.2, 0.3],
        [28, 9.0, 0.3]
      ]),
      rounded([
        [0.2, 7.4],
        [0.2, 2.0, 1.0],
        [1.0, 1.2, 1.0],
        [6.0, 1.2, 1.0],
        [6.8, 2.0, 1.0],
        [6.8, 7.4]
      ]),
      rounded([
        [10.8, 7.4],
        [11.4, 1.0, 0.4],
        [12.4, 0, 0.4],
        [15.6, 0, 0.4],
        [16.6, 1.0, 0.4],
        [17.2, 7.4]
      ]),
      rounded([
        [20.6, 7.4],
        [21.0, 3.0, 0.3],
        [26.4, 3.0, 0.3],
        [27.6, 5.0, 0.3],
        [27.6, 7.4]
      ])
    ],
    gear: [skirt(8.4)],
    wheels: [],
    turret: { from: 10.8, to: 17.2, top: 7.2 }
  },
  // After a turret of the Maginot Line: a steel dome in a mound of concrete
  bunker: {
    body: [
      rounded([
        [0, 12],
        [1.4, 8.0, 0.8],
        [4.4, 6.2, 0.8],
        [17.6, 6.2, 0.8],
        [20.6, 8.0, 0.8],
        [22, 12]
      ]),
      rounded([
        [5.4, 6.4],
        [5.4, 3.0, 0.6],
        [6.4, 1.4, 1.6],
        [9.4, 0, 1.2],
        [12.6, 0, 1.2],
        [15.6, 1.4, 1.6],
        [16.6, 3.0, 0.6],
        [16.6, 6.4]
      ])
    ],
    gear: [],
    wheels: [],
    turret: { from: 5.4, to: 16.6, top: 6.2 }
  },
  // After an anti-aircraft tank with several guns in one wide, flat turret (the ZSU-23-4)
  triple: {
    body: [
      rounded([
        [0.4, 8.2],
        [0.4, 5.6, 0.3],
        [1.0, 5.2, 0.3],
        [21.6, 5.2, 0.3],
        [27.8, 7.0, 0.3],
        [27.4, 8.4, 0.3]
      ]),
      rounded([
        [4.4, 5.3],
        [4.4, 1.6, 0.3],
        [9.8, 1.2, 0.3],
        [10.6, 0.1, 0.3],
        [17.6, 0.1, 0.3],
        [18.2, 0.9],
        [21.6, 1.2, 0.3],
        [24.0, 5.3]
      ]),
      rounded([
        [5.4, 1.8],
        [5.8, 0.0, 0.4],
        [9.4, 0.0, 0.4],
        [9.6, 1.8]
      ])
    ],
    gear: [tracked(ANTI_AIR, 0.75)],
    wheels: ANTI_AIR,
    turret: { from: 4.4, to: 24.0, top: 5.2 }
  }
};
/**
 * The pictures of the tanks in cells of a pixel of the field, with the barrel to the right: '#' is the body, 'o' the
 * wheels and the tracks, '.' nothing. A cell is what is at its middle. The dents of a hurt tank are put on its cells.
 */
export const TANK_PLANS: Record<TankType, readonly string[]> = {
  tank: planOf("tank"),
  heavy: planOf("heavy"),
  car: planOf("car"),
  halftrack: planOf("halftrack"),
  hover: planOf("hover"),
  bunker: planOf("bunker"),
  triple: planOf("triple")
};

function planOf(type: TankType) {
  const { body, gear } = TANK_SHAPES[type];
  return Array.from({ length: TANK_HEIGHT }, (_, row) =>
    Array.from({ length: TANK_WIDTHS[type] }, (_, column) => {
      const [x, y] = [column + 0.5, row + 0.5];
      if (body.some((loop) => inside(loop, x, y))) return "#";
      return gear.some((loop) => inside(loop, x, y)) ? "o" : ".";
    }).join("")
  );
}

/** The rows of the picture of a type, turned to face the way its barrel points, as the original turns its icons. */
export function planFacing(type: TankType, angle: number): string[] {
  const rows = [...TANK_PLANS[type]];
  return angle > 90 ? rows.map((row) => [...row].reverse().join("")) : rows;
}

/** The outlines of the body of a type, turned to face the way its barrel points, from the top left of its box. */
export function bodyFacing(type: TankType, angle: number): Point[][] {
  const { body } = TANK_SHAPES[type];
  const width = TANK_WIDTHS[type];
  return angle > 90 ? body.map((loop) => loop.map(([x, y]): Point => [width - x, y]).reverse()) : body;
}
