import { describe, expect, it } from "vitest";

import { movedPart, partsToDraw, sharedPart, TilePart } from "./nearTile";

// The tile of the close-up of a phone held upright at Balanced, and its canvas in the middle of it
const TILE = { width: 1272, height: 1064 };
const CANVAS = { left: 262, top: 262, right: 1010, bottom: 802 };
const area = (part: TilePart) => (part.right - part.left) * (part.bottom - part.top);
const moved = (part: TilePart, across: number, down = 0) => ({
  left: part.left + across,
  top: part.top + down,
  right: part.right + across,
  bottom: part.bottom + down
});

describe("what is drawn of the background of a close-up", () => {
  it("is the part that its canvas shows, and not the whole tile (#504)", () => {
    const { drawn, parts } = partsToDraw(null, CANVAS, TILE, 48);
    expect(parts).toEqual([CANVAS]);
    expect(drawn).toEqual(CANVAS);
    expect(area(parts[0])).toBeLessThan(0.31 * TILE.width * TILE.height);
  });

  it("is nothing while the canvas stays on what is drawn", () => {
    const drawn = { left: 200, top: 200, right: 1100, bottom: 900 };
    expect(partsToDraw(drawn, CANVAS, TILE, 48)).toEqual({ drawn, parts: [] });
    expect(partsToDraw(drawn, moved(CANVAS, -62, 98), TILE, 48).parts).toEqual([]);
  });

  it("is a strip where the canvas moves off what is drawn, and a little ahead of it", () => {
    const { drawn, parts } = partsToDraw(CANVAS, moved(CANVAS, 20), TILE, 48);
    expect(parts).toEqual([{ left: 1010, top: 262, right: 1078, bottom: 802 }]);
    expect(drawn).toEqual({ ...CANVAS, right: 1078 });
    // The frames after that have what they need
    expect(partsToDraw(drawn, moved(CANVAS, 60), TILE, 48).parts).toEqual([]);
  });

  it("is two strips that do not overlap where it moves aslant", () => {
    const { drawn, parts } = partsToDraw(CANVAS, moved(CANVAS, -10, 30), TILE, 0);
    expect(drawn).toEqual({ left: 252, top: 262, right: 1010, bottom: 832 });
    expect(parts).toEqual([
      { left: 252, top: 262, right: 262, bottom: 832 },
      { left: 262, top: 802, right: 1010, bottom: 832 }
    ]);
    expect(parts.reduce((sum, part) => sum + area(part), 0)).toBe(area(drawn) - area(CANVAS));
  });

  it("stays on the tile", () => {
    const { drawn, parts } = partsToDraw(CANVAS, moved(CANVAS, 250), TILE, 48);
    expect(drawn.right).toBe(TILE.width);
    expect(parts).toEqual([{ left: 1010, top: 262, right: 1272, bottom: 802 }]);
    expect(partsToDraw(null, { left: -50, top: -50, right: 100, bottom: 100 }, TILE, 48).drawn).toEqual({
      left: 0,
      top: 0,
      right: 100,
      bottom: 100
    });
  });

  it("is only the canvas after a leap: what lies between is not drawn", () => {
    const far = { left: 0, top: 262, right: 100, bottom: 802 };
    const { drawn, parts } = partsToDraw({ left: 900, top: 262, right: 1272, bottom: 802 }, far, TILE, 48);
    expect(parts).toEqual([far]);
    expect(drawn).toEqual(far);
  });

  it("is a strip as long as the canvas, where more than that was drawn: what is far beside it is let go", () => {
    // Drawn from the top of the tile to its bottom, by a close-up that went up and down before
    const tall = { ...CANVAS, top: 0, bottom: TILE.height };
    const { drawn, parts } = partsToDraw(tall, moved(CANVAS, 20), TILE, 48, 96);
    expect(parts).toEqual([{ left: 1010, top: 166, right: 1078, bottom: 898 }]);
    expect(drawn).toEqual({ left: 262, top: 166, right: 1078, bottom: 898 });
    // Without that, it is as long as the tile
    expect(partsToDraw(tall, moved(CANVAS, 20), TILE, 48).parts).toEqual([
      { left: 1010, top: 0, right: 1078, bottom: TILE.height }
    ]);
    // And nothing is let go while what is needed is drawn
    expect(partsToDraw(tall, CANVAS, TILE, 48, 96).drawn).toEqual(tall);
  });

  it("is all of the tile when all of it is needed, less what is drawn", () => {
    const whole = { left: 0, top: 0, right: TILE.width, bottom: TILE.height };
    const { drawn, parts } = partsToDraw(CANVAS, whole, TILE, 48);
    expect(drawn).toEqual(whole);
    expect(parts.reduce((sum, part) => sum + area(part), 0)).toBe(area(whole) - area(CANVAS));
    expect(partsToDraw(whole, whole, TILE, 48).parts).toEqual([]);
  });
});

describe("what two parts of a tile share", () => {
  it("is where both are, or nothing", () => {
    expect(sharedPart(CANVAS, moved(CANVAS, 100, -100))).toEqual({ left: 362, top: 262, right: 1010, bottom: 702 });
    expect(sharedPart(CANVAS, moved(CANVAS, 748))).toBeNull();
    expect(sharedPart(CANVAS, null)).toBeNull();
  });
});

describe("what a tile that moves takes along", () => {
  it("is what was drawn on it, where that is still on the tile", () => {
    expect(movedPart(CANVAS, -300, 0, TILE)).toEqual({ left: 0, top: 262, right: 710, bottom: 802 });
    expect(movedPart(CANVAS, 100, -50, TILE)).toEqual(moved(CANVAS, 100, -50));
  });

  it("is nothing when the tile moves further than it reaches, or had nothing", () => {
    expect(movedPart(CANVAS, -1010, 0, TILE)).toBeNull();
    expect(movedPart(CANVAS, 0, 2000, TILE)).toBeNull();
    expect(movedPart(null, 10, 10, TILE)).toBeNull();
  });
});
