import { describe, expect, it } from "vitest";

import { FieldState, TankState } from "../../shared/protocol";
import { TANK_HEIGHT } from "../../shared/sim/field";
import { DEATH_DELAY, STEPS_PER_SECOND } from "../../shared/sim/shots";
import { noAction } from "./Field";
import {
  bitsOf,
  BurnLook,
  Dead,
  FIRES,
  flameLevel,
  followDead,
  isBuried,
  isWreck,
  moveBits,
  smokeLevel,
  WreckTrial
} from "./wrecks";

const trial: WreckTrial = { blow: "plates", wreck: "open", burn: "burnout", when: "with" };
const DELAY = (DEATH_DELAY / STEPS_PER_SECOND) * 1000;

const tankAt = (x: number, energy = 0): TankState => ({
  id: 1,
  x,
  y: 100,
  angle: 50,
  power: 500,
  energy,
  shield: 0,
  shieldMax: 0,
  width: 28
});
const fieldOf = (tank: TankState, top = 100): FieldState => ({
  width: 200,
  height: 150,
  terrain: Array.from({ length: 200 }, () => [top, 150]),
  tanks: [tank],
  wind: 0,
  walls: "none",
  scenery: { sky: "plain", ground: "earth", seed: 5 }
});
const follow = (
  dead: Map<number, Dead>,
  tank: TankState,
  now: number,
  action = noAction(),
  looks = trial,
  fresh = false,
  soft = false
) => followDead(dead, [tank], () => "tank", looks, action, fieldOf(tank), now, fresh, soft);

describe("a destroyed tank", () => {
  it("blows up with its own explosion, and needs no other fire when that is one", () => {
    const dead = new Map<number, Dead>();
    const tank = tankAt(100);
    const action = noAction();
    // What destroyed it is not its own explosion
    action.explosions.push({ x: 100, y: 94, radius: 40, weapon: "missile", at: 1000 });
    follow(dead, tank, 1000, action);
    expect(dead.get(1)).toMatchObject({ blew: null, bits: [] });
    expect(isWreck(dead.get(1), 1000)).toBe(false);
    const at = 1000 + DELAY;
    action.explosions.push({ x: 100, y: 100 - TANK_HEIGHT / 2, radius: 30, weapon: "missile", at });
    follow(dead, tank, at + 10, action);
    expect(dead.get(1)).toMatchObject({ blew: at, ball: false });
    expect(dead.get(1)!.bits).toHaveLength(6);
    expect(isWreck(dead.get(1), at + 200)).toBe(true);
  });

  it("has a fire of its own when its end has none, or when nothing is seen of it", () => {
    const beamed = new Map<number, Dead>();
    const action = noAction();
    follow(beamed, tankAt(100), 1000, action);
    action.beams.push({ x1: 100, y1: 94, x2: 100, y2: 0, at: 1000 + DELAY, death: true });
    follow(beamed, tankAt(100), 1010 + DELAY, action);
    expect(beamed.get(1)).toMatchObject({ blew: 1000 + DELAY, ball: true });

    const gone = new Map<number, Dead>();
    follow(gone, tankAt(100), 1000);
    follow(gone, tankAt(100), 1000 + DELAY);
    expect(gone.get(1)!.blew).toBeNull();
    follow(gone, tankAt(100), 1300 + DELAY);
    expect(gone.get(1)).toMatchObject({ blew: 1300 + DELAY, ball: true });
  });

  it("can break up at once", () => {
    const dead = new Map<number, Dead>();
    follow(dead, tankAt(100), 1000, noAction(), { ...trial, when: "once" });
    expect(dead.get(1)).toMatchObject({ blew: 1000, ball: true });
  });

  it("is an old wreck with nothing flying when it was one before the field was seen", () => {
    const dead = new Map<number, Dead>();
    follow(dead, tankAt(100), 1000, noAction(), trial, true);
    expect(dead.get(1)).toMatchObject({ cold: true, ball: false, bits: [] });
    expect(isWreck(dead.get(1), 1000)).toBe(true);
  });

  it("is forgotten when it has energy again, in the next round", () => {
    const dead = new Map<number, Dead>();
    follow(dead, tankAt(100), 1000);
    follow(dead, tankAt(100, 100), 1100);
    expect(dead.size).toBe(0);
  });

  it("stops burning for good when dirt lies over it", () => {
    const tank = tankAt(100);
    expect(isBuried(tank, fieldOf(tank))).toBe(false);
    expect(isBuried(tank, fieldOf(tank, 80))).toBe(true);
  });
});

describe("what flies from a tank", () => {
  it("is the same on every screen, and another for another round", () => {
    const tank = tankAt(100);
    expect(bitsOf("plates", tank, "tank", 5, false)).toEqual(bitsOf("plates", tank, "tank", 5, false));
    expect(bitsOf("plates", tank, "tank", 5, false)).not.toEqual(bitsOf("plates", tank, "tank", 6, false));
  });

  it("is nothing with less motion", () => {
    expect(bitsOf("turret", tankAt(100), "tank", 5, true)).toEqual([]);
  });

  it("lands near the tank and lies on the ground, also when that goes down", () => {
    const tank = tankAt(100);
    const field = fieldOf(tank);
    for (let seed = 0; seed < 20; seed++) {
      const bits = bitsOf("turret", tank, "tank", seed, false);
      for (let i = 0; i < 240; i++) moveBits(bits, 1 / 60, field);
      for (const bit of bits) {
        expect(bit.lies).toBe(true);
        expect(Math.abs(bit.x - tank.x)).toBeLessThan(90);
        expect(bit.y).toBeLessThanOrEqual(100);
        expect(bit.y).toBeGreaterThan(95);
      }
      for (let i = 0; i < 60; i++) moveBits(bits, 1 / 60, fieldOf(tank, 130));
      for (const bit of bits) expect(bit.y).toBeGreaterThan(125);
    }
  });
});

describe("a turret that was blown off", () => {
  it("never has its barrel in the ground while it lands", () => {
    const tank = tankAt(100);
    const field = fieldOf(tank);
    for (let seed = 0; seed < 20; seed++) {
      const turret = bitsOf("turret", tank, "tank", seed, false).find((bit) => bit.turret)!;
      for (let i = 0; i < 240; i++) {
        moveBits([turret], 1 / 60, field);
        expect(turret.y + 13 * turret.way * Math.sin(turret.turned)).toBeLessThan(101);
      }
      expect(Math.sin(turret.turned)).toBeCloseTo(0, 1);
    }
  });
});

describe("the fire of a wreck", () => {
  it("flares up, dies down and is out, and smokes for longer", () => {
    for (const look of Object.keys(FIRES) as BurnLook[]) {
      const fire = FIRES[look];
      expect(flameLevel(fire, 0)).toBe(0);
      expect(flameLevel(fire, fire.full)).toBeCloseTo(1, 1);
      expect(flameLevel(fire, (fire.full + fire.out) / 2)).toBeLessThan(0.7);
      expect(flameLevel(fire, fire.out)).toBe(0);
      expect(smokeLevel(fire, fire.out)).toBeGreaterThan(0);
      expect(smokeLevel(fire, fire.smokes)).toBe(0);
    }
  });
});
