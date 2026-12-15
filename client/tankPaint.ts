import { TankType } from "../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS, TURRET_LENGTH } from "../shared/sim/field";
import { barrelAngle, MIDDLE_BARREL, SIDE_BARRELS } from "../shared/sim/shots";
import { outlines, planFacing, Point, smooth, TANK_PLANS } from "./tanks";

/*
 * How the tanks look (issue 303): machines of plates, wheels and tracks in worn paint. The outlines are those of
 * TANK_PLANS, and each point inside them has a height and a material, and is lit from above by them. A tank is painted
 * once for each type, way it faces, colour and size, and then only copied, so it costs little in a frame. The look was
 * chosen among four on a trial page (PR 307).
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
export const MATERIALS = [PAINT, STEEL, RUBBER, TRACK, DEEP, CONCRETE];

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
function inLoops(px: number, py: number, loops: readonly Point[][]) {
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
  private set(x0: number, y0: number, x1: number, y1: number, form: Form, within: (x: number, y: number) => number) {
    const { z = 0, edge = 0.35, lean = [0, 0], drum = 0, tube = 0, of = PAINT } = form;
    const material = MATERIALS.indexOf(of);
    const [cx, cy, hx, hy] = [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2];
    this.each(x0, y0, x1, y1, (x, y, at) => {
      if (!this.on[at]) return;
      const depth = within(x, y);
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

/** A wheel: a tyre, a dished disc of the colour of the tank and a hub. */
function wheel(sheet: Sheet, cx: number, cy: number, r: number) {
  sheet.disc(cx, cy, r, { z: -0.5, edge: r * 0.3, of: RUBBER });
  sheet.disc(cx, cy, r * 0.74, { z: -0.35, edge: 0.15 });
  sheet.disc(cx, cy, r * 0.6, { z: -0.75, edge: 0.05, lean: [0, 0.3] });
  sheet.disc(cx, cy, r * 0.3, { z: -0.1, edge: r * 0.25, of: STEEL });
}

/** The track around the wheels, and the wheels: the lowest two rows of a picture that has them. */
function tracks(sheet: Sheet, type: TankType, linked: boolean) {
  const rows = TANK_PLANS[type];
  const [cw, rh] = [TANK_WIDTHS[type] / rows[0].length, TANK_HEIGHT / rows.length];
  const last = rows.length - 1;
  const [from, to] = [rows[last].indexOf("o") * cw, (rows[last].lastIndexOf("o") + 1) * cw];
  const top = last * rh;
  // Deep in the shadow behind the wheels, and the track along the ground, rounded up at its ends
  sheet.box(from, top - rh, to, TANK_HEIGHT, rh / 2, { z: -2, edge: 0.1, of: DEEP });
  const belt = Math.min(0.95, rh * 0.5);
  sheet.box(from, top, to, TANK_HEIGHT, rh / 2, { z: -0.6, edge: 0.3, of: TRACK });
  sheet.box(from + belt * 0.8, top - 0.2, to - belt * 0.8, TANK_HEIGHT - belt, rh / 2, { z: -2, edge: 0.05, of: DEEP });
  if (linked)
    for (let x = from + 0.9; x < to - 0.5; x += 0.95)
      sheet.groove(x, TANK_HEIGHT - belt, x - 0.12, TANK_HEIGHT, 0.36, 0.7);
  const r = Math.min(cw * 0.5, (rh * 2 - belt * 0.75) / 2);
  [...rows[last - 1]].forEach((cell, column) => {
    if (cell === "o") wheel(sheet, (column + 0.5) * cw, top - rh + r, r);
  });
}

/** A hull: a deck that the light falls on, the side under it, and a front plate that slopes up to the deck. */
function hull(sheet: Sheet, x0: number, y0: number, x1: number, y1: number) {
  const deck = y0 + (y1 - y0) * 0.36;
  sheet.box(x0, deck - 0.2, x1, y1 + 2.6, 0.5, { z: 0.1, edge: 0.4, lean: [0, 0.06] });
  sheet.box(x0, y0, x1, deck, 0.3, { z: 0, edge: 0.2, lean: [0, -0.75] });
  sheet.groove(x0 + 0.4, deck, x1 - 0.4, deck, 0.3, 0.2);
  // The plate of the front and that of the back, turned a little to their ends
  sheet.box(x1 - 3.2, deck, x1, y1 + 2.6, 0.5, { z: 0.1, edge: 0.4, lean: [-0.45, 0] });
  sheet.box(x0, deck, x0 + 2.2, y1 + 2.6, 0.5, { z: 0.1, edge: 0.4, lean: [0.4, 0] });
}

