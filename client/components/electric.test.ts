import { describe, expect, it } from "vitest";

import { TANK_TYPES, TankState } from "../../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS } from "../../shared/sim/field";
import { arcLevel, ARCS_TIME, arcsOf, calmLevel, followStruck, Stage, struckBy } from "./electric";
import { LEADER } from "./storm";

const tank = (id: number, x: number, y = 300): TankState => ({
  id,
  x,
  y,
  angle: 50,
  power: 500,
  energy: 92,
  shield: 0,
  shieldMax: 0,
  width: TANK_WIDTHS.tank
});
const bolt = (x: number, y: number, at = 1000) => ({ x2: x, y2: y, at, lightning: true });

describe("a tank that lightning strikes (issue 377)", () => {
  it("is told from where the bolt ends: on the top of a tank, and not beside or under it", () => {
    const tanks = [tank(1, 100), tank(2, 200, 340)];
    expect(struckBy(bolt(110, 300 - TANK_HEIGHT), tanks)?.id).toBe(1);
    expect(struckBy(bolt(200, 340 - TANK_HEIGHT), tanks)?.id).toBe(2);
    expect(struckBy(bolt(150, 320), tanks)).toBeUndefined();
    expect(struckBy(bolt(200, 300 - TANK_HEIGHT), tanks)).toBeUndefined();
  });

  it("is followed once for each bolt, until its light is gone, and a Laser does not count", () => {
    const seen = new WeakSet<object>();
    const tanks = [tank(1, 100)];
    const beams = [bolt(100, 300 - TANK_HEIGHT), { x2: 100, y2: 300 - TANK_HEIGHT, at: 1000 }];
    const first = followStruck([], seen, beams, tanks, 1010);
    expect(first).toEqual([{ id: 1, x: 100, at: 1000 }]);
    expect(followStruck(first, seen, beams, tanks, 1400)).toHaveLength(1);
    expect(followStruck(first, seen, beams, tanks, 1000 + ARCS_TIME)).toHaveLength(0);
  });

  it("crackles from the bright stroke of the bolt on, for about a second, and dies away", () => {
    expect(arcLevel(LEADER - 1)).toBe(0);
    expect(arcLevel(LEADER + 10)).toBeGreaterThan(0.9);
    expect(arcLevel(900)).toBeLessThan(0.5);
    expect(arcLevel(ARCS_TIME)).toBe(0);
  });

  it("glows in one slow pulse when less motion is asked for", () => {
    const levels = Array.from({ length: ARCS_TIME }, (_, age) => calmLevel(age));
    const turns = levels.filter((level, i) => i > 1 && (level - levels[i - 1]) * (levels[i - 1] - levels[i - 2]) < 0);
    expect(turns.length).toBeLessThanOrEqual(1);
    expect(Math.max(...levels)).toBeGreaterThan(0.9);
  });

  it("has the same arcs on every screen, near the tank, for every type", () => {
    for (const type of TANK_TYPES) {
      const stage: Stage = { tank: tank(1, 100), type };
      const arcs = arcsOf(stage, { id: 1, x: 104 }, 130);
      expect(arcs.length).toBeGreaterThan(0);
      expect(arcsOf(stage, { id: 1, x: 104 }, 130)).toEqual(arcs);
      for (const { x, y } of arcs.flatMap(({ points }) => points)) {
        expect(Math.abs(x - 100)).toBeLessThan(45);
        expect(y).toBeGreaterThan(250);
        expect(y).toBeLessThan(310);
      }
    }
  });

  it("has arcs along the ring of its shield too, clear of its line, and all on the tank where no ring is in the air", () => {
    const middle = { x: 100, y: 292 };
    const ring = { middle, radius: 30, arcs: [{ from: -Math.PI, to: 0 }] };
    const off = ({ x, y }: { x: number; y: number }) => Math.abs(Math.hypot(x - middle.x, y - middle.y) - ring.radius);
    const linesOf = (stage: Stage) => [130, 180, 230, 280].flatMap((age) => arcsOf(stage, { id: 1, x: 104 }, age));
    const onRing = { tank: tank(1, 100), type: "tank" as const, ring };
    const lines = linesOf(onRing);
    // An arc on the ring begins and ends on it, and bows away from it between
    const ringed = lines.filter(({ points }) => off(points[0]) < 0.01 && off(points[points.length - 1]) < 0.01);
    expect(ringed.length).toBeGreaterThan(lines.length / 4);
    expect(ringed.length).toBeLessThan(lines.length);
    for (const { points } of ringed) expect(Math.max(...points.map(off))).toBeGreaterThan(2);
    // A shield that is all in the dirt has no ring to run along
    const buried = { ...onRing, ring: { ...ring, arcs: [] } };
    expect(linesOf(buried).length).toBeGreaterThan(0);
    expect(linesOf(buried).filter(({ points }) => off(points[0]) < 0.01)).toHaveLength(0);
  });
});
