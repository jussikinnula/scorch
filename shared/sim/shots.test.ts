// @vitest-environment node
import { describe, expect, it } from "vitest";

import { DEFLECT_COST, REPEL_COST, REPEL_WIDTH } from "../accessories";
import { FieldState, SHOTS_INTERVAL, TankState } from "../protocol";
import { FIELD_HEIGHT, FIELD_WIDTH, SHIELD_RADIUS, TANK_HEIGHT, TANK_WIDTH, TANK_WIDTHS, TURRET_LENGTH } from "./field";
import {
  BABY_MISSILE_RADIUS,
  blastRadius,
  damageOnShield,
  damageTo,
  DEATH_BEAM,
  EXTRA_DIRT,
  DEATH_DELAY,
  DEATH_KINDS,
  deathKind,
  deathShot,
  DIRT_HOLD,
  DIG_HOLD,
  DIG_MEASURED,
  DIG_TIME,
  EXPLOSION_GROWTH,
  explosionTime,
  FUNKY_ASIDE,
  FUNKY_INSIDE,
  FUNKY_MODE,
  FUNKY_FURTHEST,
  FUNKY_PACE,
  funkyFlight,
  funkyRise,
  funkyCount,
  funkyAside,
  funkyUp,
  isFunkyLast,
  GRAVITY,
  borderOf,
  gravityOf,
  shieldHitCost,
  ROLLER_SPEED,
  ROLLER_TIME,
  launch,
  SANDHOG_HOLD,
  SIDE_BARRELS,
  WALL_BOUNCE,
  SCALE_FACTORS,
  Shot,
  ShotEvent,
  SPEED_PER_POWER,
  stepShots,
  STEPS_PER_SECOND,
  fallSeconds,
  TUNNEL_DEPTH,
  TUNNEL_SPEED,
  WIND_PER_UNIT,
  BURN_TIME,
  DEATH_BEAM_TIME
} from "./shots";
import {
  batteriesFor,
  findWeapon,
  FUNKY_BOMBS_LEAST,
  FUNKY_BOMBS_MOST,
  LEAP_FROG_RADII,
  MIRV_WARHEADS,
  TRIPLE_SPREAD,
  WEAPONS
} from "../weapons";
import { applyTerrainOp, carve, fill, flow, isDirt, SCORCH_REACH, settle, Terrain } from "./terrain";

/** A field of level ground at the given y, with the given tanks on it. */
const flatField = (ground: number, tanks: Partial<TankState>[] = []): FieldState => ({
  width: FIELD_WIDTH,
  height: FIELD_HEIGHT,
  terrain: Array.from({ length: FIELD_WIDTH }, () => [ground, FIELD_HEIGHT]),
  tanks: tanks.map((tank, id) => ({
    id,
    x: 100,
    y: ground,
    angle: 45,
    power: 500,
    energy: 100,
    shield: 0,
    shieldMax: 0,
    ...tank
  })),
  wind: 0,
  walls: "none"
});

/** Flies a projectile until it is gone or has exploded. */
const fly = (field: FieldState, shot: Shot, untilRest = false) => {
  let shots = [shot];
  let steps = 0;
  let highest = shot.y;
  const events = [];
  for (; shots.length > 0 && steps < 100000; steps++) {
    const result = stepShots(field, shots);
    if (result.shots[0]) highest = Math.min(highest, result.shots[0].y);
    events.push(...result.events);
    if (!untilRest && events.length > 0) return { steps, highest, events };
    shots = result.shots;
  }
  return { steps, highest, events };
};

/** Times of digging to try, as were offered on the trial page of issue 489, DIG_TIME among them. */
const DIG_TIMES_TRIED = [0.3, 0.4, 0.5, 0.6];

describe("the terrain", () => {
  const column = (terrain: Terrain, x: number) => terrain[x];

  it("knows where there is dirt", () => {
    const terrain = [[10, 20, 30, 40]];
    expect([5, 10, 19, 20, 25, 30, 39, 40].map((y) => isDirt(terrain, 0, y))).toEqual([
      false,
      true,
      true,
      false,
      false,
      true,
      true,
      false
    ]);
    expect(isDirt(terrain, 0.9, 15)).toBe(true);
    expect(isDirt(terrain, -1, 15)).toBe(false);
    expect(isDirt(terrain, 1, 15)).toBe(false);
  });

  it("loses the dirt inside a circle that is carved", () => {
    const terrain: Terrain = Array.from({ length: 21 }, () => [0, 100]);
    carve(terrain, 10, 50, 5);
    expect(column(terrain, 10)).toEqual([0, 45, 56, 100]);
    expect(column(terrain, 5)).toEqual([0, 50, 51, 100]);
    expect(column(terrain, 15)).toEqual([0, 50, 51, 100]);
    expect(column(terrain, 4)).toEqual([0, 100]);
    // The circle is a circle: three pixels from the middle it is four high each way
    expect(column(terrain, 13)).toEqual([0, 46, 55, 100]);
  });

  it("is carved at its surface and at the edge of the field", () => {
    const terrain: Terrain = Array.from({ length: 10 }, () => [50, 100]);
    carve(terrain, 0, 50, 3);
    expect(column(terrain, 0)).toEqual([54, 100]);
    expect(column(terrain, 3)).toEqual([51, 100]);
    carve(terrain, 9, 98, 5);
    expect(column(terrain, 9)).toEqual([50, 93]);
  });

  it("settles: the dirt that hangs falls down", () => {
    const terrain: Terrain = [[0, 45, 56, 100], [20, 100], [10, 20], [], [90, 95, 97, 100]];
    settle(terrain, 100);
    expect(terrain).toEqual([[11, 100], [20, 100], [90, 100], [], [92, 100]]);
  });

  it("is blackened under burning Napalm and around it, a few pixels into the dirt", () => {
    const terrain: Terrain = Array.from({ length: 40 }, () => [50, 100]);
    const burnt: Terrain = terrain.map(() => []);
    // A pool two deep on columns 10 to 14
    applyTerrainOp(terrain, { op: "scorch", x: 10, depths: [2, 2, 2, 2, 2] }, 100, burnt);
    expect(burnt[12]).toEqual([50, 50 + SCORCH_REACH]);
    // Beside it too, as far as the reach, and no further
    expect(burnt[10 - SCORCH_REACH]).toEqual([50, 50 + SCORCH_REACH]);
    expect(burnt[10 - SCORCH_REACH - 1]).toEqual([]);
    expect(burnt[14 + SCORCH_REACH + 1]).toEqual([]);
    // The terrain is not changed
    expect(terrain.every((column) => column[0] === 50 && column[1] === 100)).toBe(true);
  });

  it("is blackened down the whole side of a steep slope, and only on the dirt", () => {
    // A cliff: high on the left, and a film of Napalm on the low ground at its foot
    const terrain: Terrain = [
      ...Array.from({ length: 10 }, () => [20, 100]),
      ...Array.from({ length: 10 }, () => [60, 100])
    ];
    const burnt: Terrain = terrain.map(() => []);
    applyTerrainOp(terrain, { op: "scorch", x: 10, depths: [3] }, 100, burnt);
    // The side of the cliff beside it is burnt from its top, which is all in the dirt, down to the reach under it
    expect(burnt[9]).toEqual([60 - 3 - SCORCH_REACH, 60 + SCORCH_REACH]);
    expect(burnt[10]).toEqual([60, 60 + SCORCH_REACH]);
  });

  it("loses its burnt marks with the dirt that is blown away, and they fall with the dirt", () => {
    const terrain: Terrain = Array.from({ length: 21 }, () => [0, 100]);
    const burnt: Terrain = terrain.map(() => []);
    for (let x = 0; x < 21; x++) burnt[x] = [30, 40];
    // A hole carved through the marks of column 10, and under those of column 15
    applyTerrainOp(terrain, { op: "carve", x: 10, y: 35, r: 2 }, 100, burnt);
    expect(burnt[10]).toEqual([30, 33, 38, 40]);
    applyTerrainOp(terrain, { op: "carve", x: 15, y: 60, r: 3 }, 100, burnt);
    expect(terrain[15]).toEqual([0, 57, 64, 100]);
    applyTerrainOp(terrain, { op: "settle" }, 100, burnt);
    // The dirt over the hole has fallen 7 pixels, and the marks in it with it
    expect(terrain[15]).toEqual([7, 100]);
    expect(burnt[15]).toEqual([37, 47]);
    // Marks that were split by a hole are together again once the dirt over it has fallen
    expect(burnt[10]).toEqual([35, 40]);
    // Where nothing fell, nothing moved
    expect(burnt[0]).toEqual([30, 40]);
  });

  it("applies the changes it is told", () => {
    const terrain: Terrain = Array.from({ length: 21 }, () => [0, 100]);
    applyTerrainOp(terrain, { op: "carve", x: 10, y: 50, r: 5 }, 100);
    applyTerrainOp(terrain, { op: "settle" }, 100);
    expect(column(terrain, 10)).toEqual([11, 100]);
    expect(column(terrain, 4)).toEqual([0, 100]);
  });
});

describe("a projectile", () => {
  it("starts at the tip of the turret, at a speed by the power and the angle", () => {
    const tank: TankState = { id: 3, x: 100, y: 500, angle: 90, power: 400, energy: 100, shield: 0, shieldMax: 0 };
    const up = launch(tank, 7);
    expect(up).toMatchObject({ id: 7, owner: 3, y: 500 - TANK_HEIGHT - TURRET_LENGTH });
    expect(up.x).toBeCloseTo(100);
    expect(up.vx).toBeCloseTo(0);
    expect(up.vy).toBeCloseTo(-400 * SPEED_PER_POWER);

    const left = launch({ ...tank, angle: 180 }, 8);
    expect(left.x).toBeCloseTo(100 - TURRET_LENGTH);
    expect(left.vx).toBeCloseTo(-400 * SPEED_PER_POWER);
    expect(left.vy).toBeCloseTo(0);
  });

  it("of a side barrel of a triple turret starts at the tip of that barrel, turned outwards", () => {
    const tank: TankState = { id: 3, x: 100, y: 500, angle: 90, power: 400, energy: 100, shield: 0, shieldMax: 0 };
    const [left, right] = SIDE_BARRELS.map((barrel, at) => launch(tank, at, "missile", 0, barrel));
    const middle = launch(tank, 2, "missile");
    // Apart from the middle one from the start, one to each side, and flying outwards
    expect(left.x).toBeLessThan(middle.x - 2);
    expect(right.x).toBeGreaterThan(middle.x + 2);
    expect(left.vx).toBeLessThan(0);
    expect(right.vx).toBeGreaterThan(0);
    for (const [shot, barrel] of [
      [left, SIDE_BARRELS[0]],
      [right, SIDE_BARRELS[1]]
    ] as const) {
      // At the tip of a barrel that turns about the top of the box of the tank, TRIPLE_SPREAD from the aim
      expect(Math.hypot(shot.x - (100 + barrel.dx), shot.y - (500 - TANK_HEIGHT))).toBeCloseTo(barrel.length);
      expect(Math.abs(Math.atan2(-shot.vy, shot.vx) * (180 / Math.PI) - 90)).toBeCloseTo(TRIPLE_SPREAD);
      expect(Math.hypot(shot.vx, shot.vy)).toBeCloseTo(400 * SPEED_PER_POWER);
    }
  });

  it("of a triple turret never starts in its own tank, whichever way it aims", () => {
    for (let angle = 0; angle <= 180; angle++) {
      const tank: TankState = { id: 3, x: 100, y: 500, angle, power: 400, energy: 100, shield: 0, shieldMax: 0 };
      for (const barrel of SIDE_BARRELS) {
        const { x, y } = launch(tank, 1, "missile", 0, barrel);
        const inside = Math.abs(x - 100) < TANK_WIDTHS.triple / 2 && y > 500 - TANK_HEIGHT;
        expect(inside).toBe(false);
      }
    }
    // And the barrels are inside the box where the tank is hit
    for (const barrel of SIDE_BARRELS) expect(Math.abs(barrel.dx)).toBeLessThan(TANK_WIDTHS.triple / 2);
  });

  it("flies as far as in the original: at full power and 45 degrees, 3.125 widths of the field", () => {
    const speed = 1000 * SPEED_PER_POWER;
    expect((speed * speed) / GRAVITY / FIELD_WIDTH).toBeCloseTo(3.125);
  });

  it("is in the air for three seconds on a shot of the width of the field at 45 degrees", () => {
    const power = Math.sqrt(FIELD_WIDTH * GRAVITY) / SPEED_PER_POWER;
    const speed = power * SPEED_PER_POWER * Math.SQRT1_2;
    expect((2 * speed) / GRAVITY).toBeCloseTo(3);
  });

  it("lands where and when the physics say", () => {
    const field = flatField(600);
    // The power with which a shot at 45 degrees flies 1000 pixels
    const power = Math.sqrt(1000 * GRAVITY) / SPEED_PER_POWER;
    const shot = launch({ id: 0, x: 100, y: 600, angle: 45, power, energy: 100, shield: 0, shieldMax: 0 }, 1);
    const { steps, events } = fly(field, shot);

    // It starts a turret above the ground, so it flies a little longer and further than from the ground
    const time = Math.SQRT2 * Math.sqrt(1000 / GRAVITY);
    expect(steps / STEPS_PER_SECOND).toBeGreaterThan(time);
    expect(steps / STEPS_PER_SECOND).toBeLessThan(time * 1.05);
    const explosion = events.find((event) => event.event === "explode") as { x: number; y: number };
    expect(explosion).toMatchObject({ y: 600, radius: BABY_MISSILE_RADIUS });
    expect(explosion.x - shot.x).toBeGreaterThan(1000);
    expect(explosion.x - shot.x).toBeLessThan(1040);
  });

  it("rises as high as the physics say", () => {
    const field = flatField(700);
    const shot = launch({ id: 0, x: 640, y: 700, angle: 90, power: 300, energy: 100, shield: 0, shieldMax: 0 }, 1);
    const { highest } = fly(field, shot);
    const rise = (300 * SPEED_PER_POWER) ** 2 / (2 * GRAVITY);
    expect(shot.y - highest).toBeGreaterThan(rise * 0.97);
    expect(shot.y - highest).toBeLessThan(rise * 1.03);
  });

  it("comes back when it flies over the top of the field", () => {
    const field = flatField(700);
    const { highest, events } = fly(
      field,
      launch({ id: 0, x: 640, y: 700, angle: 85, power: 900, energy: 100, shield: 0, shieldMax: 0 }, 1)
    );
    expect(highest).toBeLessThan(0);
    expect(events[0]).toMatchObject({ event: "explode", y: 700 });
  });

  it("is gone when it flies far past the side of the field", () => {
    const field = flatField(700);
    const { events } = fly(
      field,
      launch({ id: 0, x: 100, y: 700, angle: 135, power: 600, energy: 100, shield: 0, shieldMax: 0 }, 1)
    );
    expect(events).toEqual([]);
  });

  it("explodes where it hits the ground: the dirt is destroyed and the terrain is told", () => {
    const field = flatField(600);
    const { events } = fly(
      field,
      launch({ id: 0, x: 200, y: 600, angle: 60, power: 300, energy: 100, shield: 0, shieldMax: 0 }, 1),
      true
    );

    const [explosion, terrain, settlement] = events;
    expect(events).toHaveLength(3);
    expect(explosion).toMatchObject({ event: "explode", y: 600, radius: BABY_MISSILE_RADIUS });
    const { x } = explosion as { x: number };
    expect(terrain).toEqual({
      event: "terrain",
      ops: [{ op: "carve", x, y: 600, r: BABY_MISSILE_RADIUS }]
    });
    expect(settlement).toEqual({ event: "terrain", ops: [{ op: "settle" }] });
    // A crater: deepest in the middle, nothing at its edge
    expect(field.terrain[x]).toEqual([600 + BABY_MISSILE_RADIUS + 1, FIELD_HEIGHT]);
    expect(field.terrain[x + BABY_MISSILE_RADIUS + 1]).toEqual([600, FIELD_HEIGHT]);
  });

  it("does not jump over a thin wall, however fast it flies", () => {
    const field = flatField(600);
    for (let x = 400; x < 403; x++) field.terrain[x] = [100, FIELD_HEIGHT];
    const { events } = fly(
      field,
      launch({ id: 0, x: 100, y: 600, angle: 20, power: 1000, energy: 100, shield: 0, shieldMax: 0 }, 1)
    );
    expect(events[0]).toMatchObject({ event: "explode" });
    expect((events[0] as { x: number }).x).toBeGreaterThanOrEqual(399);
    expect((events[0] as { x: number }).x).toBeLessThanOrEqual(403);
  });

  it("explodes when it hits a tank", () => {
    const field = flatField(600, [{ x: 100 }, { x: 700 }]);
    const shot: Shot = { id: 1, owner: 0, weapon: "baby-missile", x: 700, y: 300, vx: 0, vy: 0 };
    const { events } = fly(field, shot);
    expect(events[0]).toMatchObject({ event: "explode", x: 700 });
    const { y } = events[0] as { y: number };
    expect(y).toBeGreaterThanOrEqual(600 - TANK_HEIGHT);
    expect(y).toBeLessThanOrEqual(600 - TANK_HEIGHT + 2);
  });

  it("hits a tank as wide as its type: a shot that would hit a usual tank falls past a bunker", () => {
    const beside = 700 + TANK_WIDTHS.bunker / 2 + 2;
    expect(beside).toBeLessThan(700 + TANK_WIDTH / 2);
    const shot: Shot = { id: 1, owner: 0, weapon: "baby-missile", x: beside, y: 300, vx: 0, vy: 0 };

    const usual = fly(flatField(600, [{ x: 100 }, { x: 700 }]), { ...shot }).events[0] as { y: number };
    expect(usual.y).toBeLessThanOrEqual(600 - TANK_HEIGHT + 2);
    const bunker = fly(flatField(600, [{ x: 100 }, { x: 700, width: TANK_WIDTHS.bunker }]), { ...shot }).events[0] as {
      y: number;
    };
    expect(bunker.y).toBeGreaterThan(600 - 3);
  });

  it("brings the tanks down with the ground under them", () => {
    const field = flatField(600, [{ x: 100 }, { x: 700 }]);
    fly(field, { id: 1, owner: 0, weapon: "missile", x: 705, y: 300, vx: 0, vy: 0 }, true);
    expect(field.tanks[1].y).toBeGreaterThan(600);
    // It stands on the highest ground under its width, not on the bottom of the crater at its middle
    const under = field.terrain.slice(700 - TANK_WIDTH / 2, 700 + TANK_WIDTH / 2 + 1).map((column) => column[0]);
    expect(field.tanks[1].y).toBe(Math.min(...under));
    expect(field.tanks[1].y).toBeLessThan(field.terrain[700][0]);
    expect(field.tanks[0].y).toBe(600);
  });

  it("leaves a tank standing while any of the ground under it is left", () => {
    const field = flatField(600, [{ x: 700 }]);
    // A narrow shaft under the middle of the tank, down to the bottom
    for (let x = 695; x <= 705; x++) field.terrain[x] = [];
    fly(field, { id: 1, owner: 0, weapon: "baby-missile", x: 300, y: 300, vx: 0, vy: 0 }, true);
    expect(field.tanks[0].y).toBe(600);
    expect(field.tanks[0].energy).toBe(100);
  });

  it("does not hit the tank that fires it", () => {
    const field = flatField(600, [{ x: 640, angle: 90, power: 200 }]);
    const { steps } = fly(field, launch(field.tanks[0], 1));
    // It goes up and comes down on the tank, which takes a while
    expect(steps).toBeGreaterThan(STEPS_PER_SECOND);
  });
});

