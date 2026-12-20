import { afterEach, describe, expect, it, vi } from "vitest";

import { TankState } from "../../shared/protocol";
import { Terrain } from "../../shared/sim/terrain";
import { deflectorBars, shieldLook, shieldRing } from "./Field";
import { drawShield, ShieldMoment, ShieldStage } from "./shieldBubble";

/** A shield that is up and whole, with nothing happening to it. */
const UP: ShieldMoment = { time: 0, left: 1, grow: 1, fall: 0, hits: [], bounce: null };

/**
 * A context of a canvas that keeps the outline it is first clipped to (where the shield may be drawn), and what it
 * fills and strokes after that, and does nothing else.
 */
function recorder() {
  const outline: [number, number][] = [];
  const boxes: [number, number, number, number][] = [];
  let clipped = false;
  let drawn = 0;
  const context = new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, name) => {
      if (name === "moveTo" || name === "lineTo")
        return (x: number, y: number) => (clipped ? undefined : outline.push([x, y]));
      if (name === "rect") return (...box: [number, number, number, number]) => (clipped ? undefined : boxes.push(box));
      if (name === "clip") return () => (clipped = true);
      if (name === "fill" || name === "stroke" || name === "fillRect") return () => (drawn += clipped ? 1 : 0);
      if (name in target) return target[name];
      return () => ({ addColorStop: () => {} });
    },
    set: (target, name, value) => {
      target[name] = value;
      return true;
    }
  });
  return { context: context as unknown as CanvasRenderingContext2D, outline, boxes, drawn: () => drawn };
}

/** Whether a point is inside an outline (by the rays that cross it). */
function within(outline: [number, number][], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [xi, yi] = outline[i];
    const [xj, yj] = outline[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const stageOf = (tank: TankState, terrain: Terrain): ShieldStage => {
  const look = shieldLook(tank);
  return {
    tank,
    look,
    ring: look.shape === "ring" ? shieldRing(tank, look, terrain) : null,
    bars: look.shape === "bars" ? deflectorBars(tank) : null,
    terrain,
    height: 400,
    sky: "plain",
    pixel: 1,
    soft: false
  };
};

describe("the bubble of a shield", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is drawn only where the sky is, never over the dirt under and beside the tank", () => {
    vi.stubGlobal(
      "Path2D",
      class {
        moveTo() {}
        lineTo() {}
        closePath() {}
        arc() {}
      }
    );
    // Flat ground at 300, a bank of dirt from 260 down to the right of the tank, and a tunnel through it at 305 to 315
    const ground = (x: number) => (x > 215 ? 260 : 300);
    const terrain = Array.from({ length: 400 }, (_, x) => (x > 215 ? [260, 305, 315, 400] : [300, 400]));
    const tank = {
      id: 1,
      x: 200,
      y: 300,
      angle: 90,
      power: 500,
      energy: 100,
      shield: 100,
      shieldMax: 100
    } as TankState;
    const { context, outline, boxes, drawn } = recorder();
    drawShield(context, stageOf(tank, terrain), UP);
    expect(drawn()).toBeGreaterThan(0);
    // Across the bubble, which is 27 pixels from its middle to its outside
    for (let x = 175; x < 225; x += 0.5) {
      // Over the ground it may be drawn, in the dirt not (the bank is higher than the bubble)
      if (ground(Math.floor(x)) === 300) expect(within(outline, x, 299.5)).toBe(true);
      expect(within(outline, x, ground(Math.floor(x)) + 0.5)).toBe(false);
      expect(within(outline, x, 320)).toBe(false);
    }
    // The tunnel is sky too, under the bank
    expect(boxes.some(([x, y, , height]) => x > 215 && y === 305 && height === 10)).toBe(true);
  });

  it("is the poles of a Mag Deflector, with field lines between them", () => {
    vi.stubGlobal("Path2D", class {});
    const terrain = Array.from({ length: 400 }, () => [300, 400]);
    const tank = { id: 2, x: 200, y: 300, angle: 90, power: 500, energy: 100, shield: 50, shieldMax: 50 } as TankState;
    const mag = recorder();
    drawShield(mag.context, stageOf({ ...tank, repels: 1.6 }, terrain), UP);
    expect(mag.drawn()).toBeGreaterThan(0);
  });

  it("bursts into pieces as it comes down, and is gone once it is down", () => {
    vi.stubGlobal("Path2D", class {});
    const terrain = Array.from({ length: 400 }, () => [300, 400]);
    const tank = { id: 3, x: 200, y: 300, angle: 90, power: 500, energy: 100, shield: 50, shieldMax: 50 } as TankState;
    const [up, bursting, down] = [UP, { ...UP, fall: 0.3 }, { ...UP, fall: 1 }].map((moment) => {
      const drawn = recorder();
      drawShield(drawn.context, stageOf(tank, terrain), moment);
      return drawn;
    });
    // The pieces of the burst are drawn round the bubble, further out than the bubble reaches
    expect(bursting.drawn()).toBeGreaterThan(up.drawn() + 14);
    expect(Math.min(...bursting.outline.map(([x]) => x))).toBeLessThan(Math.min(...up.outline.map(([x]) => x)));
    expect(down.drawn()).toBe(0);
  });
});
