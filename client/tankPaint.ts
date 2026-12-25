import { onPicturesLost } from "./lostPictures";
import { TankType } from "../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS, TURRET_LENGTH } from "../shared/sim/field";
import { barrelAngle, MIDDLE_BARREL, SIDE_BARRELS } from "../shared/sim/shots";
import { keptOf } from "./kept";
import type { LightAsked, LightMade, LightOrder } from "./tankLight.worker";
import { around, bodyFacing, Circle, Corner, Point, rounded, TANK_PLANS, TANK_SHAPES } from "./tanks";

/*
 * How the tanks look (issue 303): machines of plates, wheels and tracks in worn paint. The outlines are those of
 * TANK_SHAPES, after real tanks (issue 390), and each point inside them has a height and a material, and is lit from
 * above by them. A tank is painted once for each type, way it faces, colour and size, and then only copied, so it costs
 * little in a frame. The look was chosen among four on a trial page (PR 307).
 *
 * Every colour is the colour of the player made darker, lighter or a little greyer, so its hue stays (issue 229).
 */

/** How much of the paint is chipped and scratched down to the metal, from 0 to 1: our own value, as the two below. */
const WEAR = 0.6;
/** Dust and soot: how dull the paint is, and how much darker towards the ground and in streaks. */
const GRIME = 0.5;
/** How bright the gleam of the light on the paint is. */
const GLEAM = 0.2;

/** What a part is made of: how much of the light of the colour of the tank it keeps, how grey it is, how it gleams. */
interface Material {
  share: number;
  grey: number;
  gleam: number;
  painted: boolean;
}
const PAINT: Material = { share: 1, grey: 0, gleam: 1, painted: true };
const STEEL: Material = { share: 0.62, grey: 0.3, gleam: 1.6, painted: false };
const RUBBER: Material = { share: 0.2, grey: 0.3, gleam: 0.25, painted: false };
const TRACK: Material = { share: 0.3, grey: 0.32, gleam: 0.9, painted: false };
export const DEEP: Material = { share: 0.09, grey: 0.2, gleam: 0, painted: false };
const CONCRETE: Material = { share: 0.92, grey: 0.07, gleam: 0.15, painted: true };
/** Glass, dark with the sky in it, that gleams the most. */
const GLASS: Material = { share: 0.16, grey: 0.55, gleam: 3, painted: false };
export const MATERIALS = [PAINT, STEEL, RUBBER, TRACK, DEEP, CONCRETE, GLASS];

interface Form {
  /** How high the part stands towards the viewer, in pixels of the field. */
  z?: number;
  /** How wide its round edge is. */
  edge?: number;
  /** How its face leans: below 0 it faces up, over 0 down; the same to the left and the right. */
  lean?: Point;
  /** How round it is as a drum on end (left to right) and as a tube on its side (top to bottom). */
  drum?: number;
  tube?: number;
  of?: Material;
}

/** How far a point is inside a box with round corners: below 0 outside of it. */
function inBox(px: number, py: number, cx: number, cy: number, hx: number, hy: number, radius: number) {
  const r = Math.min(radius, hx, hy);
  const qx = Math.abs(px - cx) - hx + r;
  const qy = Math.abs(py - cy) - hy + r;
  if (qx <= 0 || qy <= 0) return r - Math.max(qx, qy);
  return r - Math.sqrt(qx * qx + qy * qy);
}

/** How far a point is inside the outlines: below 0 outside of them. */
export function inLoops(px: number, py: number, loops: readonly Point[][]) {
  let nearest = Infinity;
  let inside = false;
  for (const loop of loops) {
    for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
      const ax = loop[i][0];
      const ay = loop[i][1];
      const bx = loop[j][0];
      const by = loop[j][1];
      const ex = bx - ax;
      const ey = by - ay;
      const length = ex * ex + ey * ey;
      const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / length));
      const dx = px - ax - ex * t;
      const dy = py - ay - ey * t;
      nearest = Math.min(nearest, dx * dx + dy * dy);
      if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
    }
  }
  return inside ? Math.sqrt(nearest) : -Math.sqrt(nearest);
}

/** The sheet a tank is shaped on: the height and the material of each of its points, and whether it is of the tank. */
export class Sheet {
  readonly wide: number;
  readonly high: number;
  readonly z: Float32Array;
  readonly of: Uint8Array;
  readonly on: Uint8Array;

  constructor(
    readonly width: number,
    readonly height: number,
    /** How many points of the sheet a pixel of the field is. */
    readonly scale: number,
    readonly flipped: boolean
  ) {
    this.wide = Math.ceil(width * scale);
    this.high = Math.ceil(height * scale);
    this.z = new Float32Array(this.wide * this.high).fill(-0.3);
    this.of = new Uint8Array(this.wide * this.high);
    this.on = new Uint8Array(this.wide * this.high);
  }

  /** Goes through the points of a box of the field, with what is at each: its place facing right, and its index. */
  each(x0: number, y0: number, x1: number, y1: number, visit: (x: number, y: number, at: number) => void) {
    const { scale, wide, high, width, flipped } = this;
    const [left, right] = flipped ? [width - x1, width - x0] : [x0, x1];
    const [fromX, toX] = [Math.max(0, Math.floor(left * scale)), Math.min(wide, Math.ceil(right * scale))];
    const [fromY, toY] = [Math.max(0, Math.floor(y0 * scale)), Math.min(high, Math.ceil(y1 * scale))];
    for (let row = fromY; row < toY; row++) {
      for (let column = fromX; column < toX; column++) {
        const x = (column + 0.5) / scale;
        visit(flipped ? width - x : x, (row + 0.5) / scale, row * wide + column);
      }
    }
  }

  /** Sets a part where it is on the tank: `within` tells how far inside the part a point is. */
  private set(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    form: Form,
    within: (x: number, y: number, at: number) => number
  ) {
    const { z = 0, edge = 0.35, lean = [0, 0], drum = 0, tube = 0, of = PAINT } = form;
    const material = MATERIALS.indexOf(of);
    const [cx, cy, hx, hy] = [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2];
    this.each(x0, y0, x1, y1, (x, y, at) => {
      if (!this.on[at]) return;
      const depth = within(x, y, at);
      if (depth <= 0) return;
      const [u, v] = [(x - cx) / hx, (y - cy) / hy];
      let height = z + lean[0] * (x - cx) - lean[1] * (y - cy);
      if (depth < edge) height -= edge - Math.sqrt(edge * edge - (edge - depth) ** 2);
      if (drum) height += drum * Math.sqrt(Math.max(0, 1 - u * u));
      if (tube) height += tube * Math.sqrt(Math.max(0, 1 - v * v));
      this.z[at] = height;
      this.of[at] = material;
    });
  }

  box(x0: number, y0: number, x1: number, y1: number, radius: number, form: Form = {}) {
    const [cx, cy, hx, hy] = [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2];
    this.set(x0, y0, x1, y1, form, (x, y) => inBox(x, y, cx, cy, hx, hy, radius));
  }

  disc(cx: number, cy: number, r: number, form: Form = {}) {
    this.set(cx - r, cy - r, cx + r, cy + r, form, (x, y) => r - Math.hypot(x - cx, y - cy));
  }

