import { describe, expect, it } from "vitest";

import { BURN_TIME } from "../../shared/sim/shots";
import { fireStrength, flicker, LINGER, lowFlame, smokeAt, sparkAt } from "./flames";

/** Field pixels to pixels of the original: the large field is twice as wide as the original's. */
const original = (pixels: number) => pixels / 2;

describe("the flames of Napalm (issue 244)", () => {
  it("stand about as high as the original's: lower over a film than over a deep pool, and in its band there", () => {
    expect(lowFlame(0)).toBe(0);
    // A film on a slope is 3 pixels deep (NAPALM_FILM); a pool that Napalm fills in a crater about 15 to 25
    expect(original(lowFlame(3))).toBeLessThan(10);
    expect(lowFlame(20)).toBeGreaterThan(lowFlame(3));
    for (const depth of [15, 20, 25]) {
      expect(original(lowFlame(depth) * 0.6)).toBeGreaterThanOrEqual(8);
      expect(original(lowFlame(depth) * 1.1)).toBeLessThanOrEqual(23);
    }
  });

  it("rise in about 0.2 s, as in the original, die down over the end of the burning and are out when it ends", () => {
    // It burns for about 0.9 s in the original
    expect(BURN_TIME).toBeGreaterThanOrEqual(800);
    expect(BURN_TIME).toBeLessThanOrEqual(1000);
    expect(fireStrength(0)).toBe(0);
    expect(fireStrength(50)).toBeLessThan(0.5);
    expect(fireStrength(200)).toBeCloseTo(1, 5);
    expect(fireStrength(0.5 * BURN_TIME)).toBe(1);
    // It dies down rather than stopping at once
    expect(fireStrength(0.8 * BURN_TIME)).toBeLessThan(0.5);
    expect(fireStrength(0.8 * BURN_TIME)).toBeGreaterThan(0);
    expect(fireStrength(BURN_TIME - 1)).toBeLessThan(0.02);
    expect(fireStrength(BURN_TIME)).toBe(0);
  });

  it("flicker the same on every screen, and only breathe when less motion is asked for", () => {
    expect(flicker(7, 1234, false)).toBe(flicker(7, 1234, false));
    const wild = Array.from({ length: 100 }, (_, tick) => flicker(7, tick * 16, false));
    const calm = Array.from({ length: 100 }, (_, tick) => flicker(7, tick * 16, true));
    const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
    expect(spread(calm)).toBeLessThan(spread(wild) / 2);
    for (const value of [...wild, ...calm]) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1.2);
    }
  });

  it("let each tongue move in its own time: the fire does not rise and fall as one", () => {
    const highest = (seed: number) => {
      let [best, at] = [0, 0];
      for (let time = 0; time < 4000; time += 20) {
        const value = flicker(seed, time, false);
        if (value > best) [best, at] = [value, time];
      }
      return at;
    };
    const moments = [1, 2, 3, 4, 5, 6, 7].map((tongue) => highest(tongue * 13));
    expect(new Set(moments).size).toBeGreaterThan(4);
  });
});

describe("the sparks of a fire", () => {
  const sparks = (time: number) => Array.from({ length: 40 }, (_, seed) => sparkAt(seed, time));

  it("fly up while it burns, each at a moment of its own, and are the same on every screen", () => {
    const flying = sparks(400).filter((spark) => spark !== null);
    expect(flying.length).toBeGreaterThan(10);
    expect(flying.length).toBeLessThan(40);
    expect(sparks(400)).toEqual(sparks(400));
    for (const spark of flying) {
      expect(spark.age).toBeGreaterThanOrEqual(0);
      expect(spark.age).toBeLessThan(1);
      expect(spark.rise).toBeGreaterThanOrEqual(0);
      expect(spark.from).toBeGreaterThanOrEqual(0);
      expect(spark.from).toBeLessThan(1);
    }
    expect(new Set(flying.map((spark) => Math.round(spark.age * 10))).size).toBeGreaterThan(3);
  });

  it("start only while the fire is strong, and are gone soon after it is out", () => {
    expect(sparks(0).filter((spark) => spark !== null).length).toBeLessThan(10);
    expect(sparks(BURN_TIME + LINGER).every((spark) => spark === null)).toBe(true);
    // Before the fire is told there is nothing of it
    expect(sparks(-100).every((spark) => spark === null)).toBe(true);
  });
});

describe("the smoke of a fire", () => {
  it("rises, curls, grows and thins out", () => {
    const puffs = Array.from({ length: 20 }, (_, seed) => smokeAt(seed, 600)).flat();
    expect(puffs.length).toBeGreaterThan(20);
    for (const puff of puffs) {
      expect(puff.rise).toBeGreaterThanOrEqual(0);
      expect(puff.rise).toBeLessThanOrEqual(70);
      expect(puff.thickness).toBeGreaterThan(0);
      expect(puff.thickness).toBeLessThanOrEqual(0.32);
    }
    // A larger wisp has risen higher and is thinner
    const [low, high] = [...puffs]
      .sort((a, b) => a.rise - b.rise)
      .filter((_, i, all) => i === 0 || i === all.length - 1);
    expect(high.radius).toBeGreaterThan(low.radius);
    expect(high.thickness).toBeLessThan(low.thickness);
  });

  it("drifts on a moment after the fire is out, fading, and is then gone", () => {
    const thickness = (time: number) =>
      Array.from({ length: 20 }, (_, seed) => smokeAt(seed, time))
        .flat()
        .reduce((sum, puff) => sum + puff.thickness, 0);
    expect(thickness(BURN_TIME + LINGER / 3)).toBeGreaterThan(0);
    expect(thickness(BURN_TIME + LINGER / 3)).toBeLessThan(thickness(BURN_TIME - 100));
    expect(thickness(BURN_TIME + LINGER)).toBe(0);
    expect(smokeAt(3, -10)).toEqual([]);
  });
});
