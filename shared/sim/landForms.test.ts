import { describe, expect, it } from "vitest";

import { LAND_FORMS, LandForm, Scenery } from "../protocol";
import { createField } from "./field";
import { drawForm, FORM_WEIGHTS, generateFormedCavern, generateLand } from "./landForms";
import { createRandom } from "./random";
import { CAVERN_CEILING, CAVERN_GROUND, generateTerrain, Terrain } from "./terrain";
import { drawScenery } from "./weather";

const tops = (terrain: Terrain) => terrain.map((column) => column[0]);
const range = (values: number[]) => Math.max(...values) - Math.min(...values);
const steepest = (values: number[]) => Math.max(...values.slice(1).map((y, x) => Math.abs(y - values[x])));
/** How rough a land is: how much its slope changes from a column to the next, on average. */
const roughness = (values: number[]) =>
  values.slice(2).reduce((sum, y, x) => sum + Math.abs(y - 2 * values[x + 1] + values[x]), 0) / values.length;
const scenery = (form: LandForm, seed = 3): Scenery => ({ sky: "plain", ground: "earth", seed, form });

describe("the forms of the land (issue 467)", () => {
  it("each gives the same land for the same seed, inside the field, and the forms differ", () => {
    const lands = LAND_FORMS.map((form) => {
      const land = generateLand(form, 1280, 720, createRandom(5));
      expect(generateLand(form, 1280, 720, createRandom(5))).toEqual(land);
      expect(land).toHaveLength(1280);
      for (const [top, bottom] of land) {
        expect(top).toBeGreaterThanOrEqual(0);
        expect(top).toBeLessThan(720);
        expect(bottom).toBe(720);
      }
      return JSON.stringify(land);
    });
    expect(new Set(lands).size).toBe(LAND_FORMS.length);
  });

  it("Classic is the land the game always had", () => {
    expect(generateLand("classic", 1280, 720, createRandom(8))).toEqual(generateTerrain(1280, 720, createRandom(8)));
    const plain = { sky: "plain", ground: "earth", seed: 3 } as const;
    const before = createField([0, 1], createRandom(4), 0, "none", {}, "large", undefined, plain);
    const classic = createField([0, 1], createRandom(4), 0, "none", {}, "large", undefined, scenery("classic"));
    expect(classic).toEqual({ ...before, scenery: scenery("classic") });
  });

  it("uses most of the height of the field, and the hills of each form stand apart from its valleys", () => {
    for (const form of LAND_FORMS) {
      for (const seed of [1, 2, 3]) {
        const land = tops(generateLand(form, 1280, 720, createRandom(seed)));
        // Even the low land of the dunes rises and falls by more than a tall tank
        expect(range(land), form).toBeGreaterThan(form === "dunes" ? 80 : 250);
        expect(Math.min(...land), form).toBeGreaterThanOrEqual(0.1 * 720 - 8);
      }
    }
  });

  it("takes the land settings as Classic does: level at Slope 0, smooth at Bumpiness 0, steeper with more Slope", () => {
    for (const form of LAND_FORMS) {
      const make = (bumpiness: number, slope: number, flattenPeaks = false) =>
        tops(generateLand(form, 1280, 720, createRandom(6), { bumpiness, slope, flattenPeaks }));
      expect(range(make(0, 0)), form).toBe(0);
      // At Slope 0 only the small bumps are left
      expect(range(make(20, 0)), form).toBeLessThan(15);
      // Bumpiness 0 leaves no grain, and much of it makes the land rough (between 0 and 20 the rounding to whole
      // pixels is as rough as the grain)
      expect(roughness(make(0, 20)), form).toBeLessThan(roughness(make(100, 20)));
      expect(range(make(20, 100)), form).toBeGreaterThanOrEqual(range(make(20, 20)));
      expect(steepest(make(20, 100, true)), form).toBeLessThanOrEqual(1);
    }
  });

  it("makes the ground and the ceiling of a cavern of each form, which never meet", () => {
    for (const form of LAND_FORMS) {
      const cavern = generateFormedCavern(form, 1280, 720, createRandom(7));
      for (const column of cavern) {
        expect(column).toHaveLength(4);
        const [top, edge, ground, bottom] = column;
        expect(top).toBe(0);
        expect(edge).toBeLessThan(ground);
        expect(bottom).toBe(720);
        expect(ground).toBeGreaterThanOrEqual(Math.floor(CAVERN_GROUND[0] * 720) - 8);
        expect(edge).toBeLessThanOrEqual(Math.ceil(CAVERN_CEILING[1] * 720) + 8);
      }
    }
    const field = createField([0, 1, 2], createRandom(9), 0, "none", {}, "large", undefined, {
      ...scenery("mesas"),
      sky: "cavern"
    });
    expect(field.terrain.every((column) => column.length === 4)).toBe(true);
  });

  it("draws the land of the form of the scenery, with the tanks on it", () => {
    for (const form of LAND_FORMS) {
      const field = createField([0, 1, 2, 3], createRandom(9), 0, "none", {}, "large", undefined, scenery(form));
      expect(field.tanks).toHaveLength(4);
      for (const tank of field.tanks) expect(tank.y).toBe(field.terrain[tank.x][0]);
    }
    // A scanned mountain is a mountain whatever is told of the form
    const mountain = { ...scenery("dunes"), mountain: "rock" as const };
    const withForm = createField([0, 1], createRandom(2), 0, "none", {}, "large", undefined, mountain);
    const without = createField([0, 1], createRandom(2), 0, "none", {}, "large", undefined, {
      sky: "plain",
      ground: "earth",
      seed: 3,
      mountain: "rock"
    });
    expect(withForm.terrain).toEqual(without.terrain);
  });

  it("draws the form of a round from its seed, each about as often as its weight", () => {
    const random = createRandom(11);
    const counts = Object.fromEntries(LAND_FORMS.map((form) => [form, 0])) as Record<LandForm, number>;
    const draws = 20000;
    for (let i = 0; i < draws; i++) counts[drawForm(random)]++;
    const total = LAND_FORMS.reduce((sum, form) => sum + FORM_WEIGHTS[form], 0);
    for (const form of LAND_FORMS) expect(counts[form] / draws, form).toBeCloseTo(FORM_WEIGHTS[form] / total, 1);
    // Classic, the original's kind of land, comes most often
    expect(Math.max(...Object.values(counts))).toBe(counts.classic);
  });

  it("is drawn with the scenery, without changing what else the scenery draws, and not with a scanned mountain", () => {
    const forms = new Set<LandForm | undefined>();
    for (let seed = 1; seed <= 200; seed++) {
      const random = createRandom(seed);
      const drawn = drawScenery(random, "random", 0);
      expect(drawn).toEqual(drawScenery(createRandom(seed), "random", 0));
      expect(drawn.form).toBeDefined();
      forms.add(drawn.form);
      // The generator of the weather goes on as without the form: the scenery takes three numbers of it
      const after = createRandom(seed);
      for (let i = 0; i < 3; i++) after();
      expect(random()).toBe(after());
      const scanned = drawScenery(createRandom(seed), "random", 100);
      expect(scanned.form === undefined, scanned.sky).toBe(scanned.sky !== "cavern");
    }
    expect(forms.size).toBe(LAND_FORMS.length);
  });
});
