import { FieldState, TankState } from "../protocol";
import { PARACHUTE_THRESHOLD } from "../accessories";
import { widthOf } from "./field";
import { FALL_DAMAGE, ORIGINAL_SCALE } from "./shots";
import { isDirt, standBelow } from "./terrain";

/**
 * Moving a tank along the ground with fuel, as measured from the original (docs/ORIGINAL.md,
 * "Moving with fuel"). A step there is one pixel, which is ORIGINAL_SCALE of ours, and it takes a
 * unit of fuel, and a unit more for each pixel the tank climbs. A tank climbs at most three pixels in
 * a step; down a step of more than three it slips, slides on down the slope and falls. As everywhere,
 * a tank stands on the highest ground under its width.
 */

/** How far a tank goes in a step, in pixels: a pixel of the original. */
export const MOVE_STEP = ORIGINAL_SCALE;
/** How high a tank climbs in a step at most, in pixels. Between 3 and 8 pixels of the original by measuring: 3 is our own value. */
export const MAX_CLIMB = 3 * ORIGINAL_SCALE;
/** How far down a step can go before the tank slips: 3 pixels of the original, measured. */
export const MAX_DROP = 3 * ORIGINAL_SCALE;
/**
 * How long a step takes at least, in milliseconds: the tank moves at most 20 pixels of the original
 * a second. Our own value, so that in the live mode a tank cannot jump away from a projectile.
 */
export const MOVE_INTERVAL = 50;

/** Where a step takes a tank, and what it costs. */
export interface Move {
  x: number;
  /** Where the tank is after the step, before it falls. */
  y: number;
  /** The units of fuel the step takes. */
  cost: number;
  /** How far the tank falls after the step: more than 0 only when it slipped. */
  fall: number;
}

/**
 * Where a tank gets with a step to the left (-1) or to the right (1), or null when it cannot go
 * there: the field ends, or the ground rises more than the tank climbs. Changes nothing.
 */
export function planMove(field: FieldState, tank: TankState, direction: -1 | 1): Move | null {
  const { terrain, height } = field;
  const half = widthOf(tank) / 2;
  const inside = (x: number) => x - half >= 0 && x + half <= field.width - 1;
  const x = tank.x + direction * MOVE_STEP;
  if (!inside(x)) return null;
  // Dirt above the highest the tank climbs to, at its front, is a wall
  if (isDirt(terrain, Math.round(x + direction * half), tank.y - MAX_CLIMB - 1)) return null;
  // The tank stands on the highest ground under it
  const y = standBelow(terrain, x, half, tank.y - MAX_CLIMB, height);
  const rise = tank.y - y;
  const cost = 1 + Math.max(0, Math.ceil(rise / ORIGINAL_SCALE));
  if (-rise <= MAX_DROP) return { x, y, cost, fall: 0 };

  // The tank slips: it slides on as long as the ground goes down, and falls where it stops
  let to = x;
  const groundAt = (column: number) => standBelow(terrain, column, half, tank.y, height);
  while (inside(to + direction * MOVE_STEP) && groundAt(to + direction * MOVE_STEP) > groundAt(to)) {
    to += direction * MOVE_STEP;
  }
  return { x: to, y: tank.y, cost, fall: groundAt(to) - tank.y };
}

/** How much energy a fall takes from a tank, as a fall with the ground does (shared/sim/shots.ts). */
export const fallDamage = (fall: number) => Math.floor((fall / ORIGINAL_SCALE) * FALL_DAMAGE);

/**
 * Makes a step of a tank happen: the tank goes where the step takes it, and falls if it slipped. The
 * fall hurts it, unless a parachute opens, which it does when the fall would hurt more than the safety
 * threshold of the player.
 *
 * @param parachutes How many parachutes the player has that may open: none when they are passive.
 * @returns How much energy the tank lost, and whether a parachute opened.
 */
export function applyMove(tank: TankState, move: Move, parachutes: number, threshold = PARACHUTE_THRESHOLD) {
  tank.x = move.x;
  tank.y = move.y + move.fall;
  let hurt = fallDamage(move.fall);
  const parachute = hurt > threshold && parachutes > 0;
  if (parachute) hurt = 0;
  hurt = Math.min(tank.energy, hurt);
  tank.energy -= hurt;
  // A tank cannot fire harder than its energy allows
  tank.power = Math.min(tank.power, tank.energy * 10);
  return { hurt, parachute };
}
