import { expect, it } from "vitest";

import { WEAPONS } from "../../shared/weapons";
import { ORIGINAL_SCALE } from "../../shared/sim/shots";
import { explosionSound, launchSound } from "./events";

/**
 * What the experimental screen in Godot (issue 529) has to know of the weapons, as a file: what kind each is, what it
 * is fired with and what it sounds like as it goes off. When this test fails, a weapon has changed: the file is
 * written again with `npx vitest --run client/sound/godotWeapons.test.ts -u`.
 */
it("tells the weapons to the screen in Godot", async () => {
  const lines = WEAPONS.map(({ id, kind, radius, damage }) => {
    const sounds = { launch: launchSound(id), explosion: explosionSound(id, radius * ORIGINAL_SCALE) };
    return `  ${JSON.stringify(id)}: ${JSON.stringify({ kind, damage, ...sounds })}`;
  });
  const file = `{\n${lines.join(",\n")}\n}\n`;
  expect(Object.keys(JSON.parse(file))).toHaveLength(WEAPONS.length);
  await expect(file).toMatchFileSnapshot("../../godot/weapons.json");
});