  /** A plate with straight sides between its corners. */
  shape(points: Point[], form: Form = {}) {
    const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
    this.set(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), form, (x, y) =>
      inLoops(x, y, [points])
    );
  }

  /**
   * A band along a line of points, round across, such as a track around its wheels: with `links`, a gap across it at
   * every so many pixels of the field along it.
   */
  stroke(points: Point[], width: number, form: Form = {}, links = 0) {
    const r = width / 2;
    // How far each point is from the line, and how far along it, one piece of the line at a time
    const away = new Float32Array(this.z.length).fill(Infinity);
    const along = new Float32Array(this.z.length);
    let walked = 0;
    for (let i = 0; i + 1 < points.length; i++) {
      const [[ax, ay], [bx, by]] = [points[i], points[i + 1]];
      const [ex, ey] = [bx - ax, by - ay];
      const length = Math.hypot(ex, ey);
      this.each(Math.min(ax, bx) - r, Math.min(ay, by) - r, Math.max(ax, bx) + r, Math.max(ay, by) + r, (x, y, at) => {
        const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (length * length)));
        const far = Math.hypot(x - ax - ex * t, y - ay - ey * t);
        if (far < away[at]) [away[at], along[at]] = [far, walked + t * length];
      });
      walked += length;
    }
    const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
    const box = [Math.min(...xs) - r, Math.min(...ys) - r, Math.max(...xs) + r, Math.max(...ys) + r] as const;
    this.set(...box, form, (_x, _y, at) => r - away[at]);
    if (links > 0)
      this.each(...box, (_x, _y, at) => {
        if (this.on[at] && away[at] < r && (along[at] / links) % 1 < 0.25) this.z[at] -= 0.4;
      });
  }

  /** A groove between two plates, or with a depth below 0 a seam that stands out. */
  groove(x0: number, y0: number, x1: number, y1: number, width = 0.32, depth = 0.3) {
    const [dx, dy] = [x1 - x0, y1 - y0];
    const length = dx * dx + dy * dy;
    const r = width / 2;
    this.each(Math.min(x0, x1) - r, Math.min(y0, y1) - r, Math.max(x0, x1) + r, Math.max(y0, y1) + r, (x, y, at) => {
      if (!this.on[at]) return;
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / length));
      const away = Math.hypot(x - x0 - dx * t, y - y0 - dy * t) / r;
      if (away < 1) this.z[at] -= depth * (1 - away * away);
    });
  }

  /** Rivets or bolts along a line. */
  rivets(x0: number, y0: number, x1: number, y1: number, count: number, r = 0.27) {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const [cx, cy] = [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
      this.each(cx - r, cy - r, cx + r, cy + r, (x, y, at) => {
        const away = ((x - cx) ** 2 + (y - cy) ** 2) / (r * r);
        if (this.on[at] && away < 1) this.z[at] += r * 0.9 * Math.sqrt(1 - away);
      });
    }
  }

  /** A grille of slats, upright, in a box. */
  louvres(x0: number, y0: number, x1: number, y1: number, count: number) {
    const step = (x1 - x0) / count;
    for (let i = 0; i < count; i++) {
      const x = x0 + step * (i + 0.5);
      this.box(x - step * 0.28, y0, x + step * 0.28, y1, 0.1, { z: -0.5, edge: 0.05, of: DEEP });
    }
  }
}

/** A plate with straight sides between its corners, which may be rounded off. */
const plate = (sheet: Sheet, corners: Corner[], form: Form = {}) =>
  sheet.shape(rounded(corners), { edge: 0.35, ...form });
/** A plate that faces the viewer, or with a lean, up or down. */
const flat = (sheet: Sheet, corners: Corner[], z = 0, lean: Point = [0, 0.03]) => plate(sheet, corners, { z, lean });

/** A road wheel: a rubber tyre, a dished disc of the colour of the tank, a hub, and bolts around it. */
function roadWheel(sheet: Sheet, [cx, cy, r]: Circle, tyre = true, z = 0) {
  if (tyre) sheet.disc(cx, cy, r, { z: z - 0.4, edge: r * 0.3, of: RUBBER });
  sheet.disc(cx, cy, tyre ? r * 0.78 : r, { z: z - 0.25, edge: 0.2 });
  sheet.disc(cx, cy, r * 0.62, { z: z - 0.55, edge: 0.08, lean: [0, 0.2] });
  if (r > 1.2)
    for (let i = 0; i < 6; i++) {
      const turn = (i / 6) * Math.PI * 2;
      sheet.rivets(cx + Math.cos(turn) * r * 0.45, cy + Math.sin(turn) * r * 0.45, 0, 0, 1, 0.16);
    }
  sheet.disc(cx, cy, r * 0.28, { z: z - 0.05, edge: r * 0.2, of: STEEL });
}

/** A wheel with holes between its spokes, as the idler of a track. */
function spokedWheel(sheet: Sheet, [cx, cy, r]: Circle, holes: number, z = 0.2) {
  sheet.disc(cx, cy, r, { z: z - 0.4, edge: r * 0.25, of: RUBBER });
  sheet.disc(cx, cy, r * 0.8, { z: z - 0.2, edge: 0.2 });
  for (let i = 0; i < holes; i++) {
    const turn = (i / holes) * Math.PI * 2 + 0.3;
    const [x, y] = [cx + Math.cos(turn) * r * 0.5, cy + Math.sin(turn) * r * 0.5];
    sheet.disc(x, y, r * 0.17, { z: z - 1.4, edge: 0.05, of: DEEP });
  }
  sheet.disc(cx, cy, r * 0.25, { z: z + 0.05, edge: r * 0.2, of: STEEL });
}

/** The toothed wheel that drives a track. */
function sprocket(sheet: Sheet, [cx, cy, r]: Circle, z = 0.2) {
  sheet.disc(cx, cy, r, { z: z - 0.4, edge: 0.15, of: STEEL });
  for (let i = 0; i < 12; i++) {
    const turn = (i / 12) * Math.PI * 2;
    const [x, y] = [cx + Math.cos(turn) * r * 0.95, cy + Math.sin(turn) * r * 0.95];
    sheet.disc(x, y, r * 0.16, { z: z - 1.2, edge: 0.05, of: DEEP });
  }
  sheet.disc(cx, cy, r * 0.72, { z: z - 0.3, edge: 0.15 });
  sheet.disc(cx, cy, r * 0.55, { z: z - 0.6, edge: 0.1, lean: [0, 0.2] });
  sheet.disc(cx, cy, r * 0.3, { z, edge: r * 0.2, of: STEEL });
}

/** A track: a band of links stretched around its wheels. */
function track(sheet: Sheet, wheels: Circle[], thick: number) {
  const band = around(wheels, thick / 2);
  sheet.stroke([...band, band[0]], thick, { z: -0.3, edge: 0.3, of: TRACK }, 0.85);
}

/** A hatch: a plate with its hinges. */
function hatch(sheet: Sheet, x0: number, y0: number, x1: number, y1: number, z: number) {
  sheet.box(x0, y0, x1, y1, 0.25, { z, edge: 0.2 });
  sheet.rivets(x0 + 0.3, (y0 + y1) / 2, x1 - 0.3, (y0 + y1) / 2, 2, 0.18);
}

/** A slit to look out of, or a window, in a frame. */
function slit(sheet: Sheet, x0: number, y0: number, x1: number, y1: number, z: number) {
  sheet.box(x0 - 0.2, y0 - 0.2, x1 + 0.2, y1 + 0.2, 0.15, { z: z + 0.2, edge: 0.15 });
  sheet.box(x0, y0, x1, y1, 0.1, { z: z - 0.4, edge: 0.05, of: GLASS });
}

/** The skirt of the Hovercraft along its bottom, in bags of rubber that the air fills. */
function skirt(sheet: Sheet, top: number) {
  sheet.box(0, top, 28, 12, 1.2, { z: -0.1, edge: 0.8, tube: 0.9, of: RUBBER });
  const bags = 15;
  for (let i = 0; i < bags; i++) {
    const x = (28 * i) / bags;
    sheet.box(x, top + 0.3, x + 28 / bags, 12.3, 0.8, { z: 0, edge: 0.7, drum: 0.6, of: RUBBER });
  }
}

