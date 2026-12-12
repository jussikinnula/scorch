import { describe, expect, it } from "vitest";

import { BASE, DIRT_KINDS, DIRT_VARIANT, DIRT_VARIANTS, dirtPalette, dirtShades, hasSurface } from "./dirtTexture";
import { DIRT_COLORS } from "./Scenery";

const [COLUMNS, ROWS] = [160, 90];
const TEXTURED = DIRT_VARIANTS.map((variant) => variant.id).filter((id) => id !== "flat");
const hex = (rgb: number[]) => "#" + rgb.map((value) => value.toString(16).padStart(2, "0")).join("");

describe("the texture of the dirt of the flat colours", () => {
  it("tells what each of the six colours of the original is", () => {
    expect(DIRT_COLORS.map((color) => DIRT_KINDS[color])).toEqual(["sand", "earth", "grass", "grass", "clay", "grass"]);
  });

  it("is drawn in the game in one of the ways that the page #/ground compares", () => {
    expect(DIRT_VARIANTS.map((variant) => variant.id)).toContain(DIRT_VARIANT);
  });

  it("uses only colours of the original: the measured dirt colours and the shades Napalm darkens them to", () => {
    for (const color of DIRT_COLORS) {
      const [base, ...others] = dirtPalette(color);
      expect(hex(base)).toBe(color);
      const sixths = [5, 4].map((n) => hex(base.map((value) => Math.round((value * n) / 6))));
      for (const other of others) expect([...DIRT_COLORS, ...sixths]).toContain(hex(other));
    }
  });

  it("is mostly of the measured colour, so that the round is still of that colour", () => {
    for (const variant of TEXTURED) {
      for (const color of DIRT_COLORS) {
        for (const seed of [0, 1, 12345, -7]) {
          for (const surface of [false, true]) {
            const shades = dirtShades(color, seed, COLUMNS, ROWS, surface, variant);
            const base = shades.filter((shade) => shade === BASE).length;
            expect(base / shades.length).toBeGreaterThan(0.6);
            // and has a pattern, not one flat colour
            expect(new Set(shades).size).toBeGreaterThan(2);
          }
        }
      }
    }
  });

  it("is the flat colour alone in the variant A", () => {
    for (const color of DIRT_COLORS)
      expect(new Set(dirtShades(color, 4, COLUMNS, ROWS, false, "flat"))).toEqual(new Set([BASE]));
  });

  it("is the same for the same seed, on every screen, and differs from round to round", () => {
    for (const variant of TEXTURED) {
      for (const color of DIRT_COLORS) {
        const shades = dirtShades(color, 42, COLUMNS, ROWS, false, variant);
        expect(dirtShades(color, 42, COLUMNS, ROWS, false, variant)).toEqual(shades);
        expect(dirtShades(color, 43, COLUMNS, ROWS, false, variant)).not.toEqual(shades);
      }
    }
  });

  it("is fixed to the field: a larger field has the same pattern where the smaller one is", () => {
    const small = dirtShades("#9a6545", 9, 40, 30);
    const large = dirtShades("#9a6545", 9, 80, 60);
    for (let y = 0; y < 30; y++) {
      for (let x = 0; x < 40; x++) expect(large[y * 80 + x]).toBe(small[y * 40 + x]);
    }
  });

  it("has a band of thicker grass under the surface of the greens only, in the variant D only", () => {
    expect(DIRT_COLORS.filter((color) => hasSurface(color, "surface"))).toEqual(["#51fb51", "#248e24", "#92db71"]);
    for (const variant of ["flat", "dither", "strokes"] as const) {
      expect(DIRT_COLORS.filter((color) => hasSurface(color, variant))).toEqual([]);
    }
    const marked = (shades: Uint8Array) => shades.filter((shade) => shade !== BASE).length / shades.length;
    for (const color of ["#51fb51", "#248e24", "#92db71"]) {
      const body = dirtShades(color, 3, COLUMNS, ROWS, false, "surface");
      const band = dirtShades(color, 3, COLUMNS, ROWS, true, "surface");
      expect(marked(band)).toBeGreaterThan(2 * marked(body));
    }
  });

  it("draws grass as upright strokes, not as one stamp repeated", () => {
    const shades = dirtShades("#92db71", 21, COLUMNS, ROWS, false, "strokes");
    // A marked pixel of a stroke has another above or below it far more often than beside it
    let [upright, beside] = [0, 0];
    for (let y = 1; y < ROWS - 1; y++) {
      for (let x = 1; x < COLUMNS - 1; x++) {
        if (shades[y * COLUMNS + x] === BASE) continue;
        if (shades[(y + 1) * COLUMNS + x] !== BASE) upright++;
        if (shades[y * COLUMNS + x + 1] !== BASE) beside++;
      }
    }
    expect(upright).toBeGreaterThan(3 * beside);
  });
});
