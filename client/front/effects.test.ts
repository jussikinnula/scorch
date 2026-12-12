import { describe, expect, it } from "vitest";

import { fireness } from "./effects";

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