/**
 * The parts of each type on its sheet, facing right, in pixels of the field from the top left of its box, after the
 * tank of the real world it is drawn after (TANK_SHAPES). They are cut to the outline of the type.
 */
const PARTS: Record<TankType, (s: Sheet) => void> = {
  tank(s) {
    const wheels = TANK_SHAPES.tank.wheels;
    track(s, wheels, 0.8);
    // Hull: the sloped rear, the deck, the long glacis, and the fender over the track
    plate(
      s,
      [
        [2.4, 4.6],
        [19.2, 4.6],
        [20.6, 5.2],
        [1.6, 5.2]
      ],
      { z: 0.2, lean: [0, -0.7] }
    );
    plate(
      s,
      [
        [1.4, 5.1],
        [20.6, 5.1],
        [25, 6.6],
        [25, 7.3],
        [0.8, 7.3]
      ],
      { z: 0, lean: [0, 0.03] }
    );
    plate(
      s,
      [
        [19.2, 4.6],
        [27.7, 7.4, 0.4],
        [27.6, 8.0],
        [24.6, 7.3],
        [20.4, 5.2]
      ],
      { z: 0.3, lean: [-0.3, -0.35] }
    );
    plate(
      s,
      [
        [0.3, 7.2],
        [0.4, 6.0, 0.3],
        [2.4, 4.6],
        [2, 7.3]
      ],
      { z: 0.2, lean: [0.35, -0.2] }
    );
    s.box(0.6, 6.7, 27.4, 7.4, 0.2, { z: 0.7, edge: 0.25, lean: [0, -0.4] });
    s.groove(2.2, 5.2, 20.4, 5.2, 0.25, 0.25);
    // Driver's hatch and the hull gun on the glacis, a fuel drum and a tool box on the side
    s.box(21, 4.8, 23.4, 6.1, 0.3, { z: 0.9, edge: 0.25 });
    s.disc(25.3, 6.8, 0.55, { z: 1.2, edge: 0.4 });
    s.box(2.6, 5.4, 6.4, 6.6, 0.6, { z: 0.9, edge: 0.4, tube: 0.7 });
    s.groove(4.5, 5.4, 4.5, 6.6, 0.25, 0.3);
    s.box(15.4, 5.5, 18.6, 6.5, 0.2, { z: 0.7, edge: 0.2 });
    s.rivets(7.4, 6.2, 14.2, 6.2, 6, 0.2);
    // Five large road wheels, the sprocket at the back and the idler at the front
    for (const wheel of wheels.slice(1, -1)) roadWheel(s, wheel, true, 0.2);
    sprocket(s, wheels[0]);
    spokedWheel(s, wheels[wheels.length - 1], 6);
    // Turret: a large casting with the mantlet in front and the cupola at the back
    s.box(6.4, 0.6, 18.4, 4.7, 1.6, { z: 1.1, edge: 0.7, drum: 1.8, tube: 1.0 });
    s.box(14.4, 0.8, 18.6, 3.8, 1.1, { z: 2.4, edge: 0.6, tube: 1.0 });
    s.groove(14.5, 1.0, 14.5, 3.7, 0.3, 0.35);
    s.box(9.0, 0, 12.0, 1.2, 0.5, { z: 2.0, edge: 0.4, drum: 0.7, lean: [0, -0.4] });
    s.groove(6.8, 4.4, 17.8, 4.4, 0.35, 0.35);
    s.groove(7, 2.6, 13.6, 2.4, 0.22, 0.2);
    s.rivets(8, 3.4, 12.6, 3.4, 4, 0.2);
    s.disc(7.6, 1.9, 0.35, { z: 2.2, edge: 0.25 });
  },
  heavy(s) {
    const wheels = TANK_SHAPES.heavy.wheels;
    track(s, wheels, 0.8);
    // Steel road wheels, the idler at the back and the sprocket at the front
    for (const wheel of wheels.slice(1, -1)) roadWheel(s, wheel, false, 0.2);
    spokedWheel(s, wheels[0], 8);
    sprocket(s, wheels[wheels.length - 1]);
    flat(
      s,
      [
        [0.3, 4.2],
        [24.2, 4.1],
        [25.6, 4.7],
        [0.3, 4.8]
      ],
      0.2,
      [0, -0.7]
    );
    flat(
      s,
      [
        [0.3, 4.7],
        [25.6, 4.6],
        [30.6, 8.1],
        [0.4, 8.1]
      ],
      0.1
    );
    plate(
      s,
      [
        [24.2, 4.1],
        [33.7, 7.3, 0.4],
        [32.6, 8.6],
        [30.4, 8.1],
        [25.6, 4.7]
      ],
      { z: 0.3, lean: [-0.25, -0.4] }
    );
    s.groove(0.5, 4.75, 25.6, 4.7, 0.25, 0.25);
    s.groove(25.6, 4.7, 30.4, 8.0, 0.28, 0.25);
    s.box(0.5, 7.6, 30.4, 8.3, 0.2, { z: 0.5, edge: 0.2, lean: [0, -0.3] });
    for (const x of [6.4, 12.6, 18.8]) s.groove(x, 4.9, x, 7.6, 0.25, 0.25);
    s.box(2.2, 5.4, 11.6, 5.9, 0.2, { z: 0.6, edge: 0.15, of: STEEL });
    s.box(13.8, 5.3, 17.4, 6.2, 0.2, { z: 0.6, edge: 0.2 });
    s.disc(27.6, 5.6, 0.55, { z: 1, edge: 0.35 });
    s.louvres(1.4, 4.2, 6.4, 4.7, 5);
    // The long turret, flat sides, the narrow mantlet and the cupola
    flat(
      s,
      [
        [5.4, 4.2],
        [4.7, 3.4, 0.2],
        [4.8, 1.0, 0.4],
        [6.0, 0.5, 0.4],
        [19.2, 0.4, 0.4],
        [21.6, 3.8, 0.4],
        [20.8, 4.2]
      ],
      1.1
    );
    flat(
      s,
      [
        [6.0, 0.5],
        [19.2, 0.4],
        [19.6, 1.2],
        [5.0, 1.2]
      ],
      1.3,
      [0, -0.7]
    );
    plate(
      s,
      [
        [19.2, 0.4],
        [21.6, 3.8],
        [20.8, 4.2],
        [18.6, 4.2],
        [18.4, 1.2]
      ],
      { z: 1.5, lean: [-0.4, -0.15] }
    );
    s.box(19.2, 0.6, 22.2, 3.4, 1.2, { z: 2.4, edge: 0.6, tube: 1.0, drum: 0.6 });
    s.box(8.2, 0.0, 11.0, 1.0, 0.4, { z: 2.2, edge: 0.3, drum: 0.7 });
    s.groove(5.0, 3.9, 20.6, 3.9, 0.3, 0.35);
    s.box(6.0, 1.9, 15.6, 3.2, 0.2, { z: 1.3, edge: 0.15 });
    for (const x of [7.2, 8.8, 10.4, 12.0, 13.6]) s.disc(x, 2.55, 0.3, { z: 1.8, edge: 0.2, of: STEEL });
    s.disc(17.2, 2.2, 0.35, { z: 1.8, edge: 0.25 });
  },
  car(s) {
    // The hull is alike at both ends, as it drives both ways
    plate(
      s,
      [
        [0, 6.3],
        [3.4, 4.8],
        [30.6, 4.8],
        [34, 6.3],
        [34, 7.0],
        [0, 7.0]
      ],
      { z: 0.3, lean: [0, -0.35] }
    );
    plate(
      s,
      [
        [0, 6.9],
        [34, 6.9],
        [34, 7.3],
        [31.2, 8.6],
        [2.8, 8.6],
        [0, 7.3]
      ],
      { z: 0.2, lean: [0, 0.4] }
    );
    plate(
      s,
      [
        [30.6, 4.8],
        [34, 6.3],
        [33.2, 6.9],
        [30.2, 5.4]
      ],
      { z: 0.6, lean: [-0.4, -0.6] }
    );
    plate(
      s,
      [
        [3.4, 4.8],
        [0, 6.3],
        [0.8, 6.9],
        [3.8, 5.4]
      ],
      { z: 0.6, lean: [0.4, -0.6] }
    );
    s.groove(0.3, 6.95, 33.7, 6.95, 0.3, 0.3);
    for (const [x0, x1] of [
      [1.0, 8.0],
      [26.0, 33.0]
    ])
      s.box(x0, 6.6, x1, 7.2, 0.25, { z: 0.9, edge: 0.25, lean: [0, -0.4] });
    s.box(9.6, 5.4, 24.4, 6.4, 0.2, { z: 0.7, edge: 0.2 });
    for (const x of [13, 17, 21]) s.groove(x, 5.5, x, 6.3, 0.2, 0.3);
    slit(s, 30.4, 5.4, 31.6, 5.8, 0.6);
    slit(s, 2.4, 5.4, 3.6, 5.8, 0.6);
    // The tall oscillating turret: a collar, and the upper part with the gun on its trunnions
    plate(
      s,
      [
        [11.4, 4.9],
        [12.0, 2.6],
        [21.8, 2.6],
        [22.6, 4.9]
      ],
      { z: 1.0, edge: 0.4, lean: [0, 0.05] }
    );
    s.groove(11.8, 3.0, 22, 3.0, 0.3, 0.35);
    plate(
      s,
      [
        [12.6, 2.8],
        [12.8, 0.6, 0.4],
        [14.4, 0, 0.4],
        [20.2, 0, 0.4],
        [22.4, 1.2, 0.5],
        [22.0, 2.8]
      ],
      { z: 1.6, edge: 0.6, lean: [0, 0.04] }
    );
    s.box(12.8, 0, 22.0, 2.8, 0.8, { z: 1.6, edge: 0.6, drum: 1.2, tube: 0.5 });
    s.disc(17.0, 2.0, 0.9, { z: 2.6, edge: 0.4 });
    s.disc(17.0, 2.0, 0.45, { z: 2.8, edge: 0.3, of: STEEL });
    s.box(18.8, 0.5, 21.6, 1.4, 0.2, { z: 2.2, edge: 0.2 });
    // Wheels with tyres at the ends, and the steel wheels between them, which have ridges for a grip
    TANK_SHAPES.car.wheels.forEach((wheel, i) => {
      const [x, y, r] = wheel;
      if (i === 0 || i === 3) roadWheel(s, wheel, true, 0.8);
      else {
        s.disc(x, y, r, { z: 0.5, edge: 0.2, of: STEEL });
        for (let k = 0; k < 14; k++) {
          const a = (k / 14) * Math.PI * 2;
          s.groove(
            x + Math.cos(a) * r * 0.8,
            y + Math.sin(a) * r * 0.8,
            x + Math.cos(a) * r,
            y + Math.sin(a) * r,
            0.25,
            0.4
          );
        }
        s.disc(x, y, r * 0.6, { z: 0.7, edge: 0.2 });
        s.disc(x, y, r * 0.25, { z: 0.9, edge: 0.2, of: STEEL });
      }
    });
  },
  halftrack(s) {
    // The track: the idler, the road wheels and the sprocket; and the front wheel, which steers
    const wheels = TANK_SHAPES.halftrack.wheels;
    track(s, wheels.slice(0, -1), 0.7);
    for (const wheel of wheels.slice(1, -2)) roadWheel(s, wheel, false, 0.2);
    spokedWheel(s, wheels[0], 6);
    sprocket(s, wheels[wheels.length - 2]);
    roadWheel(s, wheels[wheels.length - 1], true, 0);
    // The faceted hull: the upper plates lean in, the lower ones out
    plate(
      s,
      [
        [1.0, 3.4],
        [18.2, 3.4],
        [28, 6.0],
        [28, 6.4],
        [0.5, 6.4],
        [0.3, 6.0]
      ],
      { z: 0.3, lean: [0, -0.3] }
    );
    plate(
      s,
      [
        [0.4, 6.3],
        [28, 6.3],
        [28, 7.6],
        [22.6, 7.8],
        [21.8, 8.6],
        [1.4, 8.6]
      ],
      { z: 0.2, lean: [0, 0.35] }
    );
    s.groove(0.5, 6.35, 27.4, 6.35, 0.3, 0.3);
    s.groove(18.2, 3.5, 18.2, 6.3, 0.25, 0.3);
    s.rivets(1.4, 4.0, 17.4, 4.0, 12, 0.18);
    s.box(2.6, 4.6, 9.0, 5.6, 0.2, { z: 0.6, edge: 0.2, of: STEEL });
    s.box(9.8, 4.5, 11.8, 5.8, 0.2, { z: 0.6, edge: 0.2 });
    s.louvres(22.2, 5.1, 25.8, 6.0, 4);
    slit(s, 17.4, 3.9, 18.6, 4.3, 0.4);
    s.box(16.8, 6.6, 27.4, 7.2, 0.3, { z: 0.7, edge: 0.3, lean: [0, -0.4] });
    // The short gun on top of the fighting compartment, behind its shield
    plate(
      s,
      [
        [11.6, 3.4],
        [11.8, 1.4, 0.3],
        [13.0, 0, 0.4],
        [16.4, 0, 0.4],
        [17.2, 1.4],
        [17.4, 3.4]
      ],
      { z: 1.1, lean: [-0.05, 0.02] }
    );
    s.box(12.4, 0, 17.0, 3.0, 0.5, { z: 1.6, edge: 0.4, tube: 0.6 });
    s.groove(12.2, 3.0, 17.2, 3.0, 0.3, 0.35);
    s.disc(14.0, 1.8, 0.7, { z: 2.4, edge: 0.35, of: STEEL });
  },
  hover(s) {
    skirt(s, 8.4);
    flat(
      s,
      [
        [0, 7.2],
        [28, 7.2],
        [28, 9.0],
        [0, 9.0]
      ],
      0.8,
      [0, 0.05]
    );
    s.box(0, 7.0, 28, 7.7, 0.3, { z: 1.1, edge: 0.3, lean: [0, -0.6] });
    s.rivets(0.8, 8.4, 27.2, 8.4, 18, 0.2);
    // The ducted fans at the back, with the rudders behind them
    s.box(0.2, 1.2, 6.8, 7.4, 1.0, { z: 1.0, edge: 0.7, drum: 1.6 });
    s.groove(0.6, 4.3, 6.4, 4.3, 0.4, 0.4);
    for (const x of [1.4, 3.5, 5.6]) s.groove(x, 1.8, x, 6.9, 0.3, 0.3);
    s.box(7.0, 5.6, 9.8, 7.3, 0.3, { z: 0.9, edge: 0.3 });
    // The deckhouse with the gun mount in the middle, the bridge at the front
    plate(
      s,
      [
        [10.8, 7.4],
        [11.4, 1.0, 0.4],
        [12.4, 0, 0.4],
        [15.6, 0, 0.4],
        [16.6, 1.0, 0.4],
        [17.2, 7.4]
      ],
      { z: 1.0, lean: [0, 0.03] }
    );
    s.box(11.4, 0, 16.6, 2.6, 0.8, { z: 1.8, edge: 0.6, drum: 1.4, tube: 0.5 });
    s.groove(11.2, 2.8, 16.8, 2.8, 0.3, 0.35);
    hatch(s, 12.4, 4.0, 15.6, 6.4, 1.3);
    plate(
      s,
      [
        [20.6, 7.4],
        [21.0, 3.0, 0.3],
        [26.4, 3.0, 0.3],
        [27.6, 5.0, 0.3],
        [27.6, 7.4]
      ],
      { z: 0.9, lean: [0, 0.03] }
    );
    s.box(21.0, 2.9, 26.4, 3.5, 0.2, { z: 1.2, edge: 0.2, lean: [0, -0.6] });
    for (const x of [21.8, 23.4, 25.0]) slit(s, x, 3.9, x + 1.2, 4.8, 1.0);
    s.box(26.6, 4.0, 27.4, 5.2, 0.2, { z: 1.1, edge: 0.2, of: STEEL });
  },
  bunker(s) {
    // The concrete around the turret, poured in rings, with the earth piled against it
    plate(
      s,
      [
        [0, 12],
        [1.4, 8.0, 0.8],
        [4.4, 6.2, 0.8],
        [17.6, 6.2, 0.8],
        [20.6, 8.0, 0.8],
        [22, 12]
      ],
      { z: 0.6, edge: 0.8, of: CONCRETE, lean: [0, 0.02] }
    );
    plate(
      s,
      [
        [1.4, 8.0],
        [4.4, 6.2],
        [17.6, 6.2],
        [20.6, 8.0],
        [21, 8.6],
        [1.0, 8.6]
      ],
      { z: 0.8, of: CONCRETE, lean: [0, -0.5] }
    );
    for (const y of [9.6, 11.0]) s.groove(1.0, y, 21.0, y, 0.25, 0.2);
    for (const x of [6.0, 11.2, 16.4]) s.groove(x, 8.7, x, 12, 0.25, 0.2);
    s.groove(3.4, 7.1, 18.6, 7.1, 0.25, 0.2);
    // The steel turret: a low dome that rises out of its well, with its embrasures and a ring of bolts
    plate(
      s,
      [
        [5.4, 6.4],
        [5.4, 3.0, 0.6],
        [6.4, 1.4, 1.6],
        [9.4, 0, 1.2],
        [12.6, 0, 1.2],
        [15.6, 1.4, 1.6],
        [16.6, 3.0, 0.6],
        [16.6, 6.4]
      ],
      { z: 1.2, edge: 0.8 }
    );
    s.box(5.4, 0, 16.6, 6.4, 2.4, { z: 1.4, edge: 0.8, drum: 2.4, tube: 1.6 });
    s.box(5.2, 5.2, 16.8, 6.4, 0.3, { z: 1.2, edge: 0.3, of: STEEL });
    s.rivets(5.8, 5.8, 16.2, 5.8, 9, 0.22);
    s.box(12.6, 2.4, 16.0, 3.8, 0.4, { z: 2.4, edge: 0.3 });
    s.box(13.2, 2.8, 15.6, 3.4, 0.2, { z: 1.0, edge: 0.05, of: DEEP });
    s.groove(6.0, 1.9, 16.0, 1.9, 0.3, 0.3);
    s.disc(8.0, 3.6, 0.5, { z: 2.6, edge: 0.3, of: STEEL });
  },
  triple(s) {
    // Six road wheels, the sprocket at the back and the idler at the front
    const wheels = TANK_SHAPES.triple.wheels;
    track(s, wheels, 0.75);
    for (const wheel of wheels.slice(1, -1)) roadWheel(s, wheel, true, 0.2);
    sprocket(s, wheels[0]);
    spokedWheel(s, wheels[wheels.length - 1], 5);
    flat(
      s,
      [
        [0.4, 5.2],
        [21.6, 5.2],
        [23.0, 5.8],
        [0.4, 5.8]
      ],
      0.2,
      [0, -0.7]
    );
    flat(
      s,
      [
        [0.4, 5.8],
        [23, 5.8],
        [27.6, 7.4],
        [27.4, 8.4],
        [0.4, 8.2]
      ],
      0.1
    );
    plate(
      s,
      [
        [21.6, 5.2],
        [27.8, 7.0],
        [27.4, 7.6],
        [23, 5.8]
      ],
      { z: 0.4, lean: [-0.3, -0.5] }
    );
    s.box(0.4, 7.2, 27.2, 7.9, 0.2, { z: 0.7, edge: 0.25, lean: [0, -0.4] });
    s.louvres(1.2, 5.9, 4.2, 6.8, 4);
    s.box(23.6, 6.4, 25.4, 7.0, 0.2, { z: 0.7, edge: 0.2 });
    // The large flat turret, the housing of the guns on top, the radar dish folded at the back
    flat(
      s,
      [
        [4.4, 5.3],
        [4.4, 1.6, 0.3],
        [21.6, 1.2, 0.3],
        [24.0, 5.3]
      ],
      1.0
    );
    flat(
      s,
      [
        [4.4, 1.6],
        [21.6, 1.2],
        [22.0, 2.0],
        [4.4, 2.2]
      ],
      1.2,
      [0, -0.7]
    );
    plate(
      s,
      [
        [21.6, 1.2],
        [24.0, 5.3],
        [22.2, 5.3],
        [22.0, 2.0]
      ],
      { z: 1.4, lean: [-0.45, -0.1] }
    );
    for (const x of [9.6, 15.2]) s.groove(x, 2.3, x, 5.1, 0.25, 0.3);
    s.groove(4.6, 4.9, 23.6, 4.9, 0.3, 0.35);
    s.box(10.0, 2.8, 14.6, 4.2, 0.3, { z: 1.5, edge: 0.25 });
    s.box(16.2, 2.6, 21.0, 3.6, 0.2, { z: 1.4, edge: 0.2 });
    s.box(10.6, 0.1, 17.8, 1.6, 0.4, { z: 2.0, edge: 0.4, tube: 0.6 });
    for (const x of [12, 14, 16]) s.disc(x, 0.9, 0.5, { z: 2.6, edge: 0.3, of: STEEL });
    s.box(5.8, 0.0, 9.4, 1.8, 0.6, { z: 2.2, edge: 0.4, drum: 1.2, lean: [0.3, 0] });
    s.box(7.2, 0.4, 8.0, 1.6, 0.2, { z: 1.8, edge: 0.2, of: STEEL });
  }
};

