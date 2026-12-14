import { describe, expect, it } from "vitest";

import { CLOUD_BAND, CLOUD_SIZE, cloudPixels, cloudShape, fbm, FLASH_PLACES, hash, noise } from "./stormCloud";

describe("the noise of the storm cloud", () => {
  it("is from 0 to 1, the same for the same numbers, and smooth", () => {
    for (let i = 0; i < 200; i++) {
      const value = hash(i, i * 7, 3);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
      expect(hash(i, i * 7, 3)).toBe(value);
    }
    for (let x = 0; x < 10; x += 0.01) {
      expect(Math.abs(noise(5, x + 0.01, 0.3) - noise(5, x, 0.3))).toBeLessThan(0.05);
      const value = fbm(5, x, 0.3);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });
});

describe("the storm cloud", () => {
  // A field of the original's 635 columns, as wide as a large field is for its height
  const columns = 782;
  const { across, down, grid, image, lights } = cloudPixels(243, columns);
  /** How much of a row of the grid is cloud, from 0 to 1. */
  const cover = (row: number) => {
    let sum = 0;
    for (let x = 0; x < across; x++) sum += image[(row * across + x) * 4 + 3];
    return sum / across / 255;
  };
  /** The row of the field, in rows of the original, of a row of the grid. */
  const rowOf = (gridRow: number) => gridRow * grid * CLOUD_SIZE;

  it("is the same for the same round, on every screen, and another for another", () => {
    expect(cloudPixels(243, columns).image).toEqual(image);
    expect(cloudPixels(244, columns).image).not.toEqual(image);
  });

  it("covers the top of the field, and ends in billows about 30 to 70 rows down", () => {
    expect(down * grid * CLOUD_SIZE).toBeGreaterThanOrEqual(CLOUD_BAND);
    expect(cover(0)).toBe(1);
    // The edge: from where the sky first shows to where the last billow ends
    const first = Array.from({ length: down }, (_, row) => row).find((row) => cover(row) < 0.99)!;
    const last = Array.from({ length: down }, (_, row) => row).findLast((row) => cover(row) > 0)!;
    expect(rowOf(first)).toBeGreaterThan(20);
    expect(rowOf(last)).toBeGreaterThan(rowOf(first) + 8);
    expect(rowOf(last)).toBeLessThan(75);
    expect(cover(down - 1)).toBe(0);
  });

  it("is black at the very top and lighter where its billows are lit from below", () => {
    const light = (at: number) => image[at * 4] + image[at * 4 + 1] + image[at * 4 + 2];
    for (let x = 0; x < across; x += 50) expect(light(x)).toBeLessThan(3 * 25);
    let lightest = 0;
    for (let at = 0; at < across * down; at++) lightest = Math.max(lightest, light(at));
    expect(lightest).toBeGreaterThan(3 * 90);
  });

  it("has the light of a flash at each of its places, inside the cloud only", () => {
    expect(lights).toHaveLength(FLASH_PLACES);
    for (const light of lights) {
      let lit = 0;
      for (let at = 0; at < across * down; at++) {
        if (light[at * 4 + 2] === 0) continue;
        lit++;
        expect(image[at * 4 + 3]).toBeGreaterThan(0);
      }
      expect(lit).toBeGreaterThan(0);
    }
  });

  it("is made of billows that bulge from great ones, all across the field", () => {
    const { puffs } = cloudShape(243, columns / CLOUD_SIZE);
    expect(Math.min(...puffs.map((puff) => puff.x))).toBeLessThan(0);
    expect(Math.max(...puffs.map((puff) => puff.x))).toBeGreaterThan(columns / CLOUD_SIZE);
    expect(Math.max(...puffs.map((puff) => puff.r))).toBeGreaterThan(13);
    expect(Math.min(...puffs.map((puff) => puff.r))).toBeLessThan(8);
  });
});

describe("a storm cloud that drifts", () => {
  const columns = 782;
  const { across, down, grid, image } = cloudPixels(243, columns, true);
  /** How different two columns of the grid are: the largest difference of a colour or of how much they cover. */
  const differ = (a: number, b: number) => {
    let most = 0;
    for (let row = 0; row < down; row++)
      for (let c = 0; c < 4; c++)
        most = Math.max(most, Math.abs(image[(row * across + a) * 4 + c] - image[(row * across + b) * 4 + c]));
    return most;
  };

  it("is as wide as the field, so that it wraps round", () => {
    expect(across * grid * CLOUD_SIZE).toBeCloseTo(columns, 6);
  });

  it("meets itself where it wraps round, as smoothly as any two columns beside each other", () => {
    let neighbours = 0;
    for (let x = 1; x < across; x++) neighbours = Math.max(neighbours, differ(x - 1, x));
    expect(differ(across - 1, 0)).toBeLessThanOrEqual(neighbours);
  });
});
