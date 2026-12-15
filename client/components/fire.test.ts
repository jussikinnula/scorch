import { describe, expect, it } from "vitest";

import { ballTime, drawBlast, lingerOf } from "./blasts";
import {
  BlastLook,
  BITS_LINGER,
  filmTime,
  FRAMES,
  FUNKY_FIRES,
  NUKE_FIRES,
  PLAIN_FIRES,
  REACH,
  shapeOf,
  WISP_LINGER
} from "./fire";

const at = 1000;
const missile = { x: 300, y: 400, radius: 40, weapon: "missile", at };
const bomb = { x: 300, y: 400, radius: 30, weapon: "funky-bomb", part: 2, at };
const nuke = { x: 300, y: 400, radius: 150, weapon: "nuke", at };
const LOOK: BlastLook = { plain: "fireball", funky: "waves", nuke: "fire", bits: "dirt" };
const FIRES = [...Object.values(PLAIN_FIRES), ...Object.values(FUNKY_FIRES), ...Object.values(NUKE_FIRES)];

/** A canvas that only writes down what is drawn on it. */
function recorder() {
  const calls: string[] = [];
  const write =
    (name: string) =>
    (...values: unknown[]) => {
      calls.push([name, ...values.filter((value) => typeof value === "number")].join(" "));
      return { addColorStop: () => {} };
    };
  const context = new Proxy({} as Record<string, unknown>, {
    get: (kept, name: string) => kept[name] ?? write(name),
    set: (kept, name: string, value) => {
      kept[name] = value;
      return true;
    }
  });
  return { context: context as unknown as CanvasRenderingContext2D, calls };
}

describe("the photorealistic fires (issue 301)", () => {
  it("are solid out to the edge of the crater until they come apart, and reach little further", () => {
    const size = 48;
    for (const { burn } of FIRES) {
      for (const t of [0, 0.25, burn.parts - 0.02]) {
        const { alpha } = shapeOf(burn, 0, t, size);
        for (let j = 0; j < size; j++)
          for (let i = 0; i < size; i++) {
            const place = (n: number) => (((n + 0.5) / size) * 2 - 1) * REACH;
            const far = Math.hypot(place(i), place(j));
            if (far <= 1) expect(alpha[j * size + i]).toBeCloseTo(1, 5);
            // Beside and under it the billows stand out by less than a quarter, and above it they climb
            if (far > 1.25 && place(j) > 0) expect(alpha[j * size + i]).toBe(0);
          }
      }
    }
  });

  it("come apart at the end, all of them thinner than they were", () => {
    for (const { burn } of FIRES) {
      const sum = (t: number) => shapeOf(burn, 1, t, 32).alpha.reduce((all, one) => all + one, 0);
      expect(sum(1)).toBeLessThan(sum(0.5) * 0.75);
    }
  });

  it("cool from the first picture to the last, so that a ball brightens once and does not flicker", () => {
    for (const { burn } of FIRES) {
      const heat = Array.from({ length: 8 }, (_, i) => {
        const shape = shapeOf(burn, 0, i / 7, 32);
        return shape.heat.reduce((all, one, k) => all + Math.max(0, one) * (1 - shape.soot[k]), 0);
      });
      // Burnt out at the end: nothing but smoke is left
      for (let i = 1; i < heat.length; i++) expect(heat[i]).toBeLessThanOrEqual(heat[i - 1]);
      expect(heat[0]).toBeGreaterThan(100);
      expect(heat[7]).toBeLessThan(1);
    }
  });

  it("show less of the film, and not its hottest, when less motion is asked for", () => {
    expect(filmTime(0, false)).toBe(0);
    expect(filmTime(1, false)).toBe(1);
    expect(filmTime(0, true)).toBeGreaterThan(0.2);
    expect(filmTime(1, true)).toBe(1);
    expect(FRAMES).toBeGreaterThan(12);
  });

  it("are drawn only when they are tried: the game draws as before", () => {
    const [before, without, tried] = [recorder(), recorder(), recorder()];
    drawBlast(before.context, missile, at + 200, "normal", 1, false);
    drawBlast(without.context, missile, at + 200, "normal", 1, false, true, {});
    drawBlast(tried.context, missile, at + 200, "normal", 1, false, true, LOOK);
    expect(without.calls).toEqual(before.calls);
    expect(tried.calls).not.toEqual(before.calls);
    expect(lingerOf(missile, "normal")).toBe(0);
    expect(lingerOf(missile, "normal", LOOK)).toBe(WISP_LINGER);
    expect(BITS_LINGER).toBeLessThan(WISP_LINGER);
  });

  it("are the same on every screen, throw no bits with less motion, and are over in time", () => {
    for (const explosion of [missile, bomb, nuke]) {
      const draw = (time: number, soft = false) => {
        const { context, calls } = recorder();
        expect(drawBlast(context, explosion, at + time, "normal", 1, soft, true, LOOK)).toBe(true);
        return calls;
      };
      expect(draw(200)).toEqual(draw(200));
      const end = ballTime(explosion, "normal") + lingerOf(explosion, "normal", LOOK);
      expect(draw(end)).toEqual([]);
      if (explosion !== nuke) {
        expect(draw(150).some((call) => call.startsWith("lineTo"))).toBe(true);
        expect(draw(150, true).some((call) => call.startsWith("lineTo"))).toBe(false);
      }
    }
  });
});
