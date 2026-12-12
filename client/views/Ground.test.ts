import { describe, expect, it } from "vitest";

import { DIRT_COLORS, dirtColor } from "../components/Scenery";
import { SAMPLE_HEIGHT, SAMPLE_WIDTH, sampleField, seedOf } from "./Ground";

describe("the page that compares the textures of the dirt", () => {
  it("draws each colour from a seed of a round of that colour", () => {
    for (const color of DIRT_COLORS) expect(dirtColor({ seed: seedOf(color) })).toBe(color);
  });

  it("has the same land in every row, with two tanks, craters and a hole under the surface", () => {
    const [first, ...others] = DIRT_COLORS.map(sampleField);
    for (const field of others) expect(field.terrain).toEqual(first.terrain);
    expect(first.width).toBe(SAMPLE_WIDTH);
    expect(first.height).toBe(SAMPLE_HEIGHT);
    expect(first.tanks).toHaveLength(2);
    // The column of the hole has dirt above it and below it
    expect(first.terrain[350].length).toBeGreaterThanOrEqual(4);
  });
});
