import { afterEach, describe, expect, it, vi } from "vitest";

import { Scenery, SKIES } from "../../shared/protocol";
import { followNewSnow, snowDepths } from "./newSnow";
import { coverAt, hasSnowClouds } from "./snowCloud";
import {
  drawFlakes,
  FLAKE_KINDS,
  flakesNow,
  largeShare,
  showerAt,
  showerOf,
  SHOWER_SLOT,
  SNOWY_SKIES,
  snowsIn,
  SnowWeather,
  snowWeather
} from "./snowfall";

const field = {
  width: 1280,
  height: 720,
  terrain: Array.from({ length: 1280 }, () => [500, 720]),
  scenery: { sky: "plain" as const, ground: "snow" as const, seed: 387, mountain: "snow" as const }
};
const always = (strength: number) => (): SnowWeather => ({ cover: 1, fall: 1, strength });
const count = (kinds: ReturnType<typeof flakesNow>) => kinds.reduce((sum, flakes) => sum + flakes.length, 0);

describe("the rounds that have snow", () => {
  const share = (scenery: Omit<Scenery, "seed">) => {
    const rounds = Array.from({ length: 6000 }, (_, i) => ({ ...scenery, seed: Math.imul(i + 1, 2654435761) >>> 0 }));
    return rounds.filter(snowsIn).length / rounds.length;
  };

  it("are one in three on the mountains of snow and ice, by the seed", () => {
    for (const mountain of ["snow", "ice"] as const)
      for (const sky of ["plain", "shaded", "stars", "storm"] as const) {
        expect(share({ sky, ground: "earth", mountain })).toBeGreaterThan(0.31);
        expect(share({ sky, ground: "earth", mountain })).toBeLessThan(0.36);
      }
  });

  it("are none on other land, nor under a Sunset, a Black sky or in the Cavern", () => {
    expect(share({ sky: "plain", ground: "snow" })).toBe(0);
    expect(share({ sky: "plain", ground: "earth", mountain: "rock" })).toBe(0);
    for (const sky of ["sunset", "black", "cavern"] as const)
      expect(share({ sky, ground: "earth", mountain: "snow" })).toBe(0);
    expect(snowsIn(undefined)).toBe(false);
  });

  it("have clouds that bring it under every sky but the Stormy one, which has its own", () => {
    for (const sky of SKIES) if (SNOWY_SKIES.includes(sky)) expect(hasSnowClouds(sky)).toBe(sky !== "storm");
  });
});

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

  it("is light in four showers of ten, medium in a third and heavy in a quarter", () => {
    const showers = Array.from({ length: 8000 }, (_, slot) => showerOf(11, slot)).filter((shower) => !!shower);
    const part = (strength: number) => showers.filter((shower) => shower.strength === strength).length / showers.length;
    expect(part(0)).toBeCloseTo(0.4, 1);
    expect(part(1)).toBeCloseTo(0.35, 1);
    expect(part(2)).toBeCloseTo(0.25, 1);
  });

  it("is a snowstorm only in a wind of 60 or more, and grows into one without a jump", () => {
    const most = (wind: number) =>
      Math.max(...Array.from({ length: 4000 }, (_, i) => snowWeather(3, i * 7, wind).strength));
    expect(most(20)).toBe(2);
    expect(most(50)).toBe(2);
    expect(most(60)).toBe(3);
    expect(most(-90)).toBe(3);
    for (let wind = 45; wind < 65; wind += 0.5) expect(most(wind + 0.5) - most(wind)).toBeLessThan(0.12);
  });
});

