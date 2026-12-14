import { describe, expect, it } from "vitest";

import { AURORAS, bandColor, columnLight } from "./aurora";

describe("the aurora", () => {
  it("has no hard edge: each band fades to nothing at its top and softly out under its base", () => {
    for (const look of Object.values(AURORAS)) {
      for (const band of look.bands) {
        expect(bandColor(band.colors, 1)[3]).toBeCloseTo(0);
        expect(bandColor(band.colors, 0, 1)[3]).toBeCloseTo(0);
        // From the top down to the base and on down under it, no step is large
        const alphas = [
          ...Array.from({ length: 101 }, (_, k) => bandColor(band.colors, 1 - k / 100)[3]),
          ...Array.from({ length: 100 }, (_, k) => bandColor(band.colors, 0, (k + 1) / 100)[3])
        ];
        for (let k = 1; k < alphas.length; k++) expect(Math.abs(alphas[k] - alphas[k - 1])).toBeLessThan(0.05);
      }
    }
  });

  it("pulses: its light changes over a few seconds, stays between 0 and 1, and is the same on every screen", () => {
    const phases = [1, 2, 3, 4, 5, 6, 0.5];
    for (const look of Object.values(AURORAS)) {
      const band = look.bands[0];
      const lights = Array.from({ length: 40 }, (_, k) => columnLight(look, band, 0.5, 1000 + k * 0.5, 7, phases));
      for (const light of lights) {
        expect(light).toBeGreaterThanOrEqual(0);
        expect(light).toBeLessThanOrEqual(1);
      }
      expect(Math.max(...lights) - Math.min(...lights)).toBeGreaterThan(0.15);
      expect(columnLight(look, band, 0.3, 1234, 7, phases)).toBe(columnLight(look, band, 0.3, 1234, 7, phases));
    }
  });
});
