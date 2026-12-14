import { describe, expect, it } from "vitest";

import {
  DRYING,
  WET_HEAVY,
  WET_LIGHT,
  WET_SHADES,
  wetGroundOver,
  WetMemo,
  wetShade,
  WETTING,
  wetness,
  wetTarget
} from "./wetGround";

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

  it("follows the minutes of rain once a step and not on every frame, to the same wetness", () => {
    const base = shower(0, 120000, 1);
    let asked = 0;
    const rain = (time: number) => {
      asked++;
      return base(time);
    };
    const memo: WetMemo = { key: "a round" };
    for (let time = 50000; time < 51000; time += 16) expect(wetness(rain, time, memo)).toBe(wetness(base, time));
    // A second of frames follows the minutes before it once, and asks only for the rain of now after that
    expect(asked).toBeLessThan(250);
    // Other rain (another round, or a trial of it) is followed anew
    memo.key = "another round";
    expect(wetness(() => ({ level: 0, strength: 0 }), 50500, memo)).toBe(0);
  });

  it("is drawn in shades too close to be seen apart, and none when dry", () => {
    expect(wetShade(0)).toBe(0);
    expect(wetShade(0.004)).toBe(0);
    expect(wetShade(1)).toBe(WET_SHADES);
    expect(wetShade(2)).toBe(WET_SHADES);
    expect(WET_SHADES).toBeGreaterThanOrEqual(32);
  });

  it("copies the background itself when the ground is dry", () => {
    const background = {} as HTMLCanvasElement;
    const field = { width: 1, height: 20 };
    const layout = { scale: 1, left: 0, top: 0 };
    expect(wetGroundOver(background, null, field, layout, null, () => {}).picture).toBe(background);
  });
});
