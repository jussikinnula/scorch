import { describe, expect, it } from "vitest";

import { ARC_SHARE, AURORA_CHANCE, auroraOf, AURORAS, bandColor, columnLight, skyEdge } from "./aurora";
import { smoothedTop } from "./Field";
import { MOON_CHANCE } from "./skyBodies";

describe("the aurora", () => {
  it("is in some Stars rounds, fewer than have a moon, from the seed: the arc about twice as often as the pink", () => {
    const looks = Array.from({ length: 4000 }, (_, seed) => auroraOf(seed));
    const arcs = looks.filter((look) => look === "arc").length;
    const pinks = looks.filter((look) => look === "pink").length;
    expect(AURORA_CHANCE).toBeLessThan(MOON_CHANCE);
    expect(Math.abs((arcs + pinks) / looks.length - AURORA_CHANCE)).toBeLessThan(0.03);
    expect(Math.abs(arcs / (arcs + pinks) - ARC_SHARE)).toBeLessThan(0.06);
    // The same round has the same aurora on every screen
    expect(Array.from({ length: 50 }, (_, seed) => auroraOf(seed))).toEqual(looks.slice(0, 50));
  });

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

  it("is cut along the surface of the land as it is drawn, with no steps of its own", () => {
    // A slope, a peak, a hollow without dirt and a piece hanging in the air, on a field 100 high
    const terrain = [
      [60, 100],
      [52, 100],
      [41, 100],
      [30, 100],
      [38, 100],
      [50, 100],
      [],
      [70, 75, 80, 100],
      [66, 100]
    ];
    const edge = skyEdge(terrain, 100, 45);
    terrain.forEach((column, x) => {
      const surface = column.length ? smoothedTop(terrain, x, column[0], column[1]) : [100, 100];
      expect(edge[x]).toEqual(surface.map((y) => Math.min(45, y)));
    });
    // Where two columns of a gentle slope meet, the cut goes on at the same height: no notch of sky beside the land
    const gentle = [
      [60, 100],
      [58, 100],
      [56.5, 100],
      [55, 100]
    ];
    const slope = skyEdge(gentle, 100, 90);
    for (let x = 0; x + 1 < gentle.length; x++) expect(slope[x][1]).toBe(slope[x + 1][0]);
  });
});
