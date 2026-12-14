import { describe, expect, it } from "vitest";

import { burntShadeIn, lightSide, SKY_LIGHTS } from "./terrainLook";

describe("the looks of the ground on trial", () => {
  it("keeps the speckle of now in the looks that do not change the texture", () => {
    const now = (x: number, y: number) => (x + y) % 6;
    expect(burntShadeIn("now", 3, 4, 0, now)).toBe(1);
    expect(burntShadeIn("lit", 3, 4, 0, now)).toBe(1);
  });

  it("chars the dirt the same way every time, darker and more at the surface than deeper in", () => {
    const shades = (depth: number) =>
      Array.from({ length: 400 }, (_, x) => burntShadeIn("grains", x, 300 + depth, depth, () => 0));
    expect(shades(0)).toEqual(shades(0));
    const darkened = (all: number[]) => all.filter((shade) => shade > 0).length;
    const mean = (all: number[]) => all.filter((shade) => shade > 0).reduce((a, b) => a + b, 0) / darkened(all);
    expect(darkened(shades(0))).toBeGreaterThan(darkened(shades(6)));
    expect(mean(shades(0))).toBeLessThan(mean(shades(6)));
    for (const shade of shades(3)) expect(shade >= 0 && shade <= 5).toBe(true);
  });

  it("lights the dirt from the left, and a mountain from the side its picture is lit from", () => {
    expect(lightSide({ color: "#9a6545" }, 1)).toBe(-1);
    expect([-1, 1]).toContain(lightSide({ mountain: "rock" }, 1));
  });

  it("has a light for every sky, weaker at night than in the day", () => {
    expect(SKY_LIGHTS.stars.strength).toBeLessThan(SKY_LIGHTS.shaded.strength);
    expect(SKY_LIGHTS.black.strength).toBeLessThan(SKY_LIGHTS.plain.strength);
  });
});
