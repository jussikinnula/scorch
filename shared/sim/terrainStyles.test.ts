import { describe, expect, it } from "vitest";

import { createField } from "./field";
import { createRandom } from "./random";
import { generateStyled, styledField, TERRAIN_STYLES } from "./terrainStyles";

describe("the styles of the land of the trial (issue 467)", () => {
  it("each gives the same land for the same seed, inside the field, and the styles differ", () => {
    const lands = TERRAIN_STYLES.map((style) => {
      const land = generateStyled(style, 1280, 720, createRandom(5));
      expect(generateStyled(style, 1280, 720, createRandom(5))).toEqual(land);
      expect(land).toHaveLength(1280);
      for (const [top, bottom] of land) {
        expect(top).toBeGreaterThanOrEqual(0);
        expect(top).toBeLessThan(720);
        expect(bottom).toBe(720);
      }
      return JSON.stringify(land);
    });
    expect(new Set(lands).size).toBe(TERRAIN_STYLES.length);
  });

  it("puts the tanks at the places of the field of the game, and Now is that field", () => {
    const game = createField([0, 1, 2, 3], createRandom(9), 0, "none");
    expect(styledField("now", [0, 1, 2, 3], 9)).toEqual(game);
    for (const style of TERRAIN_STYLES) {
      const field = styledField(style, [0, 1, 2, 3], 9);
      expect(field.tanks.map(({ id, x }) => [id, x])).toEqual(game.tanks.map(({ id, x }) => [id, x]));
      // Each stands on the land of its style
      for (const tank of field.tanks) expect(tank.y).toBe(field.terrain[tank.x][0]);
    }
  });
});