/** The mount of an open gun: a sloped plate behind it and the post the barrel turns on. */
function mount(sheet: Sheet, cw: number, middle: number, bottom: number) {
  sheet.shape(
    [
      [middle - 2.6 * cw, -0.5],
      [middle - 1.2 * cw, -0.5],
      [middle + 0.5 * cw, bottom],
      [middle - 1.1 * cw, bottom]
    ],
    { z: 0.1, edge: 0.4, lean: [0.12, -0.12] }
  );
  sheet.groove(middle - 1.75 * cw, 0.5, middle - 0.5 * cw, bottom - 0.6, 0.3, 0.25);
  sheet.box(middle - 0.5 * cw, 0, middle + 0.5 * cw, bottom, 0.5, { z: 0.4, edge: 0.4, drum: 1.1 });
  sheet.box(middle - 1.1 * cw, bottom - 1.1, middle + 0.6 * cw, bottom, 0.3, { z: 0.6, edge: 0.3, drum: 0.8 });
  // The trunnion the barrel turns on
  sheet.disc(middle, 1.75, 1.15, { z: 1.9, edge: 0.45 });
  sheet.disc(middle, 1.75, 0.5, { z: 2, edge: 0.35, of: STEEL });
}

/** The parts of each type on its sheet, facing right, in pixels of the field from the top left of its box. */
const PARTS: Record<TankType, (sheet: Sheet, cw: number, rh: number) => void> = {
  tank(sheet, cw, rh) {
    const top = 3 * rh;
    hull(sheet, 0, top, 28, 5 * rh);
    tracks(sheet, "tank", true);
    mount(sheet, cw, 14, top);
    sheet.louvres(2.6, top + 1.5, 6.2, top + 2.8, 5);
    sheet.box(8.4, top + 1.55, 13.4, top + 2.95, 0.3, { z: 0.55, edge: 0.25 });
    sheet.groove(10.9, top + 1.6, 10.9, top + 2.9, 0.26, 0.3);
    sheet.groove(15.2, top + 1.3, 15.2, 5 * rh, 0.28, 0.3);
    sheet.box(19.2, top + 1.6, 22.4, top + 2.4, 0.35, { z: 0.6, edge: 0.3 });
    sheet.box(19.6, top + 1.85, 22, top + 2.15, 0.1, { z: 0, edge: 0.05, of: DEEP });
    sheet.rivets(16.2, top + 3, 24.2, top + 3, 7);
    sheet.rivets(1, top + 1.6, 1, top + 4, 3);
    sheet.disc(26.2, top + 2.5, 0.6, { z: 0.9, edge: 0.4, of: STEEL });
  },
  heavy(sheet, cw, rh) {
    hull(sheet, 0, 2 * rh, 34, 3 * rh);
    tracks(sheet, "heavy", true);
    const [left, right] = [2 * cw, 8 * cw];
    sheet.box(4 * cw, rh - 0.3, 7 * cw, 2 * rh, 0.4, { z: 0.2, edge: 0.3, drum: 2.4 });
    sheet.groove(4 * cw, 2 * rh - 0.5, 7 * cw, 2 * rh - 0.5, 0.4, 0.35);
    sheet.rivets(4.3 * cw, 2 * rh - 1.1, 6.7 * cw, 2 * rh - 1.1, 7, 0.24);
    sheet.box(left, 0, right, rh, 1, { z: 1.4, edge: 0.6, drum: 1.2, tube: 0.7 });
    sheet.groove(left + 3.6, 0.4, left + 3.2, rh, 0.3, 0.3);
    sheet.groove(right - 4.4, 0.3, right - 3.7, rh, 0.3, 0.3);
    sheet.disc(left + 5.7, 1.3, 0.55, { z: 2.9, edge: 0.3 });
    sheet.disc(left + 5.7, 1.3, 0.25, { z: 2.4, edge: 0.05, of: DEEP });
    sheet.rivets(left + 1, 0.8, left + 1, 1.7, 2, 0.24);
    sheet.box(right - 2.6, 0.75, right - 0.9, 1.25, 0.15, { z: 1.5, edge: 0.05, of: DEEP });
    const deck = 2 * rh;
    sheet.louvres(2.8, deck + 1.1, 7.4, deck + 2, 6);
    for (const x of [9, 14.2, 19.4, 24.6]) sheet.groove(x, deck + 1, x, deck + rh, 0.28, 0.3);
    sheet.rivets(9.8, deck + 1.5, 29.8, deck + 1.5, 15, 0.25);
    sheet.disc(32, deck + 1.4, 0.55, { z: 0.9, edge: 0.35, of: STEEL });
  },
  car(sheet, cw, rh) {
    const top = 3 * rh;
    hull(sheet, 0, top, 34, 4 * rh);
    tracks(sheet, "car", false);
    mount(sheet, cw, 17, top);
    for (const x of [10.6, 19.6]) sheet.groove(x, top + 0.8, x, top + rh, 0.28, 0.3);
    sheet.box(3.6, top + 0.95, 9.4, top + 1.75, 0.3, { z: 0.55, edge: 0.25 });
    sheet.box(21.5, top + 0.95, 26.5, top + 1.75, 0.3, { z: 0.5, edge: 0.25 });
    sheet.box(22.1, top + 1.2, 25.9, top + 1.45, 0.1, { z: 0, edge: 0.05, of: DEEP });
    sheet.rivets(11.6, top + 1.35, 18.6, top + 1.35, 6, 0.25);
    sheet.disc(32, top + 1.2, 0.55, { z: 0.9, edge: 0.35, of: STEEL });
  },
  halftrack(sheet, cw, rh) {
    // The trail, down to the ground at the back
    sheet.shape(
      [
        [0, 5 * rh],
        [0, 4 * rh],
        [cw, 3 * rh],
        [cw * 2, 2 * rh],
        [cw * 3.2, 2 * rh],
        [cw * 3, 4 * rh],
        [cw * 2, 5 * rh]
      ],
      { z: 0, edge: 0.5, lean: [0.18, -0.12] }
    );
    sheet.groove(1.2, 5 * rh - 0.8, cw * 2.6, 2 * rh + 1.6, 0.35, 0.35);
    sheet.box(-1, 5 * rh - 0.9, cw * 2, 5 * rh, 0.2, { z: 0.5, edge: 0.3 });
    // The bed, with the post of the gun and its cradle over it
    sheet.box(cw * 2, 2 * rh, 28, 3 * rh, 0.5, { z: 0.3, edge: 0.5, lean: [0, 0.05] });
    sheet.box(cw * 2, 2 * rh, 28, 2 * rh + 0.85, 0.3, { z: 0.3, edge: 0.2, lean: [0, -0.75] });
    sheet.box(25.4, 2 * rh + 0.8, 28, 3 * rh, 0.4, { z: 0.3, edge: 0.4, lean: [-0.45, 0] });
    tracks(sheet, "halftrack", true);
    sheet.groove(16.4, 2 * rh + 0.9, 16.4, 3 * rh, 0.28, 0.3);
    sheet.rivets(17.6, 2 * rh + 1.55, 24.4, 2 * rh + 1.55, 6);
    sheet.box(cw * 2 - 0.5, rh - 0.3, cw * 3 + 0.5, 2 * rh + 0.3, 0.3, { z: 0.6, edge: 0.3, drum: 1.4 });
    sheet.rivets(cw * 2 + 0.7, 2 * rh - 0.5, cw * 3 - 0.7, 2 * rh - 0.5, 3);
    sheet.box(cw, 0, cw * 4, rh, 0.6, { z: 1.4, edge: 0.4, tube: 1 });
    sheet.box(cw - 0.2, 0.2, cw + 2.6, rh - 0.1, 0.3, { z: 2.4, edge: 0.35 });
    sheet.groove(cw + 4.6, 0, cw + 4.6, rh, 0.35, 0.35);
    sheet.disc(13.6, 1.2, 0.9, { z: 2.5, edge: 0.35 });
    sheet.disc(13.6, 1.2, 0.4, { z: 2.7, edge: 0.3, of: STEEL });
  },
  hover(sheet, cw, rh) {
    // The skirt, in bags of rubber that the air fills, under the deck
    const deck = 2 * rh;
    sheet.box(0, 3 * rh - 0.4, 28, 12, 1.2, { z: -0.1, edge: 0.8, tube: 0.9, of: RUBBER });
    const bags = 14;
    for (let i = 0; i < bags; i++) {
      const x = (28 * i) / bags;
      sheet.box(x, 3 * rh - 0.2, x + 28 / bags, 12.4, 0.8, { z: 0, edge: 0.7, drum: 0.7, of: RUBBER });
    }
    sheet.box(0, deck, 28, 3 * rh + 0.4, 0.5, { z: 0.6, edge: 0.4, lean: [0, 0.04] });
    sheet.box(0, 3 * rh - 0.5, 28, 3 * rh + 0.5, 0.4, { z: 1.1, edge: 0.4 });
    sheet.rivets(1.4, 3 * rh, 26.6, 3 * rh, 17, 0.22);
    // The ducts of the fans at the ends
    for (const [x0, x1] of [
      [0, cw * 2],
      [28 - cw * 2, 28]
    ]) {
      sheet.box(x0, deck, x1, 3 * rh - 0.5, 0.4, { z: 0.9, edge: 0.4, lean: [0, -0.25] });
      const tall = x0 === 0 ? [0, cw] : [28 - cw, 28];
      sheet.box(tall[0], rh, tall[1], 3 * rh - 0.6, 0.6, { z: 0.8, edge: 0.5, drum: 1.1 });
      sheet.louvres(tall[0] + 0.5, rh + 1.5, tall[1] - 0.5, rh + 3.4, 3);
    }
    // The turret between them
    sheet.box(cw * 3, 0, cw * 6, 3 * rh - 0.6, 0.8, { z: 0.9, edge: 0.5, drum: 2.6 });
    sheet.groove(cw * 3, rh + 1.9, cw * 6, rh + 1.9, 0.35, 0.35);
    sheet.box(cw * 3, 0, cw * 6, 1.1, 0.6, { z: 2, edge: 0.3, drum: 1.4, lean: [0, -0.6] });
    sheet.rivets(cw * 3.4, rh + 2.7, cw * 5.6, rh + 2.7, 5, 0.25);
    sheet.box(15, 2.2, 17.4, 2.8, 0.25, { z: 1, edge: 0.05, of: DEEP });
  },
  bunker(sheet, cw, rh) {
    // Poured concrete in steps, marked by the boards it was cast in, under a steel cupola
    sheet.box(0, 3 * rh - 0.2, 22, 12, 0.6, { z: 0.8, edge: 0.6, lean: [0, 0.05], of: CONCRETE });
    sheet.box(0, 3 * rh - 0.2, 22, 3 * rh + 0.7, 0.4, { z: 0.8, edge: 0.3, lean: [0, -0.8], of: CONCRETE });
    sheet.box(cw, rh, 22 - cw, 3 * rh, 0.6, { z: 0.2, edge: 0.6, lean: [0, 0.04], of: CONCRETE });
    sheet.box(cw, rh, 22 - cw, rh + 0.9, 0.4, { z: 0.2, edge: 0.3, lean: [0, -0.8], of: CONCRETE });
    for (const y of [3 * rh + 1.9, 3 * rh + 3.2]) sheet.groove(0.4, y, 21.6, y, 0.26, 0.2);
    sheet.groove(cw + 0.4, rh + 2.7, 22 - cw - 0.4, rh + 2.7, 0.26, 0.2);
    for (const x of [5.2, 11.4, 17.6]) sheet.groove(x, 3 * rh + 0.8, x, 12, 0.26, 0.2);
    // The slit it looks out of, in a splayed frame, and a steel door at the back
    sheet.box(12.2, rh + 1.5, 18.6, rh + 3.4, 0.3, { z: 0.9, edge: 0.3, of: CONCRETE });
    sheet.box(12.9, rh + 2, 17.9, rh + 2.9, 0.15, { z: -1, edge: 0.05, of: DEEP });
    sheet.box(2.2, 3 * rh + 1.2, 4.6, 12, 0.3, { z: 0.9, edge: 0.25, of: STEEL });
    sheet.rivets(2.7, 3 * rh + 1.8, 4.1, 3 * rh + 1.8, 2, 0.22);
    sheet.box(3 * cw, 0, 6 * cw, rh + 0.1, 1.1, { z: 0.5, edge: 0.7, drum: 1.8, tube: 0.5 });
    sheet.groove(3 * cw, rh - 0.5, 6 * cw, rh - 0.5, 0.35, 0.3);
    sheet.rivets(3.3 * cw, rh - 1, 5.7 * cw, rh - 1, 5, 0.22);
  },
  triple(sheet, cw, rh) {
    hull(sheet, 0, 3 * rh, 28, 4 * rh);
    tracks(sheet, "triple", true);
    // The wide turret, in angled plates that step down to the front
    sheet.box(-1, rh, 8 * cw, 3 * rh, 0.8, { z: 0.9, edge: 0.5, lean: [0, 0.08] });
    sheet.shape(
      [
        [5.4 * cw, 0],
        [8.2 * cw, 2 * rh],
        [8.2 * cw, 3 * rh],
        [5.8 * cw, 3 * rh]
      ],
      { z: 1, edge: 0.4, lean: [-0.35, -0.2] }
    );
    sheet.box(cw * 0.4, -0.2, 6 * cw, 2.2, 0.8, { z: 1.1, edge: 0.5, lean: [0, -0.45] });
    sheet.box(-0.4, rh + 1.2, 2.2, 3 * rh, 0.5, { z: 0.9, edge: 0.4, lean: [0.4, 0] });
    sheet.groove(5.7 * cw, 1, 5.8 * cw, 3 * rh, 0.3, 0.3);
    sheet.groove(2.6, 2.2, 5.6 * cw, 2.2, 0.3, 0.25);
    // The mantlet of the three barrels
    sheet.box(10.4, 0, 17.6, 3, 1, { z: 2, edge: 0.5, tube: 0.8 });
    for (const x of [12, 14, 16]) sheet.disc(x, 1.5, 0.5, { z: 3, edge: 0.3, of: STEEL });
    sheet.box(4, 3.1, 8.2, 4.9, 0.4, { z: 1.4, edge: 0.3 });
    sheet.groove(6.1, 3.2, 6.1, 4.8, 0.25, 0.3);
    sheet.rivets(9.6, 4.7, 16.8, 4.7, 6, 0.25);
    sheet.groove(0, 3 * rh, 8 * cw, 3 * rh, 0.4, 0.6);
    sheet.louvres(2.6, 3 * rh + 0.9, 6.6, 4 * rh - 0.1, 5);
    sheet.rivets(9, 3 * rh + 1.3, 23.6, 3 * rh + 1.3, 11, 0.25);
    sheet.disc(26.2, 3 * rh + 1.2, 0.55, { z: 0.9, edge: 0.35, of: STEEL });
  }
};

