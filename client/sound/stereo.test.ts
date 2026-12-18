import { describe, expect, it } from "vitest";

import {
  meanPlace,
  nextStereo,
  PAN_MAKEUP,
  panOf,
  PLACE_STEPS,
  placeOf,
  placeStep,
  STEREO_SPREAD,
  stereoName
} from "./stereo";

/** How loud the browser's pan of equal power plays a sound of one channel on each side, with the lift (Web Audio). */
const sides = (pan: number) => {
  const x = ((pan + 1) / 2) * (Math.PI / 2);
  return { left: Math.cos(x) * PAN_MAKEUP, right: Math.sin(x) * PAN_MAKEUP };
};
const db = (value: number) => 20 * Math.log10(value);

describe("where an effect is heard (issue 411)", () => {
  it("pans the left edge of the field to the left, the middle to the middle and the right edge to the right", () => {
    for (const way of ["wide", "narrow"] as const) {
      expect(panOf(0, way)).toBeCloseTo(-STEREO_SPREAD[way]);
      expect(panOf(0.5, way)).toBe(0);
      expect(panOf(1, way)).toBeCloseTo(STEREO_SPREAD[way]);
      expect(panOf(0.25, way)).toBeCloseTo(-STEREO_SPREAD[way] / 2);
    }
    expect(STEREO_SPREAD.wide).toBeGreaterThan(STEREO_SPREAD.narrow);
  });

  it("hears what has no place, and everything in mono, from the middle", () => {
    expect(panOf(undefined, "wide")).toBe(0);
    for (const at of [0, 0.3, 1]) expect(panOf(at, "mono")).toBe(0);
  });

  it("hears what is past an edge at the edge", () => {
    expect(placeOf(-40, 1000)).toBe(0);
    expect(placeOf(1200, 1000)).toBe(1);
    expect(placeOf(250, 1000)).toBe(0.25);
    expect(placeOf(10, 0)).toBe(0.5);
    expect(panOf(-3, "wide")).toBeCloseTo(-STEREO_SPREAD.wide);
  });

  it("never takes a sound at the edge away from the speaker on the other side", () => {
    for (const way of ["wide", "narrow"] as const) {
      const { left, right } = sides(panOf(1, way));
      expect(db(right / left)).toBeLessThan(13);
      expect(left).toBeGreaterThan(0.25);
    }
  });

  it("is as loud in the middle as before, and about as loud from a mono speaker anywhere", () => {
    // Before, a sound of one channel was played at full on both sides
    const middle = sides(panOf(0.5, "wide"));
    expect(middle.left).toBeCloseTo(1);
    expect(middle.right).toBeCloseTo(1);
    for (const way of ["wide", "narrow"] as const) {
      const edge = sides(panOf(0, way));
      // A mono speaker plays the mean of the two
      expect(db((edge.left + edge.right) / 2)).toBeGreaterThan(-1.5);
      // And the power of the two together stays that of the middle
      expect(edge.left ** 2 + edge.right ** 2).toBeCloseTo(2);
    }
  });

  it("places what does not move at one of a few steps, the middle when it has no place", () => {
    expect(placeStep(0)).toBe(0);
    expect(placeStep(1)).toBe(PLACE_STEPS);
    expect(placeStep(undefined)).toBe(PLACE_STEPS / 2);
    expect(placeStep(0.51)).toBe(PLACE_STEPS / 2);
    expect(placeStep(7)).toBe(PLACE_STEPS);
  });

  it("hears several things at once between them", () => {
    expect(meanPlace([], 1000)).toBeUndefined();
    expect(meanPlace([100, 300], 1000)).toBeCloseTo(0.2);
  });

  it("steps the switch through wide, narrow and mono, and names each", () => {
    expect(nextStereo("wide")).toBe("narrow");
    expect(nextStereo("narrow")).toBe("mono");
    expect(nextStereo("mono")).toBe("wide");
    expect(stereoName("wide")).toBe("Stereo: wide");
    expect(stereoName("mono")).toBe("Mono sound");
  });
});
