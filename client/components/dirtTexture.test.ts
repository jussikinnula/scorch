import { describe, expect, it } from "vitest";

import { BASE, DIRT_KINDS, dirtPalette, dirtShades, hasSurface } from "./dirtTexture";
import { DIRT_COLORS } from "./Scenery";

const [COLUMNS, ROWS] = [160, 90];

describe("the texture of the dirt of the flat colours", () => {
  it("tells what each of the six colours of the original is", () => {
    expect(DIRT_COLORS.map((color) => DIRT_KINDS[color])).toEqual(["sand", "earth", "grass", "grass", "clay", "grass"]);
  });

  it("has the measured colour as its first shade, with lighter and darker ones of the same colour", () => {
    for (const color of DIRT_COLORS) {
      const [base, light, dark, darker] = dirtPalette(color);
      expect("#" + base.map((value) => value.toString(16).padStart(2, "0")).join("")).toBe(color);
      for (let i = 0; i < 3; i++) {
        expect(light[i]).toBeGreaterThanOrEqual(base[i]);
        expect(dark[i]).toBeLessThanOrEqual(base[i]);
        expect(darker[i]).toBeLessThanOrEqual(dark[i]);
      }
    }
  });

  it("is mostly of the measured colour, so that the round is still of that colour", () => {
    for (const color of DIRT_COLORS) {
      for (const seed of [0, 1, 12345, -7]) {
        const shades = dirtShades(color, seed, COLUMNS, ROWS);
        const base = shades.filter((shade) => shade === BASE).length;
        expect(base / shades.length).toBeGreaterThan(0.5);
        // and has a pattern, not one flat colour
        expect(new Set(shades).size).toBeGreaterThan(2);
      }
    }
  });

  it("is the same for the same seed, on every screen, and differs from round to round", () => {
    for (const color of DIRT_COLORS) {
      expect(dirtShades(color, 42, COLUMNS, ROWS)).toEqual(dirtShades(color, 42, COLUMNS, ROWS));
      expect(dirtShades(color, 42, COLUMNS, ROWS)).not.toEqual(dirtShades(color, 43, COLUMNS, ROWS));
    }
  });

  it("is fixed to the field: a larger field has the same pattern where the smaller one is", () => {
    const small = dirtShades("#9a6545", 9, 40, 30);
    const large = dirtShades("#9a6545", 9, 80, 60);
    for (let y = 0; y < 30; y++) {
      for (let x = 0; x < 40; x++) expect(large[y * 80 + x]).toBe(small[y * 40 + x]);
    }
  });

  it("keeps its shades close to the measured colour, so that the dirt is calm at a glance", () => {
    for (const color of DIRT_COLORS) {
      const [base, ...shades] = dirtPalette(color);
      for (const shade of shades)
        shade.forEach((value, i) => expect(Math.abs(value - base[i])).toBeLessThanOrEqual(52));
    }
  });

  it("has a band of thicker grass under the surface of the greens only, also fixed to the field", () => {
    expect(DIRT_COLORS.filter(hasSurface)).toEqual(["#51fb51", "#248e24", "#92db71"]);
    const marked = (shades: Uint8Array) => shades.filter((shade) => shade !== BASE).length / shades.length;
    for (const color of DIRT_COLORS.filter(hasSurface)) {
      const [body, band] = [dirtShades(color, 3, COLUMNS, ROWS), dirtShades(color, 3, COLUMNS, ROWS, true)];
      expect(marked(band)).toBeGreaterThan(2 * marked(body));
      expect(marked(band)).toBeLessThan(0.5);
      expect(dirtShades(color, 3, COLUMNS, ROWS, true)).toEqual(band);
    }
  });

  it("draws grass as upright strokes, not as one stamp repeated", () => {
    const shades = dirtShades("#92db71", 21, COLUMNS, ROWS);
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
