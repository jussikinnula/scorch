import { expect, it } from "vitest";

import { PASS_SLOT, rainsIn, rainWeather } from "./rainCloud";
import { bowAt, bowColours, BOW_FROM, BOW_TO } from "./rainbow";
import type { Scenery } from "../../shared/protocol";

/**
 * The light of the rainbow at each angle, and the weather of some rounds, as a file for the game in Godot (issue 529):
 * it draws the bows from the one, and its rain_test.gd checks its own rain clouds against the other. When this test
 * fails, one of them has changed: the file is written again with
 * `npx vitest --run client/components/godotRainbow.test.ts -u`.
 */
it("tells the rainbow and the rain clouds to the game in Godot", async () => {
  const step = 0.1;
  const angles = Array.from({ length: Math.round((BOW_TO - BOW_FROM) / step) + 1 }, (_, i) => BOW_FROM + i * step);
  const bow = (sky: "shaded" | "sunset") =>
    angles.map((angle) => bowAt(bowColours(sky), angle).map((each) => Number(each.toFixed(5))));
  const rounds = [];
  for (const sky of ["plain", "shaded", "sunset"] as const) {
    let rains = 0;
    for (let seed = 1; rains < 3; seed++) {
      const scenery = { sky, seed } as Scenery;
      if (!rainsIn(scenery)) {
        if (seed <= 3) rounds.push({ sky, seed, rains: false });
        continue;
      }
      rains++;
      const weather = [0.3, 0.45, 0.6].map((part) => {
        const seconds = (seed + part) * PASS_SLOT;
        return { seconds, ...rainWeather(seed, seconds) };
      });
      rounds.push({ sky, seed, rains: true, weather });
    }
  }
  const lines = [
    `"from": ${BOW_FROM}, "to": ${BOW_TO}`,
    `"day": ${JSON.stringify(bow("shaded"))}`,
    `"sunset": ${JSON.stringify(bow("sunset"))}`,
    `"rounds": ${JSON.stringify(rounds)}`
  ];
  await expect(`{\n  ${lines.join(",\n  ")}\n}\n`).toMatchFileSnapshot("../../godot/rainbow.json");
}, 20000);