/** Marks the points of the sheet that are of the tank, and tells how far inside its outline each of them is. */
function cut(sheet: Sheet, type: TankType) {
  const { body, gear } = TANK_SHAPES[type];
  const round = new Float32Array(sheet.z.length);
  for (const loop of [...body, ...gear]) {
    const [xs, ys] = [loop.map(([x]) => x), loop.map(([, y]) => y)];
    sheet.each(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (x, y, at) => {
      const depth = inLoops(x, y, [loop]);
      if (depth <= 0) return;
      sheet.on[at] = 1;
      round[at] = Math.max(round[at], depth);
    });
  }
  // What is between the wheels and under the tracks is the dark under the tank
  for (const loop of gear) sheet.shape(loop, { z: -2, edge: 0.1, of: DEEP });
  return round;
}

/** A number from 0 to 1 for a point of a grid, the same each time. */
function grain(i: number, j: number, seed: number) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth noise of our own, from 0 to 1, the same at the same place. */
export function noise(x: number, y: number, seed: number) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = (x - i) * (x - i) * (3 - 2 * (x - i));
  const v = (y - j) * (y - j) * (3 - 2 * (y - j));
  return (
    (grain(i, j, seed) * (1 - u) + grain(i + 1, j, seed) * u) * (1 - v) +
    (grain(i, j + 1, seed) * (1 - u) + grain(i + 1, j + 1, seed) * u) * v
  );
}

