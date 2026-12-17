import { describe, expect, it } from "vitest";

import { BURNS, filmPixels, FireKind, FRAMES, FUNKY_HUES, Picture, REACH, Rgb, shapeOf, smokeOf } from "./fireFilm";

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
    // Gold has more green than blue, violet more blue than red, red little of both, and rose more blue than green
    expect(late[0][1]).toBeGreaterThan(late[0][2] * 2);
    expect(late[1][2]).toBeGreaterThan(late[1][0] * 1.3);
    expect(late[2][0]).toBeGreaterThan(Math.max(late[2][1], late[2][2]) * 2.5);
    expect(late[3][2]).toBeGreaterThan(late[3][1] * 1.3);
    const plain = mean(filmPixels(picture({ frame: 20 })));
    expect(Math.max(...plain) - Math.min(...plain)).toBeLessThan(30);
  });

  it("make the bombs of a Funky Bomb easy to tell apart, sooner than their fire is out (issue 383)", () => {
    for (const [frame, least] of [
      [6, 20],
      [10, 35],
      [14, 45]
    ]) {
      const colors = FUNKY_HUES.map((_, hue) =>
        mean(filmPixels(picture({ kind: "funky", hue, film: hue % 2, frame })))
      );
      colors.forEach((a, i) => {
        for (const b of colors.slice(i + 1))
          expect(Math.hypot(...a.map((part, c) => part - b[c]))).toBeGreaterThan(least);
      });
    }
  });

  it("keep the smoke of a Funky Bomb far dimmer than its fire, so that it is no flash (issue 383)", () => {
    /** The relative luminance of a colour, as the guidelines for flashes count it, from 0 to 1. */
    const luminance = (color: number[]) =>
      color
        .map((part) => (part <= 10 ? part / 3294 : ((part / 255 + 0.055) / 1.055) ** 2.4))
        .reduce((sum, part, i) => sum + part * [0.2126, 0.7152, 0.0722][i], 0);
    FUNKY_HUES.forEach((_, hue) => {
      const ball = Array.from({ length: FRAMES }, (_, frame) =>
        luminance(mean(filmPixels(picture({ kind: "funky", hue, film: hue % 2, frame }))))
      );
      // The balls in the measured hues, before issue 383, were 0.35 at their brightest
      expect(Math.max(...ball)).toBeLessThan(0.35);
      for (const late of ball.slice(12)) expect(late).toBeLessThan(0.18);
    });
  });
});
