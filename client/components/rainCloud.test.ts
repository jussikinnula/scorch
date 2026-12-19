import { describe, expect, it } from "vitest";

import { Scenery, SKIES } from "../../shared/protocol";
import {
  passAt,
  passOf,
  PASS_LONG,
  PASS_SLOT,
  RAIN_CHANCE,
  RAIN_SKIES,
  RAINBOW_CHANCE,
  rainsIn,
  rainWeather
} from "./rainCloud";
import { hasSun } from "./Scenery";

const seeds = Array.from({ length: 2000 }, (_, k) => k * 7919 + 13);

describe("the rain cloud of a day sky", () => {
  it("comes only on the day skies, and on a Sunset only when its sun is not seen", () => {
    for (const sky of SKIES) {
      const some = seeds.some((seed) => rainsIn({ sky, ground: "grass", seed }));
      expect(some).toBe(RAIN_SKIES.includes(sky));
    }
    for (const seed of seeds)
      if (hasSun(seed)) expect(rainsIn({ sky: "sunset", ground: "grass", seed }, 1)).toBe(false);
    expect(seeds.some((seed) => rainsIn({ sky: "sunset", ground: "grass", seed }, 1))).toBe(true);
  });

  it("does not come on a mountain where it snows", () => {
    for (const mountain of ["snow", "ice"] as const)
      expect(seeds.some((seed) => rainsIn({ sky: "plain", ground: "grass", seed, mountain }, 1))).toBe(false);
    expect(rainsIn({ sky: "plain", ground: "grass", seed: 1, mountain: "rock" }, 1)).toBe(true);
  });

  it("comes in about one round of five", () => {
    const share = seeds.filter((seed) => rainsIn({ sky: "plain", ground: "grass", seed })).length / seeds.length;
    expect(share).toBeGreaterThan(RAIN_CHANCE - 0.03);
    expect(share).toBeLessThan(RAIN_CHANCE + 0.03);
  });

  it("is the same for the same seed and time, so every screen sees the same", () => {
    const scenery: Scenery = { sky: "plain", ground: "grass", seed: 4242 };
    for (let seconds = 0; seconds < 2000; seconds += 37)
      expect(rainWeather(scenery.seed, seconds)).toEqual(rainWeather(scenery.seed, seconds));
  });

  it("forms, rains, shows its bow and goes in that order", () => {
    const long = 100;
    const at = (into: number) => passAt(into, long, true);
    expect(at(0)).toEqual({ cloud: 0, rain: 0, bow: 0 });
    expect(at(long)).toEqual({ cloud: 0, rain: 0, bow: 0 });
    // The rain begins after the cloud, and the bow after the rain; they end in the other order
    const first = (key: "cloud" | "rain" | "bow") => [...Array(long).keys()].find((t) => at(t)[key] > 0)!;
    const last = (key: "cloud" | "rain" | "bow") => [...Array(long).keys()].findLast((t) => at(t)[key] > 0)!;
    expect(first("cloud")).toBeLessThan(first("rain"));
    expect(first("rain")).toBeLessThan(first("bow"));
    expect(last("bow")).toBeLessThan(last("rain"));
    expect(last("rain")).toBeLessThan(last("cloud"));
    expect(at(long / 2)).toEqual({ cloud: 1, rain: 1, bow: 1 });
    // The bow is never stronger than the rain it is seen in
    for (let t = 0; t < long; t++) expect(at(t).bow).toBeLessThanOrEqual(at(t).rain);
    expect(passAt(long / 2, long, false).bow).toBe(0);
  });

  it("brings a rainbow in about half of the clouds, each within its slot of the clock", () => {
    const passes = seeds.flatMap((seed) => [0, 1, 2].map((slot) => ({ slot, pass: passOf(seed, slot) })));
    const seen = passes.filter(({ pass }) => pass);
    for (const { slot, pass } of seen) {
      expect(pass!.long).toBeGreaterThanOrEqual(PASS_LONG[0]);
      expect(pass!.begins).toBeGreaterThanOrEqual(slot * PASS_SLOT);
      expect(pass!.begins + pass!.long).toBeLessThanOrEqual((slot + 1) * PASS_SLOT);
    }
    const bows = seen.filter(({ pass }) => pass!.bow).length / seen.length;
    expect(bows).toBeGreaterThan(RAINBOW_CHANCE - 0.05);
    expect(bows).toBeLessThan(RAINBOW_CHANCE + 0.05);
  });
});
