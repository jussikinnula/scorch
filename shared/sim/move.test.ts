// @vitest-environment node
import { describe, expect, it } from "vitest";

import { FieldState, TankState } from "../protocol";
import { TANK_WIDTH } from "./field";
import { applyMove, fallDamage, MAX_CLIMB, MAX_DROP, MOVE_STEP, planMove } from "./move";

const HEIGHT = 400;

/** A field whose ground is at the given height on each column, with a tank standing on it at x. */
function fieldOf(ground: (x: number) => number, x: number, width = 300): { field: FieldState; tank: TankState } {
  const terrain = Array.from({ length: width }, (_, column) => [ground(column), HEIGHT]);
  const tank: TankState = { id: 0, x, y: ground(x), angle: 90, power: 500, energy: 100, shield: 0, shieldMax: 0 };
  return { field: { width, height: HEIGHT, terrain, tanks: [tank], wind: 0, walls: "none" }, tank };
}

describe("moving a tank with fuel", () => {
  it("takes a unit of fuel for a step on level ground, a pixel of the original", () => {
    const { field, tank } = fieldOf(() => 300, 100);
    expect(planMove(field, tank, 1)).toEqual({ x: 100 + MOVE_STEP, y: 300, cost: 1, fall: 0 });
    expect(planMove(field, tank, -1)).toEqual({ x: 100 - MOVE_STEP, y: 300, cost: 1, fall: 0 });
  });

  it("takes a unit more for each pixel of the original that the tank climbs, as measured", () => {
    // Three pixels of the original up in a step took four units
    const { field, tank } = fieldOf((x) => (x > 100 ? 300 - MAX_CLIMB : 300), 100);
    expect(planMove(field, tank, 1)).toEqual({ x: 100 + MOVE_STEP, y: 300 - MAX_CLIMB, cost: 4, fall: 0 });
    // Down it is a step as any other
    expect(planMove(field, tank, -1)?.cost).toBe(1);
  });

  it("does not climb a step higher than three pixels of the original", () => {
    const { field, tank } = fieldOf((x) => (x > 100 ? 300 - MAX_CLIMB - 1 : 300), 100);
    expect(planMove(field, tank, 1)).toBeNull();
    // A wall does not let it through either
    const wall = fieldOf((x) => (x > 100 ? 100 : 300), 100);
    expect(planMove(wall.field, wall.tank, 1)).toBeNull();
  });

  it("goes down a step of three pixels of the original, as measured", () => {
    const { field, tank } = fieldOf((x) => (x > 100 ? 300 + MAX_DROP : 300), 100);
    expect(planMove(field, tank, 1)).toEqual({ x: 100 + MOVE_STEP, y: 300 + MAX_DROP, cost: 1, fall: 0 });
  });

  it("slips down a steeper step, slides on while the ground goes down, and falls where it stops", () => {
    // A slope four pixels down for each pixel to the right, from x 100 to 140, and level after it
    const ground = (x: number) => (x <= 100 ? 200 : Math.min(200 + (x - 100) * 4, 360));
    const { field, tank } = fieldOf(ground, 100);
    const step = planMove(field, tank, 1)!;
    expect(step.cost).toBe(1);
    expect(step.x).toBe(140);
    expect(step.y).toBe(200);
    expect(step.fall).toBe(160);
  });

  it("stops at the ends of the field", () => {
    const { field, tank } = fieldOf(() => 300, TANK_WIDTH / 2 + 1);
    expect(planMove(field, tank, -1)).toBeNull();
    expect(planMove(field, tank, 1)).not.toBeNull();
    const right = fieldOf(() => 300, 300 - 1 - TANK_WIDTH / 2 - 1);
    expect(planMove(right.field, right.tank, 1)).toBeNull();
  });

  it("changes nothing until the step is made", () => {
    const { field, tank } = fieldOf(() => 300, 100);
    planMove(field, tank, 1);
    expect([tank.x, tank.y]).toEqual([100, 300]);
    applyMove(tank, planMove(field, tank, 1)!, 0);
    expect([tank.x, tank.y]).toEqual([100 + MOVE_STEP, 300]);
  });

  it("hurts a tank that falls, as a fall with the ground does, unless a parachute opens", () => {
    const { tank } = fieldOf(() => 300, 100);
    const slip = { x: 120, y: 200, cost: 1, fall: 60 };
    expect(applyMove(tank, slip, 0)).toEqual({ hurt: fallDamage(60), parachute: false });
    expect(tank).toMatchObject({ x: 120, y: 260, energy: 100 - fallDamage(60) });

    const other = fieldOf(() => 300, 100).tank;
    expect(applyMove(other, slip, 1)).toEqual({ hurt: 0, parachute: true });
    expect(other.energy).toBe(100);

    // A small fall is not worth a parachute
    const small = fieldOf(() => 300, 100).tank;
    expect(applyMove(small, { x: 120, y: 200, cost: 1, fall: 8 }, 1)).toEqual({ hurt: 4, parachute: false });
  });

  it("destroys a tank that falls far enough, and it cannot fire harder than its energy allows", () => {
    const { tank } = fieldOf(() => 300, 100);
    applyMove(tank, { x: 120, y: 0, cost: 1, fall: 380 }, 0);
    expect(tank.energy).toBe(0);
    expect(tank.power).toBe(0);
  });
});
