import { TankType } from "../../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS } from "../../shared/sim/field";
import { planFacing, TANK_PLANS, tankTones } from "../tanks";

/*
 * How hurt a tank is, seen on it (issue 289): dents on its body, and a wisp of smoke from it when its energy bar
 * turns yellow, a little more when it turns red. Our own: the original shows damage only in the energy number. It is
 * drawing only, from the energy the client already shows, so it changes nothing in the game.
 */

/** The looks of the dents on trial. */
export type DentLook = "dents" | "scuffs" | "scorched";
/** The looks of the smoke on trial. */
export type SmokeLook = "wisp" | "drift" | "puffs" | "thread";

/** The look of the damage that is drawn: without one of the two, it is not drawn, as now. */
export interface DamageLook {
  dents?: DentLook;
  smoke?: SmokeLook;
}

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
  /** Which way a scuff runs, in radians. */
  turn: number;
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
      size: 0.7 + random() * 0.6,
      turn: (random() - 0.5) * 1.6
    };
  });
}

/** How large a dent is, in pixels of the field: our own value. */
const DENT = 1.15;

/**
 * Draws the dents of a tank on its body, inside the outline of the body (drawTankBody calls it with the body as the
 * clip). A dent is a dark hollow with a light lower edge, as light from above falls into it; the scuffs and the
 * scorch marks are on trial beside it.
 */
