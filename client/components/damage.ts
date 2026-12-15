import { Sky, TankType } from "../../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS } from "../../shared/sim/field";
import { planFacing, TANK_PLANS, tankTones } from "../tanks";

/*
 * How hurt a tank is, seen on it (issue 289): dents on its body, and a wisp of smoke from it when its energy bar
 * turns yellow, a little more when it turns red. Our own: the original shows damage only in the energy number. It is
 * drawing only, from the energy the client already shows, so it changes nothing in the game. Both looks were chosen on
 * a trial page (PR 295).
 */

/**
 * How much smoke a tank gives at a share of its energy: none while its bar is green, a little when it is yellow (under
 * a half) and a little more when it is red (under a quarter). The limits are those of energyColour in Field.tsx.
 */
export function smokeLevel(fraction: number): 0 | 1 | 2 {
  return fraction > 0.5 ? 0 : fraction > 0.25 ? 1 : 2;
}

/** The most dents a tank gets: our own value. */
export const MOST_DENTS = 7;

/** How many dents a tank has at a share of its energy: one more for each eighth of it lost, up to MOST_DENTS. */
export function dentCount(fraction: number) {
  return Math.max(0, Math.min(MOST_DENTS, Math.floor((1 - fraction) * 8 + 1e-9)));
}

/** A dent, in the columns and rows of the picture of the tank facing right (TANK_PLANS). */
export interface Dent {
  column: number;
  row: number;
  /** How large it is, against the usual size, from 0.7 to 1.3. */
  size: number;
}

