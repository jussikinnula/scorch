import { describe, expect, it } from "vitest";

import { ACCESSORIES } from "../shared/accessories";
import { WEAPONS } from "../shared/weapons";
import { ICON_HEIGHT, ICON_WIDTH, iconRuns, ICONS } from "./icons";

describe("the icons of the original", () => {
  it("has one for every weapon and accessory, but the one that is not in the shop of the original", () => {
    const without = [...WEAPONS, ...ACCESSORIES].map((item) => item.id).filter((id) => !ICONS[id]);
    expect(without).toEqual(["earth-disrupter"]);
    // And none for something the game does not have
    const ids = new Set([...WEAPONS, ...ACCESSORIES].map((item) => item.id));
    expect(Object.keys(ICONS).filter((id) => !ids.has(id))).toEqual([]);
  });

  it("fits each icon in its cell, with rows of one length and only its own colours", () => {
    for (const [id, icon] of Object.entries(ICONS)) {
      expect(icon.rows.length, id).toBeGreaterThan(0);
      const width = icon.rows[0].length;
      for (const row of icon.rows) {
        expect(row.length, id).toBe(width);
        for (const pixel of row) {
          if (pixel !== ".") expect(icon.colors[pixel.charCodeAt(0) - 97], id).toMatch(/^#[0-9a-f]{6}$/);
        }
      }
      expect(icon.x + width, id).toBeLessThanOrEqual(ICON_WIDTH);
      expect(icon.y + icon.rows.length, id).toBeLessThanOrEqual(ICON_HEIGHT);
    }
  });

  it("draws an icon as runs of one colour that cover exactly its pixels", () => {
    // The Baby Nuke of the original: a black bomb with a red tip
    expect(iconRuns(ICONS["baby-nuke"])).toEqual([
      { x: 3, y: 3, width: 1, color: "#000000" },
      { x: 7, y: 3, width: 3, color: "#000000" },
      { x: 3, y: 4, width: 7, color: "#000000" },
      { x: 10, y: 4, width: 1, color: "#ff0000" },
      { x: 3, y: 5, width: 7, color: "#000000" },
      { x: 10, y: 5, width: 1, color: "#ff0000" },
      { x: 3, y: 6, width: 7, color: "#000000" },
      { x: 10, y: 6, width: 1, color: "#ff0000" },
      { x: 3, y: 7, width: 1, color: "#000000" },
      { x: 7, y: 7, width: 3, color: "#000000" }
    ]);
    for (const icon of Object.values(ICONS)) {
      const pixels = icon.rows.join("").replace(/\./g, "").length;
      expect(iconRuns(icon).reduce((sum, run) => sum + run.width, 0)).toBe(pixels);
    }
  });
});
