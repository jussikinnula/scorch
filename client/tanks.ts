import { TankType } from "../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS, TURRET_LENGTH } from "../shared/sim/field";
import { TRIPLE_SPREAD } from "../shared/weapons";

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
 * The colour of the dark parts of a tank (its treads, its wheels, the skirt of a hovercraft and the
 * slit of a bunker): a darker shade of the colour of the tank, given as #rrggbb. It is a solid colour,
 * so that the ground and the sky do not show through, and every part is still in the hue of the player.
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
type Point = readonly [number, number];

/**
 * The pictures of the tanks, drawn from points about the middle of the bottom of a tank, x to the right and y up,
 * in pixels of the field. Each is a list of shapes filled one over the other in a tone of the colour of the player.
 */
function polygon(context: CanvasRenderingContext2D, x: number, y: number, points: readonly Point[], fill: string) {
  context.fillStyle = fill;
  context.beginPath();
  points.forEach(([dx, dy], at) => (at === 0 ? context.moveTo(x + dx, y - dy) : context.lineTo(x + dx, y - dy)));
  context.closePath();
  context.fill();
}

/** A box from its left and bottom, as wide and as high as given, with corners rounded as much as asked. */
function box(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  left: number,
  bottom: number,
  width: number,
  height: number,
  fill: string,
  round = 0
) {
  context.fillStyle = fill;
  context.beginPath();
  if (round > 0) context.roundRect(x + left, y - bottom - height, width, height, round);
  else context.rect(x + left, y - bottom - height, width, height);
  context.fill();
}

/** A round disc about a point, as a wheel or a hub is. */
function disc(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  dx: number,
  dy: number,
  r: number,
  fill: string
) {
  context.fillStyle = fill;
  context.beginPath();
  context.arc(x + dx, y - dy, r, 0, 2 * Math.PI);
  context.fill();
}

/** The top half of a disc, as a dome or a round turret is, standing on the line it is cut at. */
function dome(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  dx: number,
  dy: number,
  r: number,
  fill: string
) {
  context.fillStyle = fill;
  context.beginPath();
  context.arc(x + dx, y - dy, r, Math.PI, 0);
  context.closePath();
  context.fill();
}

/**
 * Tracks along the bottom of a tank from left to right: a dark band with rounded ends, the road wheels in it, and the
 * light catching the top of the band.
 */
function tracks(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  from: number,
  to: number,
  count: number,
  tones: Tones
) {
  box(context, x, y, from, 0, to - from, 5, tones.deep, 2.5);
  box(context, x, y, from + 1.5, 4, to - from - 3, 0.8, tones.dark);
  for (let i = 0; i < count; i++) {
    const at = from + 2.6 + ((to - from - 5.2) * i) / Math.max(1, count - 1);
    disc(context, x, y, at, 2.3, 1.7, tones.dark);
    disc(context, x, y, at, 2.3, 0.6, tones.shade);
  }
}

/** A wheel with a tyre and a hub, standing on the ground. */
function wheel(context: CanvasRenderingContext2D, x: number, y: number, at: number, r: number, tones: Tones) {
  disc(context, x, y, at, r, r, tones.deep);
  disc(context, x, y, at, r, r * 0.5, tones.shade);
  disc(context, x, y, at, r, r * 0.18, tones.light);
}

