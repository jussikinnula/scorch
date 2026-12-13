import { describe, expect, it } from "vitest";

import { BURN_TIME } from "../../shared/sim/shots";
import { fireStrength, flicker, lowFlame } from "./flames";

/** Field pixels to pixels of the original: the large field is twice as wide as the original's. */
const original = (pixels: number) => pixels / 2;

describe("the lower flames (issue 244)", () => {
  it("stand about as high as the original's: lower over a film than over a deep pool, and in its band there", () => {
    expect(lowFlame(0)).toBe(0);
    // A film on a slope is 3 pixels deep (NAPALM_FILM); a pool that Napalm fills in a crater about 15 to 25
    expect(original(lowFlame(3))).toBeLessThan(10);
    for (const depth of [15, 20, 25]) {
      expect(original(lowFlame(depth) * 0.6)).toBeGreaterThanOrEqual(8);
      expect(original(lowFlame(depth) * 1.1)).toBeLessThanOrEqual(23);
    }
  });

  it("rise in about 0.2 s, die down over the end of the burning and are out when it ends", () => {
    expect(fireStrength(0)).toBe(0);
    expect(fireStrength(50)).toBeLessThan(0.5);
    expect(fireStrength(200)).toBeCloseTo(1, 5);
    expect(fireStrength(0.5 * BURN_TIME)).toBe(1);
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
});
