import {
  FieldSize,
  FieldState,
  MAX_ENERGY,
  Scenery,
  MAX_POWER,
  TankState,
  TankType,
  WALL_MODES,
  WallMode,
  WallSetting
} from "../protocol";
import { generateFormedCavern, generateLand } from "./landForms";
import { Random } from "./random";
import { DEFAULT_LAND, flatten, generateMountain, groundAt, hasCeiling, Land } from "./terrain";

/** The size of the large playing field in pixels: the one a game has by default. The screens scale it to their size. */
export const FIELD_WIDTH = 1280;
export const FIELD_HEIGHT = 720;

/**
 * How large the field of each size is, against the large one, in both directions. Values of our own: the
 * original has one field, as large as the screen.
 */
export const FIELD_SCALES: Record<FieldSize, number> = { small: 0.5, medium: 0.75, large: 1, huge: 1.25 };

/** The width and the height of the field of a size, in pixels. */
export const fieldSize = (size: FieldSize) => ({
  width: Math.round(FIELD_WIDTH * FIELD_SCALES[size]),
  height: Math.round(FIELD_HEIGHT * FIELD_SCALES[size])
});

/** The size of a tank in pixels of the playing field. */
export const TANK_WIDTH = 28;
export const TANK_HEIGHT = 12;
export const TURRET_LENGTH = 18;

/**
 * How wide a tank of each type is, and so how wide it is hit. The tanks of the original are 7 to 11
 * pixels wide against the 9 of the usual one (docs/ORIGINAL.md, "Tank icons"), and each type here is
 * as much wider or narrower than TANK_WIDTH as the tank of the original it is most like. The height
 * is the same for all: those of the original could not be measured well enough.
 */
export const TANK_WIDTHS: Record<TankType, number> = {
  tank: TANK_WIDTH,
  heavy: Math.round((TANK_WIDTH * 11) / 9),
  car: Math.round((TANK_WIDTH * 11) / 9),
  halftrack: TANK_WIDTH,
  hover: TANK_WIDTH,
  bunker: Math.round((TANK_WIDTH * 7) / 9),
  triple: TANK_WIDTH
};

/** How wide a tank is. */
export const widthOf = (tank: TankState) => tank.width ?? TANK_WIDTH;

/** How far from the edges of the field the tanks are at least, in pixels. */
const EDGE = 40;
/**
 * How far from each other the middles of two tanks are at least when a field is made, in pixels: so that the
 * level spot of one is not under the other, also with ten tanks on a small field.
 */
const TANK_GAP = 40;
/**
 * How far from its middle a shield is, in pixels: the ring it is drawn as, where a projectile meets it and where one
 * that deflects throws it back. The ring of the original has a radius of 15 of its pixels, which are two of ours
 * (docs/ORIGINAL.md, "Shields").
 */
export const SHIELD_RADIUS = 30;
/** The middle of the shield of a tank: the middle of the bottom of the tank, as in the original. */
export const shieldMiddle = (tank: Pick<TankState, "x" | "y">) => ({ x: tank.x, y: tank.y });
/** The aim of a new tank: up and towards the middle of the field, at half power. */
const START_ANGLE = 60;
const START_POWER = MAX_POWER / 2;

/** Puts a tank on the ground at x, on a level spot made for it. */
export function placeTank(field: FieldState, id: number, x: number, width = TANK_WIDTH): TankState {
  const ceiling = hasCeiling(field);
  flatten(field.terrain, x, width / 2 + 2, field.height, ceiling);
  const tank: TankState = {
    id,
    x,
    y: groundAt(field.terrain, x, field.height, ceiling),
    angle: x < field.width / 2 ? START_ANGLE : 180 - START_ANGLE,
    power: START_POWER,
    energy: MAX_ENERGY,
    shield: 0,
    shieldMax: 0,
    width
  };
  field.tanks.push(tank);
  field.tanks.sort((a, b) => a.id - b.id);
  return tank;
}

/** How strong the wind of a round is on average, as a part of the strongest wind allowed. */
export const MEAN_WIND = 0.15;

/**
 * The wind of a round. As in the original it is mostly light, and now and then strong: fourteen
 * games of the original with a Max. Wind of 200 had winds of 0 to 98, 30 on average and half of
 * them under 27 (docs/ORIGINAL.md, "Wind"). Drawn so that a wind is the rarer the stronger it is,
 * with that average, to either side as often. Forty more games since had most winds under a quarter of
 * Max. Wind and about one in eight much stronger: the draw of the original is not this one, but its
 * strong winds are not rarer than ours, so this one is kept.
 */
