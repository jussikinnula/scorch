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

const H = TANK_HEIGHT;

/** How much of the light of the colour of a tank its dark parts keep: our own value. */
export const DARK_PART = 0.55;

/**
 * The colour of the dark parts of a tank (its treads, its wheels, the skirt of a hovercraft and the
 * slit of a bunker): a darker shade of the colour of the tank, given as #rrggbb. It is a solid colour,
 * so that the ground and the sky do not show through, and every part is still in the hue of the player.
 */
export function darkPart(color: string) {
  const parts = [1, 3, 5].map((at) => Math.round(parseInt(color.slice(at, at + 2), 16) * DARK_PART));
  return `rgb(${parts.join(", ")})`;
}

/** A row of wheels along the bottom of a tank, from left to right of x. */
function wheels(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  from: number,
  to: number,
  count: number,
  color: string
) {
  const radius = 3;
  context.fillStyle = darkPart(color);
  for (let i = 0; i < count; i++) {
    const at = count === 1 ? (from + to) / 2 : from + ((to - from) * i) / (count - 1);
    context.beginPath();
    context.arc(x + at, y - radius, radius, 0, 2 * Math.PI);
    context.fill();
  }
}

/** Treads: a dark band with rounded ends along the bottom, from left to right of x. */
function treads(context: CanvasRenderingContext2D, x: number, y: number, from: number, to: number, color: string) {
  context.fillStyle = darkPart(color);
  context.beginPath();
  context.roundRect(x + from, y - 4, to - from, 4, 2);
  context.fill();
}

/**
 * Draws the body of a tank of a type, with its middle bottom at (x, y). It fills the box of its width
 * (TANK_WIDTHS) by TANK_HEIGHT, which is where it is hit, and has the top of its turret at the top of
 * the box, where the barrel turns. The barrel is drawn by the caller.
 */
export function drawTankBody(context: CanvasRenderingContext2D, type: TankType, x: number, y: number, color: string) {
  const W = TANK_WIDTHS[type];
  const top = y - H;
  context.fillStyle = color;
  context.beginPath();
  switch (type) {
    case "heavy":
      // A wide, flat hull with sloped ends and a square turret
      context.moveTo(x - W / 2, y - 3);
      context.lineTo(x - W / 2 + 3, y - H + 5);
      context.lineTo(x + W / 2 - 3, y - H + 5);
      context.lineTo(x + W / 2, y - 3);
      context.closePath();
      context.rect(x - 5, top, 10, 6);
      context.fill();
      treads(context, x, y, -W / 2, W / 2, color);
      break;
    case "car":
      // A high body on wheels, with a small round turret
      context.roundRect(x - W / 2, y - H + 3, W, H - 6, 2);
      context.arc(x, top + 4, 4, Math.PI, 0);
      context.fill();
      wheels(context, x, y, -W / 2 + 4, W / 2 - 4, 3, color);
      break;
    case "halftrack":
      // A cab in front on a wheel, a box behind on treads
      context.roundRect(x - W / 2, y - H + 4, W, H - 7, 1);
      context.rect(x - 3, top + 1, 9, 4);
      context.arc(x, top + 3, 3, Math.PI, 0);
      context.fill();
      treads(context, x, y, -W / 2, 2, color);
      wheels(context, x, y, W / 2 - 4, W / 2 - 4, 1, color);
      break;
    case "hover":
      // A rounded hull on a skirt of air
      context.ellipse(x, y - 6, W / 2, 4, 0, Math.PI, 0);
      context.arc(x, top + 4, 5, Math.PI, 0);
      context.rect(x - 5, top + 4, 10, 2);
      context.fill();
      context.fillStyle = darkPart(color);
      context.beginPath();
      context.ellipse(x, y - 3, W / 2 - 1, 3, 0, 0, 2 * Math.PI);
      context.fill();
      break;
    case "bunker":
      // A fixed emplacement: a block dug into the ground, with no wheels or treads
      context.moveTo(x - W / 2, y);
      context.lineTo(x - W / 2 + 5, y - H + 4);
      context.lineTo(x + W / 2 - 5, y - H + 4);
      context.lineTo(x + W / 2, y);
      context.closePath();
      context.arc(x, top + 4, 5, Math.PI, 0);
      context.fill();
      context.fillStyle = darkPart(color);
      context.fillRect(x - W / 4, y - H + 6, W / 2, 2);
      break;
    case "triple":
      // A wide hull with a big turret, which has three barrels
      context.roundRect(x - W / 2, y - H + 4, W, H - 4, 2);
      context.arc(x, top + 5, 7, Math.PI, 0);
      context.fill();
      treads(context, x, y, -W / 2, W / 2, color);
      break;
    default:
      // The tank: a dome on top of a base, on treads
      context.arc(x, top + 2, W / 4, Math.PI, 0);
      context.fill();
      context.fillRect(x - W / 2, y - H + 2, W, H - 2);
      treads(context, x, y, -W / 2, W / 2, color);
  }
}
