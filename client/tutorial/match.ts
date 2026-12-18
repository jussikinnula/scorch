import { TankType } from "../../shared/protocol";
import { createSoloMatch } from "../solo/match";
import { Mission, missionSettings, setScene } from "./missions";

/** The seed of every mission: with it the target, the sky and everything else drawn are the same each time. */
export const MISSION_SEED = 414;

/**
 * A mission as a game of single player: the rules of a usual game against a computer tank that never fires, on the
 * field of the mission. Nothing of the rules is changed for it; only the field is set up.
 */
export function createMissionMatch(mission: Mission, tank?: TankType) {
  return createSoloMatch(missionSettings(mission), "moron", {
    seed: MISSION_SEED,
    tank,
    holdFire: true,
    names: ["Target"],
    computersBuy: false,
    scene: (field) => setScene(field, mission.scene)
  });
}
