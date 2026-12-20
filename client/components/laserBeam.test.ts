import { describe, expect, it } from "vitest";

import type { TankState } from "../../shared/protocol";
import { TANK_HEIGHT } from "../../shared/sim/field";
import {
  BEAM_TIME,
  dirtCrossings,
  dirtHeat,
  LASER_LINGER,
  LASER_LOOK,
  LASER_LOOKS,
  laserAt,
  laserLength,
  tanksCrossed
} from "./laserBeam";

const tank = (id: number, x: number, y: number) => ({ id, x, y, width: 28, energy: 100 }) as TankState;

describe("the beam of a Laser (issue 460)", () => {
  it("is shown for as long as before, and is gone at its end, whatever its look", () => {
    expect(BEAM_TIME).toBe(450);
    for (const soft of [false, true]) {
      expect(laserAt(BEAM_TIME - 1, soft).level).toBeGreaterThan(0);
      expect(laserAt(BEAM_TIME, soft).level).toBe(0);
      expect(laserAt(-1, soft).level).toBe(0);
    }
  });

  it("shoots out from the turret, and thins before it goes out", () => {
    expect(laserAt(10).reach).toBeLessThan(0.5);
    expect(laserAt(100).reach).toBe(1);
    expect(laserAt(BEAM_TIME - 30).wide).toBeLessThan(0.1);
    // No flash: it is never much wider than it burns
    for (let age = 0; age < BEAM_TIME; age += 5) expect(laserAt(age).wide).toBeLessThan(1.25);
  });

  it("is all there at once and fades steadily when less motion is asked for", () => {
    expect(laserAt(1, true).reach).toBe(1);
    const levels = [100, 200, 300, 400].map((age) => laserAt(age, true).level);
    for (let i = 1; i < levels.length; i++) expect(levels[i]).toBeLessThan(levels[i - 1]);
    expect(laserAt(200, true).wide).toBe(1);
  });

  it("leaves the dirt glowing for a moment after it, and then nothing", () => {
    expect(dirtHeat(BEAM_TIME + 100)).toBeGreaterThan(0);
    expect(dirtHeat(BEAM_TIME + LASER_LINGER)).toBe(0);
    expect(dirtHeat(BEAM_TIME + LASER_LINGER - 1, true)).toBeGreaterThanOrEqual(0);
  });

  it("is drawn only as far as the field, however far the simulation tells it to go", () => {
    const field = { width: 1000, height: 600 };
    expect(laserLength({ x1: 100, y1: 300, x2: 2000, y2: 300 }, field)).toBe(924);
    expect(laserLength({ x1: 100, y1: 300, x2: 100, y2: -1300 }, field)).toBe(324);
  });

  it("finds where it goes through the dirt", () => {
    // Dirt from 200 to 300 across, from the top at 100 down
    const terrain = Array.from({ length: 1000 }, (_, x) => (x >= 200 && x < 300 ? [100, 600] : [500, 600]));
    const parts = dirtCrossings({ x1: 100, y1: 300, x2: 2000, y2: 300 }, terrain, 900);
    expect(parts).toHaveLength(1);
    expect(parts[0][0]).toBeCloseTo(100, -1);
    expect(parts[0][1]).toBeCloseTo(200, -1);
  });

  it("finds the tanks it goes through, and not the one that fired it", () => {
    const tanks = [tank(0, 100, 300), tank(1, 500, 300 + TANK_HEIGHT / 2), tank(2, 700, 100)];
    const beam = { x1: 114, y1: 300, x2: 2000, y2: 300 };
    const crossed = tanksCrossed(beam, tanks, 900);
    expect(crossed.map(({ id }) => id)).toEqual([1]);
    expect(crossed[0].x).toBeCloseTo(500, 0);
  });

  it("is tried in several looks beside the look of before, one of them the game's", () => {
    expect(LASER_LOOKS[0].look.flat).toBe(true);
    expect(LASER_LOOKS.length).toBeGreaterThanOrEqual(4);
    expect(LASER_LOOKS.map(({ look }) => look)).toContain(LASER_LOOK);
    expect(LASER_LOOK.flat).toBeFalsy();
  });
});
