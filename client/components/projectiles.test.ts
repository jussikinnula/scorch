import { describe, expect, it } from "vitest";

import { ShotState } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { launch, Shot, stepShots } from "../../shared/sim/shots";
import { WEAPONS } from "../../shared/weapons";
import { Humour, shapeOf } from "../projectileShapes";
import {
  followFlights,
  GROWTH_MOST,
  headingOf,
  isPictured,
  noFlights,
  paintShape,
  ProjectileLook,
  projectileGrowth,
  ProjectileStyle,
  tailOf
} from "./projectiles";

const LOOK: ProjectileLook = {
  style: "metal",
  size: 1,
  humour: "wink",
  fire: "small",
  dirt: "lump",
  small: "dot"
};
const shot = (id: number, x: number, y: number, more: Partial<ShotState> = {}): ShotState => ({
  id,
  owner: 0,
  weapon: "missile",
  x,
  y,
  ...more
});
const noBarrel = () => undefined;

describe("the shapes of the weapons in flight", () => {
  const still = ["charge", "plasma", "laser", "tracer"];

  it("are there for every weapon that flies, and not for the tracers and what does not fly", () => {
    for (const { id, kind } of WEAPONS)
      for (const humour of ["none", "wink", "full"] as Humour[])
        for (const dirt of ["lump", "missile"] as const)
          expect(shapeOf(id, { humour, dirt }) !== null, `${id}, ${humour}`).toBe(!still.includes(kind));
  });

  it("have their nose, or their middle when they are round, at the point that hits", () => {
    for (const { id } of WEAPONS) {
      const shape = shapeOf(id, LOOK);
      if (!shape) continue;
      const { values, wide, high, left, top } = paintShape(shape, 0, 0, 2, "metal");
      let [first, last] = [Infinity, -Infinity];
      for (let i = 0; i < wide * high; i++) {
        if (values[i * 4 + 3] < 200) continue;
        first = Math.min(first, (left + (i % wide)) / 2);
        last = Math.max(last, (left + (i % wide) + 1) / 2);
      }
      expect(top).toBeLessThan(0);
      if (shape.tumbles) expect(first, id).toBeLessThan(-2);
      expect(last, id).toBeGreaterThan(-1.5);
      if (!shape.tumbles) expect(last, id).toBeLessThan(1.5);
    }
  });

  it("are not cut off at the edge of their picture", () => {
    for (const style of ["metal", "drawn", "shop"] as ProjectileStyle[])
      for (const { id } of WEAPONS)
        for (const humour of ["wink", "full"] as Humour[]) {
          const shape = shapeOf(id, { ...LOOK, humour });
          if (!shape) continue;
          const { values, wide, high } = paintShape(shape, 0.7, 0, 1.5, style);
          for (let x = 0; x < wide; x++)
            for (const y of [0, high - 1]) expect(values[(y * wide + x) * 4 + 3], `${id} ${style}`).toBeLessThan(200);
        }
  });

  it("are lit from above, whichever way they fly", () => {
    const shape = shapeOf("missile", LOOK)!;
    for (const angle of [0, Math.PI]) {
      const { values, wide, left, top } = paintShape(shape, angle, 0, 4, "metal");
      const light = (x: number, y: number) =>
        values[((Math.round(y * 4) - top) * wide + Math.round(x * 4) - left) * 4 + 1];
      const x = angle === 0 ? -7 : 7;
      expect(light(x, -1.2)).toBeGreaterThan(light(x, 1.6) + 30);
    }
  });
});