/** The light: from above, a little from the left and towards the viewer. The same whichever way a tank faces. */
const LIGHT = (() => {
  const [x, y, z] = [-0.2, -0.76, 0.6];
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
})();
/** Half way between the light and the viewer, where a surface gleams the most. */
const HALF = (() => {
  const length = Math.hypot(LIGHT[0], LIGHT[1], LIGHT[2] + 1);
  return [LIGHT[0] / length, LIGHT[1] / length, (LIGHT[2] + 1) / length];
})();

/** Each point blurred with those around it, as far as a reach, in two passes. */
function blurred(sheet: Sheet, reach: number) {
  const { wide, high } = sheet;
  const r = Math.max(1, Math.round(reach * sheet.scale));
  const pass = (from: Float32Array, step: number, length: number, line: number, lines: number) => {
    const to = new Float32Array(from.length);
    for (let l = 0; l < lines; l++) {
      const at = (i: number) => l * line + Math.max(0, Math.min(length - 1, i)) * step;
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += from[at(i)];
      for (let i = 0; i < length; i++) {
        to[at(i)] = sum / (2 * r + 1);
        sum += from[at(i + r + 1)] - from[at(i - r)];
      }
    }
    return to;
  };
  return pass(pass(sheet.z, 1, wide, wide, high), wide, high, 1, wide);
}