export function drawWind(maxWind: number, random: Random) {
  if (maxWind <= 0) return 0;
  const strength = Math.min(maxWind, Math.round(-Math.log(1 - random()) * MEAN_WIND * maxWind));
  return random() < 0.5 ? -strength : strength;
}

/**
 * The walls in effect for the walls a room is set to: those walls, or with Random (at the start of
 * each round) and Erratic (after each shot) any of the walls, as often each. The random generator is
 * used only for those two, so that the rest of a round is drawn the same with fixed walls.
 */
export function drawWalls(walls: WallSetting, random: Random): WallMode {
  if (walls !== "random" && walls !== "erratic") return walls;
  return WALL_MODES[Math.floor(random() * WALL_MODES.length)];
}

/** The most the wind changes at a time when it changes during a round, either way. */
export const WIND_CHANGE = 5;

/**
 * The wind after it has changed a little, as it does after every shot with Changing Wind on. In a
 * game of the original the wind moved by -5 to 5 between two shots, any of them as often
 * (docs/ORIGINAL.md, "Wind"). It stays within the strongest wind allowed.
 */
export function changeWind(wind: number, maxWind: number, random: Random) {
  const change = Math.floor(random() * (2 * WIND_CHANGE + 1)) - WIND_CHANGE;
  return Math.min(maxWind, Math.max(-maxWind, wind + change));
}

/**
 * A new playing field: a terrain, and the tanks of the players spread more or less evenly across
 * it, in a random order.
 */
export function createField(
  players: number[],
  random: Random,
  maxWind = 0,
  walls: WallMode = "none",
  /** How wide the tank of each player is, by its id. Those not here are TANK_WIDTH. */
  widths: Record<number, number> = {},
  size: FieldSize = "large",
  /** What the land is made from: its bumpiness, its slope and whether its peaks are flattened. */
  land: Land = DEFAULT_LAND,
  /** The sky and the dirt of the round: under the Cavern sky the field has a ceiling. */
  scenery?: Scenery
): FieldState {
  const { width, height } = fieldSize(size);
  const cavern = scenery?.sky === "cavern";
  // The land is of the form of the round: Classic when none is told
  const form = scenery?.form ?? "classic";
  const field: FieldState = {
    width,
    height,
    terrain: scenery?.mountain
      ? generateMountain(width, height, random)
      : cavern
        ? generateFormedCavern(form, width, height, random, land)
        : generateLand(form, width, height, random, land),
    tanks: [],
    wind: 0,
    walls,
    ...(scenery ? { scenery } : {})
  };

  // The order of the tanks from the left is shuffled
  const order = [...players];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }

  // Each tank is somewhere around the middle of its own slice of the field
  const slot = (width - 2 * EDGE) / Math.max(1, order.length);
  // How far a tank may be from the middle of its slice: less where the slices are narrow
  const play = Math.max(0, Math.min(0.4, (slot - TANK_GAP) / slot));
  order.forEach((id, index) => {
    const x = EDGE + slot * (index + 0.5) + (random() - 0.5) * slot * play;
    placeTank(field, id, Math.round(x), widths[id]);
  });
  // Drawn last, so that the wind does not change what the same seed gives for the rest
  field.wind = drawWind(maxWind, random);
  return field;
}

/** Adds a tank for a player who joined in the middle of a game: in the widest gap between the others. */
export function addTank(field: FieldState, id: number, width = TANK_WIDTH): TankState {
  const taken = [EDGE, ...field.tanks.map((tank) => tank.x).sort((a, b) => a - b), field.width - EDGE];
  let x = field.width / 2;
  let widest = -1;
  for (let i = 1; i < taken.length; i++) {
    if (taken[i] - taken[i - 1] > widest) {
      widest = taken[i] - taken[i - 1];
      x = (taken[i] + taken[i - 1]) / 2;
    }
  }
  return placeTank(field, id, Math.round(x), width);
}

/** Takes the tank of a player off the field. */
export function removeTank(field: FieldState, id: number) {
  field.tanks = field.tanks.filter((tank) => tank.id !== id);
}