/** Marks the points of the sheet that are of the tank: its smooth outline, its wheels and its tracks. */
function cut(sheet: Sheet, type: TankType) {
  const rows = TANK_PLANS[type];
  const [cw, rh] = [TANK_WIDTHS[type] / rows[0].length, TANK_HEIGHT / rows.length];
  const loops = outlines(rows)
    .map(smooth)
    .map((loop) => loop.map(([column, row]): Point => [column * cw, row * rh]));
  const round = new Float32Array(sheet.z.length);
  const add = (x0: number, y0: number, x1: number, y1: number, within: (x: number, y: number) => number) =>
    sheet.each(x0, y0, x1, y1, (x, y, at) => {
      const depth = within(x, y);
      if (depth <= 0) return;
      sheet.on[at] = 1;
      round[at] = Math.max(round[at], depth);
    });
  for (const loop of loops) {
    const [xs, ys] = [loop.map(([x]) => x), loop.map(([, y]) => y)];
    add(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (x, y) => inLoops(x, y, [loop]));
  }
  const last = rows.length - 1;
  if (rows[last].includes("o")) {
    const [from, to] = [rows[last].indexOf("o") * cw, (rows[last].lastIndexOf("o") + 1) * cw];
    const band = (x: number, y: number) =>
      inBox(x, y, (from + to) / 2, (last + 0.5) * rh, (to - from) / 2, rh / 2, rh / 2);
    add(from, last * rh, to, TANK_HEIGHT, band);
    [...rows[last - 1]].forEach((cell, column) => {
      if (cell !== "o") return;
      const [cx, cy] = [(column + 0.5) * cw, (last - 0.25) * rh];
      add(column * cw, (last - 1) * rh, (column + 1) * cw, (last + 0.5) * rh, (x, y) =>
        inBox(x, y, cx, cy, cw / 2, rh * 0.75, cw / 2)
      );
    });
    // What is between the wheels is the dark inside of the tracks
    add(from, (last - 1) * rh - 0.3, to, (last + 0.5) * rh, () => 1);
  }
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
  const width = TANK_WIDTHS[type];
  const rows = TANK_PLANS[type];
  const sheet = new Sheet(width, TANK_HEIGHT, scale, flipped);
  const round = cut(sheet, type);
  PARTS[type](sheet, width / rows[0].length, TANK_HEIGHT / rows.length);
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

const litTanks = new Map<string, Lit>();
const painted = new Map<string, HTMLCanvasElement>();
/** How many pictures are kept: more than ten tanks need both ways they face. */
const KEPT = 160;

/**
 * How many tanks may still be shaped and lit in a frame. The field gives one to each of its frames, so that the first
 * frame of a round does not wait for all of its tanks: those over it are drawn rough, and fine in the frames after.
 */
export interface Allowance {
  left: number;
}

/** The size a rough picture is painted in: a tenth of the work of a fine one on a phone, and less on a larger screen. */
const ROUGH = { scale: 1, fine: 2 };

/**
 * The picture of a tank or of a wreck, painted the first time it is asked for, and rough while the allowance is used up.
 *
 * @param name What it is a picture of, with the way it faces.
 * @param light Shapes and lights it, at a size and a fineness.
 */
export function picture(
  name: string,
  light: (scale: number, fine?: number) => Lit,
  color: string,
  scale: number,
  allowance?: Allowance
) {
  let shape = [name, scale].join("|");
  let lit = litTanks.get(shape);
  const rough = !lit && allowance !== undefined && allowance.left <= 0;
  if (rough) {
    shape = [name, "rough"].join("|");
    lit = litTanks.get(shape);
  }
  if (!lit) {
    if (allowance && !rough) allowance.left--;
    lit = rough ? light(ROUGH.scale, ROUGH.fine) : light(scale);
    if (litTanks.size > KEPT) litTanks.clear();
    litTanks.set(shape, lit);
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
  if (painted.size > KEPT) painted.clear();
  painted.set(key, canvas);
  return canvas;
}

/** How large a pixel of the field is on a canvas, in steps of a hundredth so that the pictures are found again. */
export function sizeOn(context: CanvasRenderingContext2D) {
  const { a, b } = context.getTransform();
  return Math.max(0.5, Math.round(Math.hypot(a, b) * 100) / 100);
}

/** Traces the smooth body of a tank as the path of the canvas, with the middle of its bottom at (x, y). */
function traceBody(context: CanvasRenderingContext2D, type: TankType, x: number, y: number, angle: number) {
  const rows = planFacing(type, angle);
  const [width, height] = [TANK_WIDTHS[type] / rows[0].length, TANK_HEIGHT / rows.length];
  context.beginPath();
  for (const loop of outlines(rows).map(smooth)) {
    loop.forEach(([column, row], i) => {
      const [px, py] = [x - TANK_WIDTHS[type] / 2 + column * width, y - TANK_HEIGHT + row * height];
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
  const image = picture([type, flipped].join("|"), light, color, scale, allowance);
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
