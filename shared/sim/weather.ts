import { FieldState, GROUND_PALETTES, MOUNTAINS, RANDOM_SKIES, Scenery, SkySetting } from "../protocol";
import { TANK_HEIGHT, widthOf } from "./field";
import { drawForm } from "./landForms";
import { createRandom, Random, randomInteger } from "./random";
import { groundAt } from "./terrain";

export const LIGHTNING_CHANCE = 0.18;
export const LIGHTNING_DAMAGE = 8;

/**
 * The scenery of a round: its sky, the seed of its details, and whether its land is a scanned mountain or else the
 * form of its land. A sky is drawn also when the room is set to one sky, and then not used, so that the rest of what
 * is random in a round does not depend on the setting.
 */
export function drawScenery(random: Random, setting: SkySetting = "random", scannedMountains = 0): Scenery {
  const drawn = RANDOM_SKIES[randomInteger(random, 0, RANDOM_SKIES.length - 1)];
  const sky = setting === "random" ? drawn : setting;
  const scenery: Scenery = {
    sky,
    ground: GROUND_PALETTES[randomInteger(random, 0, GROUND_PALETTES.length - 1)],
    seed: Math.floor(random() * 2 ** 32)
  };
  // A scanned mountain now and then in place of the random land, as often as the room is set to. A cavern has a
  // land of its own: our own rule, as the original was not seen with both. From a generator of its own, so that the
  // weather of the round is the same with any setting
  const pick = createRandom(scenery.seed ^ 0x3a7e3a7e);
  const scanned = pick() * 100 < scannedMountains;
  const mountain = MOUNTAINS[randomInteger(pick, 0, MOUNTAINS.length - 1)];
  if (scanned && sky !== "cavern") return { ...scenery, mountain };
  // The form of the land (issue 467), also from a generator of its own, and the dirt is drawn to suit it
  return { ...scenery, form: drawForm(createRandom(scenery.seed ^ 0x1a2d0f0e)) };
}

/**
 * A bolt of lightning from a storm sky, now and then: where it strikes, and the tank it hit, if any.
 * In a sky that is not hostile it strikes the same, but takes no energy.
 */
export function strikeLightning(field: FieldState, random: Random, hostile = true) {
  if (field.scenery?.sky !== "storm" || random() >= LIGHTNING_CHANCE) return null;
  const x = randomInteger(random, 0, field.width - 1);
  const ground = groundAt(field.terrain, x, field.height);
  const tank = field.tanks
    .filter((tank) => tank.energy > 0 && Math.abs(tank.x - x) <= widthOf(tank) / 2 && tank.y - TANK_HEIGHT < ground)
    .sort((a, b) => a.y - b.y)[0];
  if (!tank) return { x, y: ground };
  if (!hostile) return { x, y: tank.y - TANK_HEIGHT };
  // Weather chips away at a tank but leaves the outcome of the round to its players.
  tank.energy = Math.max(1, tank.energy - LIGHTNING_DAMAGE);
  tank.power = Math.min(tank.power, tank.energy * 10);
  return { x, y: tank.y - TANK_HEIGHT, tank };
}