describe("tunneling", () => {
  const GROUND = 500;
  /** Where a Missile that comes straight down at a speed onto level ground explodes. */
  const boom = (speed: number, more: Partial<FieldState> = {}, shot: Partial<Shot> = {}) => {
    const field = { ...flatField(GROUND), ...more };
    const { events } = fly(field, {
      id: 1,
      owner: 9,
      weapon: "missile",
      x: 600,
      y: GROUND - 1,
      vx: 0,
      vy: speed,
      ...shot
    });
    return events.find((event) => event.event === "explode") as Extract<ShotEvent, { event: "explode" }>;
  };

  it("lets a projectile burrow into the dirt as deep as in the original, slowly, however fast it comes", () => {
    // Without Tunneling it goes off where it lands
    expect(boom(600).y).toBeLessThanOrEqual(GROUND + 1);
    for (const speed of [300, 600, 1000]) {
      expect(boom(speed, { tunnelling: true }).y - GROUND).toBeCloseTo(TUNNEL_DEPTH, -0.5);
    }
    // It takes as many steps through the dirt as TUNNEL_SPEED makes it
    const field = { ...flatField(GROUND), tunnelling: true };
    const { steps } = fly(field, { id: 1, owner: 9, weapon: "missile", x: 600, y: GROUND - 1, vx: 0, vy: 1000 });
    expect(steps).toBeCloseTo((TUNNEL_DEPTH / TUNNEL_SPEED) * STEPS_PER_SECOND, -0.5);
  });

  it("explodes where it lands with a Contact Trigger, and the weapons that do something else do not burrow", () => {
    expect(boom(1000, { tunnelling: true }, { contact: true }).y).toBeLessThanOrEqual(GROUND + 1);
    const field = { ...flatField(GROUND), tunnelling: true };
    // A Liquid Dirt lands where it lands
    const { steps } = fly(field, { id: 1, owner: 9, weapon: "liquid-dirt", x: 600, y: GROUND - 1, vx: 0, vy: 1000 });
    expect(steps).toBeLessThan(3);
  });

  it("goes through a thin pile and flies on", () => {
    // A wall of dirt 6 pixels thick, standing on the air: a fast shot comes out of the other side
    const field = { ...flatField(GROUND), tunnelling: true };
    for (let x = 300; x < 306; x++) field.terrain[x] = [100, 400, GROUND, FIELD_HEIGHT];
    let shots: Shot[] = [{ id: 1, owner: 9, weapon: "missile", x: 280, y: 300, vx: 900, vy: 0 }];
    for (let i = 0; i < 10; i++) shots = stepShots(field, shots).shots;
    expect(shots[0].x).toBeGreaterThan(306);
    expect(shots[0].vx).toBe(900);
  });

  it("explodes in thin dirt at the bottom of the field too, at the latest at the bottom", () => {
    const weapons = WEAPONS.filter(({ kind }) => ["blast", "mirv", "leapfrog", "funky", "riot"].includes(kind));
    const wrong: string[] = [];
    for (const { id: weapon } of weapons) {
      for (let thick = 5; thick <= 40; thick += 5) {
        for (const speed of [200, 400, 600, 1000, 1500]) {
          const ground = FIELD_HEIGHT - thick;
          const at = boom(speed, { tunnelling: true, terrain: flatField(ground).terrain }, { weapon, y: ground - 5 });
          // As deep as in any dirt, but for the pixel it is in when it has gone that far
          const deep = Math.min(thick, TUNNEL_DEPTH);
          if (!at || Math.abs(at.y - ground - deep) > 2 || at.y > FIELD_HEIGHT) {
            wrong.push(`${weapon}, ${thick} px at ${speed}: ${at ? at.y - ground : "no explosion"}`);
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("is gone once it has come out of the dirt at a side of the field, and not before", () => {
    // Without a border around the field, what is past its side is gone at once
    const field = { ...flatField(GROUND), tunnelling: true, borders: 0 };
    const end = (x: number) => {
      let shots: Shot[] = [{ id: 1, owner: 9, weapon: "missile", x, y: GROUND + 50, vx: 1500, vy: 0 }];
      const events: ShotEvent[] = [];
      for (let i = 0; i < 100 && shots.length > 0; i++) {
        const result = stepShots(field, shots);
        events.push(...result.events);
        shots = result.shots.filter((shot) => !shot.settlement);
      }
      expect(shots).toEqual([]);
      return events.filter(({ event }) => event === "explode").length;
    };
    expect(end(FIELD_WIDTH - 10)).toBe(0);
    expect(end(FIELD_WIDTH - TUNNEL_DEPTH - 4)).toBe(1);
  });

  it("is gone through a thin ceiling of the Cavern, and explodes in a thick one", () => {
    const end = (thick: number) => {
      const field: FieldState = {
        ...flatField(GROUND),
        tunnelling: true,
        scenery: { sky: "cavern", ground: "earth", seed: 1 }
      };
      for (const column of field.terrain) column.unshift(0, thick);
      const { events } = fly(field, { id: 1, owner: 9, weapon: "missile", x: 600, y: thick + 5, vx: 0, vy: -900 });
      return events.filter(({ event }) => event === "explode").length;
    };
    expect(end(TUNNEL_DEPTH / 2)).toBe(0);
    expect(end(TUNNEL_DEPTH + 4)).toBe(1);
  });
});

describe("air viscosity", () => {
  it("slows a projectile down as much as in the original", () => {
    // In the original the speed is divided by 1 + viscosity / 36 every step, and a second has 1 / 0.0375 steps
    const flight = (viscosity: number) => {
      const field = { ...flatField(600), viscosity };
      let shots: Shot[] = [{ id: 1, owner: 9, weapon: "missile", x: 100, y: 100, vx: 900, vy: 0 }];
      for (let i = 0; i < STEPS_PER_SECOND; i++) shots = stepShots(field, shots).shots;
      return shots[0];
    };
    expect(flight(0).vx).toBe(900);
    for (const viscosity of [1, 5, 20]) {
      expect(flight(viscosity).vx / 900).toBeCloseTo(Math.pow(36 / (36 + viscosity), 1 / 0.0375), 6);
    }
  });

  it("makes a shot fall shorter", () => {
    const landing = (viscosity: number) => {
      const field = { ...flatField(600, [{ x: 200, angle: 45, power: 400 }]), viscosity };
      const { events } = fly(field, launch(field.tanks[0], 1));
      return (events.find((event) => event.event === "explode") as Extract<ShotEvent, { event: "explode" }>).x;
    };
    const still = landing(0);
    const thick = landing(5);
    expect(thick).toBeGreaterThan(200);
    expect(thick).toBeLessThan(200 + (still - 200) / 2);
  });
});

describe("gravity", () => {
  it("pulls a projectile down as hard as the Gravity of the original says: so many of its pixels a step, each step", () => {
    const fall = (gravity?: number) => {
      const field = { ...flatField(700), ...(gravity === undefined ? {} : { gravity }) };
      let shots: Shot[] = [{ id: 1, owner: 9, weapon: "missile", x: 100, y: 10, vx: 0, vy: 0 }];
      for (let i = 0; i < 6; i++) shots = stepShots(field, shots).shots;
      return shots[0].vy;
    };
    // A tenth of a second is 1 / 0.375 steps of the original, and a pixel of the original a step is 2 / 0.0375 of ours a second
    for (const gravity of [0.05, 0.2, 1, 10]) expect(fall(gravity)).toBeCloseTo((gravity / 0.375) * (2 / 0.0375), 6);
    // 0.2, the default of the original, when the field does not tell
    expect(fall()).toBeCloseTo(fall(0.2), 9);
    expect(gravityOf({})).toBe(GRAVITY);
  });

  it("makes a shot fly as much further as it is weaker", () => {
    const reach = (gravity: number) => {
      const field = { ...flatField(600, [{ x: 100, angle: 45, power: 200 }]), gravity };
      const { events } = fly(field, launch(field.tanks[0], 1));
      return (events.find((event) => event.event === "explode") as Extract<ShotEvent, { event: "explode" }>).x - 100;
    };
    expect(reach(0.1) / reach(0.2)).toBeGreaterThan(1.8);
    expect(reach(0.1) / reach(0.2)).toBeLessThan(2.2);
    expect(reach(0.5)).toBeLessThan(reach(0.2) / 2);
  });
});

describe("how far the borders extend", () => {
  /** Where a Missile that flies out of the right side of the field at a speed lands when the wind blows it back, or null when it is lost. */
  const back = (borders: number | undefined, vx: number) => {
    const field = { ...flatField(600), wind: -100, ...(borders === undefined ? {} : { borders }) };
    const { events } = fly(field, { id: 1, owner: 9, weapon: "missile", x: FIELD_WIDTH - 10, y: 300, vx, vy: -900 });
    return events.find((event) => event.event === "explode") ?? null;
  };

  it("is how far past a side a projectile is followed, in pixels of the original: 75 when the field does not tell", () => {
    // Slowly out and back: it is never further than a few pixels past the side
    expect(back(undefined, 60)).not.toBeNull();
    expect(borderOf({})).toBe(150);
    // Faster: further out than 75 pixels of the original but not than 300
    expect(back(75, 200)).toBeNull();
    expect(back(300, 200)).not.toBeNull();
    expect(back(300, 200)!.x).toBeLessThan(FIELD_WIDTH);
  });

  it("at 0 lets nothing back that has left by a side, but what goes over the top comes down", () => {
    expect(back(0, 60)).toBeNull();
    const field = { ...flatField(600, [{ x: 400, angle: 88, power: 900 }]), borders: 0 };
    const { events } = fly(field, launch(field.tanks[0], 1));
    expect(events.find((event) => event.event === "explode")).toBeDefined();
  });
});

describe("the damage of an explosion", () => {
  const tank: TankState = { id: 0, x: 500, y: 600, angle: 45, power: 500, energy: 100, shield: 0, shieldMax: 0 };
  const middle = 600 - TANK_HEIGHT / 2;

  it("is the most at the middle of the tank, and what the weapon takes at the most", () => {
    expect(damageTo(tank, 500, middle, 20)).toBe(100);
    expect(damageTo(tank, 500, middle, 20, 50)).toBe(50);
    expect(damageTo(tank, 500, middle, 150, 100)).toBe(100);
  });

  it("is less the further the explosion is from the middle of the tank, and none a radius away", () => {
    const beside = (distance: number, most?: number) => damageTo(tank, 500 + distance, middle, 20, most);
    expect(beside(5)).toBe(75);
    expect(beside(10)).toBe(50);
    expect(beside(19)).toBe(5);
    expect(beside(20)).toBe(0);
    expect(beside(-10)).toBe(50);
    expect(damageTo(tank, 500, middle - 10, 20)).toBe(50);
    // What was measured in the original: 37 for a crater about 7 of its pixels from the middle, a third of its radius
    expect(Math.abs(damageTo(tank, 500 + 13, middle - 4, 20) - 37)).toBeLessThanOrEqual(6);
    // A Baby Missile takes half of that
    expect(beside(10, 50)).toBe(25);
  });

  it("takes energy from a tank beside which a shot lands, and tells it", () => {
    const field = flatField(600, [{ x: 100 }, { x: 700, power: 900 }]);
    // A Missile that comes down just past the side of the tank
    // The tank loses its energy when the blast has faded
    const { events } = fly(
      field,
      { id: 1, owner: 0, weapon: "missile", x: 700 + TANK_WIDTH / 2 + 2, y: 300, vx: 0, vy: 0 },
      true
    );

    // The blast is the first thing that hurts it: the fall into the crater comes after
    const blast = events.find((event) => event.event === "damage");
    const energy = blast?.event === "damage" ? blast.energy : NaN;
    expect(energy).toBeGreaterThan(30);
    expect(energy).toBeLessThan(70);
    expect(blast).toEqual({ event: "damage", id: 1, energy, amount: 100 - energy, by: 0 });
    expect(events.findIndex((event) => event.event === "explode")).toBeLessThan(events.indexOf(blast!));
    expect(field.tanks[0].energy).toBe(100);
    // The power is at most ten times the energy
    expect(field.tanks[1].power).toBe(field.tanks[1].energy * 10);
  });

  it("takes several Baby Missiles to destroy a tank, even when they come down right on it", () => {
    const field = flatField(600, [{ x: 100 }, { x: 700 }]);
    let hits = 0;
    while (field.tanks[1].energy > 0 && hits < 20) {
      fly(field, { id: 1, owner: 0, weapon: "baby-missile", x: 700, y: 300, vx: 0, vy: 0 }, true);
      hits += 1;
      if (hits === 1) {
        expect(field.tanks[1].energy).toBeGreaterThanOrEqual(55);
        expect(field.tanks[1].energy).toBeLessThan(80);
      }
    }
    expect(hits).toBeGreaterThanOrEqual(3);
    expect(hits).toBeLessThan(8);
  });

  it("destroys a tank with a Baby Nuke that comes down on it, and a wreck does not stop projectiles or take damage", () => {
    const field = flatField(600, [{ x: 100 }, { x: 700 }]);
    const { events } = fly(field, { id: 1, owner: 0, weapon: "baby-nuke", x: 700, y: 300, vx: 0, vy: 0 }, true);
    expect(field.tanks[1]).toMatchObject({ energy: 0, power: 0 });
    const damage = events.filter((event) => event.event === "damage").filter((event) => event.id === 1);
    expect(damage).toHaveLength(2);
    expect(damage.reduce((total, event) => total + event.amount, 0)).toBe(100);

    const ground = field.tanks[1].y;
    const next = fly(field, { id: 2, owner: 0, weapon: "baby-missile", x: 700, y: 300, vx: 0, vy: 0 });
    expect(next.events.filter((event) => event.event === "damage")).toEqual([]);
    // It fell through the wreck to the ground
    expect((next.events[0] as { y: number }).y).toBeGreaterThanOrEqual(ground);
  });
});

describe("dirt that is added", () => {
  it("makes a ball that joins the dirt it touches", () => {
    const terrain: Terrain = Array.from({ length: 100 }, () => [80, 100]);
    fill(terrain, 50, 40, 10, 100);
    // In the air: a run of its own above the ground
    expect(terrain[50]).toEqual([30, 51, 80, 100]);
    expect(terrain[60]).toEqual([40, 41, 80, 100]);
    expect(terrain[61]).toEqual([80, 100]);

    // Touching the ground and what is in the air: one run
    fill(terrain, 50, 65, 15, 100);
    expect(terrain[50]).toEqual([30, 100]);
  });

  it("stays inside the field", () => {
    const terrain: Terrain = Array.from({ length: 20 }, () => [90, 100]);
    fill(terrain, 0, 3, 8, 100);
    expect(terrain[0]).toEqual([0, 12, 90, 100]);
    fill(terrain, 19, 97, 8, 100);
    expect(terrain[19]).toEqual([89, 100]);
  });

  it("falls when the terrain is settled", () => {
    const terrain: Terrain = Array.from({ length: 100 }, () => [80, 100]);
    applyTerrainOp(terrain, { op: "fill", x: 50, y: 40, r: 10 }, 100);
    applyTerrainOp(terrain, { op: "settle" }, 100);
    expect(terrain[50]).toEqual([59, 100]);
    expect(terrain[61]).toEqual([80, 100]);
  });
});

describe("the weapons in the air", () => {
  /** Drops a weapon straight down at an x. */
  const drop = (field: FieldState, weapon: string, x: number) =>
    fly(field, { id: 1, owner: 0, weapon, x, y: 300, vx: 0, vy: 0 });

  it("explode with the radius of the weapon, twice that of the original", () => {
    for (const [weapon, radius] of [
      ["missile", 40],
      ["baby-nuke", 80],
      ["nuke", 150]
    ] as const) {
      expect(blastRadius(findWeapon(weapon)!)).toBe(radius);
      const { events } = drop(flatField(600), weapon, 640);
      expect(events[0]).toEqual({ event: "explode", x: 640, y: 600, radius, weapon });
    }
  });

  it("reach further with a bigger weapon", () => {
    const beside = (weapon: string) => {
      const field = flatField(600, [{ x: 100 }, { x: 700 }]);
      fly(field, { id: 1, owner: 0, weapon, x: 700 + TANK_WIDTH / 2 + 30, y: 300, vx: 0, vy: 0 }, true);
      return field.tanks[1].energy;
    };
    // 44 pixels from the middle of the tank: out of the reach of a Baby Missile and a Missile
    expect(beside("baby-missile")).toBe(100);
    expect(beside("missile")).toBe(100);
    expect(beside("baby-nuke")).toBeLessThan(70);
    // A Nuke also takes the ground from under the tank, and the fall takes the rest
    expect(beside("nuke")).toBe(0);
  });

  it("destroy dirt with a riot bomb, which does not harm a tank but lets it fall", () => {
    // Far enough to the side that the ground under the tank stays
    const safe = flatField(600, [{ x: 100 }, { x: 700 }]);
    const { events } = drop(safe, "riot-bomb", 700 + TANK_WIDTH / 2 + 62);
    expect(events[0]).toMatchObject({ event: "explode", radius: 60, weapon: "riot-bomb" });
    expect(events.filter((event) => event.event === "damage")).toEqual([]);
    expect(safe.tanks[1]).toMatchObject({ y: 600, energy: 100, shield: 0, shieldMax: 0 });

    // Right beside the tank the ground goes from under it: it falls, and the fall hurts
    const field = flatField(600, [{ x: 100 }, { x: 700 }]);
    const fallen = drop(field, "riot-bomb", 705).events.filter((event) => event.event === "damage");
    const fall = field.tanks[1].y - 600;
    expect(fall).toBeGreaterThan(0);
    // Two points of energy for each pixel of the original, which is two of ours: as measured from the original
    expect(fallen).toEqual([
      { event: "damage", id: 1, energy: 100 - Math.floor(fall), amount: Math.floor(fall), by: 0 }
    ]);
  });

  it("let a wreck fall without telling of damage, and do not lift a tank with the ground", () => {
    const field = flatField(600, [{ x: 100 }, { x: 700, energy: 0 }]);
    const { events } = drop(field, "riot-bomb", 705);
    expect(field.tanks[1].y).toBeGreaterThan(600);
    expect(events.filter((event) => event.event === "damage")).toEqual([]);
  });

  it("bury a tank with a dirt weapon: the tank stays where it is, unharmed", () => {
    const field = flatField(600, [{ x: 100 }, { x: 700 }]);
    const { events } = fly(field, { id: 1, owner: 0, weapon: "dirt-ball", x: 700, y: 300, vx: 0, vy: 0 }, true);
    expect(events[0]).toMatchObject({ event: "explode", radius: 70, weapon: "dirt-ball" });
    // The ball is there first, and what has nothing under it falls after it
    const terrain = events.filter((event) => event.event === "terrain");
    expect(terrain[0]).toMatchObject({ ops: [{ op: "fill", x: 700, r: 70 }] });
    expect(terrain[1]).toMatchObject({ ops: [{ op: "settle" }] });
    expect(field.tanks[1]).toMatchObject({ y: 600, energy: 100, shield: 0, shieldMax: 0 });
    expect(field.terrain[700][0]).toBeLessThan(600 - TANK_HEIGHT);
  });

  it("show the ball of dirt a moment before what of it hangs falls, as in the original", () => {
    const field = flatField(600, [{ x: 100 }]);
    // Over the edge of a cliff: the half of the ball beyond it has nothing under it
    for (let x = 700; x < FIELD_WIDTH; x++) field.terrain[x] = [];
    let shots: Shot[] = [{ id: 1, owner: 0, weapon: "dirt-ball", x: 700, y: 300, vx: 0, vy: 0 }];
    const at: Record<string, number> = {};
    for (let step = 0; shots.length > 0 && step < 10000; step++) {
      const result = stepShots(field, shots);
      for (const event of result.events) {
        if (event.event === "terrain") at[event.ops[0].op] ??= step;
      }
      shots = result.shots;
    }
    const hold = at.settle - at.fill;
    expect(hold).toBeGreaterThanOrEqual((DIRT_HOLD * STEPS_PER_SECOND) / 1000);
    expect(hold).toBeLessThanOrEqual(((DIRT_HOLD + 2 * SHOTS_INTERVAL) * STEPS_PER_SECOND) / 1000);
    // The dirt beyond the edge fell to the bottom
    expect(field.terrain[740][0]).toBeGreaterThan(FIELD_HEIGHT - 70);
  });

  it("hurt a buried tank that fires: its shot goes off at the turret", () => {
    const field = flatField(600, [{ x: 100 }, { x: 700, angle: 90, power: 500 }]);
    fly(field, { id: 1, owner: 0, weapon: "dirt-ball", x: 700, y: 300, vx: 0, vy: 0 }, true);
    // A Baby Missile is too small to reach the tank from the end of its turret, a Missile is not
    fly(field, launch(field.tanks[1], 2), true);
    expect(field.tanks[1].energy).toBe(100);
    fly(field, { id: 4, owner: 0, weapon: "dirt-ball", x: 700, y: 300, vx: 0, vy: 0 }, true);
    const { events } = fly(field, launch(field.tanks[1], 3, "missile"), true);
    expect(events[0]).toMatchObject({ event: "explode", x: 700 });
    expect(field.tanks[1].energy).toBeGreaterThan(0);
    expect(field.tanks[1].energy).toBeLessThan(100);
  });

  it("do nothing with a tracer", () => {
    const field = flatField(600, [{ x: 100 }, { x: 700 }]);
    const before = JSON.stringify(field);
    const { events, steps } = drop(field, "tracer", 700);
    expect(events).toEqual([]);
    expect(steps).toBeGreaterThan(0);
    expect(JSON.stringify(field)).toBe(before);
  });

  it("split a MIRV into warheads at the top of its flight", () => {
    const field = flatField(600, [{ x: 100, angle: 60, power: 500 }]);
    let shots = [launch(field.tanks[0], 1, "mirv")];
    let id = 1;
    const explosions: number[] = [];
    let split = false;
    for (let step = 0; shots.length > 0 && step < 10000; step++) {
      const result = stepShots(field, shots, () => ++id);
      if (!split && result.shots.length > 1) {
        split = true;
        expect(result.shots).toHaveLength(MIRV_WARHEADS);
        expect(new Set(result.shots.map((shot) => shot.id)).size).toBe(MIRV_WARHEADS);
        // At the top: it has stopped rising
        expect(Math.abs(result.shots[0].vy)).toBeLessThan(15);
        expect(result.shots.every((shot) => shot.warhead)).toBe(true);
      }
      for (const event of result.events) if (event.event === "explode") explosions.push(event.x);
      shots = result.shots;
    }
    expect(split).toBe(true);
    // Each warhead came down at a place of its own
    expect(explosions).toHaveLength(MIRV_WARHEADS);
    expect(new Set(explosions).size).toBe(MIRV_WARHEADS);
  });

  /** Fires the weapon of the first tank, and gives the explosions of the whole shot. */
  const explosionsOf = (field: FieldState, weapon: string) => {
    let shots = [launch(field.tanks[0], 1, weapon)];
    let id = 1;
    const explosions: { x: number; y: number; radius: number }[] = [];
    for (let step = 0; shots.length > 0 && step < 100000; step++) {
      const result = stepShots(field, shots, () => ++id);
      for (const event of result.events) if (event.event === "explode") explosions.push(event);
      shots = result.shots;
    }
    return explosions;
  };

  it.each(["mirv", "deaths-head"])(
    "explode a %s where it hits before it has split, and throw its other warheads on from there",
    (name) => {
      const field = flatField(600, [{ x: 100, angle: 45, power: 300 }, { x: 1200 }]);
      // A cliff right in front of the tank: the shot meets it on its way up
      for (let x = 140; x < 700; x++) field.terrain[x] = [200, FIELD_HEIGHT];
      const weapon = findWeapon(name)!;
      const explosions = explosionsOf(field, name);
      // Every warhead goes off, each at its full size
      expect(explosions).toHaveLength(weapon.warheads!);
      expect(explosions.every(({ radius }) => radius === blastRadius(weapon))).toBe(true);
      // The first where the shot hit, and the others in a cluster on from there, the way it was going
      const [first, ...others] = explosions;
      expect(first.x).toBeGreaterThanOrEqual(139);
      expect(first.x).toBeLessThan(160);
      for (const other of others) {
        expect(Math.hypot(other.x - first.x, other.y - first.y)).toBeLessThan(2.5 * blastRadius(weapon));
      }
      expect(others.reduce((sum, { x }) => sum + x, 0) / others.length).toBeGreaterThan(first.x);
      // Each at a place of its own
      expect(new Set(others.map(({ x, y }) => `${x},${y}`)).size).toBeGreaterThan(others.length / 2);
    }
  );

  it("throw the warheads of a MIRV on from a tank it hits before it has split", () => {
    // Fired level, it never rises, and flies into the tank beside it
    const field = flatField(600, [{ x: 100, angle: 0, power: 300 }, { x: 200 }]);
    const explosions = explosionsOf(field, "mirv");
    expect(explosions).toHaveLength(MIRV_WARHEADS);
    expect(field.tanks[1].energy).toBe(0);
  });

  it("explode a MIRV as one warhead at a Concrete wall", () => {
    const field = { ...flatField(600, [{ x: 100, angle: 100, power: 1000 }]), walls: "concrete" as const };
    expect(explosionsOf(field, "mirv")).toHaveLength(1);
  });
});

describe("a roller", () => {
  /** A field whose ground is at the y a function gives for each x. */
  const shaped = (ground: (x: number) => number, tanks: Partial<TankState>[] = []): FieldState => {
    const field = flatField(600, tanks);
    field.terrain = field.terrain.map((_, x) => [Math.round(ground(x)), FIELD_HEIGHT]);
    for (const tank of field.tanks) tank.y = field.terrain[tank.x][0];
    return field;
  };
  /** Drops a roller at an x with a speed sideways, and follows it until it explodes or is gone. */
  const roll = (field: FieldState, x: number, vx = 0, weapon = "roller") => {
    let shots: Shot[] = [{ id: 1, owner: 0, weapon, x, y: 100, vx, vy: 0 }];
    let rolled = false;
    let went: { explosion: { x: number; y: number; radius: number }; seconds: number } | null = null;
    // To the end, also after it has gone off: the tanks lose their energy when the blast has faded
    for (let step = 0; shots.length > 0 && step < 100000; step++) {
      const result = stepShots(field, shots);
      rolled ||= result.shots.some((shot) => shot.roll !== undefined);
      const explosion = result.events.find((event) => event.event === "explode");
      if (explosion && !went) {
        went = { explosion: explosion as { x: number; y: number; radius: number }, seconds: step / 60 };
      }
      shots = result.shots;
    }
    return { rolled, explosion: went?.explosion ?? null, seconds: went?.seconds ?? 0 };
  };

  it("rolls down a slope into the valley, and explodes there", () => {
    // A valley whose bottom is at x = 600
    const field = shaped((x) => 600 - Math.abs(x - 600) * 0.5);
    const { rolled, explosion } = roll(field, 300);
    expect(rolled).toBe(true);
    expect(explosion).toMatchObject({ radius: 40 });
    expect(Math.abs(explosion!.x - 600)).toBeLessThan(40);
  });

  it("explodes where it lands when it lands in a hollow", () => {
    const field = shaped((x) => 600 - Math.abs(x - 600) * 0.5);
    // Within a pixel of the original, which is two of ours
    expect(Math.abs(roll(field, 600).explosion!.x - 600)).toBeLessThanOrEqual(4);
  });

  it("rolls along level ground at an even pace, the way it was going, until the ground rises", () => {
    // Level ground with a step of a pixel of the original up at x = 900, and at x = 300
    const field = shaped((x) => (x > 900 || x < 300 ? 598 : 600));
    const right = roll(field, 500, 1);
    const left = roll(
      shaped((x) => (x > 900 || x < 300 ? 598 : 600)),
      700,
      -150
    );
    expect(right.explosion!.x).toBe(900);
    expect(left.explosion!.x).toBe(300);
    // It drops from y = 100 to the ground, then rolls 400 pixels at the speed measured from the original
    const fall = Math.sqrt((2 * (600 - 100)) / GRAVITY);
    expect(right.seconds - fall).toBeCloseTo(400 / ROLLER_SPEED, 0);
    expect(ROLLER_SPEED).toBeGreaterThan(80);
    expect(ROLLER_SPEED).toBeLessThan(100);
  });

  it("rolls down a slope no faster than along level ground, a pixel down taking as long as one sideways", () => {
    // From x = 200 down to x = 600, 200 pixels lower, and a rise at x = 600
    const slope = shaped((x) => (x < 600 ? 300 + Math.max(0, x - 200) * 0.5 : 400));
    const level = shaped((x) => (x < 600 ? 500 : 400));
    const down = roll(slope, 200);
    const flat = roll(level, 200);
    expect(down.explosion!.x).toBeGreaterThanOrEqual(598);
    expect(flat.explosion!.x).toBeGreaterThanOrEqual(598);
    // 400 sideways and 200 down take half as long again as 400 sideways; the fall from y = 100 differs
    const rolled = (result: { seconds: number }, y: number) => result.seconds - Math.sqrt((2 * (y - 100)) / GRAVITY);
    expect(rolled(down, 300) / rolled(flat, 500)).toBeCloseTo(1.5, 1);
  });

  it("rolls downhill, also when it came the other way", () => {
    // A slope that rises to the right, with a rise at its foot on the left
    const field = shaped((x) => (x < 300 ? 600 : 700 - (x - 300) * 0.5));
    const { explosion } = roll(field, 450, 20);
    expect(explosion!.x).toBeGreaterThanOrEqual(298);
    expect(explosion!.x).toBeLessThanOrEqual(302);
  });

  it("explodes at a tank it rolls into, and at once when it comes down on one", () => {
    const field = shaped((x) => 400 + x * 0.3, [{ x: 100 }, { x: 700 }]);
    const { explosion } = roll(field, 400);
    expect(explosion!.x).toBeGreaterThanOrEqual(700 - TANK_WIDTH / 2 - 1);
    expect(explosion!.x).toBeLessThanOrEqual(700);
    expect(field.tanks[1].energy).toBeLessThan(70);

    const direct = shaped((x) => 400 + x * 0.3, [{ x: 100 }, { x: 700 }]);
    const hit = roll(direct, 700);
    expect(hit.rolled).toBe(false);
    expect(direct.tanks[1].energy).toBeLessThan(50);
  });

  it("rolls off the Shield of another tank it comes down on, takes nothing from it, and rolls on downhill", () => {
    // A slope down to the right with its foot at x = 900, and a tank with its shield up half way down
    const slope = (x: number) => (x < 900 ? 400 + x * 0.3 : 670 - (x - 900));
    const field = shaped(slope, [{ x: 100 }, { x: 700, shield: 100, shieldMax: 100 }]);
    const { rolled, explosion } = roll(field, 700);
    expect(rolled).toBe(true);
    expect(Math.abs(explosion!.x - 900)).toBeLessThanOrEqual(4);
    expect(field.tanks[1].shield).toBe(100);
    expect(field.tanks[1].energy).toBe(100);
  });

  it("cannot roll up the Shield of a tank it rolls to: it explodes where the ring meets the ground", () => {
    const field = shaped((x) => 400 + x * 0.3, [{ x: 100 }, { x: 700, shield: 100, shieldMax: 100 }]);
    const { explosion } = roll(field, 400);
    // The ring is 30 pixels from the middle of the tank, and the body of the tank half its width
    expect(explosion!.x).toBeGreaterThanOrEqual(700 - 32);
    expect(explosion!.x).toBeLessThanOrEqual(700 - 26);
    expect(field.tanks[1].shield).toBeLessThan(100);
  });

  it("rolls through the shield of the tank that fired it, as its other shots do", () => {
    const field = shaped((x) => 400 + x * 0.3, [{ x: 700, shield: 100, shieldMax: 100 }, { x: 100 }]);
    const { explosion } = roll(field, 400);
    expect(explosion!.x).toBeGreaterThanOrEqual(700 - TANK_WIDTH / 2 - 1);
  });

  it("is gone when it rolls off the field, and never rolls for ever", () => {
    expect(
      roll(
        shaped((x) => 300 + x * 0.3),
        1000
      ).explosion
    ).toBeNull();
    // Level ground between rubber walls: it would roll back and forth for ever, so the time runs out
    const { explosion, seconds } = roll({ ...flatField(600), walls: "rubber" }, 640, 1, "baby-roller");
    expect(explosion).not.toBeNull();
    expect(seconds).toBeGreaterThan(ROLLER_TIME);
    expect(seconds).toBeLessThan(ROLLER_TIME + 2);
  });
});

describe("the wind", () => {
  /** How far to the right of the tank a shot straight up comes down, in a wind. */
  const drift = (wind: number, power = 300) => {
    const field = { ...flatField(600, [{ x: 640, angle: 90, power }]), wind };
    const { events } = fly(field, launch(field.tanks[0], 1));
    return (events[0] as { x: number }).x - 640;
  };

  it("pushes what flies sideways, the way it blows, as hard as measured from the original", () => {
    // A wind of 400 pushes sideways as hard as gravity pulls down
    expect(WIND_PER_UNIT * 400).toBeCloseTo(GRAVITY, 6);
    expect(drift(0)).toBe(0);
    expect(drift(100)).toBeGreaterThan(20);
    expect(drift(-100)).toBe(-drift(100));
  });

  it("pushes twice as far when it is twice as strong, and much further on a longer flight", () => {
    expect(Math.abs(drift(200) - 2 * drift(100))).toBeLessThanOrEqual(3);
    // Twice the power is twice the time in the air, and four times the drift
    expect(drift(50, 600) / drift(50, 300)).toBeGreaterThan(3.5);
    expect(drift(50, 600) / drift(50, 300)).toBeLessThan(4.5);
  });
});

describe("the walls", () => {
  /** Follows a projectile until it explodes or is gone: where it exploded, and the furthest it was to each side and up. */
  const follow = (field: FieldState, shot: Shot) => {
    let shots = [shot];
    const seen = { left: shot.x, right: shot.x, top: shot.y, explosion: null as { x: number; y: number } | null };
    for (let step = 0; shots.length > 0 && step < 100000; step++) {
      const result = stepShots(field, shots);
      for (const flying of result.shots) {
        seen.left = Math.min(seen.left, flying.x);
        seen.right = Math.max(seen.right, flying.x);
        seen.top = Math.min(seen.top, flying.y);
      }
      const explosion = result.events.find((event) => event.event === "explode");
      if (explosion) seen.explosion = explosion as { x: number; y: number };
      shots = result.shots;
    }
    return seen;
  };
  const walled = (walls: FieldState["walls"], tanks: Partial<TankState>[] = []) => ({
    ...flatField(600, tanks),
    walls
  });
  /** A shot to the right from near the right side, which would land well past it. */
  const out = (): Shot => ({
    id: 1,
    owner: 0,
    weapon: "baby-missile",
    x: FIELD_WIDTH - 100,
    y: 400,
    vx: 400,
    vy: -300
  });

  it("let a projectile fly out past a side when there are none: it lands outside or is gone", () => {
    const seen = follow(walled("none"), out());
    expect(seen.right).toBeGreaterThan(FIELD_WIDTH);
    expect(seen.explosion).toBeNull();
  });

  it("throw a projectile back from the side when they are rubber", () => {
    const seen = follow(walled("rubber"), out());
    expect(seen.right).toBeLessThanOrEqual(FIELD_WIDTH);
    // It lands as far inside the field as it would have landed outside it
    const open = follow(
      { ...walled("none"), width: FIELD_WIDTH * 2, terrain: [...flatField(600).terrain, ...flatField(600).terrain] },
      out()
    );
    expect(seen.explosion!.x).toBeLessThan(FIELD_WIDTH - 100);
    expect(Math.abs(2 * FIELD_WIDTH - open.explosion!.x - seen.explosion!.x)).toBeLessThanOrEqual(3);
  });

  it("throw a projectile back from the top when they are rubber, and from the left side too", () => {
    const up = follow(walled("rubber"), { id: 1, owner: 0, weapon: "baby-missile", x: 640, y: 300, vx: 0, vy: -900 });
    expect(up.top).toBeGreaterThanOrEqual(0);
    expect(up.explosion!.x).toBe(640);
    const free = follow(walled("none"), { id: 1, owner: 0, weapon: "baby-missile", x: 640, y: 300, vx: 0, vy: -900 });
    expect(free.top).toBeLessThan(0);

    const left = follow(walled("rubber"), {
      id: 1,
      owner: 0,
      weapon: "baby-missile",
      x: 100,
      y: 400,
      vx: -400,
      vy: -300
    });
    expect(left.left).toBeGreaterThanOrEqual(0);
    expect(left.explosion!.x).toBeGreaterThan(100);
  });

  it("stop a projectile at a side or at the top when they are concrete: it goes off there", () => {
    const side = follow(walled("concrete"), out());
    expect(side.right).toBeLessThanOrEqual(FIELD_WIDTH);
    expect(side.explosion!.x).toBe(FIELD_WIDTH - 1);
    expect(side.explosion!.y).toBeLessThan(400);
    const up = follow(walled("concrete"), { id: 1, owner: 0, weapon: "baby-missile", x: 640, y: 300, vx: 0, vy: -900 });
    expect(up.explosion).toEqual(expect.objectContaining({ x: 640, y: 0 }));
  });

  it("throw a projectile back slower when they are padded, and faster when they are spring", () => {
    // Straight up: how high it comes back down from shows how fast it was thrown back from the top
    const back = (walls: FieldState["walls"]) => {
      let shots: Shot[] = [{ id: 1, owner: 0, weapon: "baby-missile", x: 640, y: 300, vx: 0, vy: -900 }];
      let fastest = 0;
      for (let step = 0; shots.length > 0 && step < 100000; step++) {
        shots = stepShots(walled(walls), shots).shots;
        for (const shot of shots) if (shot.vy > 0 && shot.y < 50) fastest = Math.max(fastest, shot.vy);
      }
      return fastest;
    };
    const rubber = back("rubber");
    expect(back("padded") / rubber).toBeCloseTo(WALL_BOUNCE.padded!, 1);
    expect(back("spring") / rubber).toBeCloseTo(WALL_BOUNCE.spring!, 1);
    // From a side, the same
    const side = (walls: FieldState["walls"]) => follow(walled(walls), out()).explosion!.x;
    expect(side("padded")).toBeGreaterThan(side("rubber"));
    expect(side("spring")).toBeLessThan(side("rubber"));
  });

  it("bring a projectile in from the other side when the field wraps around", () => {
    const seen = follow(walled("wraparound"), {
      id: 1,
      owner: 0,
      weapon: "baby-missile",
      x: FIELD_WIDTH - 100,
      y: 400,
      vx: 200,
      vy: -100
    });
    expect(seen.right).toBeLessThan(FIELD_WIDTH);
    // It went out on the right and landed on the left
    expect(seen.left).toBeLessThan(100);
    expect(seen.explosion!.x).toBeLessThan(FIELD_WIDTH / 2);
    const back = follow(walled("wraparound"), {
      id: 1,
      owner: 0,
      weapon: "baby-missile",
      x: 100,
      y: 400,
      vx: -200,
      vy: -100
    });
    expect(back.explosion!.x).toBeGreaterThan(FIELD_WIDTH / 2);
  });

  it("hit a tank that stands just inside the other side when the field wraps around", () => {
    const field = walled("wraparound", [{ x: 640 }, { x: 20 }]);
    follow(field, { id: 1, owner: 0, weapon: "nuke", x: FIELD_WIDTH - 60, y: 560, vx: 200, vy: -60 });
    expect(field.tanks[1].energy).toBeLessThan(100);
  });

  it("turn a roller back, or bring it in from the other side", () => {
    const slope = (walls: FieldState["walls"]) => {
      const field = walled(walls);
      // Ground that falls to the right all the way to the edge
      field.terrain = field.terrain.map((_, x) => [Math.round(300 + x * 0.3), FIELD_HEIGHT]);
      return follow(field, { id: 1, owner: 0, weapon: "roller", x: 1100, y: 100, vx: 0, vy: 0 });
    };
    expect(slope("none").explosion).toBeNull();
    expect(slope("rubber").explosion!.x).toBeGreaterThan(FIELD_WIDTH - 200);
    expect(slope("padded").explosion!.x).toBeGreaterThan(FIELD_WIDTH - 200);
    // Against concrete it goes off at the edge
    expect(slope("concrete").explosion!.x).toBe(FIELD_WIDTH - 1);
    expect(slope("wraparound").explosion!.x).toBeLessThan(400);
  });
});

describe("the accessories of a tank", () => {
  /** Drops a weapon of the first tank straight down at an x. */
  const drop = (field: FieldState, weapon: string, x: number, parachutes: Record<number, number> = {}) => {
    let shots: Shot[] = [{ id: 1, owner: 0, weapon, x, y: 300, vx: 0, vy: 0 }];
    const events = [];
    for (let step = 0; shots.length > 0 && step < 100000; step++) {
      const result = stepShots(field, shots, undefined, parachutes);
      events.push(...result.events);
      shots = result.shots;
    }
    return events;
  };
  const shielded = (shield: number) => flatField(600, [{ x: 100 }, { x: 700, shield, shieldMax: shield }]);

  it.each(["nuke", "baby-nuke"])(
    "hurts a tank above a %s when the blast has faded, and with the fall when it lands",
    (weapon) => {
      // The bomb falls 35 pixels aside of the tank: past its shield, which reaches 30
      const field = () => {
        const current = flatField(470, [{ x: 100 }, { x: 700, y: 430, shield: 20, shieldMax: 20 }]);
        for (let x = 686; x <= 714; x++) current.terrain[x] = [430, FIELD_HEIGHT];
        current.terrain[1000] = [60, 90, 470, FIELD_HEIGHT];
        return current;
      };

      const bare = field();
      const terrainBefore = bare.terrain.map((column) => [...column]);
      const cut = { op: "carve", x: 735, y: 470, r: blastRadius(findWeapon(weapon)!) } as const;
      // The blast is by where the tank is when it goes off: the shield takes its share, the tank the rest
      const blast = damageTo(bare.tanks[1], cut.x, cut.y, cut.r, findWeapon(weapon)!.damage);
      expect(blast).toBeGreaterThan(20);
      const left = Math.max(0, 100 - (blast - 20));
      const impact = stepShots(bare, [{ id: 1, owner: 0, weapon, x: 735, y: 469, vx: 0, vy: 120 }]);
      // Nothing is hurt while the explosion is shown
      expect(impact.events).toEqual([{ event: "explode", x: 735, y: 470, radius: cut.r, weapon }]);
      expect(bare.tanks[1]).toMatchObject({ energy: 100, shield: 20 });
      expect(impact.shots).toHaveLength(1);
      expect(bare.terrain).toEqual(terrainBefore);
      const terrainAtPeak = terrainBefore.map((column) => [...column]);
      applyTerrainOp(terrainAtPeak, cut, bare.height);
      expect(terrainAtPeak).not.toEqual(terrainBefore);
      let { shots } = impact;
      const duration = explosionTime(cut.r, weapon);
      const atPeak = Math.ceil(((duration * EXPLOSION_GROWTH + SHOTS_INTERVAL) * STEPS_PER_SECOND) / 1000);
      const afterFade = Math.ceil(((duration + SHOTS_INTERVAL) * STEPS_PER_SECOND) / 1000);
      for (let step = 1; step < afterFade; step++) {
        const next = stepShots(bare, shots);
        expect(next.events).toEqual(step === atPeak ? [{ event: "terrain", ops: [cut] }] : []);
        if (step === atPeak - 1) expect(bare.terrain).toEqual(terrainBefore);
        if (step === atPeak) expect(bare.terrain).toEqual(terrainAtPeak);
        expect(bare.tanks[1]).toMatchObject({ y: 430, energy: 100, shield: 20 });
        shots = next.shots;
      }
      expect(bare.terrain).toEqual(terrainAtPeak);
      // When the blast has faded the shield takes its share and the tank the rest, and the dirt comes down
      const afterFlash = stepShots(bare, shots);
      expect(afterFlash.events).toEqual([
        { event: "shield", id: 1, amount: 20, by: 0 },
        { event: "damage", id: 1, amount: 100 - left, energy: left, by: 0 },
        { event: "terrain", ops: [{ op: "settle" }] }
      ]);
      expect(bare.tanks[1].shield).toBe(0);
      expect(bare.terrain).not.toEqual(terrainAtPeak);
      expect(bare.tanks[1].energy).toBe(left);
      shots = afterFlash.shots;
      const events: ShotEvent[] = [];
      for (let step = 0; shots.length > 0 && step < STEPS_PER_SECOND; step++) {
        const next = stepShots(bare, shots);
        // A tank that the blast destroyed explodes later: that is tested on its own
        shots = next.shots.filter((shot) => !shot.death);
        events.push(...next.events);
      }
      expect(shots).toEqual([]);
      const fall = bare.tanks[1].y - 430;
      expect(fall).toBeGreaterThan(0);
      // The fall hurts only a tank that the blast left alive, and only when it has landed
      const landing = Math.min(left, Math.floor(fall));
      expect(events.filter((event) => event.event === "damage")).toEqual(
        landing > 0 ? [{ event: "damage", id: 1, amount: landing, energy: left - landing, by: 0 }] : []
      );

      const protectedTank = field();
      const parachutes = { 1: 1 };
      const protectedEvents = drop(protectedTank, weapon, 735, parachutes);
      if (left > 0) {
        // A parachute takes the fall, not the blast
        expect(protectedEvents).toContainEqual({ event: "parachute", id: 1 });
        expect(parachutes[1]).toBe(0);
      }
      expect(protectedEvents.filter((event) => event.event === "damage")).toEqual([
        { event: "damage", id: 1, amount: 100 - left, energy: left, by: 0 }
      ]);
      expect(protectedTank.tanks[1]).toMatchObject({ y: 430 + fall, energy: left, shield: 0 });
    }
  );

  it("leaves loose dirt hanging after the flash when Suspend Dirt applies", () => {
    const field = flatField(470);
    field.terrain[800] = [60, 90, 470, FIELD_HEIGHT];
    let { shots } = stepShots(
      field,
      [{ id: 1, owner: 0, weapon: "nuke", x: 400, y: 469, vx: 0, vy: 120 }],
      undefined,
      {},
      () => true
    );
    expect(field.terrain[400][0]).toBe(470);
    let terrainAtPeak: Terrain | undefined;
    for (let step = 0; shots.length && step < STEPS_PER_SECOND * 4; step++) {
      const next = stepShots(field, shots);
      if (next.events.some((event) => event.event === "terrain" && event.ops.some((op) => op.op === "carve"))) {
        expect(terrainAtPeak).toBeUndefined();
        terrainAtPeak = field.terrain.map((column) => [...column]);
      }
      shots = next.shots;
    }
    expect(terrainAtPeak?.[400][0]).toBeGreaterThan(470);
    expect(shots).toEqual([]);
    expect(field.terrain[800]).toEqual([60, 90, 470, FIELD_HEIGHT]);
    expect(field.terrain).toEqual(terrainAtPeak);
  });

  it("take the damage of an explosion beside them with a shield, as long as the shield lasts", () => {
    const bare = shielded(0);
    drop(bare, "baby-nuke", 740);
    const damage = 100 - bare.tanks[1].energy;
    expect(damage).toBeGreaterThan(30);

    const field = shielded(100);
    const events = drop(field, "baby-nuke", 740);
    const taken = 100 - field.tanks[1].shield;
    expect(taken).toBeGreaterThan(30);
    expect(events).toContainEqual({ event: "shield", id: 1, amount: taken, by: 0 });
    // What the shield took did not reach the tank: only the rest of the blast and the fall into the crater hurt
    expect(100 - field.tanks[1].energy).toBeLessThan(damage);
  });

  it("stop a projectile that hits the shield directly: it does not explode, and the shield loses a little, as in the original", () => {
    // Measured: a Shield loses a tenth of itself, whatever hits it
    for (const weapon of ["baby-missile", "missile", "baby-nuke", "nuke"]) {
      const field = shielded(100);
      const before = field.terrain.map((column) => [...column]);
      const events = drop(field, weapon, 700);
      expect(events).toEqual([{ event: "shield", id: 1, amount: 10, by: 0 }]);
      expect(field.tanks[1]).toMatchObject({ shield: 90, shieldMax: 100, energy: 100, y: 600 });
      expect(field.terrain).toEqual(before);
    }
    // And a Heavy Shield 7 hundredths
    const heavy = shielded(200);
    expect(drop(heavy, "nuke", 700)).toEqual([{ event: "shield", id: 1, amount: 14, by: 0 }]);
    expect(heavy.tanks[1].shield).toBe(186);
    expect(shieldHitCost({ shieldMax: 100 })).toBe(10);
    expect(shieldHitCost({ shieldMax: 200 })).toBe(14);
  });

  it("stop a bomb of a Funky Bomb that is thrown into them from beside the tank, or comes up out of the dirt", () => {
    // Thrown from where the Funky Bomb went off in the ground 25 pixels aside of the tank, inside the ring
    // that is in the dirt there: its first pixel in the air is under the shield
    for (const vx of [-60, 0]) {
      const field = shielded(200);
      let shots: Shot[] = [
        { id: 2, owner: 0, weapon: "funky-bomb", x: 725, y: 602, vx, vy: -200, part: 0, warhead: true, leaving: 40 }
      ];
      const events = [];
      for (let step = 0; shots.length > 0 && step < 2000; step++) {
        const result = stepShots(field, shots);
        events.push(...result.events);
        shots = result.shots;
      }
      expect(events).toEqual([{ event: "shield", id: 1, amount: 14, by: 0 }]);
      expect(field.tanks[1].energy).toBe(100);
    }
  });

  it("are gone when a direct hit takes the last of them, and the next shot hits the tank", () => {
    const field = shielded(100);
    field.tanks[1].shield = 4;
    expect(drop(field, "missile", 700)).toEqual([{ event: "shield", id: 1, amount: 4, by: 0 }]);
    expect(field.tanks[1]).toMatchObject({ shield: 0, shieldMax: 0, energy: 100 });
    drop(field, "missile", 700);
    expect(field.tanks[1].energy).toBeLessThan(100);
  });

  it("meet a shield as far from the middle of the bottom of the tank as the ring of the original is", () => {
    // 15 pixels of the original, which are 30 of ours: what falls 28 aside of the tank meets the shield
    const near = shielded(100);
    expect(drop(near, "missile", 728).some((event) => event.event === "explode")).toBe(false);
    expect(near.tanks[1].shield).toBe(90);
    // And what falls 33 aside goes past it to the ground
    const past = drop(shielded(100), "missile", 733).find((event) => event.event === "explode") as { y: number };
    expect(past.y).toBeGreaterThanOrEqual(599);
  });

  it("go off on the shield of another tank as hitting its top did before, so that a shield lasts as long", () => {
    const top = { ...shielded(0).tanks[1] };
    expect(damageOnShield({ ...top, shield: 100 }, 700, 600 - SHIELD_RADIUS, 40, 100)).toBe(
      damageTo(top, 700, 600 - TANK_HEIGHT, 40, 100)
    );
  });

  it("let through what is more than the shield takes, and are gone then", () => {
    const field = shielded(10);
    const events = drop(field, "baby-nuke", 740);
    expect(events).toContainEqual({ event: "shield", id: 1, amount: 10, by: 0 });
    expect(field.tanks[1]).toMatchObject({ shield: 0, shieldMax: 0 });
    expect(field.tanks[1].energy).toBeLessThan(70);
  });

  it("do not protect a tank from its own shot", () => {
    const field = flatField(600, [{ x: 700, shield: 100, shieldMax: 100 }]);
    const events = drop(field, "missile", 700);
    expect(events.filter((event) => event.event === "shield")).toEqual([]);
    expect(field.tanks[0].shield).toBe(100);
    expect(field.tanks[0].energy).toBeLessThan(70);
  });

  it("open a parachute when a tank falls far enough to be hurt, and take the damage of the fall", () => {
    const bare = flatField(600, [{ x: 100 }, { x: 700 }]);
    drop(bare, "riot-bomb", 705);
    expect(bare.tanks[1].energy).toBeLessThan(90);

    const field = flatField(600, [{ x: 100 }, { x: 700 }]);
    const parachutes = { 1: 2 };
    const events = drop(field, "riot-bomb", 705, parachutes);
    expect(events).toContainEqual({ event: "parachute", id: 1 });
    expect(field.tanks[1].energy).toBe(100);
    // The tank still came down
    expect(field.tanks[1].y).toBeGreaterThan(600);
    expect(parachutes).toEqual({ 1: 1 });
  });

  it("keep the turn open twice as long for a tank that comes down under a parachute", () => {
    /** How many steps it takes until nothing is in the air, and how far the other tank fell. */
    const until = (parachutes: Record<number, number>) => {
      // A shield takes the blast, so that the tank lives through the fall without a parachute too
      const field = shielded(200);
      // A Baby Nuke beside the tank: the tank comes down when the blast has faded and the dirt settles
      let shots: Shot[] = [{ id: 1, owner: 0, weapon: "baby-nuke", x: 735, y: 300, vx: 0, vy: 0 }];
      let steps = 0;
      for (; shots.length > 0 && steps < 100000; steps++) shots = stepShots(field, shots, undefined, parachutes).shots;
      return { steps, fall: field.tanks[1].y - 600 };
    };
    const free = until({});
    const slow = until({ 1: 1 });
    expect(slow.fall).toBe(free.fall);
    expect(free.fall).toBeGreaterThan(0);
    expect(fallSeconds(free.fall, true)).toBe(2 * fallSeconds(free.fall));
    // The tank is shown coming down for as long, and what is over only then waits for it
    const landing = (parachute: boolean) => Math.ceil(fallSeconds(free.fall, parachute) * STEPS_PER_SECOND);
    expect(slow.steps - free.steps).toBe(landing(true) - landing(false));
    expect(slow.steps).toBeGreaterThan(free.steps);
  });

  it("do not waste a parachute on a small fall, and have none to open when there are none", () => {
    // A Baby Missile beside the tank takes a little of the ground from under it
    const field = flatField(600, [{ x: 100 }, { x: 700 }]);
    const parachutes = { 1: 1 };
    const events = drop(field, "riot-bomb", 700 + TANK_WIDTH / 2 + 58, parachutes);
    expect(events.filter((event) => event.event === "parachute")).toEqual([]);
    expect(parachutes).toEqual({ 1: 1 });

    const none = flatField(600, [{ x: 100 }, { x: 700 }]);
    const without = drop(none, "riot-bomb", 705, { 1: 0 });
    expect(without.filter((event) => event.event === "parachute")).toEqual([]);
    expect(none.tanks[1].energy).toBeLessThan(90);
  });
});

describe("the weapons of the fourth phase", () => {
  /**
   * Flies everything until nothing is in the air, and tells all that happened. A tank that is
   * destroyed does not explode here: that is tested on its own.
   */
  const play = (field: FieldState, first: Shot) => {
    let shots = [first];
    let id = first.id;
    const events = [];
    for (let step = 0; shots.length > 0 && step < 100000; step++) {
      const result = stepShots(field, shots, () => ++id);
      events.push(...result.events);
      shots = result.shots.filter((shot) => !shot.death);
    }
    return events;
  };
  const explosions = (events: ReturnType<typeof play>) =>
    events.flatMap((event) => (event.event === "explode" ? [event] : []));
  const falling = (weapon: string, x: number, vx = 0): Shot => ({ id: 1, owner: 0, weapon, x, y: 300, vx, vy: 0 });

  it("goes off at the bottom of the field, where a hole goes down to it, as on the ground", () => {
    // A shaft from the top to the bottom of the field
    const field = flatField(600);
    for (let x = 600; x <= 680; x++) field.terrain[x] = [];
    const missile = explosions(play(field, falling("missile", 640)));
    expect(missile).toHaveLength(1);
    expect(missile[0]).toMatchObject({ x: 640, y: FIELD_HEIGHT });

    const funky = explosions(play(field, falling("funky-bomb", 640)));
    expect(funky).toHaveLength(2 + funkyCount(1, 640));
    expect(funky[0]).toMatchObject({ x: 640, y: FIELD_HEIGHT });
  });

  it.each([
    ["baby-missile", 1],
    ["missile", 1],
    // Its first ball, its bombs and its last ball
    ["funky-bomb", 2 + funkyCount(1, 640)],
    ["deaths-head", 9]
  ])("opens each %s crater at full size and settles only after the last blast", (weapon, count) => {
    const field = flatField(600, [
      { x: 100, angle: 60, power: 500 },
      { x: 20, y: 60 }
    ]);
    // This dirt is outside the blast area and can move only when gravity resumes.
    field.terrain[20] = [60, 90, 600, FIELD_HEIGHT];
    let shots = [weapon === "deaths-head" ? launch(field.tanks[0], 1, weapon) : falling(weapon, 640)];
    const peakSteps: number[] = [];
    const carveSteps: number[] = [];
    const settles: number[] = [];
    let lastFade = 0;
    for (let step = 0; shots.length && step < STEPS_PER_SECOND * 15; step++) {
      const result = stepShots(field, shots);
      // The explosion of a tank that the blasts destroy is not what is measured here
      shots = result.shots.filter((shot) => !shot.death);
      for (const event of result.events) {
        if (event.event === "explode") {
          const duration = explosionTime(event.radius, weapon, isFunkyLast(event));
          const stepsAt = (ms: number) => step + Math.ceil(((ms + SHOTS_INTERVAL) * STEPS_PER_SECOND) / 1000);
          peakSteps.push(stepsAt(duration * EXPLOSION_GROWTH));
          lastFade = Math.max(lastFade, stepsAt(duration));
        }
        if (event.event === "terrain") {
          for (const op of event.ops) {
            if (op.op === "carve") carveSteps.push(step);
            if (op.op === "settle") settles.push(step);
          }
        }
      }
      if (!settles.length) {
        expect(field.terrain[20]).toEqual([60, 90, 600, FIELD_HEIGHT]);
        expect(field.tanks[1].y).toBe(60);
      }
    }
    expect(shots).toEqual([]);
    expect(carveSteps).toHaveLength(count);
    expect(carveSteps).toEqual(peakSteps.sort((a, b) => a - b));
    expect(settles).toEqual([lastFade]);
    expect(field.terrain[20]).toEqual([570, FIELD_HEIGHT]);
    expect(field.tanks[1].y).toBe(570);
  });

  it("split a Death's Head into nine large warheads", () => {
    const field = flatField(600, [{ x: 100, angle: 60, power: 500 }]);
    const blasts = explosions(play(field, launch(field.tanks[0], 1, "deaths-head")));
    expect(blasts).toHaveLength(9);
    expect(blasts.every((blast) => blast.radius === 70)).toBe(true);
    expect(new Set(blasts.map((blast) => blast.x)).size).toBe(9);
  });

  it("explode a Leap Frog three times, each time larger and further the way it was going", () => {
    const blasts = explosions(play(flatField(600), falling("leap-frog", 400, 120)));
    expect(blasts.map((blast) => blast.radius)).toEqual(LEAP_FROG_RADII.map((radius) => radius * 2));
    expect(blasts[1].x).toBeGreaterThan(blasts[0].x);
    expect(blasts[2].x).toBeGreaterThan(blasts[1].x);
    // A leap is a leap, not a flight: the three are within reach of each other
    expect(blasts[2].x - blasts[0].x).toBeLessThan(400);

    const left = explosions(play(flatField(600), falling("leap-frog", 400, -120)));
    expect(left[2].x).toBeLessThan(left[0].x);
  });

  it("hit a tank with all three explosions of a Leap Frog that comes down on it", () => {
    const field = flatField(600, [{ x: 100 }, { x: 700 }]);
    const events = play(field, falling("leap-frog", 700));
    expect(explosions(events)).toHaveLength(3);
    expect(field.tanks[1].energy).toBeLessThan(100);
  });

  it("stop a Leap Frog that comes down on a shield, as any projectile: it does not explode or leap", () => {
    const field = flatField(600, [{ x: 100 }, { x: 700, shield: 100, shieldMax: 100 }]);
    const events = play(field, falling("leap-frog", 700));
    expect(explosions(events)).toHaveLength(0);
    expect(field.tanks[1]).toMatchObject({ shield: 90, energy: 100 });
  });

  it("throw bombs around where a Funky Bomb hits: each explodes where it comes down", () => {
    const field = flatField(600);
    const blasts = explosions(play(field, falling("funky-bomb", 640)));
    expect(blasts).toHaveLength(2 + funkyCount(1, 640));
    expect(blasts[0]).toMatchObject({ x: 640, y: 600, radius: 40 });
    const thrown = blasts.slice(1, -1).map((blast) => blast.x);
    // To places of their own, but for two that may come down together, and never further than the furthest a bomb is thrown
    expect(new Set(thrown).size).toBeGreaterThanOrEqual(thrown.length - 1);
    for (const x of thrown) expect(Math.abs(x - 640)).toBeLessThan(FUNKY_FURTHEST + 60);
    // The same bomb at the same place scatters the same way
    expect(explosions(play(flatField(600), falling("funky-bomb", 640)))).toEqual(blasts);
  });

  it("set off a last, large ball where a Funky Bomb hit, when the balls of its bombs are gone, as the original", () => {
    const field = flatField(600);
    let shots: Shot[] = [falling("funky-bomb", 640)];
    let id = 1;
    const seen: { step: number; weapon: string; radius: number; part?: number; x: number; y: number }[] = [];
    const carved: { step: number; r: number }[] = [];
    let settled = -1;
    for (let step = 0; shots.length > 0 && step < STEPS_PER_SECOND * 30; step++) {
      const result = stepShots(field, shots, () => ++id);
      shots = result.shots;
      for (const event of result.events) {
        if (event.event === "explode") seen.push({ step, ...event });
        if (event.event !== "terrain") continue;
        for (const op of event.ops) {
          if (op.op === "carve") carved.push({ step, r: op.r });
          if (op.op === "settle") settled = step;
        }
      }
    }
    const last = seen[seen.length - 1];
    // Twice the radius of the first ball: 40 pixels of the original against 20
    expect(seen[0]).toMatchObject({ x: 640, y: 600, radius: 40 });
    expect(last).toMatchObject({ x: 640, y: 600, radius: 80 });
    expect(last.part).toBeUndefined();
    expect(isFunkyLast(last)).toBe(true);
    expect(seen.filter((blast) => isFunkyLast(blast))).toHaveLength(1);
    // Only when every ball before it has been shown to its end
    for (const blast of seen.slice(0, -1)) {
      const fades = blast.step + Math.floor((explosionTime(blast.radius, "funky-bomb") * STEPS_PER_SECOND) / 1000);
      expect(last.step).toBeGreaterThanOrEqual(fades);
    }
    // It digs a crater of its size, and the dirt falls only after it
    const crater = carved[carved.length - 1];
    expect(crater.r).toBe(80);
    expect(crater.step).toBeGreaterThan(last.step);
    expect(settled).toBeGreaterThan(crater.step);
    expect(field.terrain[640 + 70][0]).toBeGreaterThan(600);
  });

  it("hurt a tank that the last ball of a Funky Bomb reaches, as an explosion of its radius does", () => {
    // 60 pixels from where the Funky Bomb hit: out of reach of its first ball, within that of the last
    const field = flatField(600, [{ x: 100 }, { x: 700 }]);
    const tank = { ...field.tanks[1] };
    const reach = blastRadius(findWeapon("funky-bomb")!);
    expect(damageTo(tank, 640, 600, reach, 75)).toBe(0);
    const most = damageTo(tank, 640, 600, 2 * reach, 75);
    expect(most).toBeGreaterThan(10);
    // The last ball alone, as it waits when nothing else of its Funky Bomb is left
    const last: Shot = {
      id: 5,
      owner: 0,
      weapon: "funky-bomb",
      blastGroup: 1,
      last: true,
      x: 640,
      y: 600,
      vx: 0,
      vy: 0
    };
    const events = play(field, last);
    expect(explosions(events)).toEqual([{ event: "explode", x: 640, y: 600, radius: 2 * reach, weapon: "funky-bomb" }]);
    // What the blast takes comes first, the fall into its crater after it
    expect(events.find((event) => event.event === "damage")).toMatchObject({ id: 1, by: 0, amount: most });
    expect(field.tanks[1].energy).toBeLessThanOrEqual(100 - most);
  });

  it("tell the last ball of a Funky Bomb from its other balls at every Scale", () => {
    for (const scale of ["normal", "medium", "large"] as const) {
      const factor = SCALE_FACTORS[scale];
      expect(isFunkyLast({ weapon: "funky-bomb", radius: 80 * factor }, scale)).toBe(true);
      // The first ball, and a bomb as large as they come
      expect(isFunkyLast({ weapon: "funky-bomb", radius: 40 * factor }, scale)).toBe(false);
      expect(isFunkyLast({ weapon: "funky-bomb", radius: 80 * factor, part: 2 }, scale)).toBe(false);
      expect(isFunkyLast({ weapon: "baby-nuke", radius: 80 * factor }, scale)).toBe(false);
    }
  });

  it("throws from five to ten bombs from a Funky Bomb, as the original", () => {
    const counts = new Set<number>();
    for (let id = 1; id <= 40; id++) for (let x = 400; x <= 880; x += 60) counts.add(funkyCount(id, x));
    expect([...counts].sort((a, b) => a - b)).toEqual([5, 6, 7, 8, 9, 10]);
    expect([FUNKY_BOMBS_LEAST, FUNKY_BOMBS_MOST]).toEqual([5, 10]);
  });

  it("throws the bombs of a Funky Bomb to either side, each at a speed of its own up to the most", () => {
    // Many bombs, each at a place of its own, so that the chance is not that of one throw
    const speeds: number[] = [];
    for (let x = 400; x <= 880; x += 20) {
      const field = flatField(600);
      let thrown: Shot[] = [falling("funky-bomb", x)];
      let id = 1;
      while (thrown.every((shot) => shot.part === undefined)) thrown = stepShots(field, thrown, () => ++id).shots;
      thrown = thrown.filter((shot) => shot.part !== undefined);
      expect(thrown).toHaveLength(funkyCount(1, x));
      speeds.push(...thrown.map((shot) => shot.vx));
    }
    const share = (test: (speed: number) => boolean) => speeds.filter(test).length / speeds.length;
    expect(Math.max(...speeds.map(Math.abs))).toBeLessThanOrEqual(FUNKY_ASIDE);
    // A pixel of the original a step at the most, as measured, on a screen of the 360 pixels of its default mode:
    // against the width of the field that is 640 / 360 times as fast as on the 640 that the field otherwise follows
    expect(FUNKY_MODE).toBeCloseTo(640 / 360);
    expect(FUNKY_ASIDE).toBeCloseTo((1 * (640 / 360) * 2) / 0.0375);
    // So over level ground at the bottom of the field a bomb comes down up to 152 pixels of 640x480 away: 304 here
    expect(FUNKY_FURTHEST).toBeCloseTo(304, 0);
    // Any speed is as likely: about as many to each side, and about half of them slower than half the most
    expect(share((speed) => speed < 0)).toBeGreaterThan(0.4);
    expect(share((speed) => speed < 0)).toBeLessThan(0.6);
    expect(share((speed) => Math.abs(speed) < FUNKY_ASIDE / 2)).toBeGreaterThan(0.4);
    expect(share((speed) => Math.abs(speed) < FUNKY_ASIDE / 2)).toBeLessThan(0.6);
  });

  it("throws all the bombs of a Funky Bomb as high, and the higher the lower on the field it goes off", () => {
    /** How high over where it went off each bomb of a Funky Bomb rises, when the ground is at a height. */
    const rises = (ground: number) => {
      const field = flatField(ground);
      let shots: Shot[] = [{ ...falling("funky-bomb", 640), y: ground - 50 }];
      let id = 1;
      const tops: Record<number, number> = {};
      for (let step = 0; shots.length > 0 && step < 5000; step++) {
        shots = stepShots(field, shots, () => ++id).shots;
        for (const shot of shots) {
          if (shot.part !== undefined && !shot.wait) tops[shot.part] = Math.min(tops[shot.part] ?? ground, shot.y);
        }
      }
      return Object.values(tops).map((top) => ground - top);
    };
    // As measured in the original: 182 of its pixels at the bottom of the field, and 40 of them 247 higher
    const low = rises(FIELD_HEIGHT);
    const high = rises(FIELD_HEIGHT - 494);
    expect(low).toHaveLength(funkyCount(1, 640));
    for (const rise of low) expect(Math.abs(rise - 364)).toBeLessThan(8);
    for (const rise of high) expect(Math.abs(rise - 80)).toBeLessThan(8);
    // The speed falls evenly with the height, and not under the least
    expect(funkyUp({ height: 720 }, 720)).toBeCloseTo((8.55 * 2) / 0.0375);
    expect(funkyUp({ height: 720 }, 520)).toBeCloseTo(((8.55 - 1.84) * 2) / 0.0375);
    expect(funkyUp({ height: 720 }, 0)).toBeCloseTo((2 * 2) / 0.0375);
  });

  it("throws the bombs of a Funky Bomb as high and as far in every gravity, as the original", () => {
    /** How high each bomb of a Funky Bomb rises and how far from it each goes off, in a gravity. */
    const thrown = (gravity: number) => {
      const field = { ...flatField(600), gravity };
      let shots: Shot[] = [{ ...falling("funky-bomb", 640), y: 550 }];
      let id = 1;
      const tops: Record<number, number> = {};
      const ends: Record<number, number> = {};
      for (let step = 0; shots.length > 0 && step < 20000; step++) {
        const result = stepShots(field, shots, () => ++id);
        shots = result.shots;
        for (const shot of shots) {
          if (shot.part !== undefined && !shot.wait) tops[shot.part] = Math.min(tops[shot.part] ?? 600, shot.y);
        }
        for (const event of result.events) {
          if (event.event === "explode" && event.part !== undefined) ends[event.part] = event.x - 640;
        }
      }
      return { rises: Object.values(tops).map((top) => 600 - top), ends: Object.values(ends) };
    };
    const usual = thrown(0.2);
    expect(usual.rises).toHaveLength(funkyCount(1, 640));
    for (const gravity of [0.05, 1]) {
      const other = thrown(gravity);
      expect(other.ends).toHaveLength(usual.ends.length);
      other.ends.forEach((end, part) => expect(Math.abs(end - usual.ends[part])).toBeLessThan(12));
      // In a strong gravity a bomb is up and down within a few steps, so its top is seen only in a weak one
      if (gravity < 0.2) {
        other.rises.forEach((rise, part) => expect(Math.abs(rise - usual.rises[part])).toBeLessThan(12));
      }
      expect(funkyRise({ gravity }, funkyUp({ height: 720, gravity }, 720))).toBeCloseTo(
        funkyRise({}, funkyUp({ height: 720 }, 720))
      );
    }
    // The speeds go as the square root of the gravity: half as fast in a quarter of it, and in the air twice as long
    expect(funkyUp({ height: 720, gravity: 0.05 }, 720)).toBeCloseTo(funkyUp({ height: 720 }, 720) / 2);
    expect(funkyAside({ gravity: 0.05 })).toBeCloseTo(FUNKY_ASIDE / 2);
    expect(funkyAside({})).toBeCloseTo(FUNKY_ASIDE);
    const up = (gravity: number) => funkyUp({ height: 720, gravity }, 720);
    expect(funkyFlight({ gravity: 0.05 }, up(0.05))).toBeCloseTo(2 * funkyFlight({ gravity: 0.2 }, up(0.2)));
  });

  it("does not let the wind push the bombs of a Funky Bomb, as the original", () => {
    /** Where a projectile thrown straight up from the ground goes off in a gale: as a bomb of a Funky Bomb, or not. */
    const lands = (part?: number) => {
      const field = { ...flatField(600), wind: 100 };
      const bomb = { id: 5, owner: 0, weapon: "funky-bomb", warhead: true, size: 1, x: 640, y: 590, vx: 0, vy: -400 };
      let shots: Shot[] = [{ ...bomb, ...(part === undefined ? {} : { part }) }];
      for (let step = 1; step < 2000; step++) {
        const result = stepShots(field, shots);
        shots = result.shots;
        const blast = explosions(result.events)[0];
        if (blast) return blast.x;
      }
      throw new Error("It never came down");
    };
    // Any other projectile is carried far downwind; the bomb comes down where it was thrown from
    expect(lands()).toBeGreaterThan(640 + 200);
    expect(lands(0)).toBe(640);
  });

  it("throws no bomb of a Funky Bomb out of the field: beside a side they are thrown slower, as the original", () => {
    for (const x of [6, 30, 70, 120, FIELD_WIDTH - 120, FIELD_WIDTH - 70, FIELD_WIDTH - 30, FIELD_WIDTH - 6]) {
      for (const pit of [false, true]) {
        const field = flatField(600);
        // A pit to the bottom of the field between the Funky Bomb and the side: a bomb falls further there
        if (pit) for (let at = 0; at < FIELD_WIDTH; at++) if (Math.abs(at - x) > 50) field.terrain[at] = [];
        const blasts = explosions(play(field, falling("funky-bomb", x)));
        // Every bomb goes off: none has flown out of the field
        expect(blasts).toHaveLength(2 + funkyCount(1, x));
        const bombs = blasts.slice(1, -1);
        for (const blast of bombs) {
          expect(blast.x).toBeGreaterThanOrEqual(0);
          expect(blast.x).toBeLessThanOrEqual(FIELD_WIDTH);
        }
        // To the side of the field that is far they still go as far as they did
        const inward = bombs.map((blast) => (x < FIELD_WIDTH / 2 ? blast.x - x : x - blast.x));
        expect(Math.max(...inward)).toBeGreaterThan(20);
      }
    }
    // Far from the sides nothing holds them back: over level ground the furthest still come down past half the furthest
    const far = explosions(play(flatField(600), falling("funky-bomb", 640))).slice(1, -1);
    expect(Math.max(...far.map((blast) => Math.abs(blast.x - 640)))).toBeGreaterThan(FUNKY_FURTHEST / 2);
    expect(FUNKY_INSIDE).toBe(2);
  });

  it("throws the bombs of a Funky Bomb one at a time: each when the ball of the one before has grown, as the original", () => {
    const field = flatField(600);
    let shots: Shot[] = [falling("funky-bomb", 640)];
    let id = 1;
    /** The step at which each explosion went off: the first ball, then the bombs by their number. */
    const went: { step: number; radius: number; part?: number }[] = [];
    /** The first step at which each bomb was in the air, by its number. */
    const left: number[] = [];
    let most = 0;
    for (let step = 0; shots.length > 0 && step < 3000; step++) {
      const result = stepShots(field, shots, () => ++id);
      shots = result.shots;
      for (const event of result.events) {
        if (event.event === "explode") went.push({ step, radius: event.radius, part: event.part });
      }
      const flying = shots.filter((shot) => shot.part !== undefined && !shot.wait);
      most = Math.max(most, flying.length);
      for (const shot of flying) left[shot.part!] ??= step;
    }
    const bombs = funkyCount(1, 640);
    // Never two in the air, and they go off in the order they are thrown in
    expect(most).toBe(1);
    expect(went.slice(1, -1).map((blast) => blast.part)).toEqual(Array.from({ length: bombs }, (_, part) => part));
    expect(left).toHaveLength(bombs);
    /** How many steps the ball of an explosion grows for. */
    const grows = (radius: number) =>
      Math.floor((explosionTime(radius, "funky-bomb") * EXPLOSION_GROWTH * STEPS_PER_SECOND) / 1000);
    for (let part = 0; part < bombs; part++) {
      // The ball before it: that of the Funky Bomb for the first bomb, that of the bomb before for the others
      const before = went[part];
      expect(left[part]).toBeGreaterThanOrEqual(before.step + grows(before.radius));
      // And no later than a tenth of a second after that
      expect(left[part]).toBeLessThanOrEqual(before.step + grows(before.radius) + STEPS_PER_SECOND / 10);
    }
  });

  it("throws the next bomb of a Funky Bomb when the one before it has flown out of the field", () => {
    const field = flatField(600);
    const bomb = { owner: 0, weapon: "funky-bomb", warhead: true, blastGroup: 1, size: 1, x: 640, y: 600 };
    let shots: Shot[] = [
      // Far past the side, and going down: it is gone at once, with no explosion
      { ...bomb, id: 2, part: 0, x: -5000, y: 300, vx: -100, vy: 100 },
      { ...bomb, id: 3, part: 1, vx: 20, vy: -300, wait: 4, behind: true }
    ];
    const blasts: ShotEvent[] = [];
    let thrown = -1;
    for (let step = 0; shots.length > 0 && step < 600; step++) {
      const result = stepShots(field, shots);
      shots = result.shots;
      blasts.push(...explosions(result.events));
      if (thrown < 0 && shots.some((shot) => shot.part === 1 && !shot.wait)) thrown = step;
    }
    // It waited its four steps from when the other was gone, and went off where it came down
    expect(thrown).toBeGreaterThanOrEqual(4);
    expect(thrown).toBeLessThanOrEqual(6);
    expect(blasts).toHaveLength(1);
    expect(blasts[0]).toMatchObject({ part: 1 });
  });

  it("flies the bombs of a Funky Bomb the same way as any projectile, in a fraction of the time", () => {
    /** Where and at which step a projectile thrown up from the ground goes off: as a bomb of a Funky Bomb, or not. */
    const flight = (part?: number) => {
      const field = flatField(600);
      let shots: Shot[] = [
        {
          id: 5,
          owner: 0,
          weapon: "missile",
          warhead: true,
          x: 640,
          y: 590,
          vx: 37,
          vy: -410,
          ...(part === undefined ? {} : { part })
        }
      ];
      for (let step = 1; step < 2000; step++) {
        const result = stepShots(field, shots);
        shots = result.shots;
        const blast = explosions(result.events)[0];
        if (blast) return { x: blast.x, y: blast.y, step };
      }
      throw new Error("It never came down");
    };
    const slow = flight();
    const fast = flight(0);
    // The same place, to the pixel: only the time differs
    expect({ x: fast.x, y: fast.y }).toEqual({ x: slow.x, y: slow.y });
    expect(FUNKY_PACE).toBe(24);
    expect(fast.step).toBe(Math.ceil(slow.step / FUNKY_PACE));
    // As long as told for those who show it: over level ground, by how fast it is thrown upwards
    expect(funkyFlight({}, 410)).toBeCloseTo(slow.step / STEPS_PER_SECOND / FUNKY_PACE, 1);
    expect(funkyFlight({ gravity: 0.4 }, 410)).toBeCloseTo(funkyFlight({}, 410) / 2);
  });

  it("do not set off the bombs of a Funky Bomb at the tank it hit: they fly out of it first", () => {
    const field = flatField(600, [{ x: 100 }, { x: 700 }]);
    const blasts = explosions(play(field, falling("funky-bomb", 700)));
    expect(blasts).toHaveLength(2 + funkyCount(1, 700));
    expect(
      blasts.slice(1, -1).filter((blast) => Math.abs(blast.x - 700) > TANK_WIDTH / 2).length
    ).toBeGreaterThanOrEqual(funkyCount(1, 700) - 2);
  });

  it("set off each bomb of a Funky Bomb, also one thrown from inside a slope that it does not come out of", () => {
    // Hills whose valleys are deeper than the field: a bomb thrown from the slope where the Funky Bomb hit
    // went on inside the dirt and fell out of the bottom of a valley, as it had not yet come out of where
    // it started. Only the dirt of the crater it was thrown from lets it through.
    const field = flatField(600);
    field.terrain = field.terrain.map((_, x) => [Math.round(540 + 170 * Math.sin(x * 0.022 + 94)), FIELD_HEIGHT]);
    const blasts = explosions(play(field, { id: 94, owner: 0, weapon: "funky-bomb", x: 338, y: 0, vx: 0, vy: 0 }));
    expect(blasts).toHaveLength(2 + funkyCount(94, 338));
  });

  it("do nothing with a smoke tracer", () => {
    const field = flatField(600, [{ x: 100 }, { x: 700 }]);
    const before = JSON.stringify(field);
    expect(play(field, falling("smoke-tracer", 700))).toEqual([]);
    expect(JSON.stringify(field)).toBe(before);
  });

  it("dig a buried tank out with a riot charge, without harm to it", () => {
    const field = flatField(600, [{ x: 100 }, { x: 700, angle: 90, power: 0 }]);
    play(field, falling("dirt-ball", 700));
    const tip = 600 - TANK_HEIGHT - TURRET_LENGTH;
    expect(isDirt(field.terrain, 700, tip - 30)).toBe(true);

    const shot = launch(field.tanks[1], 2, "riot-charge");
    // It goes nowhere: only the way the turret points is in it
    expect(Math.hypot(shot.vx, shot.vy)).toBeCloseTo(1);
    const result = stepShots(field, [shot]);
    expect(result.shots).toEqual([]);
    expect(result.events.map((event) => event.event)).toEqual(["explode", "terrain"]);
    expect(field.tanks[1]).toMatchObject({ y: 600, energy: 100 });
    // The way up from the turret is open
    for (let y = tip; y > 0; y--) expect(isDirt(field.terrain, 700, y)).toBe(false);
  });

  it("destroy a wedge of dirt the way the turret points: wider further away, and as far as the weapon reaches", () => {
    const wedge = (weapon: string, angle: number) => {
      const field = flatField(600, [{ x: 100, angle }]);
      const shot = launch(field.tanks[0], 1, weapon);
      const terrain = stepShots(field, [shot]).events.find((event) => event.event === "terrain");
      const ops = terrain?.event === "terrain" ? terrain.ops : [];
      expect(ops[ops.length - 1]).toEqual({ op: "settle" });
      return { shot, circles: ops.flatMap((op) => (op.op === "carve" ? [op] : [])) };
    };
    for (const [weapon, reach] of [
      ["riot-charge", 72],
      ["riot-blast", 120]
    ] as const) {
      const { shot, circles } = wedge(weapon, 0);
      // From the end of the turret, to the right along the ground
      expect(circles[0]).toMatchObject({ x: Math.round(shot.x), y: Math.round(shot.y) });
      const last = circles[circles.length - 1];
      expect(last.y).toBe(Math.round(shot.y));
      expect(last.x + last.r - shot.x).toBeGreaterThan(reach - 3);
      expect(last.x + last.r - shot.x).toBeLessThan(reach + 3);
      expect(last.r).toBeGreaterThan(circles[0].r * 2);
      for (let i = 1; i < circles.length; i++) expect(circles[i].r).toBeGreaterThanOrEqual(circles[i - 1].r);
    }
    // A Riot Blast is wider too
    const width = (weapon: string) => Math.max(...wedge(weapon, 0).circles.map((circle) => circle.r));
    expect(width("riot-blast")).toBeGreaterThan(width("riot-charge") * 1.5);
    // Straight up when the turret points up
    const up = wedge("riot-charge", 90);
    expect(up.circles.every((circle) => circle.x === Math.round(up.shot.x))).toBe(true);
    expect(up.circles[up.circles.length - 1].y).toBeLessThan(up.shot.y - 40);
  });

  it("dig a way through a wall with a riot blast, and harm nobody", () => {
    const field = flatField(600, [
      { x: 100, angle: 0 },
      { x: 300, y: 400 }
    ]);
    for (let x = 140; x < 400; x++) field.terrain[x] = [400, FIELD_HEIGHT];
    stepShots(field, [launch(field.tanks[0], 1, "riot-blast")]);
    // The dirt above the hole came down: the wall is lower where the blast reached, and as it was beyond
    expect(field.terrain[160][0]).toBeGreaterThan(400);
    expect(field.terrain[300][0]).toBe(400);
    expect(field.tanks.map((tank) => tank.energy)).toEqual([100, 100]);
  });

  it("let a tank fall when a riot charge takes the ground from under it", () => {
    const field = flatField(600, [
      { x: 100, angle: 0 },
      { x: 150, y: 560 }
    ]);
    // The other tank stands on a pillar right in front of the turret
    for (let x = 136; x < 165; x++) field.terrain[x] = [560, FIELD_HEIGHT];
    const { events } = stepShots(field, [launch(field.tanks[0], 1, "riot-blast")]);
    expect(field.tanks[1].y).toBeGreaterThan(560);
    expect(events).toContainEqual(expect.objectContaining({ event: "damage", id: 1, by: 0 }));
  });

  const carves = (events: ReturnType<typeof play>) =>
    events
      .flatMap((event) => (event.event === "terrain" ? event.ops : []))
      .flatMap((op) => (op.op === "carve" ? [op] : []));

  it("send heads into the dirt with a digger that wander and eat narrow tunnels: more of them with a bigger one", () => {
    const dig = (weapon: string) => carves(play(flatField(300), falling(weapon, 640)));
    const baby = dig("baby-digger");
    // Narrow tunnels, a pixel of the original at a step, the way it came and then this way and that
    expect(baby.every((op) => op.r === 4)).toBe(true);
    expect(baby).toHaveLength(800);
    for (let i = 1; i < baby.length; i++) {
      expect(Math.max(Math.abs(baby[i].x - baby[i - 1].x), Math.abs(baby[i].y - baby[i - 1].y))).toBe(2);
    }
    // The first step goes down, the way it came, or a step to the side of that
    expect(baby[0].y).toBe(302);
    expect(Math.abs(baby[0].x - 640)).toBeLessThanOrEqual(2);
    expect(new Set(baby.map((op) => op.x)).size).toBeGreaterThan(20);
    // Not a straight line, but not far either: about a hundred pixels of the original across at most
    const across = (ops: typeof baby) =>
      Math.max(
        Math.max(...ops.map((op) => op.x)) - Math.min(...ops.map((op) => op.x)),
        Math.max(...ops.map((op) => op.y)) - Math.min(...ops.map((op) => op.y))
      );
    expect(across(baby)).toBeGreaterThan(40);
    expect(across(baby)).toBeLessThan(500);
    const heavy = dig("heavy-digger");
    expect(heavy).toHaveLength(7 * 380);
    // The same digger at the same place digs the same tunnels
    expect(dig("heavy-digger")).toEqual(heavy);
  });

  it("dig all the tunnels of a digger in DIG_TIME, and let the ground down a moment later", () => {
    const field = flatField(300);
    let shots = [falling("heavy-digger", 640)];
    let id = 1;
    // Until it has landed
    while (!shots[0].walk) shots = stepShots(field, shots, () => ++id).shots;
    expect(shots).toHaveLength(7);
    expect(new Set(shots.map((shot) => shot.id)).size).toBe(7);

    let dug = -1;
    let settled = -1;
    for (let step = 0; shots.length > 0 && step < 1000; step++) {
      const result = stepShots(field, shots, () => ++id);
      const ops = result.events.flatMap((event) => (event.event === "terrain" ? event.ops : []));
      if (ops.some((op) => op.op === "carve")) dug = step;
      if (ops.some((op) => op.op === "settle")) settled = step;
      shots = result.shots;
    }
    expect(dug + 1).toBeLessThanOrEqual(DIG_TIME * STEPS_PER_SECOND);
    expect(settled - dug).toBeGreaterThanOrEqual((DIG_HOLD * STEPS_PER_SECOND) / 1000);
    expect(settled - dug).toBeLessThanOrEqual((DIG_HOLD * STEPS_PER_SECOND) / 1000 + 2);
  });

  it("tell which bomb of a Funky Bomb each explosion is of, and not for the one where it hit", () => {
    const blasts = explosions(play(flatField(600), falling("funky-bomb", 640)));
    expect(blasts[0].part).toBeUndefined();
    expect(blasts[blasts.length - 1].part).toBeUndefined();
    expect(
      blasts
        .slice(1, -1)
        .map((blast) => blast.part)
        .sort()
    ).toEqual(Array.from({ length: funkyCount(1, 640) }, (_, part) => part));
    // The bombs are of different sizes, around that of the first explosion
    const sizes = blasts.slice(1, -1).map((blast) => blast.radius);
    expect(new Set(sizes).size).toBeGreaterThan(2);
    for (const size of sizes) {
      expect(size).toBeGreaterThanOrEqual(28);
      expect(size).toBeLessThanOrEqual(56);
    }
  });

  it("let the ground down above the tunnels of a digger, and harm nobody", () => {
    const field = flatField(400, [{ x: 100 }, { x: 640 }]);
    const events = play(field, falling("heavy-digger", 600, 100));
    expect(events.some((event) => event.event === "explode" && event.weapon === "heavy-digger")).toBe(true);
    const landed = explosions(events)[0].x;
    expect(field.terrain[landed + 10][0]).toBeGreaterThan(400);
    // No dirt hangs in the air: each column is one piece again
    expect(field.terrain.every((column) => column.length === 2)).toBe(true);
    expect(field.tanks[0].energy).toBe(100);
  });

  it("fizzle a digger that comes down on a tank", () => {
    const field = flatField(600, [{ x: 100 }, { x: 700 }]);
    const before = JSON.stringify(field);
    expect(play(field, falling("digger", 700))).toEqual([]);
    expect(JSON.stringify(field)).toBe(before);
  });

  it("send heads into the dirt with a sandhog that dig straight tunnels, and set off charges along them", () => {
    const dig = (weapon: string) => play(flatField(300), falling(weapon, 640));
    const baby = dig("baby-sandhog");
    const tunnels = carves(baby).filter((op) => op.r === 2);
    // Thin tunnels, which keep under the ground
    expect(tunnels.length).toBeGreaterThan(1000);
    expect(tunnels.every((op) => op.y >= 300)).toBe(true);
    // They go straight for a while: most steps go the way the one before went
    const ways = tunnels.slice(1).map((op, i) => `${op.x - tunnels[i].x},${op.y - tunnels[i].y}`);
    const straight = ways.filter((way, i) => i > 0 && way === ways[i - 1]).length;
    expect(straight / ways.length).toBeGreaterThan(0.5);
    // Into the eight directions, wide and deep
    const across = Math.max(...tunnels.map((op) => op.x)) - Math.min(...tunnels.map((op) => op.x));
    const deep = Math.max(...tunnels.map((op) => op.y)) - 300;
    expect(across).toBeGreaterThan(200);
    expect(deep).toBeGreaterThan(100);
    // Two charges of each of its five heads go off along the tunnels, as large as the weapon
    const charges = explosions(baby).filter((blast) => blast.radius === 20);
    expect(charges).toHaveLength(10);
    expect(new Set(charges.map((blast) => `${blast.x},${blast.y}`)).size).toBeGreaterThan(5);
    // A bigger one sets off more of them
    expect(explosions(dig("heavy-sandhog")).filter((blast) => blast.radius === 30).length).toBeGreaterThan(15);
    // The same sandhog at the same place digs the same tunnels
    expect(dig("heavy-sandhog")).toEqual(dig("heavy-sandhog"));
  });

  it("dig all the tunnels of a sandhog in a fraction of a second, and let the ground down a moment later", () => {
    const field = flatField(300);
    let shots = [falling("heavy-sandhog", 640)];
    let id = 1;
    while (!shots[0].walk) shots = stepShots(field, shots, () => ++id).shots;
    expect(shots).toHaveLength(8);
    let dug = -1;
    let settled = -1;
    for (let step = 0; shots.length > 0 && step < 1000; step++) {
      const result = stepShots(field, shots, () => ++id);
      const ops = result.events.flatMap((event) => (event.event === "terrain" ? event.ops : []));
      if (ops.some((op) => op.op === "carve")) dug = step;
      if (ops.some((op) => op.op === "settle")) settled = step;
      shots = result.shots;
    }
    // About half a second, as the Heavy Sandhog of the original on a fast machine, slowed as much as a digger is
    const slower = DIG_TIME / DIG_MEASURED;
    expect(dug).toBeGreaterThan(0.2 * slower * STEPS_PER_SECOND);
    expect(dug).toBeLessThan(0.5 * slower * STEPS_PER_SECOND);
    expect(settled - dug).toBeGreaterThanOrEqual((SANDHOG_HOLD * STEPS_PER_SECOND) / 1000);
    expect(settled - dug).toBeLessThanOrEqual((SANDHOG_HOLD * STEPS_PER_SECOND) / 1000 + 2);
    // No dirt hangs in the air afterwards
    expect(field.terrain.every((column) => column.length === 2)).toBe(true);
  });

  it("dig the same tunnels and let the same dirt fall at every time of digging: only when changes", () => {
    // Every digger and sandhog, also one beside a tank that its heads reach, and one under a ceiling of hanging dirt
    const fields = () => [
      flatField(300),
      flatField(300, [{ x: 100 }, { x: 680, y: 360 }]),
      (() => {
        const field = flatField(300, [{ x: 100 }]);
        for (let x = 560; x < 720; x++) field.terrain[x] = [300, 330, 380, FIELD_HEIGHT];
        return field;
      })()
    ];
    const weapons = ["baby-digger", "digger", "heavy-digger", "baby-sandhog", "sandhog", "heavy-sandhog"];
    // What a shot does, by the time of digging: the field after it, what was dug and blown up (in any order), and
    // the steps when the last tunnel was dug and when the dirt fell
    const run = (field: FieldState, weapon: string, digTime: number) => {
      let shots = [falling(weapon, 640)];
      let id = 1;
      const told: string[] = [];
      let dug = -1;
      let settled = -1;
      for (let step = 0; shots.length > 0 && step < 5000; step++) {
        const result = stepShots(
          field,
          shots,
          () => ++id,
          {},
          () => false,
          {},
          digTime
        );
        for (const event of result.events) {
          if (event.event === "terrain") {
            for (const op of event.ops) told.push(JSON.stringify(op));
            if (event.ops.some((op) => op.op === "carve")) dug = step;
            if (event.ops.some((op) => op.op === "settle")) settled = step;
          } else told.push(JSON.stringify(event));
        }
        shots = result.shots.filter((shot) => !shot.death);
      }
      return { field, told: told.sort(), dug, settled };
    };
    for (const [index] of fields().entries()) {
      for (const weapon of weapons) {
        const fast = run(fields()[index], weapon, DIG_MEASURED);
        let before = fast.dug;
        for (const digTime of DIG_TIMES_TRIED) {
          const slow = run(fields()[index], weapon, digTime);
          expect(slow.field).toEqual(fast.field);
          expect(slow.told).toEqual(fast.told);
          // Longer the slower it digs, and the dirt waits as long after it
          expect(slow.dug).toBeGreaterThan(before);
          before = slow.dug;
          expect(slow.settled - slow.dug).toBe(fast.settled - fast.dug);
        }
      }
    }
  });

  it("dig all the tunnels of a digger in the time of digging that was chosen", () => {
    for (const digTime of DIG_TIMES_TRIED) {
      const field = flatField(300);
      let shots = [falling("digger", 640)];
      let id = 1;
      let dug = -1;
      for (let step = 0; shots.length > 0 && step < 1000; step++) {
        const result = stepShots(
          field,
          shots,
          () => ++id,
          {},
          () => false,
          {},
          digTime
        );
        if (result.events.some((event) => event.event === "terrain" && event.ops.some((op) => op.op === "carve"))) {
          dug = step;
        }
        shots = result.shots;
      }
      // From the step it lands, give or take a step
      expect(Math.abs(dug - digTime * STEPS_PER_SECOND)).toBeLessThanOrEqual(2);
    }
  });

  it("set off a charge of a sandhog where a tunnel reaches a tank", () => {
    // A tank dug in beside where the sandhog comes down: the heads that reach it go off there
    const field = flatField(300, [{ x: 100 }, { x: 680, y: 360 }]);
    const events = play(field, falling("sandhog", 640));
    const charges = explosions(events).filter((blast) => blast.radius === 24);
    expect(charges.some((blast) => Math.abs(blast.x - 680) <= TANK_WIDTH && Math.abs(blast.y - 360) <= 20)).toBe(true);
    expect(field.tanks[1].energy).toBeLessThan(100);
  });

  it("reach a tank from under its shield with a sandhog that lands beside it", () => {
    const field = flatField(400, [{ x: 100 }, { x: 500, shield: 100, shieldMax: 100 }]);
    const events = play(field, falling("heavy-sandhog", 310, 150));
    expect(field.tanks[1].shield).toBe(100);
    expect(field.tanks[1].energy).toBeLessThan(100);
    expect(events).toContainEqual(expect.objectContaining({ event: "damage", id: 1, by: 0 }));
    expect(events.some((event) => event.event === "shield")).toBe(false);
  });

  it("explode a sandhog that comes down on a tank as the one charge it is", () => {
    const field = flatField(400, [{ x: 100 }, { x: 500 }]);
    const blasts = explosions(play(field, falling("sandhog", 500)));
    expect(blasts).toHaveLength(1);
    expect(field.tanks[1].energy).toBeLessThan(100);
  });

  it.each([
    ["baby-sandhog", 300, 640, 20, 10],
    ["sandhog", 300, 640, 24, 14],
    ["heavy-sandhog", 300, 640, 30, 24],
    // Near the bottom and near a side of the field the heads turn back in from the edge
    ["heavy-sandhog", 660, 640, 30, 24],
    ["heavy-sandhog", 300, 8, 30, 24]
  ])(
    "set off every charge of a %s that lands at %d, %d, each at a place of its own",
    (weapon, ground, x, radius, count) => {
      // Issue 491: the first head's shaft opened the dirt at the point of impact to the air, and the other heads
      // turned there for good, setting off their charges again and again at that one place
      const events = play(flatField(ground), { ...falling(weapon, x), y: ground - 50 });
      const charges = explosions(events).filter((blast) => blast.radius === radius);
      expect(charges).toHaveLength(count);
      expect(new Set(charges.map((blast) => `${blast.x},${blast.y}`)).size).toBe(count);
      const tunnels = carves(events).filter((op) => op.r === 2);
      expect(tunnels.every((op) => op.x >= 0 && op.x < FIELD_WIDTH && op.y >= ground && op.y < FIELD_HEIGHT)).toBe(
        true
      );
    }
  );

  /** A field under the Cavern sky with a level ground at 600 and a ceiling down to 250, and a shot rising into it. */
  const underCeiling = (): FieldState => {
    const field: FieldState = { ...flatField(600), scenery: { sky: "cavern", ground: "earth", seed: 1 } };
    for (const column of field.terrain) column.unshift(0, 250);
    return field;
  };
  const rising = (weapon: string, vx = 0): Shot => ({ id: 1, owner: 0, weapon, x: 640, y: 400, vx, vy: -500 });

  it.each([
    ["baby-sandhog", 0, 20],
    ["sandhog", 0, 24],
    ["heavy-sandhog", 0, 30],
    ["sandhog", 150, 24]
  ])("tunnel up into the ceiling with a %s fired up into it (going %d sideways)", (weapon, vx, radius) => {
    // Issue 491: the heads set off down, out of the ceiling, and turned back at once where they were,
    // so that every charge went off at the same place. In the original they tunnel on up into the ceiling
    const events = play(underCeiling(), rising(weapon, vx));
    const tunnels = carves(events).filter((op) => op.r === 2);
    expect(tunnels.length).toBeGreaterThan(500);
    // Into the ceiling, and never down out of it into the cave or past the top of the field
    expect(tunnels.every((op) => op.y <= 250 && op.y >= 0)).toBe(true);
    expect(Math.min(...tunnels.map((op) => op.y))).toBeLessThan(150);
    const charges = explosions(events).filter((blast) => blast.radius === radius);
    expect(charges.length).toBeGreaterThan(5);
    // Each charge goes off at a place of its own
    expect(new Set(charges.map((blast) => `${blast.x},${blast.y}`)).size).toBe(charges.length);
  });

  it.each(["baby-digger", "digger", "heavy-digger"])(
    "tunnel up into the ceiling with a %s fired up into it",
    (weapon) => {
      const events = play(underCeiling(), rising(weapon));
      const tunnels = carves(events).filter((op) => op.r < 20);
      expect(tunnels.length).toBeGreaterThan(100);
      expect(tunnels.every((op) => op.y >= 0)).toBe(true);
      // Up into the ceiling, from where it hit it. Its heads wander through the cave as through the air over the ground
      const above = tunnels.filter((op) => op.y < 240).length;
      expect(above / tunnels.length).toBeGreaterThan(0.6);
      expect(Math.min(...tunnels.map((op) => op.y))).toBeLessThan(200);
    }
  );

  it("throw a wedge of dirt with a dirt charge: it falls in front of the tank and does not bury the turret", () => {
    const field = flatField(600, [{ x: 100, angle: 30, power: 300 }, { x: 700 }]);
    const shot = launch(field.tanks[0], 1, "dirt-charge");
    const { events, shots } = stepShots(field, [shot]);
    expect(shots).toEqual([]);
    const terrain = events.find((event) => event.event === "terrain");
    const fills = terrain?.event === "terrain" ? terrain.ops.filter((op) => op.op === "fill") : [];
    expect(fills.length).toBeGreaterThan(5);
    // A pile of dirt in front of the tank
    const pile = Math.min(...field.terrain.slice(140, 240).map((column) => column[0]));
    expect(pile).toBeLessThan(570);
    expect(field.terrain[100][0]).toBe(600);
    expect(isDirt(field.terrain, shot.x, shot.y)).toBe(false);
    // The tank can still fire over it or into it without its shot going off at the turret
    const next = stepShots(field, [launch(field.tanks[0], 2)]);
    expect(next.events).toEqual([]);
    expect(field.tanks.map((tank) => tank.energy)).toEqual([100, 100]);
  });

  describe("with Extra Dirt", () => {
    /** What a charge fired at 30 degrees does to the dirt, how far from the turret, and how much dirt it adds. */
    const fire = (weapon: string, extraDirt?: boolean) => {
      const field = { ...flatField(600, [{ x: 100, angle: 30, power: 300 }, { x: 700 }]), extraDirt };
      const shot = launch(field.tanks[0], 1, weapon);
      const { events } = stepShots(field, [shot]);
      const terrain = events.find((event) => event.event === "terrain");
      const ops = terrain?.event === "terrain" ? terrain.ops.filter((op) => op.op === "fill" || op.op === "carve") : [];
      const reach = Math.max(...ops.map((op) => Math.hypot(op.x - shot.x, op.y - shot.y) + op.r));
      const dirt = field.terrain.flat().reduce((sum, y, index) => sum + (index % 2 ? y : -y), 0);
      return { ops, reach, added: dirt - FIELD_WIDTH * (FIELD_HEIGHT - 600), terrain: field.terrain };
    };

    it("throw the dirt of a dirt charge as it always did when it is off or not told", () => {
      expect(fire("dirt-charge", false)).toEqual(fire("dirt-charge"));
    });

    it("throw the dirt of a dirt charge half as far again, and more of it, when it is on", () => {
      const off = fire("dirt-charge", false);
      const on = fire("dirt-charge", true);
      expect(on.reach / off.reach).toBeCloseTo(EXTRA_DIRT, 1);
      expect(on.added).toBeGreaterThan(1.5 * off.added);
      // The turret is not buried by it either
      expect(on.terrain[100][0]).toBe(600);
    });

    it("leave a charge that destroys dirt as it is", () => {
      expect(fire("riot-charge", true)).toEqual(fire("riot-charge", false));
      expect(fire("riot-blast", true)).toEqual(fire("riot-blast", false));
    });
  });

  describe("with dirt that stays in the air", () => {
    const hangs = () => true;
    /** Flies a projectile until nothing is in the air, with dirt that hangs. */
    const hang = (field: FieldState, first: Shot, staying = hangs) => {
      let shots = [first];
      const events = [];
      for (let step = 0; shots.length > 0 && step < 100000; step++) {
        const result = stepShots(field, shots, undefined, {}, staying);
        events.push(...result.events);
        shots = result.shots;
      }
      return events;
    };

    it("leave the tunnels of a digger open, and the ground above them where it was", () => {
      const field = flatField(400);
      const events = hang(field, falling("baby-digger", 640));
      expect(
        events.flatMap((event) => (event.event === "terrain" ? event.ops : [])).some((op) => op.op === "settle")
      ).toBe(false);
      // The tunnel is there under the ground, which is where it was, and the dirt far below is whole
      expect(isDirt(field.terrain, 640, 402)).toBe(false);
      expect(field.terrain[100]).toEqual([400, FIELD_HEIGHT]);
      // Columns with a tunnel through them, and dirt still above it: nothing fell
      expect(field.terrain.some((column) => column.length > 2 && column[0] === 400)).toBe(true);
    });

    it("ask whether the dirt hangs each time, and let it fall when it does not", () => {
      const field = flatField(400);
      let asked = 0;
      const sometimes = () => ++asked === 1;
      // The dirt of a ball that goes off in the air on a pillar hangs the first time
      field.terrain[640] = [300, 310, 400, FIELD_HEIGHT];
      hang(field, falling("dirt-clod", 640), sometimes);
      expect(field.terrain[640].length).toBeGreaterThan(2);
      expect(asked).toBe(1);
      hang(field, falling("baby-missile", 200), sometimes);
      expect(asked).toBe(2);
      expect(field.terrain.every((column) => column.length === 2)).toBe(true);
    });

    it("bring all of it down with an Earth Disrupter, wherever that lands", () => {
      const field = flatField(400, [{ x: 100 }, { x: 640, y: 300 }]);
      // A tank on a ledge that hangs in the air
      for (let x = 600; x < 680; x++) field.terrain[x] = [300, 320, 400, FIELD_HEIGHT];
      const events = hang(field, falling("earth-disrupter", 200));
      expect(events.map((event) => event.event)).toEqual(["explode", "damage", "terrain"]);
      expect(events[2]).toEqual({ event: "terrain", ops: [{ op: "settle" }] });
      expect(field.terrain[640]).toEqual([380, FIELD_HEIGHT]);
      // The tank came down with its ledge, and the fall hurt it
      expect(field.tanks[1].y).toBe(380);
      expect(field.tanks[1].energy).toBe(20);
      expect(field.tanks[0].energy).toBe(100);
    });

    it("let a tank fall only to the dirt below it: dirt that hangs above it is not ground", () => {
      const field = flatField(400, [{ x: 100 }, { x: 640 }]);
      // A roof over the tank
      for (let x = 600; x < 680; x++) field.terrain[x] = [300, 320, 400, FIELD_HEIGHT];
      hang(field, falling("baby-missile", 200));
      expect(field.tanks[1].y).toBe(400);
      // The ground goes from under it: it falls to what is left, not up to the roof
      for (let x = 600; x < 680; x++) field.terrain[x] = [300, 320, 450, FIELD_HEIGHT];
      hang(field, falling("baby-missile", 200));
      expect(field.tanks[1].y).toBe(450);
    });
  });

  describe("that flow", () => {
    it("let a liquid lie nearly level on flat ground, as much to each side", () => {
      const tops = Array.from({ length: 400 }, () => 300);
      flow(tops, 200, 1000, 8);
      // All of it is there, on top of the ground
      expect(tops.reduce((sum, top) => sum + (300 - top), 0)).toBe(1000);
      const depth = (x: number) => 300 - tops[x];
      expect(depth(200)).toBeGreaterThan(8);
      expect(depth(200)).toBeLessThan(16);
      expect(Math.abs(depth(150) - depth(250))).toBeLessThanOrEqual(1);
      // It never rises by more than a pixel from a column to the next
      for (let x = 1; x < 400; x++) expect(Math.abs(tops[x] - tops[x - 1])).toBeLessThanOrEqual(1);
      expect(depth(20)).toBe(0);
    });

    it("let it run downhill into a hole and fill that first", () => {
      const tops = Array.from({ length: 400 }, (_, x) => 300 - Math.round(x / 4));
      // A hole down the slope
      for (let x = 100; x < 120; x++) tops[x] = 320;
      const before = [...tops];
      flow(tops, 300, 600, 8);
      expect(tops[300]).toBe(before[300]);
      for (let x = 100; x < 120; x++) expect(tops[x]).toBeLessThan(300);
      // What went past the edge of the field is gone
      const flat = Array.from({ length: 100 }, (_, x) => 300 - x);
      flow(flat, 50, 500, 8);
      expect(flat.reduce((sum, top, x) => sum + (300 - x - top), 0)).toBeLessThan(500);
    });

    it("let a liquid that sticks leave a film on the slope it runs down, and take the rest to the hollow", () => {
      const slope = () => Array.from({ length: 400 }, (_, x) => (x < 200 ? 400 : 300 - Math.round((x - 200) / 2)));
      const under = slope();
      const plain = slope();
      flow(plain, 350, 900, 16);
      const sticky = slope();
      flow(sticky, 350, 900, 16, { under, film: 3 });
      const depth = (tops: number[], x: number) => under[x] - tops[x];
      // Without sticking nothing stays on the slope
      expect(depth(plain, 300)).toBe(0);
      for (let x = 210; x <= 350; x++) expect(depth(sticky, x)).toBe(3);
      // The rest is at the foot of the slope, deeper than the film
      expect(depth(sticky, 190)).toBeGreaterThan(3);
      expect(sticky.reduce((sum, top, x) => sum + under[x] - top, 0)).toBe(900);
    });

    it("ooze liquid dirt out of where it lands, a little at a time: it fills a hole and becomes ground", () => {
      const field = flatField(400, [{ x: 100 }]);
      for (let x = 600; x < 680; x++) field.terrain[x] = [460, FIELD_HEIGHT];
      const dirt = () => field.terrain.reduce((sum, column) => sum + column[1] - column[0], 0);
      const before = dirt();
      let shots = [falling("liquid-dirt", 640)];
      let pours = 0;
      for (let step = 0; shots.length > 0 && step < 10000; step++) {
        const result = stepShots(field, shots);
        for (const event of result.events) {
          if (event.event === "terrain") pours += event.ops.filter((op) => op.op === "pour").length;
        }
        shots = result.shots;
      }
      expect(pours).toBeGreaterThan(30);
      expect(dirt() - before).toBe(8000);
      // The hole is full, and the rest lies on the ground around it
      for (let x = 600; x < 680; x++) expect(field.terrain[x][0]).toBeLessThanOrEqual(400);
      expect(field.terrain[560][0]).toBeLessThan(400);
      expect(field.terrain.every((column) => column.length === 2)).toBe(true);
      expect(field.tanks[0]).toMatchObject({ y: 400, energy: 100 });
    });

    it("burn a tank with napalm by how deep it lies on it: the most where it landed, none far away", () => {
      const burnt = (weapon: string, distance: number) => {
        const field = flatField(400, [{ x: 100 }, { x: 640 + distance }]);
        const events = play(field, falling(weapon, 640));
        return { field, events, lost: 100 - field.tanks[1].energy };
      };
      const near = burnt("napalm", 20);
      // All of it spills at once, as in the original: it is told where it burns once, and the damage comes with it
      const kinds = near.events.map((event) => event.event);
      expect(kinds).toEqual(["burn", "damage", "terrain"]);
      const burns = near.events.flatMap((event) => (event.event === "burn" ? [event] : []));
      const burn = burns[burns.length - 1];
      expect(burn.depths.reduce((sum, depth) => sum + depth, 0)).toBe(findWeapon("napalm")!.amount);
      expect(burn.x).toBeLessThan(640 - 60);
      expect(burn.depths.every((depth) => depth >= 0)).toBe(true);
      // The dirt does not burn
      expect(near.field.terrain.every((column) => column[0] === 400)).toBe(true);
      expect(near.lost).toBeGreaterThan(40);
      expect(near.lost).toBeLessThanOrEqual(60);
      expect(burnt("napalm", 80).lost).toBeLessThan(near.lost);
      expect(burnt("napalm", 80).lost).toBeGreaterThan(0);
      expect(burnt("napalm", 300).lost).toBe(0);
      expect(burnt("hot-napalm", 80).lost).toBeGreaterThan(burnt("napalm", 80).lost);
    });

    it("blacken the dirt the napalm lay on, as in the original, and tell it with the terrain", () => {
      const field = flatField(400, [{ x: 100 }]);
      const events = play(field, falling("napalm", 640));
      const burn = events.flatMap((event) => (event.event === "burn" ? [event] : []))[0];
      const scorch = events
        .flatMap((event) => (event.event === "terrain" ? event.ops : []))
        .find((op) => op.op === "scorch");
      expect(scorch).toEqual({ op: "scorch", x: burn.x, depths: burn.depths });
      // A band of the ground under it, a few pixels deep, and nothing far from it
      expect(field.burnt![640]).toEqual([400, 400 + SCORCH_REACH]);
      expect(field.burnt![burn.x - SCORCH_REACH - 1]).toEqual([]);
      expect(field.burnt![300]).toEqual([]);
      // The dirt itself is not burnt away
      expect(field.terrain.every((column) => column[0] === 400)).toBe(true);
    });

    it("burn a tank on a ledge over a pool of napalm: the flames reach it from beside", () => {
      const ledge = (drop: number) => {
        const field = flatField(400, [{ x: 100 }, { x: 640 }]);
        // A pit right beside the tank, which the napalm fills
        for (let x = 660; x < 760; x++) field.terrain[x] = [400 + drop, FIELD_HEIGHT];
        play(field, falling("hot-napalm", 700));
        return 100 - field.tanks[1].energy;
      };
      expect(ledge(20)).toBe(100);
      // What lies far below does not reach it
      expect(ledge(250)).toBe(0);
    });

    it("run napalm into a hollow, where a tank is burnt the worst, and stop it with a shield", () => {
      const hollow = (shield: number) => {
        const field = flatField(400, [{ x: 100 }, { x: 800, y: 440, shield, shieldMax: shield }]);
        // A slope down from where it lands to the hollow of the tank
        for (let x = 600; x < 760; x++) field.terrain[x] = [400 + Math.round((x - 600) / 4), FIELD_HEIGHT];
        for (let x = 760; x < 840; x++) field.terrain[x] = [440, FIELD_HEIGHT];
        play(field, falling("napalm", 620));
        return field.tanks[1];
      };
      expect(hollow(0).energy).toBe(40);
      expect(hollow(100)).toMatchObject({ energy: 100, shield: 40 });
    });
  });

  describe("that use batteries", () => {
    const fired = (weapon: string, batteries: number, tanks: Partial<TankState>[]) => {
      const field = flatField(400, tanks);
      const shot = launch(field.tanks[0], 1, weapon, batteries);
      const { shots, events } = stepShots(field, [shot]);
      return { field, shot, shots, events };
    };

    it("use as many batteries as the power of the shot asks for, of those there are", () => {
      expect(batteriesFor(0, 10)).toBe(0);
      expect(batteriesFor(200, 10)).toBe(1);
      expect(batteriesFor(590, 10)).toBe(3);
      expect(batteriesFor(1000, 10)).toBe(5);
      expect(batteriesFor(1000, 2)).toBe(2);
      expect(batteriesFor(1000, 0)).toBe(0);
    });

    it("burst around the tank with a plasma blast: larger and stronger with more batteries, and through the dirt", () => {
      const tanks = [{ x: 600, angle: 90 }, { x: 700 }, { x: 900 }];
      const none = fired("plasma-blast", 0, tanks);
      expect(none.shots).toEqual([]);
      expect(none.events[0]).toMatchObject({ event: "explode", x: 600, radius: 20, weapon: "plasma-blast" });
      expect(none.field.tanks.map((tank) => tank.energy)).toEqual([100, 100, 100]);

      const full = fired("plasma-blast", 5, tanks);
      expect(full.events[0]).toMatchObject({ event: "explode", x: 600, radius: 150 });
      // The one that fired is not hurt, the near one is, and the far one is out of reach
      expect(full.field.tanks[0].energy).toBe(100);
      expect(full.field.tanks[1].energy).toBeLessThan(70);
      expect(full.field.tanks[1].energy).toBeGreaterThan(0);
      expect(full.field.tanks[2].energy).toBe(100);
      // The dirt is as it was
      expect(full.field.terrain.every((column) => column[0] === 400)).toBe(true);
      const some = fired("plasma-blast", 3, tanks);
      expect(some.field.tanks[1].energy).toBeGreaterThan(full.field.tanks[1].energy);

      // A wall between them does not stop it, a shield does
      const walled = flatField(400, [{ x: 600 }, { x: 700, shield: 100, shieldMax: 100 }]);
      for (let x = 640; x < 660; x++) walled.terrain[x] = [200, FIELD_HEIGHT];
      stepShots(walled, [launch(walled.tanks[0], 1, "plasma-blast", 5)]);
      expect(walled.tanks[1].energy).toBe(100);
      expect(walled.tanks[1].shield).toBeLessThan(100);
    });

    it("cut a straight beam with a laser: through the dirt and a shield, into every tank on its way", () => {
      const tanks = [{ x: 200, angle: 0 }, { x: 600, shield: 100, shieldMax: 100 }, { x: 900 }, { x: 1000, y: 200 }];
      const field = flatField(400, tanks);
      // A wall between them, and the last one on a pillar above the line of the beam
      for (let x = 300; x < 340; x++) field.terrain[x] = [100, FIELD_HEIGHT];
      for (let x = 980; x < 1020; x++) field.terrain[x] = [200, FIELD_HEIGHT];
      const shot = launch(field.tanks[0], 1, "laser", 5);
      const { shots, events } = stepShots(field, [shot]);
      // Nothing is left of the beam: only the two tanks it destroyed, which explode a moment later
      expect(shots.map((left) => [left.death !== undefined, left.x])).toEqual([
        [true, 600],
        [true, 900]
      ]);
      const beam = events[0];
      if (beam.event !== "beam") throw new Error("no beam");
      expect(beam).toMatchObject({ x1: Math.round(shot.x), y1: Math.round(shot.y), weapon: "laser" });
      expect(beam.y2).toBe(beam.y1);
      expect(beam.x2).toBeGreaterThan(FIELD_WIDTH);
      // Both on the line are destroyed, the shield of the first untouched; the one above the line is not hit
      expect(field.tanks.map((tank) => tank.energy)).toEqual([100, 0, 0, 100]);
      expect(field.tanks[1].shield).toBe(100);
      expect(events.some((event) => event.event === "shield")).toBe(false);
      expect(field.terrain[320][0]).toBe(100);
    });

    it("hits a tank with a laser that goes through its turret, and not one that goes over it", () => {
      // The beam goes level, 12 pixels above the ground of the one who fires
      const beamOver = (ground: number, angle: number) => {
        const field = flatField(400, [
          { x: 200, angle: 0 },
          { x: 600, y: ground, angle }
        ]);
        for (let x = 580; x <= 620; x++) field.terrain[x] = [ground, FIELD_HEIGHT];
        stepShots(field, [launch(field.tanks[0], 1, "laser", 5)]);
        return field.tanks[1].energy;
      };
      // A tank 6 pixels lower: the beam is over its body, and through its turret when that points up
      expect(beamOver(406, 90)).toBe(0);
      // The same tank with its turret turned flat: the beam goes over it
      expect(beamOver(406, 180)).toBe(100);
      // Right beside the top of the body is a hit too: the beam has a width
      expect(beamOver(402, 180)).toBe(0);
      // And far over the tip of the turret is not
      expect(beamOver(440, 90)).toBe(100);
    });

    it("do less with a laser that has no batteries, and aim it by the turret", () => {
      const weak = fired("laser", 0, [{ x: 200, angle: 0 }, { x: 600 }]);
      expect(weak.field.tanks[1].energy).toBe(60);
      const up = fired("laser", 5, [{ x: 200, angle: 90 }, { x: 600 }]);
      expect(up.field.tanks[1].energy).toBe(100);
      const beam = up.events[0];
      if (beam.event !== "beam") throw new Error("no beam");
      expect(beam.x2).toBe(beam.x1);
      expect(beam.y2).toBeLessThan(0);
    });
  });

  describe("against a shield that deflects", () => {
    const shielded = (shield = 150): FieldState =>
      flatField(400, [{ x: 100 }, { x: 700, shield, shieldMax: shield, deflects: shield > 0 || undefined }]);
    const all = (field: FieldState, first: Shot) => {
      let shots = [first];
      const events = [];
      const path: Shot[] = [];
      for (let step = 0; shots.length > 0 && step < 100000; step++) {
        const result = stepShots(field, shots);
        events.push(...result.events);
        shots = result.shots;
        if (shots[0]) path.push(shots[0]);
      }
      return { events, path };
    };

    it("bounce off it: the projectile is thrown back and lands elsewhere, and the shield loses a part of itself", () => {
      const field = shielded();
      const { events, path } = all(field, { id: 1, owner: 0, weapon: "missile", x: 692, y: 100, vx: 0, vy: 0 });
      expect(events[0]).toMatchObject({ event: "deflect", id: 1 });
      expect(field.tanks[1].shield).toBe(150 - DEFLECT_COST);
      expect(field.tanks[1].deflects).toBe(true);
      // It went up again from the shield, and never got inside it
      expect(path.some((shot) => shot.vy < -50)).toBe(true);
      for (const shot of path) expect(Math.hypot(shot.x - 700, shot.y - 400)).toBeGreaterThan(SHIELD_RADIUS - 1);
      // It came down somewhere beside the tank, where its explosion is taken by the shield or reaches nothing
      const blast = events.find((event) => event.event === "explode");
      expect(blast).toBeDefined();
      expect(field.tanks[1].energy).toBe(100);
    });

    it("let the shots of the tank itself out through it, and stop nothing once it is used up", () => {
      const field = shielded();
      field.tanks[1].angle = 90;
      field.tanks[1].power = 300;
      const own = all(field, launch(field.tanks[1], 1, "tracer"));
      expect(own.events.some((event) => event.event === "deflect")).toBe(false);
      expect(field.tanks[1].shield).toBe(150);

      // Five projectiles bounce, each once and away to a side, and the shield is gone with the fifth; the sixth
      // comes down on the tank
      for (let shot = 0; shot < 5; shot++) {
        expect(field.tanks[1].deflects).toBe(true);
        expect(field.tanks[1].shield).toBe(150 - shot * DEFLECT_COST);
        all(field, { id: 10 + shot, owner: 0, weapon: "tracer", x: 700, y: 100, vx: 0, vy: 0 });
      }
      expect(field.tanks[1]).toMatchObject({ shield: 0, shieldMax: 0 });
      expect(field.tanks[1].deflects).toBeUndefined();
      const last = all(field, { id: 20, owner: 0, weapon: "missile", x: 700, y: 100, vx: 0, vy: 0 });
      expect(last.events.some((event) => event.event === "deflect")).toBe(false);
      expect(field.tanks[1].energy).toBeLessThan(100);
    });

    it("take the damage of an explosion beside it as any shield does, and deflect nothing of an ordinary shield", () => {
      const field = shielded();
      const beside = all(field, { id: 1, owner: 0, weapon: "baby-nuke", x: 760, y: 100, vx: 0, vy: 0 });
      expect(beside.events.some((event) => event.event === "deflect")).toBe(false);
      expect(beside.events.some((event) => event.event === "shield")).toBe(true);
      expect(field.tanks[1].shield).toBeLessThan(150);

      const plain = flatField(400, [{ x: 100 }, { x: 700, shield: 100, shieldMax: 100 }]);
      const { events } = all(plain, { id: 1, owner: 0, weapon: "tracer", x: 700, y: 100, vx: 0, vy: 0 });
      expect(events.some((event) => event.event === "deflect")).toBe(false);
    });
  });

  describe("against a shield that repels", () => {
    const magnet = (repels: number | undefined, more: Partial<TankState> = {}): FieldState =>
      flatField(400, [{ x: 100 }, { x: 700, shield: repels ? 200 : 0, shieldMax: repels ? 200 : 0, repels, ...more }]);
    /** Where a projectile that falls from above ends up, and what happened on its way. */
    const dropped = (field: FieldState, x: number, weapon = "tracer") => {
      let shots: Shot[] = [{ id: 1, owner: 0, weapon, x, y: 100, vx: 0, vy: 0 }];
      const events = [];
      let last = shots[0];
      for (let step = 0; shots.length > 0 && step < 100000; step++) {
        const result = stepShots(field, shots);
        events.push(...result.events);
        shots = result.shots;
        if (shots[0]) last = shots[0];
      }
      return { events, last };
    };

    /** Where a missile fired from the left at the tank lands: its power is the one that hits the tank with no shield. */
    const lobbed = (repels: number | undefined) => {
      const field = flatField(500, [
        { x: 200, angle: 45, power: 382 },
        { x: 800, shield: repels ? 200 : 0, shieldMax: repels ? 200 : 0, repels }
      ]);
      let shots = [launch(field.tanks[0], 1, "tracer")];
      const events = [];
      let last = shots[0];
      for (let step = 0; shots.length > 0 && step < 100000; step++) {
        const result = stepShots(field, shots);
        events.push(...result.events);
        shots = result.shots;
        if (shots[0]) last = shots[0];
      }
      return { field, events, x: last.x };
    };

    it("lift a projectile that comes down on the tank over it: it lands beyond, and the shield pays for it once", () => {
      expect(Math.abs(lobbed(undefined).x - 800)).toBeLessThan(TANK_WIDTH / 2);

      const strong = lobbed(2.6);
      expect(strong.x).toBeGreaterThan(800 + 80);
      expect(strong.events.filter((event) => event.event === "deflect")).toHaveLength(1);
      expect(strong.field.tanks[1].shield).toBe(200 - REPEL_COST);
      expect(strong.field.tanks[1].repels).toBe(2.6);

      // A weak one lifts it less far
      const weak = lobbed(1.6);
      expect(weak.x).toBeGreaterThan(800 + TANK_WIDTH);
      expect(weak.x).toBeLessThan(strong.x);
    });

    it("push what comes straight down to a side, and nothing that is out of its reach or the tank's own", () => {
      const down = dropped(magnet(2.6), 700);
      expect(Math.abs(down.last.x - 700)).toBeGreaterThan(TANK_WIDTH);

      const far = magnet(2.6);
      expect(dropped(far, 700 + REPEL_WIDTH + 20).events.some((event) => event.event === "deflect")).toBe(false);
      expect(far.tanks[1].shield).toBe(200);

      const own = magnet(2.6, { angle: 90, power: 300 });
      let shots = [launch(own.tanks[1], 1, "tracer")];
      const events = [];
      for (let step = 0; shots.length > 0 && step < 100000; step++) {
        const result = stepShots(own, shots);
        events.push(...result.events);
        shots = result.shots;
      }
      expect(events.some((event) => event.event === "deflect")).toBe(false);
      expect(own.tanks[1].shield).toBe(200);
    });

    it("stop a laser with a shield that is proof against it, and not with one that is not", () => {
      const beam = (laserproof: boolean | undefined) => {
        const field = flatField(400, [
          { x: 200, angle: 0 },
          { x: 600, shield: 200, shieldMax: 200, laserproof }
        ]);
        stepShots(field, [launch(field.tanks[0], 1, "laser", 5)]);
        return field.tanks[1];
      };
      expect(beam(undefined).energy).toBe(0);
      expect(beam(true)).toMatchObject({ energy: 100, shield: 200 });
    });
  });
});

describe("the explosion of a destroyed tank", () => {
  /** Steps everything until nothing is left, and tells all that happened. */
  const run = (field: FieldState, shots: Shot[]) => {
    let id = Math.max(...shots.map((shot) => shot.id));
    const events: ShotEvent[] = [];
    for (let step = 0; shots.length > 0 && step < STEPS_PER_SECOND * 30; step++) {
      const result = stepShots(field, shots, () => ++id);
      events.push(...result.events);
      shots = result.shots;
    }
    return events;
  };
  const kind = (death: string) => DEATH_KINDS.find((candidate) => candidate.death === death)!;
  /** A tank that has just been destroyed by the player 0, at x 600, and one more beside it. */
  const dying = (death: string, other: Partial<TankState> = { x: 300 }) => {
    const field = flatField(600, [other, { x: 600, energy: 0 }]);
    return { field, shot: deathShot(field.tanks[1], 0, 1, kind(death)) };
  };

  it("goes off a while after the tank was destroyed, where the tank is, in the name of the one who destroyed it", () => {
    const field = flatField(600, [{ x: 100 }, { x: 700, energy: 10 }]);
    const missile: Shot = { id: 1, owner: 0, weapon: "missile", x: 700, y: 560, vx: 0, vy: 100 };
    let shots = [missile];
    let destroyedAt = -1;
    let id = 1;
    for (let step = 0; destroyedAt < 0 && step < STEPS_PER_SECOND * 5; step++) {
      const result = stepShots(field, shots, () => ++id);
      shots = result.shots;
      if (result.events.some((event) => event.event === "damage" && event.energy === 0)) destroyedAt = step;
    }
    expect(field.tanks[1].energy).toBe(0);
    const death = shots.find((shot) => shot.death)!;
    expect(death).toMatchObject({ owner: 0, x: 700, y: 600 - TANK_HEIGHT / 2, wait: DEATH_DELAY });
    expect(death.death).toEqual({ kind: deathKind({ ...field.tanks[1], y: 600 }).death, tank: 1 });
    // About 1.2 seconds, as the turret of a tank spins in the original before it explodes
    expect(DEATH_DELAY / STEPS_PER_SECOND).toBeCloseTo(1.2);
  });

  it("is one of the ways a tank explodes in the original, drawn by chance, each about as often as it was seen", () => {
    const counts = new Map<string, number>();
    for (let x = 0; x < 4000; x++) {
      const death = deathKind({ id: x % 7, x: 50 + (x % 1180), y: 300 + (x % 200) } as TankState).death;
      counts.set(death, (counts.get(death) ?? 0) + 1);
    }
    const seen = DEATH_KINDS.reduce((sum, death) => sum + death.seen, 0);
    for (const death of DEATH_KINDS) expect(counts.get(death.death)! / 4000).toBeCloseTo(death.seen / seen, 1);
    // The same tank at the same place explodes the same way on every screen
    const tank = { id: 2, x: 345, y: 510 } as TankState;
    expect(deathKind(tank)).toBe(deathKind({ ...tank }));
  });

  it("blows up as a Baby Nuke or a Nuke, and hurts the tanks it reaches", () => {
    for (const death of ["baby-nuke", "nuke"]) {
      const { field, shot } = dying(death, { x: 600 + 60 });
      const events = run(field, [shot]);
      const radius = blastRadius(findWeapon(death)!);
      expect(events.filter((event) => event.event === "explode")).toEqual([
        { event: "explode", x: 600, y: 600 - TANK_HEIGHT / 2, radius, weapon: death }
      ]);
      expect(field.tanks[0].energy).toBeLessThan(100);
      expect(events.find((event) => event.event === "damage")).toMatchObject({ id: 0, by: 0 });
    }
  });

  it("throws the bombs of a Funky Bomb out of the tank", () => {
    const { field, shot } = dying("funky-bomb");
    const blasts = run(field, [shot]).filter((event) => event.event === "explode");
    expect(blasts).toHaveLength(2 + funkyCount(shot.id, 600));
    expect(blasts[0]).toMatchObject({ x: 600, weapon: "funky-bomb" });
    expect(new Set(blasts.slice(1, -1).map((blast) => blast.event === "explode" && blast.x)).size).toBe(
      funkyCount(shot.id, 600)
    );
    // And the last, large ball where the tank was
    expect(blasts[blasts.length - 1]).toMatchObject({ x: 600, weapon: "funky-bomb", radius: 80 });
  });

  it("waits for a Funky Bomb that is still going on, to its last ball, before its time starts", () => {
    const { field, shot } = dying("nuke");
    // A Funky Bomb that comes down at the other tank as the tank is destroyed
    const funky: Shot = { id: 50, owner: 0, weapon: "funky-bomb", x: 300, y: 590, vx: 0, vy: 100 };
    const blasts = run(field, [shot, funky]).filter((event) => event.event === "explode");
    const last = blasts.findIndex((blast) => blast.weapon === "funky-bomb" && blast.radius === 80);
    const death = blasts.findIndex((blast) => blast.weapon === "nuke");
    // All the bombs and the last ball went off first
    expect(last).toBe(1 + funkyCount(50, 300));
    expect(death).toBe(last + 1);
  });

  it("burns in Napalm that spills from the tank", () => {
    const { field, shot } = dying("napalm");
    const burns = run(field, [shot]).filter((event) => event.event === "burn");
    expect(burns.length).toBeGreaterThan(0);
    const burn = burns[0];
    if (burn.event !== "burn") throw new Error("no burn");
    expect(burn.x).toBeLessThanOrEqual(600);
    expect(burn.x + burn.depths.length).toBeGreaterThan(600);
  });

  it("goes up in a beam of light that burns a shaft down through the dirt and hurts the tanks in it", () => {
    const { field, shot } = dying("beam", { x: 600 + DEATH_BEAM, energy: 100 });
    // The moment it goes off: the tank it destroys would explode later
    const { events } = stepShots(field, [{ ...shot, wait: undefined }]);
    expect(events[0]).toEqual({ event: "beam", x1: 600, y1: 0, x2: 600, y2: FIELD_HEIGHT, weapon: "death-beam" });
    // Down to the bottom of the field under the tank, and no wider than the beam
    expect(field.terrain[600]).toEqual([]);
    expect(field.terrain[600 + 2 * DEATH_BEAM + 1]).toEqual([600, FIELD_HEIGHT]);
    expect(field.tanks[0].energy).toBe(0);
  });

  it("keeps the air from clearing while its beam or its flames are seen, so that no one fires before it is over", () => {
    /** For how long, in milliseconds, something is left of the shots after the explosion went off. */
    const lasts = (death: string) => {
      const { field, shot } = dying(death);
      let shots: Shot[] = [{ ...shot, wait: undefined }];
      let id = 1;
      let steps = 0;
      for (; shots.length > 0 && steps < STEPS_PER_SECOND * 10; steps++)
        shots = stepShots(field, shots, () => ++id).shots;
      return (steps * 1000) / STEPS_PER_SECOND;
    };
    expect(lasts("beam")).toBeGreaterThanOrEqual(DEATH_BEAM_TIME);
    expect(lasts("napalm")).toBeGreaterThanOrEqual(BURN_TIME);
    expect(lasts("vanish")).toBeLessThan(100);
  });

  it("bursts in sparks that burn rays of holes in the dirt around it, and hurt no one", () => {
    const field = flatField(600, [{ x: 640 }, { x: 600, energy: 0 }]);
    // The tank stands in a hollow, so that the rays have dirt to go through on both sides
    for (let x = 0; x < FIELD_WIDTH; x++) field.terrain[x] = [Math.min(600, 300 + Math.abs(x - 600)), FIELD_HEIGHT];
    const before = field.terrain.map((column) => [...column]);
    const events = run(field, [deathShot(field.tanks[1], 0, 1, kind("sparks"))]);
    expect(events.some((event) => event.event === "damage")).toBe(false);
    const changed = field.terrain.flatMap((column, x) => (column.join() === before[x].join() ? [] : [x]));
    expect(changed.some((x) => x < 600)).toBe(true);
    expect(changed.some((x) => x > 600)).toBe(true);
  });

  it("makes a ball of dirt around it", () => {
    const { field, shot } = dying("dirt");
    run(field, [shot]);
    expect(isDirt(field.terrain, 600, 600 - TANK_HEIGHT - 20)).toBe(true);
  });

  it("is gone with nothing to be seen", () => {
    const { field, shot } = dying("vanish");
    expect(run(field, [shot])).toEqual([]);
  });

  it("destroys the tanks it reaches, which explode in turn, all in the name of the one who started it", () => {
    const field = flatField(600, [{ x: 100 }, { x: 600, energy: 0 }, { x: 680, energy: 5 }]);
    const events = run(field, [deathShot(field.tanks[1], 0, 1, kind("nuke"))]);
    expect(field.tanks[2].energy).toBe(0);
    expect(events).toContainEqual({ event: "damage", id: 2, amount: 5, energy: 0, by: 0 });
    // The second tank explodes too: a second explosion, somewhere else
    const second = events.filter((event) => event.event !== "explode" || event.x !== 600);
    expect(second.length).toBeGreaterThan(0);
  });
});

describe("the size of the explosions", () => {
  /** Where a weapon that falls straight down goes off on level ground, at a scale. */
  const blastAt = (weapon: string, scale?: FieldState["scale"], x = 640) => {
    const field = { ...flatField(600), scale };
    let shots: Shot[] = [{ id: 1, owner: 0, weapon, x, y: 500, vx: 0, vy: 50 }];
    const events: ShotEvent[] = [];
    for (let step = 0; shots.length > 0 && step < STEPS_PER_SECOND * 20; step++) {
      const result = stepShots(field, shots);
      events.push(...result.events);
      shots = result.shots;
    }
    return { field, blasts: events.flatMap((event) => (event.event === "explode" ? [event] : [])) };
  };

  it("are of the radius of the weapon at Normal, twice that at Medium and three times at Large, as measured", () => {
    expect(SCALE_FACTORS).toEqual({ normal: 1, medium: 2, large: 3 });
    for (const weapon of ["missile", "baby-nuke", "nuke"]) {
      const radius = blastRadius(findWeapon(weapon)!);
      expect(blastAt(weapon).blasts[0].radius).toBe(radius);
      expect(blastAt(weapon, "normal").blasts[0].radius).toBe(radius);
      expect(blastAt(weapon, "medium").blasts[0].radius).toBe(2 * radius);
      expect(blastAt(weapon, "large").blasts[0].radius).toBe(3 * radius);
    }
  });

  it("dig craters as large as they are drawn", () => {
    const { field } = blastAt("missile", "large");
    const radius = 3 * blastRadius(findWeapon("missile")!);
    // The middle of the crater is where it went off, on the ground: its edges are a radius away to the sides
    expect(field.terrain[640 + radius - 2][0]).toBeGreaterThan(600);
    expect(field.terrain[640 + radius + 2][0]).toBe(600);
  });

  it("throw the bombs of a Funky Bomb of radii from 12 to 24 pixels of the original at Normal, as measured", () => {
    const radii: number[] = [];
    const sizes = (scale: FieldState["scale"], x = 640) =>
      blastAt("funky-bomb", scale, x)
        .blasts.slice(1, -1)
        .map((blast) => blast.radius)
        .sort((a, b) => a - b);
    for (let x = 300; x < 1000; x += 50) radii.push(...sizes("normal", x));
    expect(Math.min(...radii)).toBeGreaterThanOrEqual(12 * 2);
    expect(Math.max(...radii)).toBeLessThanOrEqual(24 * 2);
    // And three times as large at Large
    const normal = sizes("normal");
    sizes("large").forEach((radius, i) => expect(Math.abs(radius - 3 * normal[i])).toBeLessThanOrEqual(3));
  });

  it("make the charges reach further", () => {
    const reach = (scale?: FieldState["scale"]) => {
      const field = { ...flatField(600, [{ x: 640, angle: 90 }]), scale };
      for (let x = 0; x < FIELD_WIDTH; x++) field.terrain[x] = [0, FIELD_HEIGHT];
      stepShots(field, [launch(field.tanks[0], 1, "riot-charge")]);
      return field.terrain[640][0];
    };
    expect(reach("medium")).toBeGreaterThan(reach());
  });
});
