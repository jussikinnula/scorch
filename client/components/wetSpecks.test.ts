import { describe, expect, it } from "vitest";

import {
  SPECK_FADE,
  SPECK_TICK,
  SpeckMemo,
  speckRate,
  specksAt,
  specksOf,
  SPECKS_HEAVY,
  SPECKS_LIGHT
} from "./wetSpecks";

const COLUMNS = 640;
const rain = (level: number, strength: number) => () => ({ level, strength });

describe("the blue specks of rain on the ground of a storm", () => {
  it("land more often in a heavier rain, and not at all with no rain", () => {
    expect(speckRate({ level: 1, strength: 0 })).toBe(SPECKS_LIGHT);
    expect(speckRate({ level: 1, strength: 2 })).toBe(SPECKS_HEAVY);
    const count = (level: number, strength: number) => {
      let total = 0;
      for (let tick = 0; tick < 400; tick++) total += specksOf(7, rain(level, strength), tick, COLUMNS).length;
      return total;
    };
    expect(count(0, 2)).toBe(0);
    expect(count(1, 2)).toBeGreaterThan(3 * count(1, 0));
    // About as many as the rate says: drops a second a pixel, times the pixels, times the seconds
    expect(count(1, 2)).toBeCloseTo(SPECKS_HEAVY * COLUMNS * ((400 * SPECK_TICK) / 1000), -2);
  });

  it("land in the same places at the same time on every screen", () => {
    expect(specksOf(7, rain(1, 1), 1234, COLUMNS)).toEqual(specksOf(7, rain(1, 1), 1234, COLUMNS));
    expect(specksOf(8, rain(1, 1), 1234, COLUMNS)).not.toEqual(specksOf(7, rain(1, 1), 1234, COLUMNS));
  });

  it("are the same for a screen that watched all along and one that just came in, and fade away", () => {
    const watched: SpeckMemo = { key: "a", specks: [] };
    const shower = (time: number) => (time < 60000 ? { level: 1, strength: 2 } : { level: 0, strength: 0 });
    for (let time = 0; time < 70000; time += 100) specksAt(7, shower, time, COLUMNS, watched);
    const now = specksAt(7, shower, 70000, COLUMNS, watched);
    const joined = specksAt(7, shower, 70000, COLUMNS, { key: "a", specks: [] });
    expect(now.specks).toEqual(joined.specks);
    expect(now.specks.length).toBeGreaterThan(0);
    // Long after the shower every speck has faded
    expect(specksAt(7, shower, 60000 + 5 * SPECK_FADE * 1000, COLUMNS, watched).specks).toHaveLength(0);
  });
});
