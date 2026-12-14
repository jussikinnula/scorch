import { describe, expect, it } from "vitest";

import { DIRT_TEXTURES, dirtPalette, dirtPixels, mountainPixels } from "./dirtTexture";
import { MOUNTAIN_PALETTES } from "./mountainPicture";
import { DIRT_COLORS } from "./Scenery";

const [WIDTH, HEIGHT] = [320, 180];
const hex = (rgb: number[]) => "#" + rgb.map((value) => value.toString(16).padStart(2, "0")).join("");
const rgb = (color: string) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));

/** The mean of each of red, green and blue over a picture. */
function mean(pixels: Uint8ClampedArray) {
  const sum = [0, 0, 0];
  for (let at = 0; at < pixels.length; at += 4) for (let k = 0; k < 3; k++) sum[k] += pixels[at + k];
  return sum.map((value) => value / (pixels.length / 4));
}

describe("the texture of the dirt of the flat colours", () => {
  it("is moss for the green, grass in tufts for the dark green, and dithered for the others", () => {
    expect(DIRT_COLORS.map((color) => DIRT_TEXTURES[color])).toEqual([
      "dither",
      "dither",
      "moss",
      "tufts",
      "dither",
      "dither"
    ]);
  });

  it("takes its grains and stones from the colours of the original: the dirt colours and the shades of Napalm", () => {
    for (const color of DIRT_COLORS) {
      const [base, ...others] = dirtPalette(color);
      expect(hex(base)).toBe(color);
      const sixths = [5, 4].map((n) => hex(base.map((value) => Math.round((value * n) / 6))));
      for (const other of others) expect([...DIRT_COLORS, ...sixths]).toContain(hex(other));
    }
  });

  it("is of the measured colour as a whole, so that the round is still of that colour", () => {
    for (const color of DIRT_COLORS) {
      const pixels = dirtPixels(color, 7, WIDTH, HEIGHT);
      // The dither is a little darker by its grains and stones; the bright green cannot be lit further where it is
      // already nearly full, so its moss can be a little darker too
      const most = 0.08;
      mean(pixels).forEach((value, k) => {
        const wanted = rgb(color)[k];
        expect(Math.abs(value - wanted)).toBeLessThanOrEqual(Math.max(4, wanted * most));
      });
    }
  });

  it("is not one flat colour: it wanders in patches and grains", () => {
    const pixels = dirtPixels("#9a6545", 3, WIDTH, HEIGHT);
    const reds = new Set<number>();
    for (let at = 0; at < pixels.length; at += 4) reds.add(pixels[at]);
    expect(reds.size).toBeGreaterThan(20);
  });

  it("is the same for the same seed, on every screen, and differs from round to round", () => {
    for (const color of DIRT_COLORS) {
      const pixels = dirtPixels(color, 42, WIDTH, HEIGHT);
      expect(dirtPixels(color, 42, WIDTH, HEIGHT)).toEqual(pixels);
      expect(dirtPixels(color, 43, WIDTH, HEIGHT)).not.toEqual(pixels);
    }
  });

  it("is fixed to the field: a larger field has the same picture where the smaller one is", () => {
    for (const color of ["#9a6545", "#51fb51", "#248e24"]) {
      const small = dirtPixels(color, 9, 100, 60);
      const large = dirtPixels(color, 9, 200, 120);
      for (let y = 0; y < 60; y++) {
        for (let x = 0; x < 100; x++) {
          for (let k = 0; k < 4; k++) expect(large[(y * 200 + x) * 4 + k]).toBe(small[(y * 100 + x) * 4 + k]);
        }
      }
    }
  });

  /** How often a lighter pixel of grass has another lighter one above or below it, and beside it. */
  function neighbours(color: string) {
    const pixels = dirtPixels(color, 21, WIDTH, HEIGHT);
    const lighter = (x: number, y: number) => pixels[(y * WIDTH + x) * 4 + 1] > parseInt(color.slice(3, 5), 16);
    let [upright, beside] = [0, 0];
    for (let y = 1; y < HEIGHT - 1; y++) {
      for (let x = 1; x < WIDTH - 1; x++) {
        if (!lighter(x, y)) continue;
        if (lighter(x, y + 1)) upright++;
        if (lighter(x + 1, y)) beside++;
      }
    }
    return { upright, beside };
  }

  it("draws the dark green as blades of grass, lit along their length, more upright than lying", () => {
    const { upright, beside } = neighbours("#248e24");
    expect(upright).toBeGreaterThan(1.2 * beside);
  });

  it("draws the green as round cushions of moss, as wide as they are tall", () => {
    const { upright, beside } = neighbours("#51fb51");
    expect(upright / beside).toBeGreaterThan(0.75);
    expect(upright / beside).toBeLessThan(1.25);
  });
});

describe("the picture of a scanned mountain", () => {
  it("is the same for the same seed, in smooth tones between the colours of its palette", () => {
    for (const kind of ["rock", "ice", "snow"] as const) {
      const palette = MOUNTAIN_PALETTES[kind].map(rgb);
      const pixels = mountainPixels(kind, 5, 160, 90);
      expect(mountainPixels(kind, 5, 160, 90)).toEqual(pixels);
      expect(mountainPixels(kind, 6, 160, 90)).not.toEqual(pixels);
      const reds = new Set<number>();
      for (let at = 0; at < pixels.length; at += 4) {
        reds.add(pixels[at]);
        for (let k = 0; k < 3; k++) {
          const values = palette.map((color) => color[k]);
          expect(pixels[at + k]).toBeGreaterThanOrEqual(Math.min(...values) - 6);
          expect(pixels[at + k]).toBeLessThanOrEqual(Math.max(...values) + 6);
        }
      }
      // Far more than the 16 colours of the palette
      expect(reds.size).toBeGreaterThan(48);
    }
  });
});
