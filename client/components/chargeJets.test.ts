import { describe, expect, it } from "vitest";

import type { FieldState, TankState } from "../../shared/protocol";
import { FIELD_HEIGHT, FIELD_WIDTH } from "../../shared/sim/field";
import { launch, ShotEvent, stepShots } from "../../shared/sim/shots";
import type { TerrainOp } from "../../shared/sim/terrain";
import {
  CHARGE_LOOK,
  CHARGE_LOOKS,
  crumbSpray,
  followCharges,
  hoseClods,
  isCharge,
  sizeOf,
  streaksOf,
  Wedge,
  wedgeFrom,
  wedgePuffs
} from "./chargeJets";

/** A tank on flat ground at 600, its turret at an angle, and one more far away. */
function flat(angle: number, extraDirt = false): FieldState {
  const tank = (id: number, x: number): TankState => ({
    id,
    x,
    y: 600,
    angle,
    power: 500,
    energy: 100,
    shield: 0,
    shieldMax: 0
  });
  return {
    width: FIELD_WIDTH,
    height: FIELD_HEIGHT,
    terrain: Array.from({ length: FIELD_WIDTH }, () => [600, FIELD_HEIGHT]),
    tanks: [tank(0, 300), tank(1, 900)],
    wind: 0,
    walls: "none",
    ...(extraDirt ? { extraDirt: true } : {})
  };
}

/** A charge goes off as the game makes it: what is told of it, and the changes of the terrain told after it. */
function fire(weapon: string, angle: number, extraDirt = false) {
  const field = flat(angle, extraDirt);
  const shot = launch(field.tanks[0], 1, weapon);
  const { events } = stepShots(field, [shot]);
  const explosion = events.find((event) => event.event === "explode") as Extract<ShotEvent, { event: "explode" }>;
  const changes = events.flatMap((event) => (event.event === "terrain" ? event.ops : [])) as TerrainOp[];
  return { shot, explosion, changes };
}

const blast = CHARGE_LOOKS[CHARGE_LOOK];

describe("the wedge of a charge (issue 454)", () => {
  it("is read from the circles the simulation carves: the way the turret points, and as far as the weapon reaches", () => {
    for (const angle of [0, 35, 90, 150]) {
      for (const [weapon, reach] of [
        ["riot-charge", 72],
        ["riot-blast", 120]
      ] as const) {
        const { shot, explosion, changes } = fire(weapon, angle);
        const wedge = wedgeFrom(explosion, changes)!;
        // The canvas has y down: an angle up from the ground is a negative direction
        expect(wedge.direction).toBeCloseTo((-angle * Math.PI) / 180, 1);
        expect(wedge.x).toBe(Math.round(shot.x));
        expect(wedge.near).toBe(0);
        expect(wedge.dirt).toBe(false);
        expect(Math.abs(wedge.reach - reach)).toBeLessThan(3);
      }
    }
    expect(wedgeFrom(fire("riot-blast", 0).explosion, []) === null).toBe(true);
    expect(wedgeFrom({ x: 300, y: 590, weapon: "missile" }, fire("riot-blast", 0).changes)).toBeNull();
  });

  it("of a Dirt Charge is the dirt it throws, a little away from the turret, and further with Extra Dirt", () => {
    const { explosion, changes } = fire("dirt-charge", 30);
    const wedge = wedgeFrom(explosion, changes)!;
    expect(wedge.dirt).toBe(true);
    expect(wedge.near).toBeGreaterThan(20);
    expect(wedge.direction).toBeCloseTo((-30 * Math.PI) / 180, 1);
    const more = fire("dirt-charge", 30, true);
    expect(wedgeFrom(more.explosion, more.changes)!.reach).toBeGreaterThan(wedge.reach * 1.3);
  });

  it("is only of the charges", () => {
    for (const weapon of ["riot-charge", "riot-blast", "dirt-charge"]) expect(isCharge(weapon)).toBe(true);
    for (const weapon of ["riot-bomb", "missile", "digger", "dirt-ball"]) expect(isCharge(weapon)).toBe(false);
  });
});

describe("a charge as it is followed", () => {
  const wedge: Wedge = { x: 300, y: 590, direction: -0.5, spread: 0.5, near: 0, reach: 72, dirt: false };

  it("begins once its wedge is told, once, and is let go when it is over", () => {
    const seen = new WeakSet<object>();
    const charge: { at: number; wedge?: Wedge } = { at: 1000 };
    expect(followCharges([], seen, [charge], { blown: 1 }, 1000)).toEqual([]);
    charge.wedge = wedge;
    let sources = followCharges([], seen, [charge], { blown: 2 }, 1010);
    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatchObject({ wedge, start: 1000, blown: 2 });
    sources = followCharges(sources, seen, [charge], { blown: 3 }, 1100);
    expect(sources).toHaveLength(1);
    expect(sources[0].blown).toBe(2);
    expect(followCharges(sources, seen, [charge], { blown: 9 }, 1000 + 10000)).toEqual([]);
  });
});