export function drawDents(
  context: CanvasRenderingContext2D,
  type: TankType,
  x: number,
  y: number,
  color: string,
  angle: number,
  dents: readonly Dent[],
  look: DentLook
) {
  if (dents.length === 0) return;
  const columns = planFacing(type, angle)[0].length;
  const [width, height] = [TANK_WIDTHS[type] / columns, TANK_HEIGHT / TANK_PLANS[type].length];
  const [left, top] = [x - TANK_WIDTHS[type] / 2, y - TANK_HEIGHT];
  const facesLeft = angle > 90;
  const tones = tankTones(color);
  const at = (dent: Dent) =>
    [left + (facesLeft ? columns - dent.column : dent.column) * width, top + dent.row * height] as const;

  if (look === "scorched") {
    // Soot around the hits, under the dents
    context.fillStyle = "rgba(0, 0, 0, 0.22)";
    context.beginPath();
    dents.forEach((dent) => {
      const [dx, dy] = at(dent);
      context.moveTo(dx + DENT * 2.2 * dent.size, dy);
      context.arc(dx, dy, DENT * 2.2 * dent.size, 0, 2 * Math.PI);
    });
    context.fill();
  }

  dents.forEach((dent, i) => {
    const [dx, dy] = at(dent);
    const r = DENT * dent.size;
    if (look === "scuffs" && i % 2 === 1) {
      // A scuff: a scratch through the paint, dark with a light edge under it
      const turn = facesLeft ? -dent.turn : dent.turn;
      const [cx, cy] = [Math.cos(turn) * r * 1.8, Math.sin(turn) * r * 1.8];
      context.lineCap = "round";
      context.lineWidth = 0.45;
      context.strokeStyle = tones.light;
      context.beginPath();
      context.moveTo(dx - cx, dy - cy + 0.35);
      context.lineTo(dx + cx, dy + cy + 0.35);
      context.stroke();
      context.strokeStyle = tones.deep;
      context.beginPath();
      context.moveTo(dx - cx, dy - cy);
      context.lineTo(dx + cx, dy + cy);
      context.stroke();
      return;
    }
    // A dent: the light lower edge, then the dark hollow over most of it
    context.fillStyle = tones.light;
    context.beginPath();
    context.ellipse(dx + 0.15, dy + r * 0.35, r, r * 0.75, 0, 0, 2 * Math.PI);
    context.fill();
    context.fillStyle = look === "scorched" ? "#1d1b1a" : tones.deep;
    context.beginPath();
    context.ellipse(dx, dy, r * 0.9, r * 0.65, 0, 0, 2 * Math.PI);
    context.fill();
  });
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

/** How each look of the smoke is made, at the yellow and at the red level. Our own values. */
const SMOKES: Record<
  SmokeLook,
  { puffs: [number, number]; rise: [number, number]; alpha: [number, number]; grow: number; lean: number; life: number }
> = {
  wisp: { puffs: [4, 7], rise: [22, 30], alpha: [0.2, 0.3], grow: 3.5, lean: 0, life: 3.4 },
  drift: { puffs: [4, 7], rise: [22, 30], alpha: [0.2, 0.3], grow: 3.5, lean: 16, life: 3.4 },
  puffs: { puffs: [5, 9], rise: [26, 36], alpha: [0.16, 0.26], grow: 6, lean: 16, life: 4 },
  thread: { puffs: [1, 2], rise: [26, 34], alpha: [0.35, 0.45], grow: 0, lean: 16, life: 3.2 }
};

/** How fast the smoke moves when less motion is asked for, against its usual speed. */
const STILL_SPEED = 0.25;

/**
 * Draws the smoke of the tanks that are hurt: thin puffs that rise from the back of the tank, grow and fade, and
 * with some looks lean with the wind. It is drawn before the tanks, so that their barrels and names stay over it.
 * Grey: dark on the light sky of Sunset, light on the others, so that it is seen faintly on each.
 *
 * @param seconds The clock, in seconds.
 * @param wind The wind, as the field has it: 100 leans the smoke as far as the look leans it.
 */
export function drawSmoke(
  context: CanvasRenderingContext2D,
  smokers: readonly Smoker[],
  seconds: number,
  wind: number,
  look: SmokeLook,
  lightSky: boolean,
  soft: boolean
) {
  const smoke = SMOKES[look];
  const time = seconds * (soft ? STILL_SPEED : 1);
  const tint = lightSky ? "70, 70, 76" : "175, 175, 185";
  const lean = smoke.lean * Math.max(-2, Math.min(2, wind / 100));
  for (const tank of smokers) {
    if (tank.level === 0) continue;
    const step = tank.level - 1;
    // From the back of the tank, away from the barrel
    const back = tank.angle > 90 ? 1 : -1;
    const [sx, sy] = [tank.x + back * tank.width * 0.22, tank.y - TANK_HEIGHT * 0.75];
    const rise = smoke.rise[step];
    const alpha = smoke.alpha[step];
    const phase = (tank.id * 0.618) % 1;
    if (look === "thread") {
      // Threads that curl up, thinning out and fading
      context.lineCap = "round";
      for (let thread = 0; thread < smoke.puffs[step]; thread++) {
        const parts = 10;
        let [px, py] = [sx + thread * back * 1.5, sy];
        for (let part = 1; part <= parts; part++) {
          const u = part / parts;
          const nx =
            sx + thread * back * 1.5 + Math.sin(u * 6 - time * 2.2 + tank.id + thread * 2) * u * 1.6 + lean * u * u;
          const ny = sy - u * rise;
          context.strokeStyle = `rgba(${tint}, ${(alpha * (1 - u) * Math.min(1, u * 5)).toFixed(3)})`;
          context.lineWidth = 0.9 + u * 1.6;
          context.beginPath();
          context.moveTo(px, py);
          context.lineTo(nx, ny);
          context.stroke();
          [px, py] = [nx, ny];
        }
      }
      continue;
    }
    const puffs = smoke.puffs[step];
    for (let i = 0; i < puffs; i++) {
      const u = (((time / smoke.life + phase + i / puffs) % 1) + 1) % 1;
      const a = alpha * (1 - u) * Math.min(1, u * 6);
      if (a <= 0.005) continue;
      const px = sx + Math.sin(u * 5 + i * 1.7 + tank.id) * 1.2 * u + lean * u * u;
      const py = sy - u * rise;
      const r = 1 + u * smoke.grow;
      context.fillStyle = `rgba(${tint}, ${a.toFixed(3)})`;
      context.beginPath();
      context.arc(px, py, r, 0, 2 * Math.PI);
      context.fill();
    }
  }
}