/** A tank lit, before it has a colour: for each pixel how much light of the colour, grey and white it has, and its cover. */
export interface Lit {
  wide: number;
  high: number;
  /** Four numbers a pixel: the share of the colour, the share of grey, the white over it, and the cover from 0 to 1. */
  values: Float32Array;
}

/**
 * Shapes and lights a tank of a type, at a size in pixels of the canvas for each of the field.
 *
 * @param fine How many points each way are lit for a pixel of the canvas, so that its edges are smooth.
 */
export function lightTank(
  type: TankType,
  flipped: boolean,
  scale: number,
  fine = scale < 2.5 ? 4 : scale < 5 ? 3 : 2
): Lit {
  const sheet = shapeTank(type, flipped, scale * fine);
  return lightSheet(sheet, fine, seedOfType(type));
}

/** A number of its own for a type, so that the wear of each is its own. */
const seedOfType = (type: TankType) =>
  TANK_WIDTHS[type] * 31 + TANK_PLANS[type].length * 7 + TANK_PLANS[type][0].length;

/** The heights and the materials of a tank of a type, at a number of points for each pixel of the field. */
export function shapeTank(type: TankType, flipped: boolean, scale: number): Sheet {
  const sheet = new Sheet(TANK_WIDTHS[type], TANK_HEIGHT, scale, flipped);
  const round = cut(sheet, type);
  PARTS[type](sheet);
  const { z, on } = sheet;
  // The whole outline is round at its edge, so that it catches the light on top and falls off below
  const EDGE = 0.7;
  for (let at = 0; at < z.length; at++)
    if (on[at] && round[at] < EDGE) z[at] -= EDGE - Math.sqrt(EDGE * EDGE - (EDGE - round[at]) ** 2);
  return sheet;
}

/** Lights what is shaped on a sheet. A wreck is burnt, from 0 (worn paint, as a whole tank) to 1 (nearly all soot). */
export function lightSheet(sheet: Sheet, fine: number, seed: number, burnt = 0): Lit {
  const { wide, high, z, on, of, width, flipped } = sheet;
  const around = blurred(sheet, 0.9);

  const [outWide, outHigh] = [Math.ceil(wide / fine), Math.ceil(high / fine)];
  const values = new Float32Array(outWide * outHigh * 4);
  const s = sheet.scale;
  const flat = Math.hypot(LIGHT[0], LIGHT[1]);
  for (let row = 0; row < high; row++) {
    for (let column = 0; column < wide; column++) {
      const at = row * wide + column;
      if (!on[at]) continue;
      const here = z[at];
      const near = (other: number, inside: boolean) => (inside && on[other] ? z[other] : here);
      // The slope of the surface, kept from being so steep at a step that it is only black or white
      const slope = (a: number, b: number) => Math.max(-1.8, Math.min(1.8, ((b - a) * s) / 2));
      const dx = slope(near(at - 1, column > 0), near(at + 1, column < wide - 1));
      const dy = slope(near(at - wide, row > 0), near(at + wide, row < high - 1));
      const length = Math.sqrt(dx * dx + dy * dy + 1);
      const nx = -dx / length;
      const ny = -dy / length;
      const nz = 1 / length;
      const material = MATERIALS[of[at]];
      const px = (column + 0.5) / s;
      const py = (row + 0.5) / s;
      // The place on the tank facing right, so that the wear turns with it
      const tx = flipped ? width - px : px;

      // What stands between the point and the light throws its shadow on it
      let shadow = 0;
      for (let step = 1; step <= 6; step++) {
        const far = step * 0.3;
        const cx = Math.floor((px + (LIGHT[0] / flat) * far) * s);
        const cy = Math.floor((py + (LIGHT[1] / flat) * far) * s);
        if (cx < 0 || cy < 0 || cx >= wide) break;
        const other = cy * wide + cx;
        if (on[other] && z[other] > here + (far * LIGHT[2]) / flat + 0.05) shadow += 1 / 6;
      }
      const hollow = Math.max(0, Math.min(1, (around[at] - here) * 0.55));
      const ridge = Math.max(0, here - around[at]);
      const facing = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
      const sky = 0.5 - ny * 0.5;
      let light = 0.09 + 0.36 * sky + 1.32 * facing * (1 - 0.65 * Math.min(1, shadow * 1.6));
      light *= 1 - hollow * 0.85;
      // Towards the ground less of the sky is seen
      light *= 1 - 0.16 * (py / TANK_HEIGHT);
      let { share, grey } = material;
      let gleam = material.gleam;

      if (material.painted) {
        const patch = noise(tx * 0.35, py * 0.5, seed) - 0.5;
        const speckle = noise(tx * 2.3, py * 2.3, seed + 1) - 0.5;
        share *= 1 + (GRIME * 0.22 + 0.03) * patch + GRIME * 0.12 * speckle;
        // Streaks that the rain has drawn down, and dust that is thicker towards the ground
        const streak = Math.max(0, noise(tx * 1.7, py * 0.22, seed + 2) - 0.55) * 1.6;
        share *= 1 - GRIME * 0.4 * streak;
        const dust = Math.max(0, py / TANK_HEIGHT - 0.35) * noise(tx * 0.9, py * 0.9, seed + 3);
        share *= 1 - GRIME * 0.35 * dust;
        grey += GRIME * 0.4 * dust;
        gleam *= 1 - GRIME * 0.5 * dust;
        // Paint is gone first where an edge stands out, in flakes, and in a few thin scratches
        const flake = noise(tx * 1.1, py * 1.4, seed + 4) * 0.45 + noise(tx * 4.6, py * 5.2, seed + 5) * 0.55;
        const worn = flake + Math.min(0.4, ridge * 1.5) > 1.16 - WEAR * 0.26;
        const scratch = Math.abs(noise(tx * 0.5 + py * 0.9, py * 0.35, seed + 6) - 0.5) < 0.008 * WEAR;
        if (worn) {
          share = 0.5 + Math.min(0.5, ridge);
          grey = 0.35;
          gleam = 2;
        } else if (scratch) {
          share *= 1.25;
          grey = 0.25;
        }
      }
      if (burnt > 0) {
        // Soot over most of it, the most at the top where the fire came out, with a little pale ash in it, and what is
        // left of the paint dull around it
        const cloud = noise(tx * 0.28, py * 0.34, seed + 7) * 0.6 + noise(tx * 1.3, py * 1.5, seed + 8) * 0.4;
        const soot = Math.max(0, Math.min(1, (cloud - 0.98 + burnt * 0.95 - (py / TANK_HEIGHT) * 0.2) * 2.6));
        const ash = Math.max(0, noise(tx * 1.9, py * 2.4, seed + 9) - 0.66) * 1.9 * burnt;
        const bare = material.painted ? 0.16 + 0.5 * ash : Math.min(share, 0.16);
        share = share * 0.5 * (1 - soot) + bare * soot;
        grey = Math.max(grey, 0.3) * (1 - soot) + 0.8 * soot;
        gleam *= 1 - 0.85 * Math.max(soot, 0.5);
      }
      const shine = Math.pow(Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]), 34);
      const white = shine * GLEAM * gleam * (1 - shadow) * (1 - hollow);

      const out = (Math.floor(row / fine) * outWide + Math.floor(column / fine)) * 4;
      values[out] += share * light;
      values[out + 1] += grey * share * light;
      values[out + 2] += white;
      values[out + 3] += 1;
    }
  }
  for (let out = 0; out < values.length; out += 4) {
    const count = values[out + 3];
    if (count === 0) continue;
    values[out] /= count;
    values[out + 1] /= count;
    values[out + 2] /= count;
    values[out + 3] = count / (fine * fine);
  }
  return { wide: outWide, high: outHigh, values };
}