describe("the flakes", () => {
  it("are the same on every screen, and more the harder it snows", () => {
    expect(flakesNow(field, 1000, 3, always(1))).toEqual(flakesNow(field, 1000, 3, always(1)));
    const many = [0, 1, 2, 3].map((strength) => count(flakesNow(field, 1000, 3, always(strength))));
    for (let i = 1; i < 4; i++) expect(many[i]).toBeGreaterThan(many[i - 1] * 1.2);
    expect(count(flakesNow(field, 1000, 3, always(2), true))).toBeLessThan(many[2] / 3);
  });

  it("come down from the clouds when a shower begins, and none appears in the middle of the air", () => {
    // Snow that began 4 seconds ago has not come further than the fastest flake falls in that time
    const began = (ago: number): SnowWeather => ({ cover: 1, fall: ago <= 4 ? 1 : 0, strength: 3 });
    const row = field.height / 440;
    const kinds = flakesNow(field, 5000, 0, began);
    expect(count(kinds)).toBeGreaterThan(50);
    for (const flakes of kinds) for (const { y } of flakes) expect(y / row).toBeLessThan(52 + 4.5 * 60 * 1.2);
  });

  it("that are new in the air when a growing wind makes the snow heavier are faint at first", () => {
    const places = (strength: number) =>
      new Map(flakesNow(field, 1000, 3, always(strength), true).flatMap((of) => of.map((one) => [one.y, one.alpha])));
    const [before, after] = [places(2), places(2.05)];
    const come = [...after].filter(([y]) => !before.has(y));
    expect(come.length).toBeGreaterThan(0);
    for (const [, alpha] of come) expect(alpha).toBeLessThan(0.5);
  });

  it("are gone with the clouds, also those that still sink slowly with less motion", () => {
    const clear = (ago: number): SnowWeather => ({ cover: ago < 1 ? 0 : 1, fall: 1, strength: 2 });
    expect(count(flakesNow(field, 1000, 3, clear, true))).toBe(0);
  });

  it("are taken by the wind the way it blows, and nearly level in a strong one", () => {
    // Two pictures a tenth of a second apart, in a wind of 150 to the left, without the swing of each flake
    const [one, two] = [0, 0.1].map((later) => {
      const blown = (-150 / 100) * later;
      return flakesNow({ ...field, terrain: [] }, 1000 + later, blown, always(1), true);
    });
    FLAKE_KINDS.forEach((_, k) => {
      const moves = one[k].slice(0, 5).map(({ r, x, y }) => {
        const same = two[k].find((other) => other.r === r && Math.abs(other.x - x) < 100);
        return same ? { x: same.x - x, y: same.y - y } : null;
      });
      const seen = moves.filter((move) => !!move && move.y > 0);
      expect(seen.length).toBeGreaterThan(0);
      for (const move of seen) expect(-move!.x).toBeGreaterThan(2 * move!.y);
    });
  });

  it("that are far are gone where they come down to the land", () => {
    const [far, middle] = flakesNow(field, 1000, 3, always(3));
    for (const { y } of [...far, ...middle]) expect(y).toBeLessThanOrEqual(500);
  });

  afterEach(() => void vi.unstubAllGlobals());

  it("are drawn as they are in the air: each once, on whole pixels, from one picture for each size", () => {
    const pictures: { width: number; height: number }[] = [];
    const gradient = { addColorStop() {} };
    vi.stubGlobal("document", {
      createElement: () => {
        const picture = {
          width: 0,
          height: 0,
          getContext: () => ({ createRadialGradient: () => gradient, fillRect() {} })
        };
        pictures.push(picture);
        return picture;
      }
    });
    const drawn: { size: number; x: number; y: number; alpha: number }[] = [];
    const context = {
      globalAlpha: 1,
      getTransform: () => ({ a: 3, d: 3, e: 10, f: 20 }),
      setTransform() {},
      save() {},
      restore() {},
      drawImage(picture: { width: number }, x: number, y: number) {
        drawn.push({ size: picture.width, x, y, alpha: this.globalAlpha });
      }
    };
    const draw = () =>
      drawFlakes(context as unknown as CanvasRenderingContext2D, field as never, 1000, 3, always(3), 1 / 3, 1, false);
    draw();
    // A canvas 2160 pixels high: half of the far flakes
    const kinds = flakesNow(field, 1000, 3, always(3), false, largeShare(720 * 3));
    expect(drawn).toHaveLength(count(kinds));
    expect(drawn.length).toBeGreaterThan(1000);
    // In the order of the kinds, the far ones first, each where it is, as clear as its kind and itself
    const flakes = kinds.flatMap((of, k) => of.map((one) => ({ ...one, k })));
    drawn.forEach(({ size, x, y, alpha }, i) => {
      const { k, ...one } = flakes[i];
      const r = Math.max(0.6, Math.round(Math.max(0.75 / 3, one.r) * 3 * 4) / 4);
      expect(size).toBe(Math.ceil(r * 2.8) + 2);
      expect(x).toBe(Math.round(3 * one.x + 10 - size / 2));
      expect(y).toBe(Math.round(3 * one.y + 20 - size / 2));
      expect(alpha).toBeCloseTo(FLAKE_KINDS[k].alpha * one.alpha, 12);
    });
    // A few pictures for the thousands of flakes, and none new in the next frame
    const made = pictures.length;
    expect(made).toBeLessThan(80);
    draw();
    expect(pictures).toHaveLength(made);
  });
});

