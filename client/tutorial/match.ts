import { FieldState, TankType } from "../../shared/protocol";
import { ballisticPower } from "../../shared/sim/ballistic";
import { createSoloMatch } from "../solo/match";
import { Mission, missionSettings, PLAYER, setScene, TARGET } from "./missions";

/** The seed of every mission: with it the target, the sky and everything else drawn are the same each time. */
export const MISSION_SEED = 414;
/** The angle the target of the shield mission fires at: up and towards the player, on its left. */
export const TARGET_ANGLE = 125;

/**
 * A mission as a game of single player: the rules of a usual game against a computer tank, on the field of the
 * mission. The tank is a target that never fires, or in the last mission a Moron that fights back. Nothing of the
 * rules is changed for it: the field is set up, what the player starts with is bought for it in the shop, and the
 * scripted shot of the shield mission is fired as any player fires.
 */
export function createMissionMatch(mission: Mission, tank?: TankType) {
  const scene = mission.scene;
  const match = createSoloMatch(missionSettings(mission), "moron", {
    seed: MISSION_SEED,
    tank: mission.tank ?? tank,
    holdFire: !mission.fights,
    names: mission.fights ? undefined : ["Target"],
    computersBuy: false,
    scene: scene ? (field) => setScene(field, scene) : undefined
  });
  // The gear of the mission, with the money its settings give for it; the computer was ready at once
  if (mission.gear) {
    for (const item of mission.gear) match.api.send({ type: "buy", weapon: item });
    match.api.send({ type: "ready" });
  }

  // The target of the shield mission fires once, a while after the page has first shown the round, straight at the player
  // The time to it stands still with the rest of the game when it is paused
  let timer: ReturnType<typeof setTimeout> | undefined;
  let firesAt: number | undefined;
  let leftWhenPaused: number | undefined;
  let field: FieldState | undefined;
  if (mission.goal.kind === "shield") {
    const { after } = mission.goal;
    match.api.subscribe((message) => {
      if (message.type === "field") {
        field = message.field;
        if (firesAt === undefined) wait(after);
      } else if (message.type === "terrain" && field) field = { ...field, tanks: message.tanks };
    });
  }
  function wait(time: number) {
    firesAt = Date.now() + time;
    timer = setTimeout(fire, time);
  }
  function fire() {
    timer = undefined;
    const own = field?.tanks.find((candidate) => candidate.id === TARGET);
    const player = field?.tanks.find((candidate) => candidate.id === PLAYER);
    if (!field || !own || !player || own.energy <= 0) return;
    const aimed = { ...own, angle: TARGET_ANGLE };
    const power = ballisticPower(field, aimed, player) ?? own.power;
    match.act(TARGET, { type: "aim", angle: TARGET_ANGLE, power });
    match.act(TARGET, { type: "fire" });
  }

  return {
    ...match,
    /** In a shield mission: the milliseconds until the target fires, once the round has been shown. */
    firesIn: () => leftWhenPaused ?? (firesAt === undefined ? null : Math.max(0, firesAt - Date.now())),
    pause(paused: boolean) {
      match.pause(paused);
      if (paused && timer) {
        clearTimeout(timer);
        timer = undefined;
        leftWhenPaused = Math.max(0, firesAt! - Date.now());
      } else if (!paused && leftWhenPaused !== undefined) {
        const left = leftWhenPaused;
        leftWhenPaused = undefined;
        wait(left);
      }
    },
    close() {
      if (timer) clearTimeout(timer);
      match.close();
    }
  };
}
