import { describe, expect, it } from "vitest";

import { BOW_FROM, BOW_LOOKS, BOW_TO, bowAngle, bowAt, bowColours, bowGeometry } from "./rainbow";

describe("the rainbow", () => {
  it("stands where drops of water send the sunlight back: 42 degrees for the first bow and 51 for the second", () => {
    expect(bowAngle(589, 1)).toBeCloseTo(42, 0);
    expect(bowAngle(589, 2)).toBeCloseTo(51, 0);
    // Red outside and violet inside in the first, the other way round in the second
    expect(bowAngle(700, 1)).toBeGreaterThan(bowAngle(400, 1));
    expect(bowAngle(700, 2)).toBeLessThan(bowAngle(400, 2));
  });

  it("is red at its outer edge and blue at its inner one", () => {
    const colours = bowColours("natural", "plain");
    const outer = bowAt(colours, bowAngle(700, 1) + 0.2);
    const inner = bowAt(colours, bowAngle(420, 1) - 0.1);
    expect(outer[0]).toBeGreaterThan(outer[2]);
    expect(inner[2] / inner[0]).toBeGreaterThan(outer[2] / outer[0]);
  });

  it("lights the sky inside it a little, and darkens it between the two bows", () => {
    const colours = bowColours("natural", "plain");
    const inside = bowAt(colours, 38);
    const between = bowAt(colours, 46);
    expect(Math.min(inside[0], inside[1], inside[2])).toBeGreaterThan(0);
    expect(Math.max(between[0], between[1], between[2])).toBeLessThan(Math.max(inside[0], inside[1], inside[2]));
    expect(between[3]).toBeGreaterThan(0);
    expect(inside[3]).toBe(0);
  });

  it("has no steps between its colours", () => {
    for (const look of BOW_LOOKS) {
      const colours = bowColours(look, "plain");
      for (let angle = BOW_FROM; angle < BOW_TO; angle += 0.02) {
        const [a, b] = [bowAt(colours, angle), bowAt(colours, angle + 0.02)];
        // A fiftieth of a degree is a pixel or less, even on a large screen
        for (let c = 0; c < 3; c++) expect(Math.abs(a[c] - b[c])).toBeLessThan(0.03);
      }
    }
  });

  it("is warm under a Sunset", () => {
    const peak = (sky: "plain" | "sunset") => bowAt(bowColours("natural", sky), bowAngle(589, 1) - 0.3);
    const [day, evening] = [peak("plain"), peak("sunset")];
    expect(evening[0] / evening[2]).toBeGreaterThan(day[0] / day[2]);
  });

  it("has its middle under the horizon, so it is at most half a circle", () => {
    for (const sky of ["plain", "shaded", "sunset"] as const) {
      const place = bowGeometry(7, sky, { width: 782, height: 440 });
      expect(place.y).toBeGreaterThan(440);
      expect(place.x).toBeGreaterThan(0);
      expect(place.x).toBeLessThan(782);
    }
  });
});