const toLinear = (part: number) => (part / 255) ** 2.2;
const toScreen = (part: number) => Math.round(255 * Math.max(0, Math.min(1, part)) ** (1 / 2.2));

/** A colour with a light on it: a share of it, some of that grey, and white over it. Its hue stays the same. */
export function litColor(color: readonly number[], share: number, grey: number, white: number): number[] {
  const bright = color[0] * 0.21 + color[1] * 0.72 + color[2] * 0.07;
  let parts = color.map((part) => part * (share - grey) + (bright * 0.8 + 0.06) * grey);
  // Brighter than the screen can show turns to white, and not to another hue
  const most = Math.max(...parts);
  let over = white;
  if (most > 1) {
    parts = parts.map((part) => part / most);
    over += (most - 1) * 0.12;
  }
  const cover = over / (1 + over);
  return parts.map((part) => toScreen(part + (1 - part) * cover));
}

export const linear = (color: string) => [1, 3, 5].map((at) => toLinear(parseInt(color.slice(at, at + 2), 16)));

/**
 * How many pictures are kept: more than ten tanks need both ways they face. Beyond it the ones used the longest ago
 * are let go, never those of the tanks on the screen.
 */
const KEPT = 160;
const litTanks = keptOf<string, Lit>(KEPT);
const painted = keptOf<string, HTMLCanvasElement>(KEPT);
onPicturesLost(() => painted.clear());

/**
 * How many tanks may still be shaped and lit in a frame. The field gives one to each of its frames, so that the first
 * frame of a round does not wait for all of its tanks: those over it are drawn rough, and fine in the frames after.
 */
export interface Allowance {
  left: number;
}

/** The size a rough picture is painted in: a tenth of the work of a fine one on a phone, and less on a larger screen. */
const ROUGH = { scale: 1, fine: 2 };
/** The rough pictures, so that what is put together from one is not kept as if it were fine (wreckPaint.ts). */
const roughs = new WeakSet<HTMLCanvasElement>();
export const isRough = (image: HTMLCanvasElement) => roughs.has(image);

/**
 * The worker that shapes and lights beside the page (tankLight.worker.ts), and what it has been asked for and has not
 * made yet. To shape and light a tank or a wreck takes a slow screen a frame or more, and ten tanks that blow up need
 * some thirty of them (issue 508). Null where there is no worker, or it failed: then the page does it, one in a frame.
 */
let lighter: Worker | null | undefined;
const asked = new Set<string>();

