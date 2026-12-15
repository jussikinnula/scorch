import { describe, expect, it } from "vitest";

import { LOOKS } from "./materialLooks";
import { lightSide } from "./materialMountain";
import { lookOf } from "./materialPicture";
import { materialPixels, rgbOf } from "./materials";
import { MOUNTAIN_PALETTES } from "./mountainPicture";
import { DIRT_COLORS, dirtColor } from "./Scenery";

/** The mean of each of red, green and blue over a picture. */
function mean(pixels: Uint8ClampedArray) {
  const sum = [0, 0, 0];
  for (let at = 0; at < pixels.length; at += 4) for (let k = 0; k < 3; k++) sum[k] += pixels[at + k];
  return sum.map((value) => value / (pixels.length / 4));
}

/** The looks that are painted, with the colour each is tried in. */
const painted = Object.entries(LOOKS).flatMap(([kind, looks]) =>
  looks
    .filter((look) => look.paint)
    .map((look) => ({ kind, look, base: rgbOf(kind.startsWith("#") ? kind : "#9a6545") }))
);

/** The tests that paint every material take longer than a test usually may. */
const LONG = 60_000;

describe("the materials of the ground", () => {
  it("has the ground of now first for every kind of ground, and two to four looks after it", () => {
    expect(Object.keys(LOOKS)).toEqual([...new Set([...Object.keys(LOOKS), ...DIRT_COLORS])]);
    for (const kind of [...DIRT_COLORS, "rock", "ice", "snow", "cavern"]) {
      expect(LOOKS[kind][0].paint).toBeUndefined();
      expect(LOOKS[kind].length).toBeGreaterThanOrEqual(3);
      expect(LOOKS[kind].length).toBeLessThanOrEqual(5);
      for (const look of LOOKS[kind].slice(1)) expect(look.paint).toBeDefined();
    }
  });

  it(
    "is of the measured colour of the dirt as a whole, in every material of a colour",
    () => {
      for (const { kind, look, base } of painted) {
        if (look.mountain) continue;
        // Squares all over a field of another round, a pixel of the picture to one of the field
        const sum = [0, 0, 0];
        for (let n = 0; n < 12; n++) {
          const pixels = materialPixels(
            look,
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
          expect(Math.abs(value - base[k]), `${kind} ${look.name}`).toBeLessThanOrEqual(Math.max(5, base[k] * 0.04));
        });
      }
    },
    LONG
  );

  it(
    "paints a mountain in the colours of its palette",
    () => {
      for (const { look } of painted) {
        if (!look.mountain) continue;
        const palette = MOUNTAIN_PALETTES[look.mountain].map(rgbOf);
        const pixels = materialPixels(look, [0, 0, 0], 5, 320, 180, 1, 0, 0, 320, 180);
        for (let at = 0; at < pixels.length; at += 4) {
          for (let k = 0; k < 3; k++) {
            const values = palette.map((color) => color[k]);
            expect(pixels[at + k]).toBeGreaterThanOrEqual(Math.min(...values) - 1);
            expect(pixels[at + k]).toBeLessThanOrEqual(Math.max(...values) + 1);
          }
        }
      }
    },
    LONG
  );

  it(
    "is the same for the same seed, on every screen, and differs from round to round",
    () => {
      for (const { look, base } of painted) {
        const pixels = materialPixels(look, base, 42, 320, 180, 1, 40, 30, 96, 64);
        expect(materialPixels(look, base, 42, 320, 180, 1, 40, 30, 96, 64)).toEqual(pixels);
        expect(materialPixels(look, base, 43, 320, 180, 1, 40, 30, 96, 64)).not.toEqual(pixels);
      }
    },
    LONG
  );

  it(
    "is fixed to the field: a picture painted in pieces is the picture painted whole",
    () => {
      for (const { kind, look, base } of painted) {
        const whole = materialPixels(look, base, 9, 320, 180, 2, 100, 60, 120, 80);
        const piece = materialPixels(look, base, 9, 320, 180, 2, 150, 90, 50, 40);
        let off = 0;
        for (let y = 0; y < 40; y++) {
          for (let x = 0; x < 50; x++) {
            for (let k = 0; k < 3; k++)
              off = Math.max(off, Math.abs(piece[(y * 50 + x) * 4 + k] - whole[((y + 30) * 120 + x + 50) * 4 + k]));
          }
        }
        expect(off, `${kind} ${look.name}`).toBe(0);
      }
    },
    LONG
  );

  it(
    "is not one flat colour",
    () => {
      for (const { look, base } of painted) {
        const pixels = materialPixels(look, base, 3, 320, 180, 1, 0, 0, 160, 90);
        const values = new Set<number>();
        for (let at = 0; at < pixels.length; at += 4) values.add(pixels[at] + pixels[at + 2] * 256);
        expect(values.size).toBeGreaterThan(40);
      }
    },
    LONG
  );

  it("goes less far from the flat colour at a lower strength", () => {
    const look = LOOKS["#9a6545"][1];
    const base = rgbOf("#9a6545");
    const spread = (strength: number) => {
      const pixels = materialPixels(look, base, 3, 320, 180, 1, 0, 0, 160, 90, strength);
      let sum = 0;
      for (let at = 0; at < pixels.length; at += 4) sum += Math.abs(pixels[at] - base[0]);
      return sum;
    };
    expect(spread(0.6)).toBeLessThan(spread(1) * 0.75);
  });
});

describe("the look of a round", () => {
  const seedOf = (color: string) => {
    let seed = 0;
    while (dirtColor({ seed }) !== color) seed++;
    return seed;
  };

  it("is the ground of now where nothing is chosen for its kind", () => {
    expect(lookOf({ seed: 1, sky: "plain" }, { looks: {} })).toBeNull();
    expect(lookOf({ seed: 1, sky: "plain", mountain: "ice" }, { looks: { rock: 1 } })).toBeNull();
  });

  it("is the look chosen for the colour of its dirt, for its mountain, or under the Cavern for the cave", () => {
    const seed = seedOf("#248e24");
    const looks = { "#248e24": 2, snow: 1, cavern: 2 };
    expect(lookOf({ seed, sky: "plain" }, { looks })?.look).toBe(LOOKS["#248e24"][2]);
    expect(lookOf({ seed, sky: "plain", mountain: "snow" }, { looks })?.look).toBe(LOOKS.snow[1]);
    expect(lookOf({ seed, sky: "cavern" }, { looks })?.look).toBe(LOOKS.cavern[2]);
    expect(lookOf({ seed, sky: "cavern" }, { looks })?.base).toEqual(rgbOf("#248e24"));
    // A cave for which nothing is chosen is of the material of its colour
    expect(lookOf({ seed, sky: "cavern" }, { looks: { "#248e24": 2 } })?.look).toBe(LOOKS["#248e24"][2]);
  });
});

describe("the light on the fine relief of a mountain", () => {
  it("comes from the left in some rounds and from the right in others", () => {
    const sides = new Set(Array.from({ length: 20 }, (_, seed) => lightSide(seed)));
    expect([...sides].sort()).toEqual([-1, 1]);
  });
});
