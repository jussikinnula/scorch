import { describe, expect, it } from "vitest";

import { FLAME_HIGH, FLAME_WIDE, flameHeat, flamePixels } from "./flameFilm";

describe("the film of the flames", () => {
  it("goes round without a jump", () => {
    for (const [across, up] of [
      [0, 0.2],
      [0.3, 0.5],
      [-0.4, 0.7]
    ])
      expect(flameHeat(across, up, 1, 0)).toBeCloseTo(flameHeat(across, up, 0, 0), 5);
  });

  it("is clear at its edges, so that no picture is cut off", () => {
    for (const frame of [0, 9, 20]) {
      const pixels = flamePixels(1, frame);
      const alpha = (x: number, y: number) => pixels[(y * FLAME_WIDE + x) * 4 + 3];
      for (let x = 0; x < FLAME_WIDE; x++) expect(alpha(x, 0)).toBeLessThan(8);
      for (let y = 0; y < FLAME_HIGH; y++) expect(Math.max(alpha(0, y), alpha(FLAME_WIDE - 1, y))).toBeLessThan(8);
      expect(alpha(FLAME_WIDE / 2, Math.round(FLAME_HIGH * 0.75))).toBeGreaterThan(100);
    }
  });
});
