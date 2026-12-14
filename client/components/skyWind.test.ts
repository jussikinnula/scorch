import { describe, expect, it } from "vitest";

import type { Sky } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import type { Explosion } from "./blasts";
import { followSkyWind } from "./skyWind";
import { followSmoke, SMOKE, smokePuffs, smokeShare, SmokeSource } from "./smoke";
import { driftSpeed } from "./storm";
import { cloudKind, cumulusClouds, hasThinClouds } from "./thinClouds";

const fieldOf = (sky: Sky, seed = 278) =>
  createField([0, 1, 2, 3], createRandom(seed), 0, "none", {}, "large", DEFAULT_LAND, { sky, ground: "earth", seed });

const nuke: Explosion = { x: 600, y: 500, radius: 150, weapon: "nuke", at: 1000 };
const missile: Explosion = { x: 300, y: 500, radius: 40, weapon: "missile", at: 1000 };

describe("the wind in the sky", () => {
  it("drifts the clouds at the speed of the cloud of a storm, and blows the smoke with the wind", () => {
    const field = fieldOf("shaded");
    const first = followSkyWind(null, field, 80, 1_000_000, false);
    const next = followSkyWind({ ...first, wind: 80 }, field, 80, 1_002_000, false);
    const drifted = (((next.clouds - first.clouds) % field.width) + field.width) % field.width;
    expect(drifted).toBeCloseTo(driftSpeed(field, 80) * 2, 6);
    expect(next.blown - first.blown).toBeCloseTo(1.6, 6);
  });

  it("is the same on a screen that has watched all along and on one that just came in", () => {
    const field = fieldOf("plain");
    let watched = followSkyWind(null, field, 120, 5_000_000, false);
    for (let time = 5_000_016; time <= 5_010_000; time += 16) watched = followSkyWind(watched, field, 120, time, false);
    const late = followSkyWind(null, field, 120, watched.at, false);
    expect(late.blown).toBeCloseTo(watched.blown, 3);
    expect(late.clouds).toBeCloseTo(watched.clouds, 3);
  });

  it("follows a change of the wind smoothly", () => {
    const field = fieldOf("plain");
    const before = followSkyWind(null, field, 0, 1_000_000, false);
    const after = followSkyWind(before, field, 200, 1_000_016, false);
    expect(after.wind).toBeGreaterThan(0);
    expect(after.wind).toBeLessThan(10);
    expect(Math.abs(after.blown - before.blown)).toBeLessThan(0.01);
  });
});

describe("the smoke of the explosions", () => {
  it("is left by the nukes, and by smaller explosions only in the looks that say so", () => {
    expect(smokeShare(nuke, SMOKE.drift)).toBe(1);
    expect(smokeShare(missile, SMOKE.drift)).toBe(0);
    expect(smokeShare(missile, SMOKE.every)).toBeGreaterThan(0);
    expect(smokeShare(missile, SMOKE.every)).toBeLessThan(1);
    expect(smokeShare({ ...nuke, weapon: "dirt-ball" }, SMOKE.haze)).toBe(0);
  });

  it("begins as the ball fades, and is let go when it is gone", () => {
    const seen = new WeakSet<object>();
    const sources = followSmoke([], seen, [nuke, missile], SMOKE.drift, "normal", { blown: 7 }, 1000);
    expect(sources).toHaveLength(1);
    expect(sources[0].start).toBeGreaterThan(nuke.at);
    expect(sources[0].blown).toBeNull();
    const started = followSmoke(sources, seen, [nuke], SMOKE.drift, "normal", { blown: 9 }, sources[0].start);
    expect(started).toHaveLength(1);
    expect(started[0].blown).toBe(9);
    expect(followSmoke(started, seen, [], SMOKE.drift, "normal", { blown: 9 }, started[0].start + 60_000)).toEqual([]);
  });

  it("drifts with the wind as far as it has blown, and only rises in a calm", () => {
    const source: SmokeSource = { explosion: nuke, start: 2000, blown: 10 };
    const field = { height: 720 };
    const middle = (blown: number, wind: number) => {
      const puffs = smokePuffs(source, SMOKE.drift, { blown, wind }, 5000, field);
      return puffs.reduce((sum, puff) => sum + puff.x, 0) / puffs.length;
    };
    const calm = middle(10, 0);
    expect(Math.abs(calm - nuke.x)).toBeLessThan(nuke.radius);
    expect(middle(13, 100)).toBeGreaterThan(calm + 50);
    expect(middle(7, -100)).toBeLessThan(calm - 50);
    const puffs = smokePuffs(source, SMOKE.drift, { blown: 10, wind: 0 }, 5000, field);
    expect(smokePuffs(source, SMOKE.drift, { blown: 10, wind: 0 }, 5000, field)).toEqual(puffs);
    expect(puffs.every((puff) => puff.y < nuke.y)).toBe(true);
    expect(smokePuffs(source, SMOKE.drift, { blown: 10, wind: 0 }, 5000, field, true).length).toBeLessThan(
      puffs.length
    );
    expect(smokePuffs(source, SMOKE.drift, { blown: 10, wind: 0 }, 2000 + 60_000, field)).toEqual([]);
  });
});

describe("the clouds", () => {
  it("are only on the Plain, Shaded and Sunset skies, made from the seed", () => {
    expect((["plain", "shaded", "sunset"] as Sky[]).every(hasThinClouds)).toBe(true);
    expect((["stars", "storm", "black", "cavern"] as Sky[]).some(hasThinClouds)).toBe(false);
    expect(cumulusClouds("mixed", "some", 7, 780)).toEqual(cumulusClouds("mixed", "some", 7, 780));
    expect(cloudKind("none", 7)).toBeNull();
    const kinds = new Set(Array.from({ length: 40 }, (_, seed) => cloudKind("mixed", seed)));
    expect(kinds.size).toBe(3);
  });

  it("are more with more cloud, and the scattered ones smaller towards the horizon", () => {
    expect(cumulusClouds("scattered", "many", 7, 780).length).toBeGreaterThan(
      cumulusClouds("scattered", "few", 7, 780).length
    );
    const clouds = cumulusClouds("scattered", "many", 7, 780);
    const width = (cloud: (typeof clouds)[number]) =>
      Math.max(...cloud.billows.map((b) => b.x + b.rx)) - Math.min(...cloud.billows.map((b) => b.x - b.rx));
    const byHeight = [...clouds].sort((a, b) => a.base - b.base);
    const half = Math.floor(byHeight.length / 2);
    const mean = (list: typeof clouds) => list.reduce((sum, cloud) => sum + width(cloud), 0) / list.length;
    expect(mean(byHeight.slice(0, half))).toBeGreaterThan(mean(byHeight.slice(half)));
    for (const cloud of clouds) for (const billow of cloud.billows) expect(billow.y).toBeLessThan(cloud.base);
  });
});
