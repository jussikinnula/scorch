import { describe, expect, it } from "vitest";
import type { Terrain } from "../../shared/sim/terrain";
import {
  changedColumns,
  columnShade,
  fieldShade,
  LAND_LIGHT,
  slopeLight,
  SURFACE_LIGHT_REACH,
  updateShade
} from "./surfaceLight";

const HEIGHT = 200;
const shade = (terrain: Terrain, x: number, strength = 1) =>
  columnShade(terrain, x, HEIGHT, strength, new Float32Array(HEIGHT));
/** A field of columns whose surface is at a height given for each, resting on the bottom of the field. */
const land = (...tops: number[]): Terrain => tops.map((top) => [top, HEIGHT]);

describe("the light on the shape of the land (issue 418)", () => {
  it("comes from the left and above, as the light of the tanks does", () => {
    expect(LAND_LIGHT[0]).toBeLessThan(0);
    expect(LAND_LIGHT[1]).toBeLessThan(0);
    expect(Math.hypot(...LAND_LIGHT)).toBeCloseTo(1);
  });

  it("lights a slope that faces it and shades one that turns from it, and leaves flat ground as it is", () => {
    expect(slopeLight(0)).toBeCloseTo(0);
    // The surface goes up to the right: it faces the light on the left
    expect(slopeLight(-1)).toBeGreaterThan(0.1);
    expect(slopeLight(1)).toBeLessThan(-0.3);
    // A cliff that turns from the light gets only the light of the sky
    expect(slopeLight(50)).toBeLessThan(slopeLight(1));
  });

  it("draws nothing over what is not dirt, flat ground as it is at its surface and darker deeper down", () => {
    const column = shade(land(100, 100, 100, 100, 100, 100, 100), 3);
    expect(column.slice(0, 100).every((value) => value === 0)).toBe(true);
    // No lit line along the edge, which looked like a bevel in issue 275
    expect(Math.abs(column[100])).toBeLessThan(0.01);
    expect(column[140]).toBeLessThan(0);
    expect(column[199]).toBeLessThan(column[140]);
  });

  it("lights the surface of a slope that faces the light more than one that turns from it", () => {
    // Up to the right, then down to the right
    const up = land(130, 125, 120, 115, 110, 105, 100);
    const down = land(100, 105, 110, 115, 120, 125, 130);
    expect(shade(up, 3)[118]).toBeGreaterThan(shade(down, 3)[118]);
  });

  it("darkens the bottom of a valley", () => {
    const valley = land(80, 85, 90, 95, 100, 105, 110, 105, 100, 95, 90, 85, 80);
    const flat = land(110, 110, 110, 110, 110, 110, 110, 110, 110, 110, 110, 110, 110);
    expect(shade(valley, 6)[112]).toBeLessThan(shade(flat, 6)[112]);
  });

  it("gives dirt over open air a dark underside, and the roof of a cavern no lit edge", () => {
    const roof: Terrain = [
      [0, 60],
      [0, 60],
      [0, 60]
    ];
    const column = shade(roof, 1);
    expect(column[0]).toBe(0);
    expect(column[59]).toBeLessThan(-0.3);
    expect(column[60]).toBe(0);
  });

  it("is weaker under a sky with less light, and stays within what the soft light can show", () => {
    const steep = land(100, 120, 140, 160, 180, 190, 195);
    expect(Math.abs(shade(steep, 3, 0.5)[161])).toBeLessThan(Math.abs(shade(steep, 3, 1)[161]));
    for (const value of shade(steep, 3)) expect(Math.abs(value)).toBeLessThanOrEqual(1);
  });

  it("is worked out again for the columns that changed and those whose light looks at them", () => {
    const before = land(...Array.from({ length: 40 }, () => 100));
    expect(changedColumns(null, before)).toEqual([0, 40]);
    expect(changedColumns(before, before)).toBeNull();
    const after = before.slice();
    after[20] = [110, HEIGHT];
    expect(changedColumns(before, after)).toEqual([20 - SURFACE_LIGHT_REACH, 21 + SURFACE_LIGHT_REACH]);
    // A column changes only the light of those it is looked at from
    const other = land(...Array.from({ length: 40 }, (_, x) => (x === 20 ? 130 : 100)));
    const changed = new Set<number>();
    for (let x = 0; x < 40; x++) {
      if (shade(before, x).some((value, y) => value !== shade(other, x)[y])) changed.add(x);
    }
    for (const x of changed) expect(Math.abs(x - 20)).toBeLessThanOrEqual(SURFACE_LIGHT_REACH);
  });

  it("is the same when only the columns that changed are worked out again as when all of them are", () => {
    const before = land(...Array.from({ length: 60 }, (_, x) => 100 + Math.round(30 * Math.sin(x / 5))));
    // A crater carved into the middle, and a piece of dirt left hanging over it
    const after = before.map((column, x) => (Math.abs(x - 30) < 6 ? [column[0], 110, 140, HEIGHT] : column));
    const kept = fieldShade(60, HEIGHT, "plain");
    updateShade(kept, before);
    expect(updateShade(kept, before)).toBeNull();
    expect(updateShade(kept, after)).toEqual([25 - SURFACE_LIGHT_REACH, 36 + SURFACE_LIGHT_REACH]);
    const whole = fieldShade(60, HEIGHT, "plain");
    updateShade(whole, after);
    expect(kept.data).toEqual(whole.data);
    expect(whole.data.some((value) => value > 0)).toBe(true);
  });
});
