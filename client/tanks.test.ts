import { describe, expect, it } from "vitest";

import { TANK_TYPES } from "../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS, TURRET_LENGTH } from "../shared/sim/field";
import { PLAYER_COLORS } from "./colors";
import { DARK_PART, darkPart, drawBarrels, drawOldTankBody, drawTankBody, tankTones } from "./tanks";

/**
 * A canvas that remembers the colours it was filled with, and the box around every point and shape it was given, so
 * that a picture can be held to where a tank is hit.
 */
function recorder() {
  const fills: string[] = [];
  const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  const take = (x: number, y: number) => {
    box.left = Math.min(box.left, x);
    box.right = Math.max(box.right, x);
    box.top = Math.min(box.top, y);
    box.bottom = Math.max(box.bottom, y);
  };
  const context = {
    fillStyle: "",
    fill() {
      fills.push(String(this.fillStyle));
    },
    fillRect(x: number, y: number, width: number, height: number) {
      take(x, y);
      take(x + width, y + height);
      fills.push(String(this.fillStyle));
    },
    beginPath() {},
    closePath() {},
    moveTo: take,
    lineTo: take,
    arc(x: number, y: number, r: number, from: number, to: number) {
      // A half from left to right over the top reaches up only; a whole disc both ways
      take(x - r, y - r);
      take(x + r, from === Math.PI && to === 0 ? y : y + r);
    },
    ellipse(x: number, y: number, rx: number, ry: number, _turn: number, from: number, to: number) {
      take(x - rx, y - ry);
      take(x + rx, from === Math.PI && to === 0 ? y : y + ry);
    },
    rect(x: number, y: number, width: number, height: number) {
      take(x, y);
      take(x + width, y + height);
    },
    roundRect(x: number, y: number, width: number, height: number) {
      take(x, y);
      take(x + width, y + height);
    }
  };
  return { context: context as unknown as CanvasRenderingContext2D, fills, box };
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

describe("tankTones", () => {
  it("are solid shades of the colour of the tank, from light to deep, in its hue", () => {
    const tones = tankTones("#4363d8");
    expect(tones.base).toBe("#4363d8");
    expect(tones.dark).toBe(darkPart("#4363d8"));
    const light = (tone: string) =>
      tone
        .match(/\d+/g)!
        .map(Number)
        .reduce((sum, part) => sum + part, 0);
    const order = [tones.light, "rgb(67, 99, 216)", tones.shade, tones.dark, tones.deep].map(light);
    expect([...order].sort((a, b) => b - a)).toEqual(order);
    // What the colour has most of, every shade has most of too
    for (const tone of [tones.light, tones.shade, tones.dark, tones.deep]) {
      const [r, g, b] = tone.match(/\d+/g)!.map(Number);
      expect(b).toBeGreaterThan(r);
      expect(b).toBeGreaterThan(g);
    }
  });
});

describe("drawTankBody", () => {
  it("draws every tank type in shades of its colour only, with nothing see-through", () => {
    for (const color of PLAYER_COLORS) {
      const tones = Object.values(tankTones(color));
      for (const type of TANK_TYPES) {
        const canvas = recorder();
        drawTankBody(canvas.context, type, 100, 100, color);
        expect(canvas.fills.length).toBeGreaterThan(0);
        for (const fill of canvas.fills) expect(tones).toContain(fill);
      }
    }
  });

  it("stays in the box of the tank, where it is hit, and reaches its top where the barrel turns", () => {
    for (const type of TANK_TYPES) {
      const canvas = recorder();
      drawTankBody(canvas.context, type, 100, 100, "#e6194b");
      const { left, right, top, bottom } = canvas.box;
      expect(left).toBeGreaterThanOrEqual(100 - TANK_WIDTHS[type] / 2 - 1e-9);
      expect(right).toBeLessThanOrEqual(100 + TANK_WIDTHS[type] / 2 + 1e-9);
      expect(bottom).toBeLessThanOrEqual(100 + 1e-9);
      expect(top).toBeCloseTo(100 - TANK_HEIGHT);
    }
  });

  it("has light on top of each tank, and its tracks or wheels in the darker shades", () => {
    for (const type of TANK_TYPES) {
      const canvas = recorder();
      const tones = tankTones("#3cb44b");
      drawTankBody(canvas.context, type, 100, 100, "#3cb44b");
      expect(canvas.fills).toContain(tones.light);
      expect(canvas.fills.some((fill) => fill === tones.dark || fill === tones.deep)).toBe(true);
    }
  });

  it("keeps the old pictures for the review page, in the colour and its dark part", () => {
    for (const type of TANK_TYPES) {
      const canvas = recorder();
      drawOldTankBody(canvas.context, type, 100, 100, "#e6194b");
      for (const fill of canvas.fills) expect(["#e6194b", darkPart("#e6194b")]).toContain(fill);
    }
  });
});

describe("drawBarrels", () => {
  /** A canvas that remembers each line it stroked: its colour, its width and its ends. */
  function lines() {
    const drawn: { stroke: string; width: number; from: number[]; to: number[] }[] = [];
    let from: number[] = [];
    let to: number[] = [];
    const context = {
      strokeStyle: "",
      lineWidth: 1,
      lineCap: "butt",
      save() {},
      restore() {},
      beginPath() {},
      moveTo(x: number, y: number) {
        from = [x, y];
      },
      lineTo(x: number, y: number) {
        to = [x, y];
      },
      stroke() {
        drawn.push({ stroke: String(this.strokeStyle), width: this.lineWidth, from, to });
      }
    };
    return { context: context as unknown as CanvasRenderingContext2D, drawn };
  }

  it("draws a barrel as a tube in shades of the colour of the tank, from the top of the turret as long as before", () => {
    const canvas = lines();
    drawBarrels(canvas.context, "tank", 100, 100, 90, "#4363d8");
    const tones = Object.values(tankTones("#4363d8"));
    for (const line of canvas.drawn) expect(tones).toContain(line.stroke);
    // A dark edge and the colour over it the whole length, straight up from the top of the turret
    const whole = canvas.drawn.filter((line) => line.from[1] === 100 - TANK_HEIGHT);
    expect(whole.map((line) => line.stroke)).toEqual([tankTones("#4363d8").deep, "#4363d8"]);
    for (const line of whole) {
      expect(line.from[0]).toBeCloseTo(100);
      expect(line.to[0]).toBeCloseTo(100);
      expect(line.to[1]).toBeCloseTo(100 - TANK_HEIGHT - TURRET_LENGTH);
    }
    expect(whole[0].width).toBeGreaterThan(whole[1].width);
    // A gleam in the light shade along it
    expect(canvas.drawn.some((line) => line.stroke === tankTones("#4363d8").light)).toBe(true);
  });

  it("gives a triple turret three barrels, the middle one at the angle and the others turned to each side", () => {
    const canvas = lines();
    drawBarrels(canvas.context, "triple", 100, 100, 90, "#4363d8");
    const edges = canvas.drawn.filter((line) => line.width === 3.6);
    expect(edges).toHaveLength(3);
    const ends = edges.map((line) => line.to[0] - 100);
    expect(ends[0]).toBeGreaterThan(0);
    expect(ends[1]).toBeLessThan(0);
    expect(ends[2]).toBeCloseTo(0);
  });
});
