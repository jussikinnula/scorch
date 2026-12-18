import { defaultSettings, FieldState, RoomSettings } from "../../shared/protocol";
import { placeTank, widthOf } from "../../shared/sim/field";

/** The id of the tank of the player in a mission, and that of the practice target: the player is always the first. */
export const PLAYER = 0;
export const TARGET = 1;

/**
 * The scene of a mission: the same land, the same places and the same wind every time it is played, so that a
 * shot that was close the last time is close again. The land is a height for each part of the width of the field,
 * both as parts of the field (0 is the left or the top, 1 the right or the bottom).
 */
export interface Scene {
  ground: (x: number) => number;
  player: number;
  target: number;
  /** The wind of the whole mission, as the rules have it: positive blows to the right. */
  wind: number;
}

export interface Mission {
  id: string;
  title: string;
  /** What the mission teaches, a line or two for each step, shown before it starts. */
  brief: string[];
  /** What has to be done, in a few words: it is shown all the time while the mission is played. */
  objective: string;
  /** How many shots there are to do it in. */
  shots: number;
  /** What is not as in a usual game: the rest is as in a new single player game. */
  settings: Partial<RoomSettings>;
  scene: Scene;
}

/** A mission of the list that is not made yet: it is shown, so that the player sees where the tutorial goes. */
export interface PlannedMission {
  id: string;
  title: string;
  objective: string;
}

/** A gentle hill, as a part of the height of the field: 0 is no hill, more is higher. */
const hill = (x: number, middle: number, width: number, height: number) => {
  const distance = Math.abs(x - middle) / width;
  return distance >= 1 ? 0 : height * (0.5 + 0.5 * Math.cos(Math.PI * distance));
};

/**
 * The settings of every mission: a practice round of the live mode, so that the player fires whenever it is ready
 * and never waits for a turn of the target, which does not fire. A calm sky, and no damage from it.
 */
const PRACTICE: Partial<RoomSettings> = {
  maxPlayers: 2,
  rounds: 1,
  turns: "live",
  cash: 0,
  maxWind: 0,
  changingWind: false,
  sky: "plain",
  scannedMountains: 0,
  hostile: false,
  walls: "none",
  talkingTanks: "off"
};

export const MISSIONS: readonly Mission[] = [
  {
    id: "first-shot",
    title: "First shot",
    brief: [
      "Your tank is on the left, the practice target on the right. It does not shoot back.",
      "Set the angle of the turret and the power of the shot, then press Fire. The more power, the further the shot flies.",
      "The path of each shot stays on the field, so that you can see how to change the next one."
    ],
    objective: "Hit the target.",
    shots: 8,
    settings: { ...PRACTICE, traces: true },
    scene: { ground: (x) => 0.78 - hill(x, 0.5, 0.5, 0.04), player: 0.2, target: 0.6, wind: 0 }
  },
  {
    id: "over-the-hill",
    title: "Over the hill",
    brief: [
      "A hill stands between you and the target. A flat shot hits the hill.",
      "Raise the angle to throw the shot over it, and change the power until it lands on the target.",
      "After a miss, change one thing at a time: a little more or less power."
    ],
    objective: "Hit the target behind the hill.",
    shots: 8,
    settings: { ...PRACTICE, traces: true },
    scene: { ground: (x) => 0.84 - hill(x, 0.48, 0.2, 0.42), player: 0.16, target: 0.8, wind: 0 }
  },
  {
    id: "wind",
    title: "Against the wind",
    brief: [
      "The wind blows the shots aside. Its way and strength are in the corner of the field.",
      "Here it blows against you all the time: the same aim flies shorter than without wind.",
      "This time no paths stay on the field. Watch where the shot lands, and correct the next one."
    ],
    objective: "Hit the target against the wind.",
    shots: 8,
    settings: { ...PRACTICE, traces: false },
    scene: {
      ground: (x) => 0.8 - hill(x, 0.35, 0.18, 0.12) - hill(x, 0.7, 0.25, 0.08),
      player: 0.14,
      target: 0.74,
      wind: -40
    }
  }
];

/** The missions that are still to come (issue 414): shown in the list, not yet played. */
export const PLANNED: readonly PlannedMission[] = [
  { id: "shop", title: "Shopping", objective: "Buy a weapon with a small budget and use it." },
  { id: "defense", title: "Shield and fuel", objective: "Survive a shot with a shield, or move with fuel." },
  { id: "battle", title: "First battle", objective: "Win a short match against a computer tank." }
];

/** The settings of the game of a mission: those of a new game, with what the mission changes. */
export const missionSettings = (mission: Mission): RoomSettings => ({ ...defaultSettings(), ...mission.settings });

/**
 * Sets up the field of a mission when its round starts: the land, the tanks where the scene puts them, and the
 * wind. The tanks keep their widths.
 */
export function setScene(field: FieldState, scene: Scene) {
  const { width, height } = field;
  field.terrain = Array.from({ length: width }, (_, x) => [
    Math.min(height - 1, Math.max(0, Math.round(scene.ground(x / width) * height))),
    height
  ]);
  const widths = new Map(field.tanks.map((tank) => [tank.id, widthOf(tank)]));
  field.tanks = [];
  placeTank(field, PLAYER, Math.round(scene.player * width), widths.get(PLAYER));
  placeTank(field, TARGET, Math.round(scene.target * width), widths.get(TARGET));
  field.wind = scene.wind;
}