describe("the jet of a charge", () => {
  const riot = (reach = 72): Wedge => ({
    x: 300,
    y: 590,
    direction: -0.6,
    spread: Math.PI / 6,
    near: 0,
    reach,
    dirt: false
  });
  const dirt: Wedge = { x: 300, y: 590, direction: -0.5, spread: Math.PI / 6, near: 24, reach: 120, dirt: true };
  const angleOf = (wedge: Wedge, x: number, y: number) =>
    Math.abs(
      Math.atan2(
        Math.sin(Math.atan2(y - wedge.y, x - wedge.x) - wedge.direction),
        Math.cos(Math.atan2(y - wedge.y, x - wedge.x) - wedge.direction)
      )
    );

  it("blows its dust out along the wedge, not over the turret where a buried tank is", () => {
    const wedge = riot();
    const puffs = wedgePuffs(wedge, blast, 0.3, 0, 2);
    expect(puffs.length).toBeGreaterThan(3);
    for (const puff of puffs) {
      expect(angleOf(wedge, puff.x, puff.y)).toBeLessThan(wedge.spread * 1.6);
      expect(Math.hypot(puff.x - wedge.x, puff.y - wedge.y)).toBeGreaterThan(wedge.reach * 0.2);
    }
    // It thins and is gone
    expect(wedgePuffs(wedge, blast, blast.linger * 1.4, 0, 2)).toEqual([]);
  });

  it("is larger for a Riot Blast than for a Riot Charge, and a Dirt Charge raises only a little dust", () => {
    expect(sizeOf(riot(120))).toBeGreaterThan(sizeOf(riot(72)) * 1.5);
    const count = (wedge: Wedge) => wedgePuffs(wedge, blast, 0.2, 0, 2).length;
    expect(count(riot(120))).toBeGreaterThan(count(riot(72)));
    expect(count(dirt)).toBeLessThan(count(riot(120)));
    expect(crumbSpray(dirt, blast).strength).toBeLessThan(crumbSpray(riot(), blast).strength);
  });

  it("of a Dirt Charge throws its clods from the turret into the wedge, where they end", () => {
    const seen = [0.02, 0.06, 0.1, 0.15, 0.2, 0.25].flatMap((t) => hoseClods(dirt, blast, t));
    expect(seen.length).toBeGreaterThan(20);
    for (const clod of seen) {
      expect(angleOf(dirt, clod.x, clod.y)).toBeLessThan(dirt.spread * 1.3);
      expect(Math.hypot(clod.x - dirt.x, clod.y - dirt.y)).toBeLessThan(dirt.reach * 1.05);
    }
    // All have landed in a moment, and a riot charge throws none
    expect(hoseClods(dirt, blast, 1)).toEqual([]);
    expect(hoseClods(riot(), blast, 0.1)).toEqual([]);
  });

  it("shoots its streaks out along the wedge, and they fade", () => {
    const look = CHARGE_LOOKS.find((one) => one.streaks > 0)!;
    const wedge = riot();
    const streaks = streaksOf(wedge, look, 0.08);
    expect(streaks.length).toBeGreaterThan(10);
    for (const streak of streaks) expect(angleOf(wedge, streak.x1, streak.y1)).toBeLessThan(wedge.spread * 1.01);
    expect(streaksOf(wedge, look, 1)).toEqual([]);
  });

  it("is calm with less motion: no clods or streaks, and dust that stands still", () => {
    const look = CHARGE_LOOKS.find((one) => one.streaks > 0)!;
    expect(hoseClods(dirt, blast, 0.1, true)).toEqual([]);
    expect(streaksOf(riot(), look, 0.08, true)).toEqual([]);
    const [early, late] = [0.2, 0.5].map((t) => wedgePuffs(riot(), blast, t, 0, 2, true));
    expect(early.length).toBeGreaterThan(0);
    expect(late.map(({ x, y }) => [x, y])).toEqual(early.map(({ x, y }) => [x, y]));
  });

  it("draws fewer at a lower quality, and the same on every screen", () => {
    expect(hoseClods(dirt, blast, 0.1, false, 0.4).length).toBeLessThan(hoseClods(dirt, blast, 0.1).length);
    expect(wedgePuffs(riot(), blast, 0.2, 0, 2, false, 0.4).length).toBeLessThan(
      wedgePuffs(riot(), blast, 0.2, 0, 2).length
    );
    expect(wedgePuffs(riot(), blast, 0.3, 1, 2)).toEqual(wedgePuffs(riot(), blast, 0.3, 1, 2));
    expect(hoseClods(dirt, blast, 0.1)).toEqual(hoseClods(dirt, blast, 0.1));
  });

  it("has the look as it was to compare, and a jet in the game", () => {
    expect(CHARGE_LOOKS[0]).toMatchObject({ name: "0 · Now", ball: true });
    expect(blast.ball).toBeFalsy();
  });
});
