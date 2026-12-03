import { describe, expect, it } from "vitest";

import { GROUND_PALETTES, SKIES } from "../protocol";
import { createField } from "./field";
import { createRandom } from "./random";
import { drawScenery, LIGHTNING_DAMAGE, strikeLightning } from "./weather";

describe("round weather", () => {
  it("uses a reproducible draw and includes every sky and terrain palette", () => {
    const random = createRandom(41);
    const draws = Array.from({ length: 60 }, () => drawScenery(random));
    expect(draws[0]).toEqual(drawScenery(createRandom(41)));
    expect(new Set(draws.map((draw) => draw.sky))).toEqual(new Set(SKIES));
    expect(new Set(draws.map((draw) => draw.ground))).toEqual(new Set(GROUND_PALETTES));
  });

  it("hits either the ground or an exposed tank, with small nonlethal damage only during storms", () => {
    const field = createField([0], createRandom(1));
    const [tank] = field.tanks;
    field.scenery = { sky: "stars", ground: "grass", seed: 1 };
    expect(strikeLightning(field, () => 0)).toBeNull();
    field.scenery.sky = "storm";
    expect(strikeLightning(field, () => 0.99)).toBeNull();
    expect(strikeLightning(field, () => 0)).toMatchObject({ x: 0 });
    expect(tank.energy).toBe(100);

    const aim = () => {
      let first = true;
      return () => {
        if (!first) return tank.x / field.width;
        first = false;
        return 0;
      };
    };
    expect(strikeLightning(field, aim())).toMatchObject({ x: tank.x, tank });
    expect(tank.energy).toBe(100 - LIGHTNING_DAMAGE);
    tank.energy = 3;
    strikeLightning(field, aim());
    expect(tank.energy).toBe(1);
    expect(tank.power).toBe(10);
  });
});
