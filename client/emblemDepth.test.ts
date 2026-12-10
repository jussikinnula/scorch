import { describe, expect, it } from "vitest";

import { TEAM_LIST } from "../shared/teams";
import { depthStops, emblemColours, isRaised, shade } from "./emblemDepth";

describe("the depth of the fine emblems", () => {
  it("mixes a colour towards white or black", () => {
    expect(shade("#ff8000", 0)).toBe("rgb(255, 128, 0)");
    expect(shade("#ff8000", 0.5)).toBe("rgb(255, 192, 128)");
    expect(shade("#ff8000", -0.5)).toBe("rgb(128, 64, 0)");
    expect(shade("#000000", 1)).toBe("rgb(255, 255, 255)");
  });

  it("lights a shape from the top left: lighter there, the colour itself in the middle, darker at the bottom right", () => {
    const stops = depthStops("#6fc3ff");
    expect(stops.map(([offset]) => offset)).toEqual([0, 0.55, 1]);
    expect(stops[1][1]).toBe("#6fc3ff");
    expect(stops[0][1]).toBe(shade("#6fc3ff", 0.4));
    expect(stops[2][1]).toBe(shade("#6fc3ff", -0.35));
  });

  it("makes what is in the dark colour of a team a hollow, and the rest stand out", () => {
    const aegis = TEAM_LIST[1];
    expect(aegis.emblem.map(isRaised)).toEqual([true, false, true, false]);
    expect(emblemColours(aegis)).toEqual(["main", "dark", "light"]);
  });
});
