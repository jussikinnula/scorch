import { describe, expect, it } from "vitest";

import { TANK_TYPES, TankType } from "../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS } from "../shared/sim/field";
import { MIDDLE_BARREL, SIDE_BARRELS } from "../shared/sim/shots";
import { around, bodyFacing, Circle, inside, lightPart, planFacing, rounded, TANK_PLANS, TANK_SHAPES } from "./tanks";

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
  it("are a row of cells for each pixel of the field, the box of the type, each with a body", () => {
    for (const type of TANK_TYPES) {
      const rows = TANK_PLANS[type];
      expect(rows).toHaveLength(TANK_HEIGHT);
      for (const row of rows) expect(row).toMatch(new RegExp(`^[#o.]{${TANK_WIDTHS[type]}}$`));
      expect(rows.join("")).toContain("#");
    }
  });

  it("reach the top of the box under the middle, where the barrel turns", () => {
    for (const type of TANK_TYPES) {
      const top = TANK_PLANS[type][0];
      const middle = top.length / 2;
      expect(top.slice(middle - 1, middle + 1), type).toBe("##");
    }
  });

  it("fill the box where they are hit, from side to side and from the ground to the top", () => {
    for (const type of TANK_TYPES) {
      const rows = TANK_PLANS[type];
      expect(rows[0], type).toContain("#");
      expect(rows[rows.length - 1].replace(/\./g, "").length, type).toBeGreaterThan(0);
      expect(
        rows.some((row) => row[0] !== "."),
        type
      ).toBe(true);
      expect(
        rows.some((row) => row[row.length - 1] !== "."),
        type
      ).toBe(true);
    }
  });
});

describe("what the tanks run on", () => {
  it("is a track along the ground under a tracked tank, wheels with the sky between them under the armoured car", () => {
    const ground = (type: TankType) => TANK_PLANS[type][TANK_HEIGHT - 1];
    for (const type of ["tank", "heavy", "triple"] as const) expect(ground(type), type).toMatch(/^\.{0,4}o+\.{0,4}$/);
    // Four wheels, each touching the ground on its own
    expect(ground("car").match(/o+/g)).toHaveLength(4);
    // A track at the back and a wheel at the front
    expect(ground("halftrack").match(/o+/g)).toHaveLength(2);
    expect(ground("halftrack").indexOf("o")).toBeLessThan(TANK_WIDTHS.halftrack / 4);
  });

  it("has its wheels spaced evenly, none over another", () => {
    // The wheels of a track, or those of the car; the front wheel of the half-track is apart from its track
    const rows: [TankType, Circle[]][] = [
      ["tank", TANK_SHAPES.tank.wheels],
      ["heavy", TANK_SHAPES.heavy.wheels],
      ["car", TANK_SHAPES.car.wheels],
      ["halftrack", TANK_SHAPES.halftrack.wheels.slice(0, -1)],
      ["triple", TANK_SHAPES.triple.wheels]
    ];
    for (const [type, wheels] of rows) {
      const step = wheels[1][0] - wheels[0][0];
      for (let i = 1; i < wheels.length; i++) {
        const [x, , r] = wheels[i];
        const [before, , rBefore] = wheels[i - 1];
        expect(x - before, `${type} ${i}`).toBeCloseTo(step, 6);
        expect(r + rBefore, `${type} ${i}`).toBeLessThan(step);
      }
    }
  });
});

describe("the outlines", () => {
  it("round a corner off along a curve, as far along its sides as asked, and keep a sharp one", () => {
    const square = rounded([
      [0, 0, 1],
      [4, 0],
      [4, 4],
      [0, 4]
    ]);
    expect(square[0]).toEqual([0, 1]);
    expect(square[4]).toEqual([1, 0]);
    // The middle of the curve is inside the corner, half way to the line between its ends
    expect(square[2][0]).toBeCloseTo(0.25);
    expect(square[2][1]).toBeCloseTo(0.25);
    expect(square.slice(5)).toEqual([
      [4, 0],
      [4, 4],
      [0, 4]
    ]);
  });

  it("go tight around the wheels of a track, with each wheel inside", () => {
    const wheels: Circle[] = [
      [2, 9, 1],
      [6, 10, 2],
      [12, 10, 2],
      [16, 8, 1.2]
    ];
    const band = around(wheels, 0.5);
    for (const [x, y, r] of wheels) {
      for (const [dx, dy] of [
        [0, 0],
        [r, 0],
        [-r, 0],
        [0, r],
        [0, -r]
      ])
        expect(inside(band, x + dx, y + dy), `${x + dx}, ${y + dy}`).toBe(true);
    }
    // The bottom of the band runs straight under the two large wheels
    expect(inside(band, 9, 12.4)).toBe(true);
    expect(inside(band, 9, 12.6)).toBe(false);
    expect(inside(band, 9, 7.4)).toBe(true);
  });
});

describe("a barrel on its tank", () => {
  it("turns on the body of every type, facing either way, and does not float over it", () => {
    for (const type of TANK_TYPES) {
      for (const angle of [30, 90, 150]) {
        const loops = bodyFacing(type, angle);
        for (const barrel of type === "triple" ? [...SIDE_BARRELS, MIDDLE_BARREL] : [MIDDLE_BARREL]) {
          // A pixel under its root, well within the reach of the round end of the tube, is body
          const [x, y] = [TANK_WIDTHS[type] / 2 + barrel.dx, 1];
          expect(
            loops.some((loop) => inside(loop, x, y)),
            `${type} at ${angle}°, ${barrel.dx}`
          ).toBe(true);
        }
      }
    }
  });

  it("is on a body that is mirrored when the tank faces left", () => {
    for (const type of TANK_TYPES) {
      const [right, left] = [bodyFacing(type, 60), bodyFacing(type, 120)];
      for (let y = 0.5; y < TANK_HEIGHT; y++)
        for (let x = 0.5; x < TANK_WIDTHS[type]; x++)
          expect(left.some((loop) => inside(loop, TANK_WIDTHS[type] - x, y))).toBe(
            right.some((loop) => inside(loop, x, y))
          );
    }
  });
});