/** The line of a barrel from its root along a share of its length, as wide as given. */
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
 * on, and a thicker muzzle at the end. They turn about the top of the turret, at the middle of the top of the box of
 * the tank, and are drawn before the body, which covers their roots. A triple turret has two more, shorter, turned
 * to each side as its other missiles fly (TRIPLE_SPREAD).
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
  const t = tankTones(color);
  const root: Point = [x, y - H];
  context.save();
  context.lineCap = "round";
  // The middle barrel last, over the other two
  for (const turn of type === "triple" ? [-TRIPLE_SPREAD, TRIPLE_SPREAD, 0] : [0]) {
    const turned = (Math.min(180, Math.max(0, angle + turn)) * Math.PI) / 180;
    const length = turn === 0 ? TURRET_LENGTH : TURRET_LENGTH * 0.75;
    const [cos, sin] = [Math.cos(turned), Math.sin(turned)];
    const end: Point = [x + cos * length, y - H - sin * length];
    // The side of the tube that faces up, where the light falls
    const up: Point = cos >= 0 ? [-sin * 0.55, -cos * 0.55] : [sin * 0.55, cos * 0.55];
    along(context, root, end, 0, 1, 3.6, t.deep);
    along(context, root, end, 0, 1, 2.2, t.base);
    along(context, root, end, 0.8, 1, 4.2, t.deep);
    along(context, root, end, 0.8, 1, 2.8, t.shade);
    along(context, root, end, 0.15, 0.74, 0.7, t.light, up);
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
export function drawTankBody(context: CanvasRenderingContext2D, type: TankType, x: number, y: number, color: string) {
  const W = TANK_WIDTHS[type];
  const L = -W / 2;
  const R = W / 2;
  const t = tankTones(color);
  switch (type) {
    case "heavy": {
      // A long, low hull with a sloped front and side skirts of plates, and a wide, flat turret with a bustle
      tracks(context, x, y, L, R, 6, t);
      polygon(
        context,
        x,
        y,
        [
          [L, 4],
          [R, 4],
          [R, 6.5],
          [R - 3, 8],
          [L + 2, 8],
          [L, 6.5]
        ],
        t.shade
      );
      box(context, x, y, L + 1, 4, W - 2, 3, t.base);
      for (const seam of [-W / 4, 0, W / 4]) box(context, x, y, seam - 0.3, 4, 0.6, 3, t.dark);
      box(context, x, y, L + 2, 7.2, W - 5, 0.8, t.light);
      polygon(
        context,
        x,
        y,
        [
          [-11, 8],
          [10, 8],
          [8.5, 11],
          [6, H],
          [-7.5, H],
          [-12.5, 10]
        ],
        t.base
      );
      box(context, x, y, -11, 8, 21, 1.2, t.shade);
      box(context, x, y, -7.5, H - 0.9, 13.5, 0.9, t.light);
      box(context, x, y, -6, 9.8, 3.5, 0.9, t.deep);
      break;
    }
    case "car": {
      // A wheeled carrier of the BTR kind: a long, low hull shaped like a boat, with a steep nose in front, four big
      // wheels spread evenly under arches, a door between the middle ones, and a small cone of a turret
      polygon(
        context,
        x,
        y,
        [
          [L, 5],
          [L + 2.5, 3],
          [R - 3, 3],
          [R, 5.2],
          [R - 5, 8.2],
          [L + 2.5, 8.2]
        ],
        t.base
      );
      box(context, x, y, L + 1.5, 3, W - 4.5, 1.4, t.shade);
      polygon(
        context,
        x,
        y,
        [
          [L + 2.5, 8.2],
          [R - 5, 8.2],
          [R - 5.6, 7.5],
          [L + 2.8, 7.5]
        ],
        t.light
      );
      // Spread evenly under the hull, as the four axles a side of the carrier are
      const axles = [0, 1, 2, 3].map((i) => L + 4.6 + ((W - 9.2) * i) / 3);
      for (const at of axles) dome(context, x, y, at, 3, 3.7, t.deep);
      box(context, x, y, -1, 4.4, 2, 3, t.shade, 0.4);
      box(context, x, y, R - 6.5, 6.2, 1.6, 0.9, t.deep);
      polygon(
        context,
        x,
        y,
        [
          [-3.4, 8.2],
          [3.4, 8.2],
          [2, H],
          [-2, H]
        ],
        t.base
      );
      box(context, x, y, -3.4, 8.2, 6.8, 0.9, t.shade);
      box(context, x, y, -2, H - 0.8, 4, 0.8, t.light);
      for (const at of axles) wheel(context, x, y, at, 3, t);
      break;
    }
    case "halftrack": {
      // Tracks behind and a wheel in front, a bonnet over the engine, and an open box behind with a gun shield
      tracks(context, x, y, L, 3, 3, t);
      wheel(context, x, y, R - 4, 3.2, t);
      polygon(
        context,
        x,
        y,
        [
          [L, 4],
          [4, 4],
          [4, 9.5],
          [L + 0.5, 9.5]
        ],
        t.base
      );
      polygon(
        context,
        x,
        y,
        [
          [4, 4],
          [R - 0.5, 4.5],
          [R, 6.5],
          [R - 2, 8],
          [4, 8]
        ],
        t.base
      );
      box(context, x, y, L, 4, W - 0.5, 1.4, t.shade);
      box(context, x, y, L + 0.5, 8.7, 13.5, 0.8, t.light);
      box(context, x, y, 4, 7.3, R - 6.5, 0.7, t.light);
      for (const at of [R - 4.5, R - 3]) box(context, x, y, at, 5.8, 0.6, 1.6, t.deep);
      polygon(
        context,
        x,
        y,
        [
          [-4.5, 9.5],
          [4.5, 9.5],
          [3.2, H],
          [-3.2, H]
        ],
        t.shade
      );
      box(context, x, y, -3.2, H - 0.8, 6.4, 0.8, t.light);
      break;
    }
    case "hover": {
      // A rounded hull on a skirt of air, with a canopy in the middle and a fan at each end
      context.fillStyle = t.deep;
      context.beginPath();
      context.ellipse(x, y - 2.4, R - 0.5, 2.4, 0, 0, 2 * Math.PI);
      context.fill();
      box(context, x, y, L + 2, 0.4, W - 4, 1, t.dark);
      context.fillStyle = t.base;
      context.beginPath();
      context.ellipse(x, y - 4.2, R, 4.2, 0, Math.PI, 0);
      context.closePath();
      context.fill();
      box(context, x, y, L + 1, 3.6, W - 2, 1, t.shade);
      for (const at of [L + 4.5, R - 4.5]) {
        disc(context, x, y, at, 5.6, 1.8, t.dark);
        disc(context, x, y, at, 5.6, 0.6, t.light);
      }
      dome(context, x, y, 0, 7.6, 4.4, t.base);
      dome(context, x, y, 0.6, 8.2, 2.8, t.light);
      box(context, x, y, -4.4, 7.4, 8.8, 0.7, t.shade);
      break;
    }
    case "bunker": {
      // A block of concrete dug into the ground, in courses, with a slit to fire from and a round cupola on top
      polygon(
        context,
        x,
        y,
        [
          [L, 0],
          [R, 0],
          [R - 4, 8],
          [L + 4, 8]
        ],
        t.base
      );
      polygon(
        context,
        x,
        y,
        [
          [R - 2, 0],
          [R, 0],
          [R - 4, 8],
          [R - 5, 8]
        ],
        t.shade
      );
      polygon(
        context,
        x,
        y,
        [
          [L + 4, 8],
          [R - 4, 8],
          [R - 4.4, 7.2],
          [L + 4.4, 7.2]
        ],
        t.light
      );
      box(context, x, y, L + 1.6, 2.6, W - 3.2, 0.6, t.dark);
      box(context, x, y, -5, 4.6, 10, 1.4, t.deep);
      dome(context, x, y, 0, 8, 4, t.light);
      dome(context, x, y, 0.5, 7.5, 4, t.base);
      box(context, x, y, -4, 8, 8, 0.8, t.shade);
      break;
    }
    case "triple": {
      // A broad hull on tracks with a big round turret, ringed, and a block on it that holds its three barrels
      tracks(context, x, y, L, R, 5, t);
      polygon(
        context,
        x,
        y,
        [
          [L, 4],
          [R, 4],
          [R - 1.5, 7],
          [L + 1.5, 7]
        ],
        t.base
      );
      box(context, x, y, L, 4, W, 1.2, t.shade);
      box(context, x, y, L + 2, 6.2, W - 4, 0.8, t.light);
      dome(context, x, y, 0, 6.5, 5.5, t.light);
      dome(context, x, y, 0.6, 6, 5.5, t.base);
      box(context, x, y, -5.5, 6.5, 11, 1.2, t.shade);
      box(context, x, y, -6.5, 6.5, 0.9, 2.2, t.dark);
      box(context, x, y, -3.6, 9.6, 7.2, 2.4, t.shade, 0.8);
      box(context, x, y, -3.6, H - 0.7, 7.2, 0.7, t.light);
      for (const at of [-2.2, 0, 2.2]) disc(context, x, y, at, 10.6, 0.55, t.deep);
      break;
    }
    default: {
      // The tank, of the T-55 kind: a low hull with a sloped front over five big road wheels, and a small round turret
      // with a cupola
      box(context, x, y, L, 0, W, 5.2, t.deep, 2.6);
      for (let i = 0; i < 5; i++) {
        const at = L + 3.2 + ((W - 6.4) * i) / 4;
        disc(context, x, y, at, 2.5, 2.2, t.dark);
        disc(context, x, y, at, 2.5, 0.8, t.shade);
      }
      polygon(
        context,
        x,
        y,
        [
          [L, 5.2],
          [R, 5.2],
          [R - 3.5, 7.6],
          [L + 1, 7.6]
        ],
        t.base
      );
      box(context, x, y, L, 5.2, W, 0.9, t.shade);
      box(context, x, y, L + 1, 7, W - 4.5, 0.6, t.light);
      dome(context, x, y, 0, 7.6, 4.4, t.light);
      dome(context, x, y, 0.5, 7.1, 4.4, t.base);
      box(context, x, y, -4.4, 7.6, 8.8, 0.9, t.shade);
      box(context, x, y, -3, 10, 2.2, 0.9, t.shade, 0.4);
      box(context, x, y, 1.8, 9.2, 1.6, 0.8, t.deep);
    }
  }
}

/**
 * The tank pictures before issue 143: flat shapes in the colour of the player, with the treads and the wheels in a
 * darker shade of it. Only the review page of the tank pictures (`#/tanks`) draws them, beside the new ones.
 */
export function drawOldTankBody(
  context: CanvasRenderingContext2D,
  type: TankType,
  x: number,
  y: number,
  color: string
) {
  const W = TANK_WIDTHS[type];
  const top = y - H;
  const dark = darkPart(color);
  const oldWheels = (from: number, to: number, count: number) => {
    const radius = 3;
    context.fillStyle = dark;
    for (let i = 0; i < count; i++) {
      const at = count === 1 ? (from + to) / 2 : from + ((to - from) * i) / (count - 1);
      context.beginPath();
      context.arc(x + at, y - radius, radius, 0, 2 * Math.PI);
      context.fill();
    }
  };
  const oldTreads = (from: number, to: number) => {
    context.fillStyle = dark;
    context.beginPath();
    context.roundRect(x + from, y - 4, to - from, 4, 2);
    context.fill();
  };
  context.fillStyle = color;
  context.beginPath();
  switch (type) {
    case "heavy":
      context.moveTo(x - W / 2, y - 3);
      context.lineTo(x - W / 2 + 3, y - H + 5);
      context.lineTo(x + W / 2 - 3, y - H + 5);
      context.lineTo(x + W / 2, y - 3);
      context.closePath();
      context.rect(x - 5, top, 10, 6);
      context.fill();
      oldTreads(-W / 2, W / 2);
      break;
    case "car":
      context.roundRect(x - W / 2, y - H + 3, W, H - 6, 2);
      context.arc(x, top + 4, 4, Math.PI, 0);
      context.fill();
      oldWheels(-W / 2 + 4, W / 2 - 4, 3);
      break;
    case "halftrack":
      context.roundRect(x - W / 2, y - H + 4, W, H - 7, 1);
      context.rect(x - 3, top + 1, 9, 4);
      context.arc(x, top + 3, 3, Math.PI, 0);
      context.fill();
      oldTreads(-W / 2, 2);
      oldWheels(W / 2 - 4, W / 2 - 4, 1);
      break;
    case "hover":
      context.ellipse(x, y - 6, W / 2, 4, 0, Math.PI, 0);
      context.arc(x, top + 4, 5, Math.PI, 0);
      context.rect(x - 5, top + 4, 10, 2);
      context.fill();
      context.fillStyle = dark;
      context.beginPath();
      context.ellipse(x, y - 3, W / 2 - 1, 3, 0, 0, 2 * Math.PI);
      context.fill();
      break;
    case "bunker":
      context.moveTo(x - W / 2, y);
      context.lineTo(x - W / 2 + 5, y - H + 4);
      context.lineTo(x + W / 2 - 5, y - H + 4);
      context.lineTo(x + W / 2, y);
      context.closePath();
      context.arc(x, top + 4, 5, Math.PI, 0);
      context.fill();
      context.fillStyle = dark;
      context.fillRect(x - W / 4, y - H + 6, W / 2, 2);
      break;
    case "triple":
      context.roundRect(x - W / 2, y - H + 4, W, H - 4, 2);
      context.arc(x, top + 5, 7, Math.PI, 0);
      context.fill();
      oldTreads(-W / 2, W / 2);
      break;
    default:
      context.arc(x, top + 2, W / 4, Math.PI, 0);
      context.fill();
      context.fillRect(x - W / 2, y - H + 2, W, H - 2);
      oldTreads(-W / 2, W / 2);
  }
}
