import { describe, expect, it } from "vitest";

import {
  hasMoon,
  METEOR_LENGTH,
  METEOR_TIME,
  METEORS_MOST,
  meteorsAt,
  MOON_CHANCE,
  MOON_THINNEST,
  moonPhaseOn,
  moonPixels,
  moonPlace
} from "./skyBodies";

const HOUR = 3_600_000;
const START = Date.UTC(2027, 0, 1);

/** The shooting stars of a round over an hour, each once, and how many were in the sky together at the most. */
function anHour(seed: number) {
  const seen = new Map<number, ReturnType<typeof meteorsAt>[number]>();
  let together = 0;
  for (let time = START; time < START + HOUR; time += 100) {
    const now = meteorsAt(seed, time);
    together = Math.max(together, now.length);
    for (const one of now) seen.set(one.start, one);
  }
  return { meteors: [...seen.values()], together };
}

describe("the shooting stars", () => {
  it("are the same for the same seed and time, on every screen", () => {
    expect(meteorsAt(5, START + 12_345)).toEqual(meteorsAt(5, START + 12_345));
  });

  it("come now and then, sometimes several at once, of many lengths", () => {
    const { meteors, together } = anHour(9);
    // About once in 27 seconds, one or a few at a time
    expect(meteors.length).toBeGreaterThan(130);
    expect(meteors.length).toBeLessThan(500);
    expect(together).toBeGreaterThanOrEqual(3);
    expect(together).toBeLessThanOrEqual(METEORS_MOST);
    const lengths = meteors.map((one) => Math.hypot(one.dx, one.dy * 0.6));
    expect(Math.min(...lengths)).toBeLessThan(0.1);
    expect(Math.max(...lengths)).toBeGreaterThan(0.3);
    for (const one of meteors) {
      expect(one.time).toBeGreaterThanOrEqual(METEOR_TIME[0]);
      expect(one.time).toBeLessThanOrEqual(METEOR_TIME[1]);
      expect(Math.hypot(one.dx, one.dy)).toBeLessThanOrEqual(METEOR_LENGTH[1] + 1e-9);
      // High in the sky, falling at a slant, never upwards
      expect(one.y).toBeLessThan(0.3);
      expect(one.dy).toBeGreaterThan(0);
    }
  });
});

describe("the moon", () => {
  it("is in some of the Stars rounds, from the seed", () => {
    const share = Array.from({ length: 1000 }, (_, seed) => hasMoon(seed)).filter(Boolean).length / 1000;
    expect(Math.abs(share - MOON_CHANCE)).toBeLessThan(0.05);
  });

  it("is high in the sky and clear of the wind in the top right corner", () => {
    for (let seed = 0; seed < 200; seed++) {
      const { x, y } = moonPlace(seed);
      expect(x).toBeGreaterThan(0.1);
      expect(x).toBeLessThan(0.66);
      expect(y).toBeGreaterThan(0.12);
      expect(y).toBeLessThan(0.24);
    }
  });

  it("is in the phase of the real moon on the day, the same all day", () => {
    // A full moon on 24 April 2024, a first quarter on 15 April and a new moon on 8 April
    expect(moonPhaseOn(Date.UTC(2024, 3, 24, 3)).lit).toBeGreaterThan(0.97);
    const quarter = moonPhaseOn(Date.UTC(2024, 3, 15, 20));
    expect(quarter.lit).toBeGreaterThan(0.4);
    expect(quarter.lit).toBeLessThan(0.6);
    expect(quarter.waxing).toBe(true);
    expect(moonPhaseOn(Date.UTC(2024, 3, 8, 12)).lit).toBe(MOON_THINNEST);
    expect(moonPhaseOn(Date.UTC(2024, 3, 15, 0, 1))).toEqual(moonPhaseOn(Date.UTC(2024, 3, 15, 23, 59)));
  });

  it("is lit as much as its phase, darker towards the line between day and night", () => {
    const light = (lit: number) => {
      const { pixels } = moonPixels(40, { lit, waxing: true });
      let sum = 0;
      for (let at = 0; at < pixels.length; at += 4) sum += (pixels[at] * pixels[at + 3]) / 255;
      return sum;
    };
    const [full, half, crescent] = [light(1), light(0.5), light(0.18)];
    expect(half / full).toBeGreaterThan(0.25);
    expect(half / full).toBeLessThan(0.6);
    expect(crescent).toBeLessThan(half);
  });
});