describe("followFlights", () => {
  it("points a projectile the way it goes, and turns it evenly from one telling to the next", () => {
    const flights = noFlights();
    followFlights(flights, { shots: [shot(1, 0, 100)], previous: [], at: 0 }, () => -1, 1280);
    expect(flights.of.get(1)!.to).toBe(-1);
    followFlights(flights, { shots: [shot(1, 10, 90)], previous: [shot(1, 0, 100)], at: 50 }, noBarrel, 1280);
    followFlights(flights, { shots: [shot(1, 20, 100)], previous: [shot(1, 10, 90)], at: 100 }, noBarrel, 1280);
    const flight = flights.of.get(1)!;
    expect(headingOf(flight, 100, 100)).toBeCloseTo(-Math.PI / 4);
    expect(headingOf(flight, 100, 125)).toBeCloseTo(0);
    expect(headingOf(flight, 100, 150)).toBeCloseTo(Math.PI / 4);
  });

  it("takes the short way round, and flies on when it comes in from the other side of the field", () => {
    const flights = noFlights();
    followFlights(flights, { shots: [shot(1, 10, 99)], previous: [shot(1, 20, 100)], at: 0 }, noBarrel, 1280);
    followFlights(flights, { shots: [shot(1, 2, 100)], previous: [shot(1, 10, 99)], at: 50 }, noBarrel, 1280);
    const flight = flights.of.get(1)!;
    expect(Math.abs(Math.cos(headingOf(flight, 50, 75)))).toBeGreaterThan(0.99);
    followFlights(flights, { shots: [shot(1, 1275, 101)], previous: [shot(1, 2, 100)], at: 100 }, noBarrel, 1280);
    expect(Math.cos(flights.of.get(1)!.to)).toBeLessThan(-0.9);
  });

  it("does not take the direction of an older projectile that had the same number", () => {
    const flights = noFlights();
    followFlights(flights, { shots: [shot(1, 0, 50)], previous: [shot(1, 0, 0)], at: 0 }, noBarrel, 1280);
    followFlights(flights, { shots: [shot(1, 0, 50)], previous: [], at: 50 }, () => -1, 1280);
    expect(flights.of.get(1)!.to).toBe(-1);
  });

  it("knows the warheads of a MIRV that the simulation splits, and not the MIRV before", () => {
    const field = createField([0, 1], createRandom(3));
    const tank = { ...field.tanks[0], angle: 70, power: 500 };
    let flying: Shot[] = [launch(tank, 1, "mirv")];
    const flights = noFlights();
    let previous: ShotState[] = [];
    let next = 10;
    let opened = false;
    for (let telling = 0; telling < 100 && !opened; telling++) {
      for (let step = 0; step < 3; step++) flying = stepShots(field, flying, () => next++).shots;
      const shots = flying.map(({ id, owner, weapon, x, y }) => ({ id, owner, weapon, x, y }));
      followFlights(flights, { shots, previous, at: telling * 50 }, noBarrel, field.width);
      const warheads = shots.filter(({ id }) => flights.of.get(id)!.warhead);
      expect(warheads.length).toBe(shots.length === 1 ? 0 : 5);
      opened = shots.length === 5;
      previous = shots;
    }
    expect(opened).toBe(true);
    // Its case falls away from where it opened
    expect(flights.cases).toHaveLength(1);
  });

  it("does not take two MIRVs of two players, or two shots of one, for warheads", () => {
    const flights = noFlights();
    const two = [shot(1, 0, 0, { weapon: "mirv" }), shot(2, 5, 0, { weapon: "mirv", owner: 1 })];
    followFlights(flights, { shots: two, previous: [], at: 0 }, noBarrel, 1280);
    const three = [...two, shot(3, 400, 0, { weapon: "mirv" })];
    followFlights(flights, { shots: three, previous: two, at: 50 }, noBarrel, 1280);
    expect([...flights.of.values()].some(({ warhead }) => warhead)).toBe(false);
  });
});

describe("how a projectile is placed", () => {
  const flight = { from: 0, to: 0, turned: 0, turning: 0, warhead: false };
  const view = { look: LOOK, at: 0, now: 0, scale: 1, growth: 1, soft: false };

  it("has its tail behind it, and that of a ball in its middle", () => {
    const tail = tailOf(shot(1, 100, 50), flight, view);
    expect(tail.x).toBeLessThan(90);
    expect(tail.y).toBeCloseTo(50);
    expect(tailOf(shot(1, 100, 50, { weapon: "roller" }), flight, view)).toEqual({ x: 100, y: 50 });
  });

  it("leaves the tracers as points of light", () => {
    expect(isPictured(shot(1, 0, 0, { weapon: "tracer" }), flight, LOOK)).toBe(false);
    expect(isPictured(shot(1, 0, 0, { weapon: "smoke-tracer" }), flight, LOOK)).toBe(false);
    expect(isPictured(shot(1, 0, 0), flight, LOOK)).toBe(true);
  });

  it("is larger on the small field of a phone, up to a point, and as usual on a desktop and a TV", () => {
    expect(projectileGrowth(1)).toBe(1);
    expect(projectileGrowth(1280 / 1920)).toBe(1);
    expect(projectileGrowth(1280 / 620)).toBeCloseTo(1.55, 1);
    expect(projectileGrowth(1280 / 200)).toBe(GROWTH_MOST);
  });
});
