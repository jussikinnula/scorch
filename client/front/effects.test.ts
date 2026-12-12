import { describe, expect, it } from "vitest";

import { fireness, nukeWhitening } from "./effects";
import { NUKE_TIME } from "./scene";

describe("what of the picture is fire", () => {
  it("is what is bright and much more red than blue", () => {
    // The orange of a flame and the yellow of its heart
    expect(fireness(255, 130, 30)).toBeGreaterThan(0.9);
    expect(fireness(255, 220, 90)).toBeGreaterThan(0.9);
    // Black smoke, grey smoke, the sky and the dark ground are not
    expect(fireness(30, 28, 30)).toBe(0);
    expect(fireness(200, 200, 200)).toBe(0);
    expect(fireness(90, 100, 120)).toBe(0);
    expect(fireness(110, 70, 40)).toBe(0);
    // Dust that the fire lights is hardly fire
    expect(fireness(180, 120, 70)).toBeLessThan(0.2);
  });
});

describe("the flash of a nuke", () => {
  it("whitens the scene at once, at most halfway, so that the page over it can be read", () => {
    expect(nukeWhitening(-1)).toBe(0);
    expect(nukeWhitening(90)).toBe(0.5);
    for (let age = 0; age < NUKE_TIME; age += 10) expect(nukeWhitening(age)).toBeLessThanOrEqual(0.5);
  });

  it("fades in about two seconds", () => {
    expect(nukeWhitening(1000)).toBeLessThan(0.15);
    expect(nukeWhitening(2500)).toBeLessThan(0.03);
    expect(nukeWhitening(NUKE_TIME)).toBe(0);
  });
});
