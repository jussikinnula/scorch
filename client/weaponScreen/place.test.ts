import { describe, expect, it } from "vitest";

import { levelWith, slideOf } from "./place";

const items = [
  { id: "a", top: 100, bottom: 300 },
  { id: "b", top: 300, bottom: 500 },
  { id: "c", top: 640, bottom: 900 }
];

describe("the item that is level with the screen", () => {
  it("is the one that the middle of the screen is in", () => {
    expect(levelWith(items, 150)).toBe("a");
    expect(levelWith(items, 450)).toBe("b");
    expect(levelWith(items, 700)).toBe("c");
  });

  it("is the nearest one between two groups, before the first and after the last", () => {
    expect(levelWith(items, 550)).toBe("b");
    expect(levelWith(items, 600)).toBe("c");
    expect(levelWith(items, 0)).toBe("a");
    expect(levelWith(items, 2000)).toBe("c");
    expect(levelWith([], 10)).toBeNull();
  });
});

describe("the place of the screen", () => {
  it("is the usual one where the list ends above the screen when the page does", () => {
    expect(slideOf(300, 5000, 4800)).toBe(0);
    expect(slideOf(300, 250, 0)).toBe(0);
  });

  it("slides to the end of the list in a tall window, and is there when the page ends", () => {
    // At the end of the page the end of the list is still 600 under the middle of the screen
    expect(slideOf(300, 900 + 2000, 2000)).toBe(0);
    expect(slideOf(300, 900 + 300, 300)).toBe(300);
    expect(slideOf(300, 900, 0)).toBe(600);
  });
});
