/**
 * The scenes of the screen beside the list of the weapons on the site (issue 562): those of the reference of the game
 * (`arsenal/demo.ts`), with what the site shows otherwise. On the site there are always two tanks. The left one fires
 * the weapon that is read about at the right one, and of what protects a tank the right one has it, and the left one
 * fires Baby Missiles at it. The game and its reference do not use this.
 */

import { findAccessory } from "../../shared/accessories";
import { findWeapon, POWER_PER_BATTERY } from "../../shared/weapons";
import { apart, near, rolling, Scene, sceneOf, Step } from "../arsenal/demo";

/** So many milliseconds after a step (1 is the first), or without one after something goes off when all are done. */
export interface Still {
  step?: number;
  wait: number;
}

export interface ScreenScene extends Scene {
  /** What is seen, in a line under the screen. */
  tells: string;
  /** When the still is taken, for those who want no motion: by default as something goes off after the last step. */
  still?: Still;
}

type Fire = Extract<Step, { fire: string }>;
const fire = (weapon: string, more: Partial<Fire> = {}): Fire => ({ by: "you", fire: weapon, ...more });

/** Even ground with a tall hill where the right tank stands. */
const tower = (x: number) =>
  rolling(x) - 0.36 * Math.max(0, Math.cos(Math.min(1, Math.abs(x - 0.72) / 0.16) * (Math.PI / 2)));

/** What is not as in the reference of the game, by the id of the item. */
const OWN: Record<string, Partial<Scene>> = {
  // It reaches only as far as a couple of tanks: they stand near each other
  "dirt-charge": { stage: near(rolling) },
  // In the reference it is among four tanks
  "plasma-blast": { stage: near(rolling), tanks: 2 },
  // On this land the straight beam goes through the other tank, which two batteries leave standing
  laser: {
    steps: [fire("laser", { angle: "straight", power: 2 * POWER_PER_BATTERY })],
    stage: apart(rolling)
  },
  // The tank stands high, so that its fall is seen
  parachute: { stage: apart(tower) },
  // A trace shows where the shot of the same aim that comes after it goes
  tracer: { steps: [fire("tracer"), fire("baby-missile")] },
  "smoke-tracer": { steps: [fire("smoke-tracer"), fire("baby-missile")] },
  // It drives nearer, over ground that it can climb, and fires from there
  fuel: { steps: [{ by: "you", move: 60 }, fire("baby-missile")], stage: apart(rolling) },
  // Both shots land on the ground before the tank: the one without the trigger burrows there
  "contact-trigger": {
    steps: [fire("missile", { before: 90 }), fire("missile", { before: 34, contact: true })],
    stage: apart(rolling)
  },
  "auto-defense": {
    steps: [{ by: "them", use: "shield" }, { by: "them", defended: true }, fire("baby-missile"), fire("baby-missile")],
    buy: { them: ["auto-defense", "shield"] }
  }
};

/** What is told of the items that are not simply fired at the right tank. */
const TELLS: Record<string, string> = {
  "earth-disrupter": "The dirt over the tunnels of a Digger hangs, until the left tank brings it down.",
  tracer: "The left tank tries its aim with a Tracer, and fires a Baby Missile along the same way.",
  "smoke-tracer": "The left tank tries its aim with a Smoke Tracer, and fires a Baby Missile along the same way.",
  "riot-charge": "The left tank clears the dirt between it and the right one, which is not hurt.",
  "riot-blast": "The left tank clears the dirt between it and the right one, which is not hurt.",
  "dirt-charge": "The left tank throws dirt at the right one, which stands close.",
  "plasma-blast": "The burst goes off around the left tank and reaches the right one.",
  "liquid-dirt": "The left tank fires it at the right one, and it fills the hollow that the tank is in.",
  parachute: "The left tank takes the ground from under the right one, which floats down unhurt.",
  battery: "The left tank hits the right one, which gets some of its energy back with three batteries.",
  fuel: "The left tank drives nearer to the right one, and fires a Baby Missile.",
  "contact-trigger": "The first Missile of the left tank burrows. The second one has a Contact Trigger, and does not.",
  "auto-defense": "The right tank puts up a Shield before the round starts, and the left one fires Baby Missiles at it."
};

/** The shield is up. */
const SHIELD_UP: Still = { step: 1, wait: 700 };
const STILLS: Record<string, Still> = {
  "auto-defense": SHIELD_UP,
  // The tank floats down
  parachute: { wait: 550 },
  // The first battery has been used
  battery: { step: 2, wait: 400 },
  // It has driven, and has not fired yet
  fuel: { step: 1, wait: 3600 },
  // The dirt has run down
  "liquid-dirt": { step: 1, wait: 3600 }
};

/** The scene of an item on the site, or null for what is no item. */
export function screenSceneOf(id: string): ScreenScene | null {
  const accessory = findAccessory(id);
  if (!accessory && !findWeapon(id)) return null;
  const reference = sceneOf(id) ?? { steps: [] };
  const scene: Scene = { ...reference, ...OWN[id] };
  if (accessory?.kind === "shield") {
    return {
      ...scene,
      steps: [{ by: "them", use: id }, fire("baby-missile"), fire("baby-missile")],
      tells: "The right tank has it up, and the left one fires Baby Missiles at it.",
      still: SHIELD_UP
    };
  }
  const guided = accessory?.kind === "guidance" && "The left tank fires a Missile that it guides to the right one.";
  return {
    ...scene,
    tells: TELLS[id] || guided || "The left tank fires it at the right one.",
    still: STILLS[id]
  };
}
