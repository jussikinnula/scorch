import { describe, expect, it } from "vitest";

import {
  BURNS,
  DyeId,
  DYES,
  filmPixels,
  FireKind,
  FUNKY_HUES,
  Picture,
  REACH,
  Rgb,
  shapeOf,
  smokeOf
} from "./fireFilm";

const KINDS: FireKind[] = ["plain", "funky", "nuke"];
const SMOKE: Rgb = [90, 84, 80];
const picture = (values: Partial<Picture>): Picture => ({
  kind: "plain",
  hue: 0,
  film: 0,
  frame: 10,
  size: 48,
  smoke: SMOKE,
  ...values
});

/** The mean colour of a picture, where there is something in it. */
function mean(pixels: Uint8ClampedArray) {
  const sum = [0, 0, 0, 0];
  for (let at = 0; at < pixels.length; at += 4)
    for (let i = 0; i < 4; i++) sum[i] += i < 3 ? (pixels[at + i] * pixels[at + 3]) / 255 : pixels[at + 3] / 255;
  return sum.slice(0, 3).map((part) => part / sum[3]);
}

describe("the films of the fires (issue 301)", () => {
  it("are solid out to the edge of the crater until they come apart, and reach little further", () => {
    const size = 48;
    for (const kind of KINDS)
      for (const t of [0, 0.25, BURNS[kind].parts - 0.02]) {
        const { alpha } = shapeOf(BURNS[kind], 0, t, size);
        for (let j = 0; j < size; j++)
          for (let i = 0; i < size; i++) {
            const place = (n: number) => (((n + 0.5) / size) * 2 - 1) * REACH;
            const far = Math.hypot(place(i), place(j));
            if (far <= 1) expect(alpha[j * size + i]).toBeCloseTo(1, 5);
            // Beside and under it the billows stand out by less than a quarter, and above it they climb
            if (far > 1.25 && place(j) > 0) expect(alpha[j * size + i]).toBe(0);
          }
      }
  });

  it("come apart at the end, all of them thinner than they were", () => {
    for (const kind of KINDS) {
      const sum = (t: number) => shapeOf(BURNS[kind], 1, t, 32).alpha.reduce((all, one) => all + one, 0);
      expect(sum(1)).toBeLessThan(sum(0.5) * 0.75);
    }
  });

  it("cool from the first picture to the last, so that a ball brightens once and does not flicker", () => {
    for (const kind of KINDS) {
      const heat = Array.from({ length: 8 }, (_, i) => {
        const shape = shapeOf(BURNS[kind], 0, i / 7, 32);
        return shape.heat.reduce((all, one, k) => all + Math.max(0, one) * (1 - shape.soot[k]), 0);
      });
      for (let i = 1; i < heat.length; i++) expect(heat[i]).toBeLessThanOrEqual(heat[i - 1]);
      expect(heat[0]).toBeGreaterThan(100);
      // Burnt out at the end: nothing but smoke is left
      expect(heat[7]).toBeLessThan(1);
    }
  });

  it("are the same each time they are made, and are never white", () => {
    for (const kind of KINDS) {
      const pixels = filmPixels(picture({ kind, frame: 0 }));
      filmPixels(picture({ kind, frame: 3 }));
      expect(filmPixels(picture({ kind, frame: 0 }))).toEqual(pixels);
      for (let at = 0; at < pixels.length; at += 4) if (pixels[at + 3] > 0) expect(pixels[at + 2]).toBeLessThan(170);
    }
  });

  it("give the smoke of a Funky Bomb the hue of its bomb, and leave the smoke of the others as the sky has it", () => {
    expect(smokeOf(picture({}))).toEqual(SMOKE);
    expect(smokeOf(picture({ kind: "nuke" }))).toEqual(SMOKE);
    const late = FUNKY_HUES.map((_, hue) => mean(filmPixels(picture({ kind: "funky", hue, frame: 17 }))));
    // Orange has more green than blue, magenta more blue than green
    expect(late[0][1]).toBeGreaterThan(late[0][2]);
    expect(late[1][2]).toBeGreaterThan(late[1][1] * 2);
    const plain = mean(filmPixels(picture({ frame: 20 })));
    expect(Math.max(...plain) - Math.min(...plain)).toBeLessThan(30);
  });
});

describe("the looks of the trial of the hues of a Funky Bomb (issue 383)", () => {
  const frames = [2, 6, 10, 14, 18];
  const light = ([red, green, blue]: number[]) => 0.299 * red + 0.587 * green + 0.114 * blue;

  it("burn no brighter than now at their brightest, and are never white", () => {
    const brightest = (dye?: DyeId) =>
      Math.max(
        ...FUNKY_HUES.flatMap((_, hue) =>
          frames.map((frame) => light(mean(filmPixels(picture({ kind: "funky", hue, film: hue % 2, frame, dye })))))
        )
      );
    const now = brightest();
    for (const dye of Object.keys(DYES) as DyeId[]) expect(brightest(dye)).toBeLessThanOrEqual(now);
  });

  it("change only the bombs of a Funky Bomb", () => {
    for (const kind of ["plain", "nuke"] as const)
      expect(filmPixels(picture({ kind, dye: "tinted" }))).toEqual(filmPixels(picture({ kind })));
  });
});
