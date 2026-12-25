import { expect, it } from "vitest";

import { createRandom, randomInteger } from "./random";
import { applyTerrainOp, generateCavern, generateTerrain, Terrain, TerrainOp } from "./terrain";

/**
 * The changes of the dirt as examples in a file, for a screen that is not made with this code (issue 529): it makes
 * the same changes to its own copy of the terrain, and must come to exactly the same dirt. The tests of such a
 * screen, e.g. godot/terrain_test.gd, read the file.
 *
 * When this test fails, the changes of the dirt have changed, and every such screen has to follow. The file is
 * written again with `npx vitest --run shared/sim/terrainFixtures.test.ts -u`.
 */
const WIDTH = 160;
const HEIGHT = 120;
const STEPS = 12;

const copy = (terrain: Terrain) => terrain.map((column) => [...column]);

/** A change of each kind in turn, somewhere on the field or a little past its sides. */
function drawOp(step: number, seed: number): TerrainOp {
  const random = createRandom(seed * 1000 + step);
  const x = randomInteger(random, -10, WIDTH + 10);
  const y = randomInteger(random, -10, HEIGHT + 10);
  const r = randomInteger(random, 0, 30);
  switch (step % 6) {
    case 0:
      return { op: "carve", x, y, r };
    case 1:
      return { op: "scorch", x, depths: Array.from({ length: r }, () => randomInteger(random, 0, 5)) };
    case 2:
      return { op: "fill", x, y, r };
    case 3:
      return { op: "carve", x, y, r };
    case 4:
      return { op: "settle" };
    default:
      return { op: "pour", x, amount: randomInteger(random, 0, 400) };
  }
}

function makeCase(name: string, seed: number, ceiling: boolean) {
  const random = createRandom(seed);
  const terrain = ceiling ? generateCavern(WIDTH, HEIGHT, random) : generateTerrain(WIDTH, HEIGHT, random);
  const burnt: Terrain = terrain.map(() => []);
  const start = copy(terrain);
  const steps = Array.from({ length: STEPS }, (_, step) => {
    const op = drawOp(step, seed);
    applyTerrainOp(terrain, op, HEIGHT, burnt, ceiling);
    return { op, terrain: copy(terrain), burnt: copy(burnt) };
  });
  return { name, ceiling, start, steps };
}

it("changes the dirt as the examples that other screens are tested with", async () => {
  const cases = [
    ...[1, 2, 3, 4].map((seed) => makeCase(`open ${seed}`, seed, false)),
    ...[5, 6].map((seed) => makeCase(`cavern ${seed}`, seed, true))
  ];
  // Something is burnt, and falls or is blown away, in each of them: otherwise they would not test the marks
  cases.forEach(({ steps }) => expect(steps.some(({ burnt }) => burnt.some((column) => column.length > 0))).toBe(true));

  // A line for each state, so that a change of the file can be read
  const state = (each: object) => JSON.stringify(each);
  const text = cases
    .map(
      ({ name, ceiling, start, steps }) =>
        `{"name":${state({ name }).slice(8, -1)},"ceiling":${ceiling},"start":${JSON.stringify(start)},"steps":[\n${steps.map(state).join(",\n")}\n]}`
    )
    .join(",\n");
  const file = `{"width":${WIDTH},"height":${HEIGHT},"cases":[\n${text}\n]}\n`;
  expect(JSON.parse(file)).toEqual({ width: WIDTH, height: HEIGHT, cases });
  await expect(file).toMatchFileSnapshot("../../client/fixtures/terrain.json");
});