describe("the far flakes on a large canvas (issue 508)", () => {
  it("are all there up to 1300 pixels of the canvas, and half of them on a 4K screen, evenly between", () => {
    expect([390, 1005, 1300].map(largeShare)).toEqual([1, 1, 1]);
    expect(largeShare(1341)).toBeGreaterThan(0.95);
    expect(largeShare(1650)).toBeCloseTo(0.75, 12);
    expect([2000, 2013, 4031].map(largeShare)).toEqual([0.5, 0.5, 0.5]);
  });

  it("leaves the nearer flakes as they are: only the far ones are fewer", () => {
    const [far, middle, near] = flakesNow(field, 1000, 3, always(3));
    const [fewer, sameMiddle, sameNear] = flakesNow(field, 1000, 3, always(3), false, largeShare(2013));
    expect(fewer.length / far.length).toBeGreaterThan(0.4);
    expect(fewer.length / far.length).toBeLessThan(0.6);
    expect(sameMiddle).toEqual(middle);
    expect(sameNear).toEqual(near);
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
    let snow = followNewSnow(null, field, snowing, [], 0);
    snow = followNewSnow(snow, field, snowing, [], 60_000);
    expect(Math.max(...snowDepths(snow))).toBe(0);
    const blown = { ...field, terrain: crater };
    snow = followNewSnow(snow, blown, snowing, [], 60_001);
    const early = snowDepths(followNewSnow(snow, blown, snowing, [], 72_000))[630];
    const later = snowDepths(followNewSnow(snow, blown, snowing, [4], 100_000));
    expect(later[630]).toBeGreaterThan(early);
    expect(later[300]).toBe(0);
    // And it is gone where the dirt is blown open again
    followNewSnow(snow, { ...field, terrain: field.terrain }, { ...snowing, fall: 0 }, [], 100_001);
    expect(snowDepths(snow)[630]).toBe(0);
  });

  it("comes to lie on the wrecks that have burnt out, but not while it does not snow", () => {
    const on = (weather: SnowWeather) =>
      followNewSnow(followNewSnow(null, field, weather, [], 0), field, weather, [4], 20_000).wrecks.get(4) ?? 0;
    expect(on({ ...snowing, fall: 0 })).toBe(0);
    expect(on(snowing)).toBeGreaterThan(0.5);
  });

  it("is of its own round: the next one begins with none", () => {
    let snow = followNewSnow(null, field, snowing, [], 0);
    snow = followNewSnow(snow, { ...field, terrain: crater }, snowing, [4], 60_000);
    const next = followNewSnow(snow, { ...field, scenery: { ...field.scenery, seed: 388 } }, snowing, [], 60_100);
    expect(Math.max(...snowDepths(next))).toBe(0);
    expect(next.wrecks.size).toBe(0);
  });
});
