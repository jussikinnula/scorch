import { expect, it } from "vitest";

import { auroraOf, AURORAS } from "./aurora";
import { dirtColor, FORM_DIRTS } from "./Scenery";
import { snowWeather, SHOWER_SLOT } from "./snowfall";
import { FLORA, landOf, plantTrees, SHAPES, siteTrees } from "./trees";
import { endOf } from "./wrecks";
import type { Scenery, TankState } from "../../shared/protocol";
import type { Terrain } from "../../shared/sim/terrain";

/**
 * What grows on each land, how the aurora is made, and what some rounds have of them, as a file for the game in Godot
 * (issue 529): it takes its trees and its auroras from the first part, and its land_test.gd checks its own rounds against
 * the second. When this test fails, one of them has changed: the file is written again with
 * `npx vitest --run client/components/godotLand.test.ts -u`.
 */

/** A land of plain sums, which land_test.gd makes too: long slopes, and one that is too steep for a tree. */
const landAt = (x: number) =>
  x >= 600 && x < 660 ? 420 - 3 * (x - 600) : 450 - Math.trunc(Math.abs((x % 400) - 200) / 4);

it("tells the trees, the wrecks, the aurora and the snow to the game in Godot", async () => {
  const width = 1280;
  const terrain: Terrain = Array.from({ length: width }, (_, x) => [landAt(x), 720]);
  const tanks = [200, 900].map((x, id) => ({ id, x, y: landAt(x), energy: 100, angle: 45, width: 28 }) as TankState);
  const sceneries: Pick<Scenery, "sky" | "mountain" | "seed" | "form">[] = [];
  for (let seed = 1; seed <= 12; seed++) sceneries.push({ sky: "stars", seed });
  for (const form of ["rolling", "ridges", "canyon", "dunes"] as const)
    sceneries.push({ sky: "plain", seed: 77, form });
  for (const seed of [5, 123456789, 4000000000]) sceneries.push({ sky: "storm", seed, mountain: "snow" });
  sceneries.push({ sky: "cavern", seed: 9 });
  const rounds = sceneries.map((scenery) => {
    const { wanted, trees } = plantTrees(scenery, width);
    const field = { terrain, height: 720, width, scenery: scenery as Scenery, tanks };
    return {
      scenery,
      dirt: dirtColor(scenery),
      land: landOf(scenery),
      wanted,
      places: trees.length,
      trees: siteTrees(trees, field, wanted).map(({ tree, base }) => ({ ...tree, base })),
      ends: [0, 1, 2, 7].map((id) => endOf(scenery.seed, id)),
      aurora: auroraOf(scenery.seed)
    };
  });
  const snow = [0.2, 0.5, 0.7, 3.4, 3.6].map((slot) => {
    const seconds = slot * SHOWER_SLOT;
    return { seed: 41, seconds, wind: 70, ...snowWeather(41, seconds, 70) };
  });
  const lines = [
    `"flora": ${JSON.stringify(FLORA)}`,
    `"shapes": ${JSON.stringify(SHAPES)}`,
    `"dirts": ${JSON.stringify(FORM_DIRTS)}`,
    `"auroras": ${JSON.stringify(AURORAS)}`,
    `"snow": ${JSON.stringify(snow)}`,
    `"rounds": [\n    ${rounds.map((round) => JSON.stringify(round)).join(",\n    ")}\n  ]`
  ];
  await expect(`{\n  ${lines.join(",\n  ")}\n}\n`).toMatchFileSnapshot("../../godot/land.json");
});
