import { describe, expect, it } from "vitest";

import { createRandom } from "../../shared/sim/random";
import {
  Box,
  crosses,
  followTexts,
  lineTo,
  nothingPlaced,
  Obstacle,
  placeTexts,
  textGrowth,
  Wanted
} from "./fieldText";

const FIELD = { width: 1280, height: 720 };

/** The boxes of two things that cover each other. */
const covered = (a: Box, b: Box) =>
  Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.01 &&
  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.01;

/**
 * Ten tanks across a hilly field with names of 16 letters, on a field as wide on the page as told: a letter is 6 of 10
 * as wide as it is high.
 */
function crowd(width: number, seed: number, letters = 16) {
  const random = createRandom(seed);
  const growth = textGrowth(width / FIELD.width, 1);
  const wanted = [...Array(10).keys()].map((id): Wanted => {
    const x = 100 + id * 120 + (random() - 0.5) * 60;
    const y = 250 + random() * 400;
    const tank = { left: x - 18, top: y - 42, right: x + 18, bottom: y };
    return { id, width: letters * 9 * growth, height: 15 * growth, tank };
  });
  const wind = { box: { left: 1240 - 130 * growth, top: 14, right: 1250, bottom: 18 + 18 * growth }, weight: 3 };
  const obstacles: Obstacle[] = [wind, ...wanted.map(({ tank }) => ({ box: tank, weight: 2 }))];
  const margin = 3 * growth;
  const bounds = { left: margin, top: margin, right: FIELD.width - margin, bottom: FIELD.height - margin };
  return { growth, wanted, obstacles, bounds };
}

describe("textGrowth", () => {
  it("leaves the texts of a field that is not small as they are", () => {
    // 1280 pixels of the field on a page as wide, on a Full HD screen, and the same on a dense display
    expect(textGrowth(1, 1)).toBe(1);
    expect(textGrowth(1.5, 1)).toBe(1);
    expect(textGrowth(2, 2)).toBe(1);
    expect(textGrowth(900 / 1280, 1)).toBe(1);
  });

  it("makes them 10 pixels of the page on each phone, however dense its display is (#338)", () => {
    for (const width of [320, 360, 390, 412, 440, 667]) {
      for (const ratio of [1, 2, 3]) {
        const scale = (width * ratio) / 1280;
        expect((15 * textGrowth(scale, ratio) * scale) / ratio).toBeCloseTo(10);
      }
    }
  });

  it("changes evenly as the field gets smaller, without a jump where it starts", () => {
    let before = textGrowth(1, 1);
    for (let width = 1279; width >= 300; width--) {
      const growth = textGrowth(width / 1280, 1);
      expect(growth).toBeGreaterThanOrEqual(before);
      expect(growth - before).toBeLessThan(0.02);
      before = growth;
    }
  });
});

describe("lineTo and crosses", () => {
  const tank = { left: 90, top: 80, right: 110, bottom: 100 };

  it("goes straight between a text and its tank when one is over the other", () => {
    const over = { left: 50, top: 20, right: 200, bottom: 40 };
    expect(lineTo(tank, over)).toEqual({ from: { x: 100, y: 40 }, to: { x: 100, y: 80 } });
    const under = { left: 50, top: 120, right: 200, bottom: 140 };
    expect(lineTo(tank, under)).toEqual({ from: { x: 100, y: 120 }, to: { x: 100, y: 100 } });
  });

  it("tells whether the line goes through a box between them", () => {
    const line = lineTo(tank, { left: 50, top: 20, right: 200, bottom: 40 });
    expect(crosses(line, { left: 95, top: 50, right: 150, bottom: 60 })).toBe(true);
    expect(crosses(line, { left: 105, top: 50, right: 150, bottom: 60 })).toBe(false);
    expect(crosses(line, { left: 95, top: 0, right: 150, bottom: 30 })).toBe(false);
  });
});

describe("placeTexts", () => {
  it("puts a name that has room right over its tank, in the middle", () => {
    const tank = { left: 382, top: 358, right: 418, bottom: 400 };
    const bounds = { left: 4, top: 4, right: 1276, bottom: 716 };
    const places = placeTexts([{ id: 7, width: 200, height: 40, tank }], [{ box: tank, weight: 2 }], bounds, 2);
    expect(places.get(7)).toEqual({ left: 300, top: 316, right: 500, bottom: 356 });
  });

  it("keeps the names of ten tanks off each other, the tanks and the wind, and inside the field, on each phone", () => {
    for (const width of [320, 360, 390, 412, 440, 555, 667]) {
      for (let seed = 1; seed <= 10; seed++) {
        const { growth, wanted, obstacles, bounds } = crowd(width, seed);
        const places = [...placeTexts(wanted, obstacles, bounds, growth)];
        expect(places).toHaveLength(10);
        for (const [id, box] of places) {
          const told = `the name of ${id} at ${width}, seed ${seed}`;
          expect(box.left, told).toBeGreaterThanOrEqual(bounds.left);
          expect(box.top, told).toBeGreaterThanOrEqual(bounds.top);
          expect(box.right, told).toBeLessThanOrEqual(bounds.right + 0.01);
          expect(box.bottom, told).toBeLessThanOrEqual(bounds.bottom + 0.01);
          const others = [...obstacles.map((one) => one.box), ...places.filter(([o]) => o !== id).map(([, b]) => b)];
          expect(
            others.filter((other) => covered(box, other)),
            told
          ).toEqual([]);
        }
      }
    }
  });

  it("stays inside the field when there is no free place at all", () => {
    const tank = { left: 0, top: 0, right: 36, bottom: 42 };
    const bounds = { left: 4, top: 4, right: 1276, bottom: 716 };
    const all = [{ box: { left: 0, top: 0, right: 1280, bottom: 720 }, weight: 1 }];
    const box = placeTexts([{ id: 0, width: 500, height: 150, tank }], all, bounds, 2).get(0)!;
    expect(box.left).toBeGreaterThanOrEqual(4);
    expect(box.top).toBeGreaterThanOrEqual(4);
  });
});

describe("followTexts", () => {
  it("looks for the places again only when something has moved", () => {
    const { growth, wanted, obstacles } = crowd(320, 2);
    const placed = nothingPlaced();
    const first = followTexts(placed, wanted, obstacles, FIELD, growth);
    expect(followTexts(placed, wanted, obstacles, FIELD, growth)).toBe(first);
    const moved = wanted.map((one) => ({ ...one, tank: { ...one.tank, top: one.tank.top - 5 } }));
    expect(followTexts(placed, moved, obstacles, FIELD, growth)).not.toBe(first);
  });

  it("does not let a name jump when its tank moves a little", () => {
    const tankAt = (x: number) => ({ left: x - 18, top: 358, right: x + 18, bottom: 400 });
    // The name is between two others as near to either side: it keeps the side it has
    const wall = { box: { left: 380, top: 200, right: 420, bottom: 357 }, weight: 2 };
    const placed = nothingPlaced();
    const at = (x: number) =>
      followTexts(placed, [{ id: 0, width: 200, height: 40, tank: tankAt(x) }], [wall], FIELD, 2).get(0)!.left - x;
    const before = Math.sign(at(399) + 100);
    expect(before).not.toBe(0);
    for (const x of [400, 401, 400, 399, 401]) expect(Math.sign(at(x) + 100)).toBe(before);
  });
});
