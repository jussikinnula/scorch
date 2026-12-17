import { describe, expect, it } from "vitest";

import { followNewSnow, snowDepths } from "./newSnow";
import { coverAt } from "./snowCloud";
import { flakesNow, showerAt, showerOf, SHOWER_SLOT, SnowWeather, snowWeather } from "./snowfall";

const field = {
  width: 1280,
  height: 720,
  terrain: Array.from({ length: 1280 }, () => [500, 720]),
  scenery: { sky: "plain" as const, ground: "snow" as const, seed: 387, mountain: "snow" as const }
};
const always = (strength: number) => (): SnowWeather => ({ cover: 1, fall: 1, strength });
const count = (kinds: ReturnType<typeof flakesNow>) => kinds.reduce((sum, { flakes }) => sum + flakes.length, 0);

describe("when it snows", () => {
  it("comes from the seed and the clock, under clouds that are there before the first flake and after the last", () => {
    expect(snowWeather(5, 12345)).toEqual(snowWeather(5, 12345));
    for (let into = -5; into < 100; into += 0.5) {
      const { cover, fall } = showerAt(into, 90, 1);
      if (fall > 0) expect(cover).toBeGreaterThan(0.6);
      if (into <= 0 || into >= 90) expect(cover).toBe(0);
    }
    for (let slot = 0; slot < 200; slot++) {
      const shower = showerOf(9, slot);
      if (!shower) continue;
      expect(shower.begins).toBeGreaterThanOrEqual(slot * SHOWER_SLOT);
      expect(shower.begins + shower.long).toBeLessThanOrEqual((slot + 1) * SHOWER_SLOT);
    }
  });

  it("is a snowstorm only in a hard wind", () => {
    const most = (wind: number) =>
      Math.max(...Array.from({ length: 4000 }, (_, i) => snowWeather(3, i * 7, wind).strength));
    expect(most(20)).toBe(2);
    expect(most(-90)).toBe(3);
  });
});

describe("the flakes", () => {
  it("are the same on every screen, and more the harder it snows", () => {
    expect(flakesNow(field, 1000, 3, 20, always(1))).toEqual(flakesNow(field, 1000, 3, 20, always(1)));
    const many = [0, 1, 2, 3].map((strength) => count(flakesNow(field, 1000, 3, 20, always(strength))));
    for (let i = 1; i < 4; i++) expect(many[i]).toBeGreaterThan(many[i - 1] * 1.2);
    expect(count(flakesNow(field, 1000, 3, 20, always(2), true))).toBeLessThan(many[2] / 3);
  });

  it("come down from the clouds when a shower begins, and none appears in the middle of the air", () => {
    // Snow that began 4 seconds ago has not come further than the fastest flake falls in that time
    const began = (ago: number): SnowWeather => ({ cover: 1, fall: ago <= 4 ? 1 : 0, strength: 3 });
    const row = field.height / 440;
    const kinds = flakesNow(field, 5000, 0, 0, began);
    expect(count(kinds)).toBeGreaterThan(50);
    for (const { flakes } of kinds) for (const { y } of flakes) expect(y / row).toBeLessThan(52 + 4.5 * 60 * 1.2);
  });

  it("are taken by the wind the way it blows, and nearly level in a strong one", () => {
    const speeds = flakesNow(field, 1000, 0, -150, always(1)).map(({ speed }) => speed);
    for (const { x, y } of speeds) {
      expect(x).toBeLessThan(0);
      expect(-x).toBeGreaterThan(2 * y);
    }
  });

  it("that are far are gone where they come down to the land", () => {
    const [far, middle] = flakesNow(field, 1000, 3, 20, always(3));
    for (const { y } of [...far.flakes, ...middle.flakes]) expect(y).toBeLessThanOrEqual(500);
  });
});

describe("the clouds that bring the snow", () => {
  it("come over the field from one side, and are then all over it", () => {
    expect([0, 0.5, 1].map((along) => coverAt(along, 0))).toEqual([0, 0, 0]);
    expect([0, 0.5, 1].map((along) => coverAt(along, 1))).toEqual([1, 1, 1]);
    expect(coverAt(0, 0.5)).toBeGreaterThan(coverAt(0.5, 0.5));
    expect(coverAt(1, 0.5)).toBe(0);
  });
});

describe("the new snow", () => {
  const snowing = always(2)();
  const crater = field.terrain.map((column, x) => (x >= 600 && x < 660 ? [540, 720] : column));

  it("lies only where the dirt has changed, the more the longer it snows", () => {
    let snow = followNewSnow(null, field, "wrecks", snowing, [], 0);
    snow = followNewSnow(snow, field, "wrecks", snowing, [], 60_000);
    expect(Math.max(...snowDepths(snow))).toBe(0);
    const blown = { ...field, terrain: crater };
    snow = followNewSnow(snow, blown, "wrecks", snowing, [], 60_001);
    const early = snowDepths(followNewSnow(snow, blown, "wrecks", snowing, [], 72_000))[630];
    const later = snowDepths(followNewSnow(snow, blown, "wrecks", snowing, [4], 100_000));
    expect(later[630]).toBeGreaterThan(early);
    expect(later[300]).toBe(0);
    // And it is gone where the dirt is blown open again
    followNewSnow(snow, { ...field, terrain: field.terrain }, "wrecks", { ...snowing, fall: 0 }, [], 100_001);
    expect(snowDepths(snow)[630]).toBe(0);
  });

  it("does not come while it does not snow, and lies on the wrecks only when it is to", () => {
    const dry = { ...snowing, fall: 0 };
    const on = (look: "craters" | "wrecks", weather: SnowWeather) =>
      followNewSnow(followNewSnow(null, field, look, weather, [], 0), field, look, weather, [4], 20_000).wrecks.get(
        4
      ) ?? 0;
    expect(on("wrecks", dry)).toBe(0);
    expect(on("craters", snowing)).toBe(0);
    expect(on("wrecks", snowing)).toBeGreaterThan(0.5);
  });
});
