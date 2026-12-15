import { describe, expect, it } from "vitest";

import { TANK_TYPES } from "../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS } from "../shared/sim/field";
import { MIDDLE_BARREL, SIDE_BARRELS } from "../shared/sim/shots";
import { lightPart, outlines, planFacing, smooth, TANK_PLANS } from "./tanks";

describe("lightPart", () => {
  it("is a lighter, solid shade of the colour", () => {
    expect(lightPart("#000000")).toBe("rgb(97, 97, 97)");
    expect(lightPart("#ffffff")).toBe("rgb(255, 255, 255)");
  });
});

describe("planFacing", () => {
  it("faces the way its barrel points, as the original turns its icons", () => {
    expect(planFacing("tank", 60)).toEqual(TANK_PLANS.tank);
    expect(planFacing("tank", 90)).toEqual(TANK_PLANS.tank);
    expect(planFacing("tank", 120)).toEqual(TANK_PLANS.tank.map((row) => [...row].reverse().join("")));
  });
});

describe("the pictures of the tanks", () => {
  it("are whole rows of the same length, each with a body", () => {
    for (const type of TANK_TYPES) {
      const rows = TANK_PLANS[type];
      for (const row of rows) expect(row).toMatch(new RegExp(`^[#o.]{${rows[0].length}}$`));
      expect(rows.join("")).toContain("#");
    }
  });

  it("reach the top of the box under the middle, where the barrel turns, or next to it", () => {
    for (const type of TANK_TYPES) {
      const top = TANK_PLANS[type][0];
      const middle = Math.floor(top.length / 2);
      expect(top.slice(middle - 2, middle + 2)).toContain("#");
    }
  });
});

describe("outlines", () => {
  it("go around the cells of a kind, one for each part that is not joined along a side", () => {
    expect(outlines(["##", "##"])).toEqual([
      [
        [0, 0],
        [1, 0],
        [2, 0],
        [2, 1],
        [2, 2],
        [1, 2],
        [0, 2],
        [0, 1]
      ]
    ]);
    // Two cells that meet only at a corner are two outlines, and wheels are not body
    expect(outlines(["#.", ".#"])).toHaveLength(2);
    expect(outlines(["o#o"])).toHaveLength(1);
    expect(outlines(["o#o"], "o")).toHaveLength(2);
  });

  it("are made smooth: a stair of single pixels becomes a slope, a long side keeps nearly all of its length", () => {
    const [stair] = outlines(["#..", "##.", "###"]).map(smooth);
    // The steps are cut to the middles of their sides, which lie on one slope
    for (const [x, y] of [
      [1, 0.5],
      [1.5, 1],
      [2, 1.5]
    ]) {
      expect(stair.some(([px, py]) => Math.hypot(px - x, py - y) < 0.2)).toBe(true);
    }
    for (const [x, y] of stair) expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
    const [block] = outlines(["####"]).map(smooth);
    const xs = block.map(([x]) => x);
    expect(Math.min(...xs)).toBe(0);
    expect(Math.max(...xs)).toBe(4);
    const tops = block.filter(([, y]) => y === 0).map(([x]) => x);
    expect(Math.max(...tops) - Math.min(...tops)).toBeGreaterThan(3.4);
  });
});

describe("a barrel on its tank", () => {
  /** Whether a point is inside the outlines, counted by the crossings of a line from it to the right. */
  function inside(loops: [number, number][][], x: number, y: number) {
    let crossings = 0;
    for (const loop of loops) {
      loop.forEach(([x1, y1], i) => {
        const [x2, y2] = loop[(i + 1) % loop.length];
        if (y1 > y !== y2 > y && x < x1 + ((x2 - x1) * (y - y1)) / (y2 - y1)) crossings++;
      });
    }
    return crossings % 2 === 1;
  }

  it("turns on the body of every type, facing either way, and does not float over it", () => {
    for (const type of TANK_TYPES) {
      for (const angle of [30, 90, 150]) {
        const rows = planFacing(type, angle);
        const [width, height] = [TANK_WIDTHS[type] / rows[0].length, TANK_HEIGHT / rows.length];
        // The smooth outline in pixels of the field, with the middle of the bottom of the tank at (0, 0)
        const loops = outlines(rows)
          .map(smooth)
          .map((loop) =>
            loop.map(([column, row]): [number, number] => [
              -TANK_WIDTHS[type] / 2 + column * width,
              row * height - TANK_HEIGHT
            ])
          );
        for (const barrel of type === "triple" ? [...SIDE_BARRELS, MIDDLE_BARREL] : [MIDDLE_BARREL]) {
          // A pixel under its root, well within the reach of the round end of the tube, is body
          expect(inside(loops, barrel.dx, -TANK_HEIGHT + 1), `${type} at ${angle}°, ${barrel.dx}`).toBe(true);
        }
      }
    }
  });
});
