import { describe, expect, it } from "vitest";

import { DRYING, WET_HEAVY, WET_LIGHT, WETTING, wetness, wetTarget } from "./wetGround";

/** Rain from a time to another, of a strength, and none before or after. */
const shower = (from: number, to: number, strength: number) => (time: number) =>
  time >= from && time < to ? { level: 1, strength } : { level: 0, strength };

describe("the wet ground of a storm", () => {
  it("is dry with no rain", () => {
    expect(wetness(() => ({ level: 0, strength: 2 }), 1e6)).toBe(0);
  });

  it("is wetter in a heavier rain", () => {
    expect(wetTarget({ level: 1, strength: 0 })).toBe(WET_LIGHT);
    expect(wetTarget({ level: 1, strength: 2 })).toBe(WET_HEAVY);
    const wet = (strength: number) => wetness(shower(0, 600000, strength), 300000);
    expect(wet(1)).toBeGreaterThan(wet(0));
    expect(wet(2)).toBeGreaterThan(wet(1));
    expect(wet(2)).toBeCloseTo(WET_HEAVY, 2);
  });

  it("gets wet quickly in a shower and dries slowly after it", () => {
    const rain = shower(0, 300000, 2);
    // A few times WETTING into the shower it is nearly as wet as the rain makes it
    expect(wetness(rain, 3 * WETTING * 1000)).toBeGreaterThan(0.9);
    // As long after the shower it is still wet, and dry only after a few times DRYING
    expect(wetness(rain, 300000 + 3 * WETTING * 1000)).toBeGreaterThan(0.5);
    expect(wetness(rain, 300000 + 4 * DRYING * 1000)).toBeLessThan(0.05);
  });

  it("changes smoothly, and is the same at the same time on every screen", () => {
    const rain = shower(0, 120000, 1);
    for (let time = 0; time < 400000; time += 100) {
      expect(Math.abs(wetness(rain, time + 100) - wetness(rain, time))).toBeLessThan(0.02);
      expect(wetness(rain, time)).toBe(wetness(rain, time));
    }
  });
});
