import { describe, expect, it } from "vitest";

import { added, Gain, SKY_LIGHT, takenAway } from "./skyLight";

const mean = (gain: Gain) => (gain[0] + gain[1] + gain[2]) / 3;

describe("the light of the sky on the ground", () => {
  it("is warm at the bottom of a sunset, and least at night, when it is blue", () => {
    const [, , low] = SKY_LIGHT.sunset;
    expect(low[0]).toBeGreaterThan(low[1]);
    expect(low[1]).toBeGreaterThan(low[2]);
    for (const [red, , blue] of SKY_LIGHT.stars) expect(blue).toBeGreaterThan(red);
    for (const day of ["shaded", "plain", "sunset"] as const)
      SKY_LIGHT[day].forEach((gain, i) => expect(mean(gain)).toBeGreaterThan(mean(SKY_LIGHT.stars[i]) + 0.1));
  });

  it("leaves the measured colour as it is, give or take a twelfth, under a bright blue sky", () => {
    for (const gain of SKY_LIGHT.shaded) for (const part of gain) expect(Math.abs(part - 1)).toBeLessThan(1 / 12);
  });

  it("is least in the middle of the Cavern, as in the cave itself", () => {
    const [top, middle, bottom] = SKY_LIGHT.cavern.map(mean);
    expect(middle).toBeLessThan(top);
    expect(middle).toBeLessThan(bottom);
  });

  it("makes a colour as much lighter or darker as it says, when it is multiplied and dodged with", () => {
    for (const gain of Object.values(SKY_LIGHT).flat()) {
      gain.forEach((part, k) => {
        // How the canvas does the two (multiply, color-dodge)
        const color = 180;
        const lit = (color * takenAway(gain)[k]) / 255 / (1 - added(gain)[k] / 255);
        expect(lit).toBeCloseTo(color * part, -0.5);
      });
    }
  });
});
