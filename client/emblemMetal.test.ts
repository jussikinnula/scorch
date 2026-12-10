import { describe, expect, it } from "vitest";

import { TEAM_LIST } from "../shared/teams";
import { CHAMFER, cog, EDGE, SHADOW, faceStops, isRaised, metalLayers, shade } from "./emblemMetal";

const [vanguard, aegis] = TEAM_LIST;

describe("the metal of the fine emblems", () => {
  it("mixes a colour towards white or black", () => {
    expect(shade("#ff8000", 0)).toBe("rgb(255, 128, 0)");
    expect(shade("#ff8000", 0.5)).toBe("rgb(255, 192, 128)");
    expect(shade("#ff8000", -0.5)).toBe("rgb(128, 64, 0)");
    expect(shade("#000000", 1)).toBe("rgb(255, 255, 255)");
  });

  it("polishes a face lighter at the top left and darker at the bottom right, with the colour itself between", () => {
    const stops = faceStops("#6fc3ff");
    expect(stops[0]).toEqual([0, shade("#6fc3ff", 0.3)]);
    expect(stops.at(-1)).toEqual([1, shade("#6fc3ff", -0.22)]);
    expect(stops.map(([, colour]) => colour)).toContain("#6fc3ff");
  });

  it("makes what is in the dark colour of a team a hollow, and the rest stand out", () => {
    expect(aegis.emblem.map(isRaised)).toEqual([true, false, true, false]);
  });

  it("turns off the edges of a shape at 45 degrees: its face is what is inside it a step both ways along the diagonal", () => {
    const outline = vanguard.emblem[0].d;
    const face = metalLayers(vanguard).find((layer) => layer.d === outline && layer.clips?.length === 2)!;
    expect(face.clips).toEqual([
      { d: outline, dx: CHAMFER, dy: CHAMFER },
      { d: outline, dx: -CHAMFER, dy: -CHAMFER }
    ]);
  });

  it("starts with the shadow and the dark edge of the whole emblem, the edge as sharp at its corners as the shape", () => {
    for (const team of TEAM_LIST) {
      const [shadow, shadowEdge, edge] = metalLayers(team);
      expect(shadow).toMatchObject({ d: team.emblem[0].d, dx: SHADOW, dy: SHADOW });
      expect(shadowEdge).toMatchObject({ d: team.emblem[0].d, dx: SHADOW, dy: SHADOW, width: EDGE, join: "miter" });
      expect(edge).toMatchObject({ d: team.emblem[0].d, width: EDGE, join: "miter" });
    }
  });

  it("gives Aegis a domed plate with scratches, and Vanguard rivets and cogs", () => {
    const plate = aegis.emblem[1].d;
    const aegisLayers = metalLayers(aegis);
    expect(
      aegisLayers.some((layer) => layer.d === plate && typeof layer.paint !== "string" && "radial" in layer.paint)
    ).toBe(true);
    expect(aegisLayers.filter((layer) => layer.width && layer.clips?.[0]?.d === plate).length).toBeGreaterThanOrEqual(
      2
    );
    const vanguardLayers = metalLayers(vanguard);
    const cogs = new Set(vanguardLayers.filter((layer) => layer.d.split("L").length > 30).map((layer) => layer.d));
    expect(cogs.size).toBe(3);
    // Each rivet and each hub is a small dome with a rim
    expect(vanguardLayers.filter((layer) => layer.width === 0.18).length).toBe(6 + 3 + 3);
  });

  it("draws a cog with as many teeth as asked", () => {
    expect(cog(0, 0, 2, 1.5, 9).split("L")).toHaveLength(9 * 4);
  });
});
