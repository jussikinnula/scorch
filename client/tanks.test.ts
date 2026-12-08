import { describe, expect, it } from "vitest";

import { TANK_TYPES } from "../shared/protocol";
import { PLAYER_COLORS } from "./colors";
import { DARK_PART, darkPart, drawTankBody } from "./tanks";

/** A canvas that only remembers the colours it was filled with. */
function recorder() {
  const fills: string[] = [];
  const context = {
    fillStyle: "",
    fill() {
      fills.push(String(this.fillStyle));
    },
    fillRect() {
      fills.push(String(this.fillStyle));
    },
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    ellipse() {},
    rect() {},
    roundRect() {}
  };
  return { context: context as unknown as CanvasRenderingContext2D, fills };
}

describe("darkPart", () => {
  it("is a solid, darker shade of the colour of the tank", () => {
    expect(darkPart("#ffffff")).toBe(`rgb(${[1, 1, 1].map(() => Math.round(255 * DARK_PART)).join(", ")})`);
    expect(darkPart("#000000")).toBe("rgb(0, 0, 0)");
    // The hue stays: what the colour has most of, its dark part has most of too
    expect(darkPart("#3cb44b")).toBe(
      `rgb(${Math.round(0x3c * DARK_PART)}, ${Math.round(0xb4 * DARK_PART)}, ${Math.round(0x4b * DARK_PART)})`
    );
    for (const color of PLAYER_COLORS) expect(darkPart(color)).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
  });
});

describe("drawTankBody", () => {
  it("draws every tank type in its colour and the darker shade of it only, with nothing see-through", () => {
    for (const type of TANK_TYPES) {
      const canvas = recorder();
      drawTankBody(canvas.context, type, 100, 100, "#e6194b");
      expect(canvas.fills.length).toBeGreaterThan(0);
      for (const fill of canvas.fills) expect(["#e6194b", darkPart("#e6194b")]).toContain(fill);
    }
  });

  it("draws the treads and the wheels in the darker shade of the colour of the tank", () => {
    // The usual tank has treads, the armoured car has wheels and the half-track has both
    for (const [type, darkFills] of [
      ["tank", 1],
      ["car", 3],
      ["halftrack", 2]
    ] as const) {
      const canvas = recorder();
      drawTankBody(canvas.context, type, 100, 100, "#4363d8");
      expect(canvas.fills.filter((fill) => fill === darkPart("#4363d8"))).toHaveLength(darkFills);
    }
  });
});