/** A small random generator of our own for the dents (mulberry32): the same numbers for the same seed. */
function numbers(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Where the dents of a tank are, in the order they come: from the id of its player and the seed of the round, so
 * that every screen shows the same dents, and they stay where they are as more of them come. Each is on a cell of
 * the body, and no two are on the same cell while there are cells enough.
 */
export function dentsOf(type: TankType, id: number, seed: number): Dent[] {
  const random = numbers(Math.imul(seed | 0, 2654435761) ^ Math.imul(id + 1, 40503) ^ 0x2890);
  const cells = TANK_PLANS[type].flatMap((line, row) =>
    [...line].flatMap((cell, column) => (cell === "#" ? [[column, row] as const] : []))
  );
  // Shuffled, then taken from the front
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  return Array.from({ length: MOST_DENTS }, (_, i) => {
    const [column, row] = cells[i % cells.length];
    return {
      column: column + 0.25 + random() * 0.5,
      row: row + 0.3 + random() * 0.4,
      size: 0.7 + random() * 0.6
    };
  });
}

/** How large a dent is, in pixels of the field, and how far the soot around it reaches, in sizes of it: our own values. */
const DENT = 1.15;
const SOOT = 2.2;

/**
 * Draws the dents of a tank on its body, inside the outline of the body (drawTankBody calls it with the body as the
 * clip). A dent is a scorched, nearly black hollow in a faint patch of soot, with a light lower edge, as light from
 * above falls into it. The dents turn with the tank.
 */
export function drawDents(
  context: CanvasRenderingContext2D,
  type: TankType,
  x: number,
  y: number,
  color: string,
  angle: number,
  dents: readonly Dent[]
) {
  if (dents.length === 0) return;
  const columns = planFacing(type, angle)[0].length;
  const [width, height] = [TANK_WIDTHS[type] / columns, TANK_HEIGHT / TANK_PLANS[type].length];
  const [left, top] = [x - TANK_WIDTHS[type] / 2, y - TANK_HEIGHT];
  const facesLeft = angle > 90;
  const at = (dent: Dent) =>
    [left + (facesLeft ? columns - dent.column : dent.column) * width, top + dent.row * height] as const;

  // Soot around the hits, under the dents: one path, so that patches that meet are not darker there
  context.fillStyle = "rgba(0, 0, 0, 0.22)";
  context.beginPath();
  for (const dent of dents) {
    const [dx, dy] = at(dent);
    const reach = DENT * SOOT * dent.size;
    context.moveTo(dx + reach, dy);
    context.arc(dx, dy, reach, 0, 2 * Math.PI);
  }
  context.fill();

  const { light } = tankTones(color);
  for (const dent of dents) {
    const [dx, dy] = at(dent);
    const r = DENT * dent.size;
    // The light lower edge, then the dark hollow over most of it
    context.fillStyle = light;
    context.beginPath();
    context.ellipse(dx + 0.15, dy + r * 0.35, r, r * 0.75, 0, 0, 2 * Math.PI);
    context.fill();
    context.fillStyle = "#1d1b1a";
    context.beginPath();
    context.ellipse(dx, dy, r * 0.9, r * 0.65, 0, 0, 2 * Math.PI);
    context.fill();
  }
}

/** What the smoke of a tank needs to know of it. */
export interface Smoker {
  id: number;
  x: number;
  y: number;
  angle: number;
  width: number;
  level: 0 | 1 | 2;
}

/**
 * How the smoke is made, at the yellow and at the red level: how many puffs, how far they rise and how clear they
 * are. Modest, so that it hides nothing. Our own values, with distances in pixels of the field.
 */
const LEVELS = [
  { puffs: 4, rise: 22, alpha: 0.2 },
  { puffs: 7, rise: 30, alpha: 0.3 }
];
/** How long a puff rises, in seconds, and how much it grows on the way. */
const PUFF_LIFE = 3.4;
const PUFF_GROWTH = 3.5;
/** How far a wind of 100 leans the smoke at its top, and the wind over which it leans no further. */
const SMOKE_LEAN = 16;
const SMOKE_WIND_MOST = 200;
/** How fast the smoke moves when less motion is asked for, against its usual speed. */
const STILL_SPEED = 0.25;
/** How slowly the smoke follows a change of the wind: about two thirds of the way in this many seconds. */
const WIND_EASE = 1;

/** The wind that leans the smoke, a frame later: on its way from the one before to the one now, so it never jumps. */
export function easeWind(shown: number | null, wind: number, seconds: number) {
  return shown === null ? wind : shown + (wind - shown) * (1 - Math.exp(-seconds / WIND_EASE));
}

/**
 * Draws the smoke of the tanks that are hurt: thin puffs that rise from the back of the tank, away from its barrel,
 * grow, fade and lean with the wind. It is drawn before the tanks, so that their barrels, bars and names stay over
 * it. Grey: dark on the light sky of Sunset, light on the others, so that it is seen faintly on each.
 *
 * @param seconds The clock, in seconds.
 */
export function drawSmoke(
  context: CanvasRenderingContext2D,
  smokers: readonly Smoker[],
  seconds: number,
  wind: number,
  sky: Sky | undefined,
  soft: boolean
) {
  const time = (seconds * (soft ? STILL_SPEED : 1)) / PUFF_LIFE;
  const tint = sky === "sunset" ? "70, 70, 76" : "175, 175, 185";
  const lean = (SMOKE_LEAN * Math.max(-SMOKE_WIND_MOST, Math.min(SMOKE_WIND_MOST, wind))) / 100;
  for (const tank of smokers) {
    if (tank.level === 0) continue;
    const { puffs, rise, alpha } = LEVELS[tank.level - 1];
    const back = tank.angle > 90 ? 1 : -1;
    const [left, top] = [tank.x + back * tank.width * 0.22, tank.y - TANK_HEIGHT * 0.75];
    for (let i = 0; i < puffs; i++) {
      // How far on its way up the puff is, from 0 to 1: each tank and each puff at a time of its own
      const u = (time + tank.id * 0.618 + i / puffs) % 1;
      const clear = alpha * (1 - u) * Math.min(1, u * 6);
      if (clear <= 0.005) continue;
      const sway = Math.sin(u * 5 + i * 1.7 + tank.id) * 1.2 * u;
      context.fillStyle = `rgba(${tint}, ${clear.toFixed(3)})`;
      context.beginPath();
      context.arc(left + sway + lean * u * u, top - u * rise, 1 + u * PUFF_GROWTH, 0, 2 * Math.PI);
      context.fill();
    }
  }
}
