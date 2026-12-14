import { describe, expect, it } from "vitest";

import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import type { Sky } from "../../shared/protocol";
import { DEBRIS, debrisPieces, debrisShare, hasDebris } from "./debris";
import { followSkyWind } from "./skyWind";
import { driftSpeed } from "./storm";
import { cloudBlobs, cloudKinds, hasThinClouds } from "./thinClouds";

const fieldOf = (sky: Sky, seed = 278) =>
  createField([0, 1, 2, 3], createRandom(seed), 0, "none", {}, "large", DEFAULT_LAND, { sky, ground: "earth", seed });

describe("the wind in the sky", () => {
  it("drifts the thin clouds at the speed of the cloud of a storm, and blows the debris with the wind", () => {
    const field = fieldOf("shaded");
    const first = followSkyWind(null, field, 80, 1_000_000, false);
    const next = followSkyWind({ ...first, wind: 80 }, field, 80, 1_002_000, false);
    const drifted = (((next.clouds - first.clouds) % field.width) + field.width) % field.width;
    expect(drifted).toBeCloseTo(driftSpeed(field, 80) * 2, 6);
    expect(next.debris - first.debris).toBeCloseTo(1.6, 6);
  });

  it("is the same on a screen that has watched all along and on one that just came in", () => {
    const field = fieldOf("plain");
    let watched = followSkyWind(null, field, 120, 5_000_000, false);
    for (let time = 5_000_016; time <= 5_010_000; time += 16) watched = followSkyWind(watched, field, 120, time, false);
    const late = followSkyWind(null, field, 120, watched.at, false);
    expect(late.debris).toBeCloseTo(watched.debris, 3);
    expect(late.clouds).toBeCloseTo(watched.clouds, 3);
  });

  it("follows a change of the wind smoothly", () => {
    const field = fieldOf("plain");
    const before = followSkyWind(null, field, 0, 1_000_000, false);
    const after = followSkyWind(before, field, 200, 1_000_016, false);
    expect(after.wind).toBeGreaterThan(0);
    expect(after.wind).toBeLessThan(10);
    expect(Math.abs(after.debris - before.debris)).toBeLessThan(0.01);
  });

  it("blows no debris in a calm or under the Stormy sky, and more in a stronger wind", () => {
    const field = fieldOf("shaded");
    const at = (wind: number, soft = false) =>
      debrisPieces(field, DEBRIS.leaves, { wind, debris: 1234.5 }, 1_000_000, soft).length;
    expect(at(0)).toBe(0);
    expect(at(40)).toBeLessThan(at(150));
    expect(at(150, true)).toBeLessThan(at(150));
    expect(hasDebris("storm")).toBe(false);
    expect(hasDebris("stars")).toBe(true);
    expect(debrisShare(DEBRIS.dust, 20)).toBe(0);
  });

  it("puts each piece where the seed and the clock do, and over the land", () => {
    const field = fieldOf("sunset");
    for (const kind of Object.values(DEBRIS)) {
      const pieces = debrisPieces(field, kind, { wind: -150, debris: -987.6 }, 2_000_000);
      expect(debrisPieces(field, kind, { wind: -150, debris: -987.6 }, 2_000_000)).toEqual(pieces);
      for (const piece of pieces) {
        const column = field.terrain[Math.max(0, Math.min(field.width - 1, Math.floor(piece.x)))];
        expect(piece.y).toBeLessThanOrEqual(column[0] ?? field.height);
      }
    }
  });

  it("has thin clouds only on the Plain, Shaded and Sunset skies, made from the seed", () => {
    expect((["plain", "shaded", "sunset"] as Sky[]).every(hasThinClouds)).toBe(true);
    expect((["stars", "storm", "black", "cavern"] as Sky[]).some(hasThinClouds)).toBe(false);
    expect(cloudBlobs("mixed", "some", 7, 780)).toEqual(cloudBlobs("mixed", "some", 7, 780));
    expect(cloudBlobs("puffs", "many", 7, 780).length).toBeGreaterThan(cloudBlobs("puffs", "few", 7, 780).length);
    expect(cloudKinds("none", 7)).toEqual([]);
    const kinds = new Set(Array.from({ length: 40 }, (_, seed) => cloudKinds("mixed", seed).join()));
    expect(kinds.size).toBeGreaterThan(3);
  });
});
