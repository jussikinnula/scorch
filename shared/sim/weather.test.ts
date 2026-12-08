import { describe, expect, it } from "vitest";

import { GROUND_PALETTES, RANDOM_SKIES } from "../protocol";
import { createField } from "./field";
import { createRandom } from "./random";
import { drawScenery, LIGHTNING_DAMAGE, strikeLightning } from "./weather";

describe("round weather", () => {
  it("uses a reproducible draw and includes every sky and terrain palette", () => {
    const random = createRandom(41);
    const draws = Array.from({ length: 60 }, () => drawScenery(random));
    expect(draws[0]).toEqual(drawScenery(createRandom(41)));
    // Every sky but the black one, which a random sky never is, as in the original
    expect(new Set(draws.map((draw) => draw.sky))).toEqual(new Set(RANDOM_SKIES));
    expect(new Set(draws.map((draw) => draw.ground))).toEqual(new Set(GROUND_PALETTES));
  });

  it("gives every round the sky the room is set to, and draws the rest as it would with a random sky", () => {
    const chosen = Array.from({ length: 20 }, (_, seed) => drawScenery(createRandom(seed), "black"));
    expect(new Set(chosen.map((draw) => draw.sky))).toEqual(new Set(["black"]));
    const random = drawScenery(createRandom(7));
    expect(drawScenery(createRandom(7), "storm")).toEqual({ ...random, sky: "storm" });
  });

  it("strikes a tank and takes nothing from it when the sky is not hostile", () => {
    const field = createField([0], createRandom(1));
    const [tank] = field.tanks;
    field.scenery = { sky: "storm", ground: "grass", seed: 1 };
    let first = true;
    const aim = () => {
      if (!first) return tank.x / field.width;
      first = false;
      return 0;
    };
    const strike = strikeLightning(field, aim, false);
    expect(strike).toMatchObject({ x: tank.x });
    expect(strike).not.toHaveProperty("tank");
    expect(tank.energy).toBe(100);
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
