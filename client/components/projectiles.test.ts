import { describe, expect, it } from "vitest";

import { ShotState } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { launch, Shot, stepShots } from "../../shared/sim/shots";
import { WEAPONS } from "../../shared/weapons";
import { Shape, shapeOf } from "../projectileShapes";
import { filmOf } from "./fire";
import { FUNKY_HUES } from "./fireFilm";
import {
  followFlights,
  GROWTH_MOST,
  headingOf,
  isPictured,
  noFlights,
  paintShape,
  pictureSize,
  PROJECTILE_SIZE,
  shapeFor,
  tailOf
} from "./projectiles";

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
    for (const { id, kind } of WEAPONS) expect(shapeOf(id) !== null, id).toBe(!still.includes(kind));
  });

  it("have their nose, or their middle when they are round, at the point that hits", () => {
    for (const { id } of WEAPONS) {
      const shape = shapeOf(id);
      if (!shape) continue;
      const { values, wide, high, left, top } = paintShape(shape, 0, 0, 2);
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
    for (const { id } of WEAPONS) {
      const shape = shapeOf(id);
      if (!shape) continue;
      const { values, wide, high } = paintShape(shape, 0.7, 0, 1.5);
      for (let x = 0; x < wide; x++)
        for (const y of [0, high - 1]) expect(values[(y * wide + x) * 4 + 3], id).toBeLessThan(200);
      for (let y = 0; y < high; y++)
        for (const x of [0, wide - 1]) expect(values[(y * wide + x) * 4 + 3], id).toBeLessThan(200);
    }
  });

  it("are lit from above, whichever way they fly", () => {
    const shape = shapeOf("missile")!;
    for (const angle of [0, Math.PI]) {
      const { values, wide, left, top } = paintShape(shape, angle, 0, 4);
      const light = (x: number, y: number) =>
        values[((Math.round(y * 4) - top) * wide + Math.round(x * 4) - left) * 4 + 1];
      const x = angle === 0 ? -7 : 7;
      expect(light(x, -1.2)).toBeGreaterThan(light(x, 1.6) + 30);
    }
  });

  /** The colour of a shape on the whole: red, green and blue. */
  const colorOf = (shape: Shape) => {
    const { values } = paintShape(shape, 0, 0, 2);
    const sum = [0, 0, 0, 0];
    for (let i = 0; i < values.length; i += 4) {
      if (values[i + 3] !== 255) continue;
      for (const c of [0, 1, 2]) sum[c] += values[i + c];
      sum[3]++;
    }
    return sum.slice(0, 3).map((value) => value / sum[3]);
  };

  it("are brown for what throws dirt, and the larger the more of it there is", () => {
    const dirt = ["dirt-clod", "dirt-ball", "ton-of-dirt"].map((id) => shapeOf(id)!);
    for (const shape of [...dirt, shapeOf("liquid-dirt")!]) {
      const [r, g, b] = colorOf(shape);
      expect(r).toBeGreaterThan(g * 1.15);
      expect(g).toBeGreaterThan(b * 1.15);
    }
    for (const id of ["baby-missile", "missile"]) {
      const [, g, b] = colorOf(shapeOf(id)!);
      expect(g).toBeLessThan(b * 1.15);
    }
    expect(dirt[1].back).toBeGreaterThan(dirt[0].back * 1.2);
    expect(dirt[2].back).toBeGreaterThan(dirt[1].back * 1.2);
  });

  it("have the hue of its explosion for each bomb of a Funky Bomb, of up to ten (issue 383)", () => {
    for (let part = 0; part < 10; part++) {
      const shape = shapeFor("funky-bomb", { part }).shape!;
      const hue = FUNKY_HUES[filmOf("funky", 0.3, part).hue];
      expect(shape.light!.color, `bomb ${part}`).toEqual(hue);
      // The ball itself too: of the four hues its own is the nearest to its colour
      // (with the white of its band and its gleam taken away)
      const strongest = (color: readonly number[]) => {
        const least = Math.min(...color);
        return color.map((value) => (value - least) / (Math.max(...color) - least));
      };
      const own = strongest(colorOf(shape));
      const away = FUNKY_HUES.map((each) => Math.hypot(...strongest(each).map((value, c) => value - own[c])));
      expect(FUNKY_HUES[away.indexOf(Math.min(...away))], `bomb ${part}`).toEqual(hue);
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
  const view = { at: 0, now: 0, scale: 1, size: 1, soft: false };

  it("has its tail behind it, and that of a ball in its middle", () => {
    const tail = tailOf(shot(1, 100, 50), flight, view);
    expect(tail.x).toBeLessThan(90);
    expect(tail.y).toBeCloseTo(50);
    expect(tailOf(shot(1, 100, 50, { weapon: "roller" }), flight, view)).toEqual({ x: 100, y: 50 });
  });

  it("leaves the tracers as points of light", () => {
    expect(isPictured(shot(1, 0, 0, { weapon: "tracer" }), flight)).toBe(false);
    expect(isPictured(shot(1, 0, 0, { weapon: "smoke-tracer" }), flight)).toBe(false);
    expect(isPictured(shot(1, 0, 0), flight)).toBe(true);
  });

  it("is larger on the small field of a phone, up to a point, and as usual on a desktop and a TV", () => {
    expect(pictureSize("big", 1)).toBe(PROJECTILE_SIZE);
    expect(pictureSize("big", 1280 / 1920)).toBe(PROJECTILE_SIZE);
    expect(pictureSize("big", 1280 / 620)! / PROJECTILE_SIZE).toBeCloseTo(1.55, 1);
    expect(pictureSize("big", 1280 / 200)! / PROJECTILE_SIZE).toBeCloseTo(GROWTH_MOST);
  });

  it("has a picture by Bomb Icon Big, and none by Small, which is the dot, and by Invisible", () => {
    expect(pictureSize("small", 1)).toBeNull();
    expect(pictureSize("invisible", 1)).toBeNull();
  });
});
