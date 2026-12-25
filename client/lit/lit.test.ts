import { describe, expect, it } from "vitest";

import { SKIES } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import type { GlowLight } from "../components/landGlow";
import { burning, fireballs, flashNow, lightsOf, MOST_LIGHTS } from "./lights";
import { lightAsked } from "./litSetting";
import { linear, SKY_LOOKS, sunPlace } from "./palette";
import { packRuns } from "./runs";

const nuke = { x: 380, y: 537, radius: 150, weapon: "nuke", at: 1000 };

describe("The switch of the lit field", () => {
  it("is off unless the address asks for it", () => {
    expect(lightAsked("")).toBe(false);
    expect(lightAsked("?light=0")).toBe(false);
    expect(lightAsked("?light=1")).toBe(true);
  });
});

describe("The dirt for the graphics chip", () => {
  it("has the pairs of each column under each other, and zeros after the last", () => {
    const { width, rows, pairs } = packRuns([[10, 20, 30, 720], [], [400, 720]]);
    expect([width, rows]).toEqual([3, 2]);
    expect([...pairs]).toEqual([10, 20, 0, 0, 400, 720, 30, 720, 0, 0, 0, 0]);
  });

  it("is a picture also when there is no dirt at all", () => {
    expect(packRuns([[], []])).toEqual({ width: 2, rows: 1, pairs: new Uint16Array(4) });
  });
});

describe("The fires of the lit field", () => {
  it("are the nukes, for as long as the canvas shows them with the last of their smoke", () => {
    const missile = { ...nuke, weapon: "missile", radius: 20 };
    const [ball, ...more] = fireballs([nuke, missile], "normal", 1500);
    expect(more).toEqual([]);
    expect(ball).toMatchObject({ x: 380, y: 537, radius: 150, age: 0.5 });
    expect(fireballs([nuke], "normal", 1000 + ball.life * 1000 + 1)).toEqual([]);
    // One that has not gone off on this screen yet
    expect(fireballs([nuke], "normal", 900)).toEqual([]);
  });

  it("look the same on every screen", () => {
    expect(fireballs([nuke], "normal", 1500)[0].seed).toBe(fireballs([{ ...nuke, at: 7 }], "normal", 1500)[0].seed);
  });

  it("burn down to nothing", () => {
    expect(burning({ age: 0.2, life: 3 })).toBeGreaterThan(burning({ age: 1.5, life: 3 }));
    expect(burning({ age: 3, life: 3 })).toBe(0);
  });

  it("flash much softer when less motion is asked for, and do not flicker then", () => {
    const flash = { at: 1000, x: 380, y: 537, radius: 150, strength: 1 };
    expect(flashNow(flash, 1045, false)).toBeCloseTo(1);
    expect(flashNow(flash, 1045, true)).toBeCloseTo(0.2);
    expect(flashNow(null, 1045, false)).toBe(0);
    const [ball] = fireballs([nuke], "normal", 1500);
    expect(lightsOf([ball], [], 0, true)[0].strength).toBe(burning(ball));
  });

  it("are the brightest first, and no more than the graphics chip counts", () => {
    const small = (x: number): GlowLight => ({
      x,
      y: 5,
      wide: 0,
      ys: null,
      reach: 70,
      level: 0.5,
      color: [255, 140, 60]
    });
    const lights = lightsOf(
      fireballs([nuke], "normal", 1200),
      Array.from({ length: 12 }, (_, i) => small(i)),
      0.5,
      true
    );
    expect(lights).toHaveLength(MOST_LIGHTS);
    expect(lights[0].x).toBe(380);
  });

  it("of burning Napalm shine from its middle", () => {
    const line: GlowLight = {
      x: 100,
      y: 0,
      wide: 2,
      ys: new Float32Array([50, 60, 70]),
      reach: 80,
      level: 1,
      color: [255, 140, 60]
    };
    expect(lightsOf([], [line], 0, true)[0]).toMatchObject({ x: 101, y: 60 });
  });
});

describe("The colours of the lit field", () => {
  it("are there for every sky, with a sun that is on the field", () => {
    const field = createField([1, 2], createRandom(1));
    for (const sky of SKIES) {
      expect(SKY_LOOKS[sky].sun).toMatch(/^#[0-9a-f]{6}$/);
      const sun = sunPlace({ ...field, scenery: { sky, ground: "earth", seed: 3726992370 } });
      expect(sun.x).toBeGreaterThan(0);
      expect(sun.x).toBeLessThan(field.width);
      expect(sun.y).toBeLessThan(field.height);
    }
  });

  it("are counted as light", () => {
    expect(linear("#ff0080")).toEqual([1, 0, expect.closeTo(0.216, 3)]);
  });
});
