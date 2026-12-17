import { describe, expect, it } from "vitest";

import { TANK_TYPES, TankState } from "../../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS } from "../../shared/sim/field";
import { DEATH_BEAM_TIME } from "../../shared/sim/shots";
import {
  arcLevel,
  ArcLook,
  ARCS_TIME,
  arcsOf,
  calmLevel,
  FIERCE_TIME,
  followStruck,
  Stage,
  struckBy
} from "./electric";
import { beamAt, frayedStrands } from "./plasmaBeam";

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

  it("is followed once for each bolt, until its arcs are over, and a Laser does not count", () => {
    const seen = new WeakSet<object>();
    const tanks = [tank(1, 100)];
    const beams = [bolt(100, 300 - TANK_HEIGHT), { x2: 100, y2: 300 - TANK_HEIGHT, at: 1000 }];
    const first = followStruck([], seen, beams, tanks, 1010);
    expect(first).toEqual([{ id: 1, x: 100, at: 1000 }]);
    expect(followStruck(first, seen, beams, tanks, 1400)).toHaveLength(1);
    expect(followStruck(first, seen, beams, tanks, 1000 + FIERCE_TIME)).toHaveLength(0);
  });

  it("crackles for about a second and dies away, and one that is destroyed crackles ever harder", () => {
    expect(arcLevel(0)).toBe(0);
    expect(arcLevel(110)).toBeGreaterThan(0.9);
    expect(arcLevel(900)).toBeLessThan(0.5);
    expect(arcLevel(ARCS_TIME)).toBe(0);
    expect(arcLevel(1150, true)).toBeGreaterThan(arcLevel(600, true));
  });

  it("glows in one slow pulse when less motion is asked for", () => {
    const levels = Array.from({ length: ARCS_TIME }, (_, age) => calmLevel(age));
    const turns = levels.filter((level, i) => i > 1 && (level - levels[i - 1]) * (levels[i - 1] - levels[i - 2]) < 0);
    expect(turns.length).toBeLessThanOrEqual(1);
    expect(Math.max(...levels)).toBeGreaterThan(0.9);
  });

  it("has the same arcs on every screen, near the tank, for every type and look", () => {
    for (const type of TANK_TYPES) {
      const stage: Stage = { tank: tank(1, 100), type, ground: () => 300 };
      for (const look of ["fine", "ground", "leap", "glow"] as ArcLook[]) {
        const arcs = arcsOf(look, stage, { id: 1, x: 104 }, 130);
        expect(arcs.length).toBeGreaterThan(0);
        expect(arcsOf(look, stage, { id: 1, x: 104 }, 130)).toEqual(arcs);
        for (const { x, y } of arcs.flatMap(({ points }) => points)) {
          expect(Math.abs(x - 100)).toBeLessThan(60);
          expect(y).toBeGreaterThan(240);
          expect(y).toBeLessThan(303);
        }
      }
    }
  });
});

describe("the blue beam (issue 376)", () => {
  it("comes from the top down, burns and thins before it is out, for as long as the rules say", () => {
    expect(beamAt(30).down).toBeLessThan(0.3);
    expect(beamAt(200).down).toBe(1);
    expect(beamAt(1000)).toMatchObject({ down: 1, level: 1 });
    expect(beamAt(DEATH_BEAM_TIME - 60).wide).toBeLessThan(0.3);
    expect(beamAt(DEATH_BEAM_TIME).level).toBe(0);
  });

  it("only fades in and out when less motion is asked for", () => {
    expect(beamAt(30, true)).toMatchObject({ down: 1, wide: 1 });
    expect(beamAt(30, true).level).toBeLessThan(0.1);
    expect(beamAt(1000, true)).toMatchObject({ down: 1, wide: 1, level: 1 });
  });

  it("holds its strands in the shaft where it goes through the dirt, and no arc leaps out of it there", () => {
    const far = (held: number) => {
      const { behind, before } = frayedStrands(0.5, 400, 1, 1, 7, () => held);
      return Math.max(...[...behind, ...before].flatMap(({ points }) => points.map(({ x }) => Math.abs(x))));
    };
    expect(far(0.6)).toBeLessThan(14);
    expect(far(1)).toBeGreaterThan(far(0.6));
  });
});
