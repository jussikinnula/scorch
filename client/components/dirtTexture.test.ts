import { describe, expect, it } from "vitest";

import { BASE, DIRT_TEXTURES, dirtPalette, dirtShades } from "./dirtTexture";
import { DIRT_COLORS } from "./Scenery";

const [COLUMNS, ROWS] = [160, 90];
const hex = (rgb: number[]) => "#" + rgb.map((value) => value.toString(16).padStart(2, "0")).join("");

describe("the texture of the dirt of the flat colours", () => {
  it("is grass for the green and the dark green, and dithered for the others", () => {
    expect(DIRT_COLORS.map((color) => DIRT_TEXTURES[color])).toEqual([
      "dither",
      "dither",
      "blades",
      "blades",
      "dither",
      "dither"
    ]);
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
    for (const color of DIRT_COLORS) {
      for (const seed of [0, 1, 12345, -7]) {
        const shades = dirtShades(color, seed, COLUMNS, ROWS);
        const base = shades.filter((shade) => shade === BASE).length;
        expect(base / shades.length).toBeGreaterThan(0.8);
        // and has a pattern, not one flat colour
        expect(new Set(shades).size).toBeGreaterThan(2);
      }
    }
  });

  it("is the same for the same seed, on every screen, and differs from round to round", () => {
    for (const color of DIRT_COLORS) {
      const shades = dirtShades(color, 42, COLUMNS, ROWS);
      expect(dirtShades(color, 42, COLUMNS, ROWS)).toEqual(shades);
      expect(dirtShades(color, 43, COLUMNS, ROWS)).not.toEqual(shades);
    }
  });

  it("is fixed to the field: a larger field has the same pattern where the smaller one is", () => {
    for (const color of ["#9a6545", "#51fb51"]) {
      const small = dirtShades(color, 9, 40, 30);
      const large = dirtShades(color, 9, 80, 60);
      for (let y = 0; y < 30; y++) {
        for (let x = 0; x < 40; x++) expect(large[y * 80 + x]).toBe(small[y * 40 + x]);
      }
    }
  });

  it("draws grass as upright strokes, not as one stamp repeated", () => {
    const shades = dirtShades("#51fb51", 21, COLUMNS, ROWS);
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
