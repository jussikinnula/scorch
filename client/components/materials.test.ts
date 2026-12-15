import { describe, expect, it } from "vitest";

import { MATERIALS } from "./materialDirt";
import { materialOf } from "./materialPicture";
import { materialPixels, rgbOf } from "./materials";
import { DIRT_COLORS, dirtColor } from "./Scenery";

/** The mean of each of red, green and blue over a picture. */
function mean(pixels: Uint8ClampedArray) {
  const sum = [0, 0, 0];
  for (let at = 0; at < pixels.length; at += 4) for (let k = 0; k < 3; k++) sum[k] += pixels[at + k];
  return sum.map((value) => value / (pixels.length / 4));
}

/** The materials, each with the colour of the dirt it is painted in. */
const materials = Object.entries(MATERIALS).map(([color, paint]) => ({ color, paint: paint!, base: rgbOf(color) }));

/** A seed of a round whose dirt is of a colour. */
const seedOf = (color: string) => {
  for (let seed = 0; seed < 1000; seed++) if (dirtColor({ seed }) === color) return seed;
  throw new Error(`no round has dirt of ${color}`);
};

/** The tests that paint every material take longer than a test usually may. */
const LONG = 60_000;

describe("the materials of the ground", () => {
  it("are those of the pale, the brown and the salmon dirt of the original", () => {
    expect(Object.keys(MATERIALS).sort()).toEqual(["#9a6545", "#d7d7be", "#db9271"]);
    for (const color of Object.keys(MATERIALS)) expect(DIRT_COLORS).toContain(color);
  });

  it(
    "is of the measured colour of the dirt as a whole, in every material",
    () => {
      for (const { color, paint, base } of materials) {
        // Squares all over a field of another round, a pixel of the picture to one of the field
        const sum = [0, 0, 0];
        for (let n = 0; n < 12; n++) {
          const pixels = materialPixels(
            paint,
            base,
            11,
            1280,
            720,
            1,
            (n % 4) * 300 + 20,
            Math.floor(n / 4) * 230 + 10,
            96,
            96
          );
          mean(pixels).forEach((value, k) => (sum[k] += value / 12));
        }
        sum.forEach((value, k) => {
          const most = Math.max(5, base[k] * 0.04);
          expect(Math.abs(value - base[k]), `${color}, channel ${k}: ${value}`).toBeLessThanOrEqual(most);
        });
      }
    },
    LONG
  );

  it(
    "is the same for the same round, and another for another round",
    () => {
      for (const { paint, base } of materials) {
        const first = materialPixels(paint, base, 5, 1280, 720, 1, 100, 100, 48, 48);
        expect(materialPixels(paint, base, 5, 1280, 720, 1, 100, 100, 48, 48)).toEqual(first);
        expect(materialPixels(paint, base, 6, 1280, 720, 1, 100, 100, 48, 48)).not.toEqual(first);
      }
    },
    LONG
  );

  it(
    "is painted in pieces that fit: a piece is that part of the whole picture",
    () => {
      for (const { color, paint, base } of materials) {
        for (const detail of [1, 2.5]) {
          const whole = materialPixels(paint, base, 9, 1280, 720, detail, 300, 200, 96, 64);
          const piece = materialPixels(paint, base, 9, 1280, 720, detail, 340, 220, 32, 24);
          for (let y = 0; y < 24; y++) {
            const from = ((y + 20) * 96 + 40) * 4;
            expect([...piece.subarray(y * 32 * 4, (y + 1) * 32 * 4)], `${color}, row ${y}`).toEqual([
              ...whole.subarray(from, from + 32 * 4)
            ]);
          }
        }
      }
    },
    LONG
  );

  it(
    "has a relief: lighter and darker than the flat colour, and every pixel of it is opaque",
    () => {
      for (const { color, paint, base } of materials) {
        const pixels = materialPixels(paint, base, 3, 1280, 720, 2, 400, 300, 128, 128);
        const brightness: number[] = [];
        for (let at = 0; at < pixels.length; at += 4) {
          brightness.push(pixels[at] + pixels[at + 1] + pixels[at + 2]);
          expect(pixels[at + 3]).toBe(255);
        }
        const flat = base[0] + base[1] + base[2];
        expect(Math.min(...brightness), color).toBeLessThan(flat * 0.85);
        expect(Math.max(...brightness), color).toBeGreaterThan(flat * 1.03);
      }
    },
    LONG
  );

  it("paints the pale, the brown and the salmon dirt, and no other ground", () => {
    for (const color of DIRT_COLORS) {
      const found = materialOf({ seed: seedOf(color), sky: "plain" });
      if (MATERIALS[color]) expect(found).toMatchObject({ color, base: rgbOf(color), paint: MATERIALS[color] });
      else expect(found).toBeNull();
    }
    const brown = seedOf("#9a6545");
    for (const sky of ["shaded", "sunset", "stars", "black", "storm"] as const)
      expect(materialOf({ seed: brown, sky })?.color).toBe("#9a6545");
    // A scanned mountain is its own picture, whatever the colour of the dirt of its seed
    for (const mountain of ["rock", "ice", "snow"] as const)
      expect(materialOf({ seed: brown, sky: "plain", mountain })).toBeNull();
  });

  it("leaves all dirt of the Cavern as it was", () => {
    for (let seed = 0; seed < 40; seed++) expect(materialOf({ seed, sky: "cavern" })).toBeNull();
  });
});
