import { describe, expect, it } from "vitest";

import { meteorsAt, moonPhase, moonPixels, moonPlace, MOON_PHASES } from "./skyBodies";

describe("the shooting stars", () => {
  it("are the same for the same seed and time, on every screen", () => {
    expect(meteorsAt(5, 1_800_000_000_000)).toEqual(meteorsAt(5, 1_800_000_000_000));
  });

  it("come now and then: about one in half a minute, short and high in the sky", () => {
    const seen = new Map<number, ReturnType<typeof meteorsAt>[number]>();
    const hour = 3_600_000;
    for (let time = 0; time < hour; time += 3000)
      for (const one of meteorsAt(9, 1_800_000_000_000 + time)) seen.set(one.start, one);
    expect(seen.size).toBeGreaterThan(80);
    expect(seen.size).toBeLessThan(240);
    for (const one of seen.values()) {
      expect(one.time).toBeLessThan(1000);
      expect(one.y).toBeLessThan(0.3);
      // Falling at a slant, never upwards
      expect(one.dy).toBeGreaterThan(0);
    }
  });
});

describe("the moon", () => {
  it("is high in the sky and clear of the wind in the top right corner", () => {
    for (let seed = 0; seed < 200; seed++) {
      const { x, y } = moonPlace(seed);
      expect(x).toBeGreaterThan(0.1);
      expect(x).toBeLessThan(0.66);
      expect(y).toBeGreaterThan(0.12);
      expect(y).toBeLessThan(0.24);
      const phase = moonPhase(seed);
      expect(phase.lit).toBeGreaterThan(0.1);
      expect(phase.lit).toBeLessThanOrEqual(1);
    }
  });

  it("is lit as much as its phase, darker towards the line between day and night", () => {
    const light = (phase: (typeof MOON_PHASES)[keyof typeof MOON_PHASES]) => {
      const { pixels } = moonPixels(40, phase);
      let sum = 0;
      for (let at = 0; at < pixels.length; at += 4) sum += (pixels[at] * pixels[at + 3]) / 255;
      return sum;
    };
    const [full, half, crescent] = [light(MOON_PHASES.full), light(MOON_PHASES.half), light(MOON_PHASES.crescent)];
    expect(half / full).toBeGreaterThan(0.25);
    expect(half / full).toBeLessThan(0.6);
    expect(crescent).toBeLessThan(half);
  });
});
