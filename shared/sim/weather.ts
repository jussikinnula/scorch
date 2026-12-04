import { FieldState, GROUND_PALETTES, Scenery, SKIES } from "../protocol";
import { TANK_HEIGHT, TANK_WIDTH } from "./field";
import { Random, randomInteger } from "./random";
import { groundAt } from "./terrain";

export const LIGHTNING_CHANCE = 0.18;
export const LIGHTNING_DAMAGE = 8;

export function drawScenery(random: Random): Scenery {
  return {
    sky: SKIES[randomInteger(random, 0, SKIES.length - 1)],
    ground: GROUND_PALETTES[randomInteger(random, 0, GROUND_PALETTES.length - 1)],
    seed: Math.floor(random() * 2 ** 32)
  };
}

export function strikeLightning(field: FieldState, random: Random) {
  if (field.scenery?.sky !== "storm" || random() >= LIGHTNING_CHANCE) return null;
  const x = randomInteger(random, 0, field.width - 1);
  const ground = groundAt(field.terrain, x, field.height);
  const tank = field.tanks
    .filter((tank) => tank.energy > 0 && Math.abs(tank.x - x) <= TANK_WIDTH / 2 && tank.y - TANK_HEIGHT < ground)
    .sort((a, b) => a.y - b.y)[0];
  if (!tank) return { x, y: ground };
  // Weather chips away at a tank but leaves the outcome of the round to its players.
  tank.energy = Math.max(1, tank.energy - LIGHTNING_DAMAGE);
  tank.power = Math.min(tank.power, tank.energy * 10);
  return { x, y: tank.y - TANK_HEIGHT, tank };
}
