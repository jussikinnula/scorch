// @vitest-environment node
import { describe, expect, it } from "vitest";

import { MOUNTAINS } from "../protocol";
import { createField, FIELD_HEIGHT, FIELD_WIDTH } from "./field";
import { createRandom } from "./random";
import { generateMountain } from "./terrain";
import { drawScenery } from "./weather";

describe("a scanned mountain", () => {
  const tops = (seed: number) =>
    generateMountain(FIELD_WIDTH, FIELD_HEIGHT, createRandom(seed)).map((column) => column[0]);

  it("is plain ground in every column, rising from near the bottom of the field to about its middle", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const terrain = generateMountain(FIELD_WIDTH, FIELD_HEIGHT, createRandom(seed));
      expect(terrain).toHaveLength(FIELD_WIDTH);
      for (const column of terrain) {
        expect(column).toHaveLength(2);
        expect(column[1]).toBe(FIELD_HEIGHT);
      }
      const values = terrain.map((column) => column[0]);
      expect(Math.min(...values)).toBeGreaterThanOrEqual(0.45 * FIELD_HEIGHT - 1);
      expect(Math.min(...values)).toBeLessThanOrEqual(0.6 * FIELD_HEIGHT + 1);
      expect(Math.max(...values)).toBeGreaterThanOrEqual(0.88 * FIELD_HEIGHT - 1);
      expect(Math.max(...values)).toBeLessThanOrEqual(0.96 * FIELD_HEIGHT + 1);
    }
  });

  it("is craggy, with a sheer cliff, in steps of a pixel of the original", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const values = tops(seed);
      const steps = values.slice(1).map((value, x) => Math.abs(value - values[x]));
      expect(Math.max(...steps)).toBeGreaterThan(40);
      for (let x = 0; x + 1 < values.length; x += 2) expect(values[x + 1]).toBe(values[x]);
    }
  });

  it("is the same for the same seed", () => {
    expect(tops(5)).toEqual(tops(5));
    expect(tops(5)).not.toEqual(tops(6));
  });

  it("is the land of a field whose scenery has one, whatever the land settings are", () => {
    const scenery = { sky: "plain" as const, ground: "earth" as const, seed: 1, mountain: "rock" as const };
    const land = { bumpiness: 0, slope: 0, flattenPeaks: false };
    const field = createField([0, 1], createRandom(3), 0, "none", {}, "large", land, scenery);
    const flat = createField([0, 1], createRandom(3), 0, "none", {}, "large", land, {
      ...scenery,
      mountain: undefined
    });
    const values = field.terrain.map((column) => column[0]);
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.25 * FIELD_HEIGHT);
    const level = flat.terrain.map((column) => column[0]);
    expect(Math.max(...level) - Math.min(...level)).toBeLessThanOrEqual(1);
  });
});

describe("how often a round has a scanned mountain", () => {
  const draw = (seed: number, percent: number, sky: "random" | "cavern" = "random") =>
    drawScenery(createRandom(seed), sky, percent);

  it("is as often as the room is set to, of any of the kinds", () => {
    const rounds = Array.from({ length: 2000 }, (_, seed) => draw(seed, 20));
    const caverns = rounds.filter((scenery) => scenery.sky === "cavern").length;
    const mountains = rounds.filter((scenery) => scenery.mountain);
    // A fifth of the rounds that are not caverns
    expect(mountains.length / (rounds.length - caverns)).toBeGreaterThan(0.16);
    expect(mountains.length / (rounds.length - caverns)).toBeLessThan(0.24);
    for (const kind of MOUNTAINS) expect(mountains.some((scenery) => scenery.mountain === kind)).toBe(true);
  });

  it("is never at 0 %, always at 100 %, and never under the Cavern", () => {
    for (let seed = 0; seed < 200; seed++) {
      expect(draw(seed, 0).mountain).toBeUndefined();
      const all = draw(seed, 100);
      expect(all.mountain !== undefined).toBe(all.sky !== "cavern");
      expect(draw(seed, 100, "cavern").mountain).toBeUndefined();
    }
  });

  it("does not change the rest of the scenery or the weather after it", () => {
    for (const seed of [1, 2, 3]) {
      const [none, some] = [createRandom(seed), createRandom(seed)];
      const [a, b] = [drawScenery(none, "random", 0), drawScenery(some, "random", 100)];
      // The mountain takes the place of the form of the land, and nothing else changes
      expect({ ...b, mountain: undefined, form: undefined }).toEqual({ ...a, mountain: undefined, form: undefined });
      expect(none()).toBe(some());
    }
  });
});
