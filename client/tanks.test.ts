import { describe, expect, it } from "vitest";

import { TANK_TYPES, TankState } from "../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS, TURRET_LENGTH } from "../shared/sim/field";
import { MIDDLE_BARREL, SIDE_BARRELS, turretTip } from "../shared/sim/shots";
import { PLAYER_COLORS } from "./colors";
import {
  DARK_PART,
  darkPart,
  drawBarrels,
  drawTankBody,
  outlines,
  planFacing,
  smooth,
  TANK_PLANS,
  tankTones
} from "./tanks";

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
    // The body is filled clipped to its outline: what is filled is the box filled, which the outline is in
    clip() {},
    save() {},
    restore() {},
    translate() {},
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

  it("has light on top of each tank, and its wheels and treads, where it has them, in the dark shade", () => {
    for (const type of TANK_TYPES) {
      const canvas = recorder();
      const tones = tankTones("#3cb44b");
      drawTankBody(canvas.context, type, 100, 100, "#3cb44b");
      expect(canvas.fills).toContain(tones.light);
      // As in the original, the Hovercraft and the Bunker have no wheels or treads (issue 229)
      const wheels = TANK_PLANS[type].some((row) => row.includes("o"));
      expect(wheels).toBe(type !== "hover" && type !== "bunker");
      expect(canvas.fills.includes(tones.dark)).toBe(wheels);
    }
  });

  it("faces the way its barrel points, as the original turns its icons", () => {
    expect(planFacing("tank", 60)).toEqual(TANK_PLANS.tank);
    expect(planFacing("tank", 90)).toEqual(TANK_PLANS.tank);
    expect(planFacing("tank", 120)).toEqual(TANK_PLANS.tank.map((row) => [...row].reverse().join("")));
  });
});

describe("the pictures of the tanks", () => {
  it("are whole rows of the same length, each with a body", () => {
    for (const type of TANK_TYPES) {
      const rows = TANK_PLANS[type];
      for (const row of rows) expect(row).toMatch(new RegExp(`^[#o.]{${rows[0].length}}$`));
      expect(rows.join("")).toContain("#");
    }
  });

  it("reach the top of the box under the middle, where the barrel turns, or next to it", () => {
    for (const type of TANK_TYPES) {
      const top = TANK_PLANS[type][0];
      const middle = Math.floor(top.length / 2);
      expect(top.slice(middle - 2, middle + 2)).toContain("#");
    }
  });
});

describe("outlines", () => {
  it("go around the cells of a kind, one for each part that is not joined along a side", () => {
    expect(outlines(["##", "##"])).toEqual([
      [
        [0, 0],
        [1, 0],
        [2, 0],
        [2, 1],
        [2, 2],
        [1, 2],
        [0, 2],
        [0, 1]
      ]
    ]);
    // Two cells that meet only at a corner are two outlines, and wheels are not body
    expect(outlines(["#.", ".#"])).toHaveLength(2);
    expect(outlines(["o#o"])).toHaveLength(1);
    expect(outlines(["o#o"], "o")).toHaveLength(2);
  });

  it("are made smooth: a stair of single pixels becomes a slope, a long side keeps nearly all of its length", () => {
    const [stair] = outlines(["#..", "##.", "###"]).map(smooth);
    // The steps are cut to the middles of their sides, which lie on one slope
    for (const [x, y] of [
      [1, 0.5],
      [1.5, 1],
      [2, 1.5]
    ]) {
      expect(stair.some(([px, py]) => Math.hypot(px - x, py - y) < 0.2)).toBe(true);
    }
    for (const [x, y] of stair) expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
    const [block] = outlines(["####"]).map(smooth);
    const xs = block.map(([x]) => x);
    expect(Math.min(...xs)).toBe(0);
    expect(Math.max(...xs)).toBe(4);
    const tops = block.filter(([, y]) => y === 0).map(([x]) => x);
    expect(Math.max(...tops) - Math.min(...tops)).toBeGreaterThan(3.4);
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

  it("draws the barrel as one tube to its tip, with no darker muzzle or anything wider than the tube on it", () => {
    const canvas = lines();
    drawBarrels(canvas.context, "tank", 100, 100, 90, "#4363d8");
    const tube = Math.max(...canvas.drawn.filter((line) => line.from[1] === 100 - TANK_HEIGHT).map((l) => l.width));
    for (const line of canvas.drawn) expect(line.width).toBeLessThanOrEqual(tube);
    expect(canvas.drawn.some((line) => line.stroke === tankTones("#4363d8").shade)).toBe(false);
  });

  it("gives a triple turret three barrels side by side, each ending where its missile leaves", () => {
    const canvas = lines();
    const tank: TankState = { id: 0, x: 100, y: 100, angle: 70, power: 500, energy: 100, shield: 0, shieldMax: 0 };
    drawBarrels(canvas.context, "triple", tank.x, tank.y, tank.angle, "#4363d8");
    const edges = canvas.drawn.filter((line) => line.width === 3.6);
    expect(edges).toHaveLength(3);
    // The two at the sides first, then the middle one over them
    const barrels = [...SIDE_BARRELS, MIDDLE_BARREL];
    edges.forEach((edge, at) => {
      expect(edge.from[0]).toBeCloseTo(100 + barrels[at].dx);
      expect(edge.from[1]).toBeCloseTo(100 - TANK_HEIGHT);
      const tip = turretTip(tank, barrels[at]);
      expect(edge.to[0]).toBeCloseTo(tip.x);
      expect(edge.to[1]).toBeCloseTo(tip.y);
    });
    expect(edges[0].from[0]).toBeLessThan(100);
    expect(edges[1].from[0]).toBeGreaterThan(100);
  });
});

describe("a barrel on its tank", () => {
  /** Whether a point is inside the outlines, counted by the crossings of a line from it to the right. */
  function inside(loops: [number, number][][], x: number, y: number) {
    let crossings = 0;
    for (const loop of loops) {
      loop.forEach(([x1, y1], i) => {
        const [x2, y2] = loop[(i + 1) % loop.length];
        if (y1 > y !== y2 > y && x < x1 + ((x2 - x1) * (y - y1)) / (y2 - y1)) crossings++;
      });
    }
    return crossings % 2 === 1;
  }

  it("turns on the body of every type, facing either way, and does not float over it", () => {
    for (const type of TANK_TYPES) {
      for (const angle of [30, 90, 150]) {
        const rows = planFacing(type, angle);
        const [width, height] = [TANK_WIDTHS[type] / rows[0].length, TANK_HEIGHT / rows.length];
        // The smooth outline in pixels of the field, with the middle of the bottom of the tank at (0, 0)
        const loops = outlines(rows)
          .map(smooth)
          .map((loop) =>
            loop.map(([column, row]): [number, number] => [
              -TANK_WIDTHS[type] / 2 + column * width,
              row * height - TANK_HEIGHT
            ])
          );
        for (const barrel of type === "triple" ? [...SIDE_BARRELS, MIDDLE_BARREL] : [MIDDLE_BARREL]) {
          // A pixel under its root, well within the reach of the round end of the tube, is body
          expect(inside(loops, barrel.dx, -TANK_HEIGHT + 1), `${type} at ${angle}°, ${barrel.dx}`).toBe(true);
        }
      }
    }
  });
});
