import { Standing } from "./judge";
import { Mission } from "./missions";

/**
 * What is left to do a mission with: the shots, the fuel, or the time until the target fires. Null when nothing is
 * counted in it.
 *
 * @param firesIn In a shield mission: the milliseconds until the target fires, once that is known.
 */
export function progressText(mission: Mission, standing: Standing, firesIn: number | null) {
  if (mission.shots !== undefined) return `Shots left: ${mission.shots - standing.shots}/${mission.shots}`;
  if (mission.goal.kind === "drive" && standing.fuel !== undefined) return `Fuel left: ${standing.fuel}`;
  if (firesIn === null) return null;
  const left = Math.max(0, Math.ceil(firesIn / 1000));
  return left > 0 ? `The target fires in ${left} s` : "The target has fired";
}

/** What is told when a mission is done. */
export function wonText(mission: Mission, standing: Standing) {
  const { goal } = mission;
  if (goal.kind === "drive") return `You reached the mark with ${standing.fuel ?? 0} units of fuel left. Mission done!`;
  if (goal.kind === "shield") return "The shield took the hit, and your tank has all its energy. Mission done!";
  if (goal.kind === "win") return "You won the battle! You are ready for a real game.";
  return `Target hit with ${standing.shots === 1 ? "the first shot" : `${standing.shots} shots`}. Mission done!`;
}
