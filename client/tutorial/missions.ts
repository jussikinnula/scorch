import { defaultSettings, FieldPoint, FieldState, RoomSettings, TankType } from "../../shared/protocol";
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

/**
 * What a mission asks, and so how it is judged (client/tutorial/judge.ts):
 * - hit: hit the target, with a weapon of a kind when one is named;
 * - drive: drive the tank to a spot, a part of the width of the field, with the fuel it has;
 * - shield: come through a shot of the target, which it fires a while after the start, without losing energy;
 * - win: win the round against a computer tank that fires back.
 */
export type Goal =
  | { kind: "hit"; weapon?: string }
  | { kind: "drive"; spot: number }
  | { kind: "shield"; after: number }
  | { kind: "win" };

export interface Mission {
  id: string;
  title: string;
  /** What the mission teaches, a line or two for each step, shown before it starts. */
  brief: string[];
  /** What has to be done, in a few words: it is shown all the time while the mission is played. */
  objective: string;
  goal: Goal;
  /** How many shots there are to do it in, when they are counted. */
  shots?: number;
  /** What is not as in a usual game: the rest is as in a new single player game. */
  settings: Partial<RoomSettings>;
  /** The field of the mission. Without one it is drawn from the seed, as the field of any game. */
  scene?: Scene;
  /**
   * What the player has at the start: bought for it in the shop before the round, with the money the settings give
   * for it, so that the rules have it as any game would. The player does not see that shop.
   */
  gear?: readonly string[];
  /** The tank of the player in this mission, whatever was chosen: one that can move, for driving. */
  tank?: TankType;
  /** Whether the opponent fires, as a Moron does: otherwise it is a target that does not. */
  fights?: boolean;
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

/** The money of the shopping mission: enough for a bundle of Rollers and little else. */
const ROLLER_CASH = 10000;
/** How long after the start of its round the target of the shield mission fires, in milliseconds. */
export const SHIELD_DELAY = 12000;

const money = (amount: number) => `$${amount.toLocaleString("en-US")}`;

/**
 * The land of the shopping mission: high ground on the left, a long slope down to a narrow pit, and a steep wall on
 * the other side of it.
 */
function pit(x: number) {
  if (x < 0.2) return 0.45;
  if (x < 0.72) return 0.45 + ((x - 0.2) / 0.52) * 0.4;
  if (x < 0.8) return 0.85 - ((x - 0.72) / 0.08) * 0.4;
  return 0.45;
}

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
    goal: { kind: "hit" },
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
    goal: { kind: "hit" },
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
    goal: { kind: "hit" },
    shots: 8,
    settings: { ...PRACTICE, traces: false },
    scene: {
      ground: (x) => 0.8 - hill(x, 0.35, 0.18, 0.12) - hill(x, 0.7, 0.25, 0.08),
      player: 0.14,
      target: 0.74,
      wind: -40
    }
  },
  {
    id: "shop",
    title: "Shopping",
    brief: [
      `The target hides at the bottom of a pit, where a missile has to land exactly. You have ${money(ROLLER_CASH)} to spend.`,
      "In the shop, buy a bundle of Rollers, then press Ready. A Roller rolls down the slope from where it lands, and goes off where it stops or meets a tank.",
      "In the round, choose the Roller from the weapons, and land it anywhere on the slope above the target."
    ],
    objective: "Buy Rollers, and hit the target in the pit with one.",
    goal: { kind: "hit", weapon: "roller" },
    shots: 8,
    settings: { ...PRACTICE, cash: ROLLER_CASH, traces: true },
    scene: { ground: pit, player: 0.12, target: 0.72, wind: 0 }
  },
  {
    id: "fuel",
    title: "On the move",
    brief: [
      "A tank can drive along the ground with fuel. You have a Fuel Tank, which is 100 units of fuel.",
      "Each step costs fuel, and a step uphill costs more. Hold the arrows beside Fuel to drive (on a phone they are under More).",
      "Drive your tank to the mark on the field before the fuel runs out."
    ],
    objective: "Drive to the mark.",
    goal: { kind: "drive", spot: 0.27 },
    settings: { ...PRACTICE, cash: 10000 },
    gear: ["fuel"],
    tank: "tank",
    scene: { ground: (x) => 0.76 - hill(x, 0.24, 0.1, 0.03), player: 0.16, target: 0.8, wind: 0 }
  },
  {
    id: "shield",
    title: "Shields up",
    brief: [
      "This time the target fires one shot at you, a little while after the start. Its aim is true.",
      "You have Shields. Open the inventory and put a Shield up before the shot comes: it takes the damage in place of your tank.",
      "A shield is used up as it takes damage, and the next shield has to be put up anew."
    ],
    objective: "Put up a Shield before the target fires.",
    goal: { kind: "shield", after: SHIELD_DELAY },
    settings: { ...PRACTICE, cash: 20000 },
    gear: ["shield"],
    scene: { ground: (x) => 0.78 - hill(x, 0.5, 0.22, 0.12), player: 0.25, target: 0.75, wind: 0 }
  },
  {
    id: "battle",
    title: "First battle",
    brief: [
      "Now a real round, in turns as a usual game: a computer tank, a Moron, fires back. Each of you has a turn at a time.",
      "There is wind, and no paths stay on the field. Correct each shot from where the last one landed.",
      "Destroy the other tank before it destroys yours."
    ],
    objective: "Win the round against the Moron.",
    goal: { kind: "win" },
    settings: { ...PRACTICE, turns: "classic", maxWind: 40, sky: "sunset", traces: false },
    fights: true
  }
];

/** The settings of the game of a mission: those of a new game, with what the mission changes. */
export const missionSettings = (mission: Mission): RoomSettings => ({ ...defaultSettings(), ...mission.settings });

/** The mark of the spot a drive mission goes to, a little above the ground of its scene. */
export function spotOf(mission: Mission, field: Pick<FieldState, "width" | "height">): FieldPoint | null {
  if (mission.goal.kind !== "drive" || !mission.scene) return null;
  const x = Math.round(mission.goal.spot * field.width);
  return { x, y: Math.round(mission.scene.ground(mission.goal.spot) * field.height) - 14 };
}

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
