import { describe, expect, it } from "vitest";

import { showers } from "./storm";
import {
  SPECK_FADE,
  SPECK_TICK,
  speckColumns,
  SpeckMemo,
  speckRate,
  specksAt,
  speckShade,
  specksOf,
  SPECKS_HEAVY,
  SPECKS_LIGHT,
  STRIPS,
  stripColumns,
  wetGroundOver,
  wetSteps
} from "./wetGround";

const COLUMNS = speckColumns(1280);
const rain = (level: number, strength: number) => () => ({ level, strength });
/** How many drops land in a number of ticks. */
const count = (rainAt: (time: number) => { level: number; strength: number }, ticks: number, from = 0) => {
  let total = 0;
  for (let tick = from; tick < from + ticks; tick++) total += specksOf(7, rainAt, tick, COLUMNS).length;
  return total;
};

describe("the blue specks of rain on the ground of a storm", () => {
  it("land more often in a heavier rain, and not at all with no rain", () => {
    expect(speckRate({ level: 1, strength: 0 })).toBe(SPECKS_LIGHT);
    expect(speckRate({ level: 1, strength: 2 })).toBe(SPECKS_HEAVY);
    expect(speckRate({ level: 0.5, strength: 2 })).toBe(SPECKS_HEAVY / 2);
    expect(count(rain(0, 2), 400)).toBe(0);
    expect(count(rain(1, 2), 400)).toBeGreaterThan(3 * count(rain(1, 0), 400));
    // About as many as the rate says: drops a second a pixel, times the pixels, times the seconds
    expect(count(rain(1, 2), 400) / (SPECKS_HEAVY * COLUMNS * ((400 * SPECK_TICK) / 1000))).toBeCloseTo(1, 1);
  });

  it("come with the showers of the round, and stop between them", () => {
    const rainAt = showers(5);
    const minute = 60000 / SPECK_TICK;
    const minutes = Array.from({ length: 60 }, (_, m) => count(rainAt, minute, m * minute));
    expect(minutes.some((drops) => drops === 0)).toBe(true);
    expect(minutes.some((drops) => drops > 0)).toBe(true);
  });

  it("land in the same places at the same time on every screen", () => {
    expect(specksOf(7, rain(1, 1), 1234, COLUMNS)).toEqual(specksOf(7, rain(1, 1), 1234, COLUMNS));
    expect(specksOf(8, rain(1, 1), 1234, COLUMNS)).not.toEqual(specksOf(7, rain(1, 1), 1234, COLUMNS));
    for (const speck of specksOf(7, rain(1, 2), 99, COLUMNS)) {
      expect(speck.column).toBeGreaterThanOrEqual(0);
      expect(speck.column).toBeLessThan(COLUMNS);
    }
  });

  it("are the same for a screen that watched all along and one that just came in, and fade away", () => {
    const watched: SpeckMemo = { specks: [] };
    const shower = (time: number) => (time < 60000 ? { level: 1, strength: 2 } : { level: 0, strength: 0 });
    for (let time = 0; time < 70000; time += 100) specksAt(7, shower, time, COLUMNS, watched);
    const now = specksAt(7, shower, 70000, COLUMNS, watched);
    const joined = specksAt(7, shower, 70000, COLUMNS, { specks: [] });
    expect(now.specks).toEqual(joined.specks);
    expect(now.specks.length).toBeGreaterThan(0);
    // Long after the shower every speck has faded and is gone
    expect(specksAt(7, shower, 60000 + 5 * SPECK_FADE * 1000, COLUMNS, watched).specks).toHaveLength(0);
    // Another round starts with its own specks
    expect(specksAt(8, shower, 70000, COLUMNS, watched).specks).toEqual(
      specksAt(8, shower, 70000, COLUMNS, { specks: [] }).specks
    );
  });

  it("fade slowly from their strongest to nothing", () => {
    const fresh = speckShade(0);
    expect(speckShade(SPECK_FADE)).toBe(Math.round(fresh / Math.E));
    for (let age = 0; age < 4 * SPECK_FADE; age++) expect(speckShade(age + 1)).toBeLessThanOrEqual(speckShade(age));
    expect(speckShade(4 * SPECK_FADE)).toBe(0);
  });

  it("are faded a strip at a time, every strip within a round of the strips, and drawn whole only when behind", () => {
    expect(wetSteps(null, 10)).toBe("whole");
    expect(wetSteps(10, 10)).toEqual([]);
    expect(wetSteps(10, 12)).toEqual([11, 12]);
    expect(wetSteps(10, 10 + STRIPS)).toBe("whole");
    expect(wetSteps(10, 9)).toBe("whole");
    // The strips cover every column once, and a round of ticks draws each of them
    const covered = new Array<number>(COLUMNS).fill(0);
    for (let strip = 0; strip < STRIPS; strip++) {
      const [from, to] = stripColumns(strip, COLUMNS);
      for (let column = from; column < to; column++) covered[column]++;
    }
    expect(covered.every((times) => times === 1)).toBe(true);
    const strips = new Set(Array.from({ length: STRIPS }, (_, i) => (123 + i) % STRIPS));
    expect(strips.size).toBe(STRIPS);
  });

  it("leave the background as it is where there are none", () => {
    const background = {} as HTMLCanvasElement;
    const field = { terrain: [[10, 20]], width: 1, height: 20 };
    const layout = { scale: 1, left: 0, top: 0 };
    const over = wetGroundOver(background, null, field, layout, [], 5, () => [10, 10]);
    expect(over.picture).toBe(background);
    expect(over.layer).toBeNull();
  });
});