function lighterOf() {
  if (lighter !== undefined) return lighter;
  lighter = null;
  if (typeof Worker === "undefined") return null;
  try {
    const worker = new Worker(new URL("./tankLight.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<LightMade>) => {
      asked.delete(data.key);
      keepLit(data.key, data.lit);
    };
    // A worker that cannot start or fails: the page shapes and lights as it did before
    worker.onerror = () => {
      lighter = null;
      asked.clear();
      worker.terminate();
    };
    lighter = worker;
  } catch {
    lighter = null;
  }
  return lighter;
}

function keepLit(shape: string, lit: Lit) {
  litTanks.set(shape, lit);
}

const fineName = (name: string, scale: number) => [name, scale].join("|");

/**
 * Has a picture shaped and lit beside the page ahead of when it is drawn, so that it is there by then.
 *
 * @returns True when it is shaped and lit already, false when it is on its way, and null where nothing is made beside
 * the page: then it is for the caller to make it in a frame that has the time.
 */
export function lightAhead(name: string, order: LightOrder, scale: number): boolean | null {
  const shape = fineName(name, scale);
  if (litTanks.has(shape)) return true;
  const worker = lighterOf();
  if (!worker) return null;
  if (!asked.has(shape)) {
    asked.add(shape);
    worker.postMessage({ key: shape, order, scale } satisfies LightAsked);
  }
  return false;
}

/**
 * The picture of a tank or of a wreck, painted the first time it is asked for. With an allowance it is rough until it
 * is shaped and lit: beside the page where that can be, and else in a frame that has the allowance for it.
 *
 * @param name What it is a picture of, with the way it faces.
 * @param light Shapes and lights it, at a size and a fineness.
 * @param order The same in words, for the worker. Without it the page shapes and lights it.
 */
export function picture(
  name: string,
  light: (scale: number, fine?: number) => Lit,
  color: string,
  scale: number,
  allowance?: Allowance,
  order?: LightOrder
) {
  let shape = fineName(name, scale);
  let lit = litTanks.get(shape);
  // A frame that may wait for nothing has it made beside the page, where that can be
  const coming = !lit && allowance !== undefined && order !== undefined && lightAhead(name, order, scale) === false;
  const rough = !lit && allowance !== undefined && (coming || allowance.left <= 0);
  if (rough) {
    shape = [name, "rough"].join("|");
    lit = litTanks.get(shape);
  }
  if (!lit) {
    if (allowance && !rough) allowance.left--;
    lit = rough ? light(ROUGH.scale, ROUGH.fine) : light(scale);
    keepLit(shape, lit);
  }
  const key = `${shape}|${color}`;
  const had = painted.get(key);
  if (had) return had;
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [lit.wide, lit.high];
  const context = canvas.getContext("2d");
  if (!context) return null;
  const image = context.createImageData(lit.wide, lit.high);
  const base = linear(color);
  for (let at = 0; at < lit.values.length; at += 4) {
    const [share, grey, white, cover] = [0, 1, 2, 3].map((i) => lit.values[at + i]);
    if (cover === 0) continue;
    image.data.set([...litColor(base, share, grey, white), Math.round(cover * 255)], at);
  }
  context.putImageData(image, 0, 0);
  if (rough) roughs.add(canvas);
  painted.set(key, canvas);
  return canvas;
}

/** How large a pixel of the field is on a canvas, in steps of a hundredth so that the pictures are found again. */
export function sizeOn(context: CanvasRenderingContext2D) {
  const { a, b } = context.getTransform();
  return Math.max(0.5, Math.round(Math.hypot(a, b) * 100) / 100);
}

/** Traces the body of a tank as the path of the canvas, with the middle of its bottom at (x, y). */
function traceBody(context: CanvasRenderingContext2D, type: TankType, x: number, y: number, angle: number) {
  context.beginPath();
  for (const loop of bodyFacing(type, angle)) {
    loop.forEach(([across, down], i) => {
      const [px, py] = [x - TANK_WIDTHS[type] / 2 + across, y - TANK_HEIGHT + down];
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    });
    context.closePath();
  }
}

/**
 * Draws the body of a tank of a type, with its middle bottom at (x, y). It fills the box of its width (TANK_WIDTHS)
 * by TANK_HEIGHT, which is where it is hit, and has the top of what holds the barrel at the top of the box, where the
 * barrel turns. The barrel is drawn by the caller. As in the original, the tank faces the way its barrel points. It is
 * put on a whole pixel of the canvas, so that it stays sharp.
 *
 * @param angle The angle of the barrel, in degrees: over 90 the tank faces left.
 * @param marks Draws what is on the body, such as its dents, with the body as the clip.
 * @param allowance How many tanks may still be painted in this frame. Without it the tank is painted at once.
 */
export function drawTankBody(
  context: CanvasRenderingContext2D,
  type: TankType,
  x: number,
  y: number,
  color: string,
  angle = 90,
  marks?: (context: CanvasRenderingContext2D) => void,
  allowance?: Allowance
) {
  const scale = sizeOn(context);
  const flipped = angle > 90;
  const light = (size: number, fine?: number) => lightTank(type, flipped, size, fine);
  const image = picture([type, flipped].join("|"), light, color, scale, allowance, { of: "tank", type, flipped });
  if (image) {
    const { a, d, e, f } = context.getTransform();
    const [wide, high] = [Math.ceil(TANK_WIDTHS[type] * scale), Math.ceil(TANK_HEIGHT * scale)];
    const [left, bottom] = [Math.round(a * (x - TANK_WIDTHS[type] / 2) + e), Math.round(d * y + f)];
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.drawImage(image, left, bottom - high, wide, high);
    context.restore();
  }
  if (!marks) return;
  context.save();
  traceBody(context, type, x, y, angle);
  context.clip();
  marks(context);
  context.restore();
}

/**
 * Draws the barrels of a tank. They turn about the top of the turret, at the top of the box of the tank, and are drawn
 * before the body, which covers their roots. A triple turret has two more side by side with the middle one in its wide
 * turret, turned outwards as their missiles fly (SIDE_BARRELS): each missile leaves from the tip of its own.
 *
 * @param angle In degrees: 0 points right and 180 left.
 */
export function drawBarrels(
  context: CanvasRenderingContext2D,
  type: TankType,
  x: number,
  y: number,
  angle: number,
  color: string
) {
  context.save();
  context.lineCap = "round";
  // The middle barrel last, over the other two
  for (const barrel of type === "triple" ? [...SIDE_BARRELS, MIDDLE_BARREL] : [MIDDLE_BARREL]) {
    const turned = (barrelAngle(angle, barrel) * Math.PI) / 180;
    const root: Point = [x + barrel.dx, y - TANK_HEIGHT];
    drawBarrel(
      context,
      root,
      [root[0] + Math.cos(turned) * barrel.length, root[1] - Math.sin(turned) * barrel.length],
      color
    );
  }
  context.restore();
}

/** How wide a barrel is, in pixels of the field: our own value. */
const BARREL = 3.6;

/** Draws a barrel as a tube lit by the same light as the bodies, one tube to its tip with no muzzle on it. */
export function drawBarrel(context: CanvasRenderingContext2D, root: Point, end: Point, color: string) {
  const base = linear(color);
  const length = Math.hypot(end[0] - root[0], end[1] - root[1]);
  // Across the tube, from one side to the other
  const [ax, ay] = [-(end[1] - root[1]) / length, (end[0] - root[0]) / length];
  const r = BARREL / 2;
  const across = context.createLinearGradient(root[0] - ax * r, root[1] - ay * r, root[0] + ax * r, root[1] + ay * r);
  for (let i = 0; i <= 12; i++) {
    const t = -1 + i / 6;
    const out = Math.sqrt(1 - t * t * 0.96);
    const [nx, ny, nz] = [ax * t, ay * t, out];
    const facing = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
    // Its edges are dark on either side, so that it is seen against any sky
    const rim = Math.min(1, (1 - Math.abs(t)) * 2.6 + 0.22);
    const light = (0.09 + 0.36 * (0.5 - ny * 0.5) + 1.32 * facing) * rim * (1 - GRIME * 0.14);
    const shine = Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]) ** 34 * GLEAM * 1.5 * rim;
    across.addColorStop(i / 12, `rgb(${litColor(base, light, light * GRIME * 0.08, shine).join(", ")})`);
  }
  context.lineWidth = BARREL;
  context.strokeStyle = across;
  context.beginPath();
  context.moveTo(...root);
  context.lineTo(...end);
  context.stroke();
  const worn = barrelWear(color, sizeOn(context));
  if (!worn) return;
  context.save();
  context.translate(...root);
  context.rotate(Math.atan2(end[1] - root[1], end[0] - root[0]));
  context.drawImage(worn, 0, -r, length + r, BARREL);
  context.restore();
}

/** The chips and streaks in the paint of a barrel that points to the right, to be turned with it. */
function barrelWear(color: string, scale: number) {
  const key = ["barrel", scale, color].join("|");
  const had = painted.get(key);
  if (had) return had;
  const canvas = document.createElement("canvas");
  // Twice as fine as the screen, as it is turned when it is drawn
  const fine = scale * 2;
  canvas.width = Math.ceil((TURRET_LENGTH + BARREL / 2) * fine);
  canvas.height = Math.ceil(BARREL * fine);
  const context = canvas.getContext("2d");
  if (!context) return null;
  const image = context.createImageData(canvas.width, canvas.height);
  const base = linear(color);
  const metal = litColor(base, 0.5, 0.2, 0);
  const dirt = litColor(base, 0.2, 0.06, 0);
  for (let row = 0; row < canvas.height; row++) {
    for (let column = 0; column < canvas.width; column++) {
      const x = column / fine;
      const y = row / fine;
      // Within the round end of the tube, and fading to its sides, which are turned away
      const side = (y - BARREL / 2) / (BARREL / 2);
      const past = Math.max(0, x - TURRET_LENGTH) / (BARREL / 2);
      const inside = 1 - side * side - past * past;
      if (inside <= 0.12) continue;
      const at = (row * canvas.width + column) * 4;
      const flake = noise(x * 0.8, y * 1.1, 31) * 0.5 + noise(x * 3.4, y * 4.6, 32) * 0.5;
      const chip = flake + (x > TURRET_LENGTH - 1 ? 0.06 : 0) > 0.86 - WEAR * 0.1;
      const streak = Math.max(0, noise(x * 0.35, y * 2.2, 33) - 0.5) * GRIME * 0.7;
      image.data.set(chip ? [...metal, 200 * Math.min(1, inside * 2)] : [...dirt, 255 * streak], at);
    }
  }
  context.putImageData(image, 0, 0);
  painted.set(key, canvas);
  return canvas;
}
