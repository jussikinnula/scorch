import { describe, expect, it } from "vitest";

import { TANK_TYPES } from "../../shared/protocol";
import { TANK_PLANS } from "../tanks";
import { energyColour } from "./Field";
import { dentCount, dentsOf, drawDents, drawSmoke, easeWind, MOST_DENTS, smokeLevel } from "./damage";

/** A canvas that writes down the circles and ellipses that are drawn on it: where, how large and in what colour. */
function recorder() {
  const drawn: { x: number; y: number; r: number; fill: string }[] = [];
  const context = {
    fillStyle: "",
    beginPath: () => {},
    moveTo: () => {},
    fill: () => {},
    arc: (x: number, y: number, r: number) => drawn.push({ x, y, r, fill: context.fillStyle }),
    ellipse: (x: number, y: number, r: number) => drawn.push({ x, y, r, fill: context.fillStyle })
  };
  return { context: context as unknown as CanvasRenderingContext2D, drawn };
}

/** The puffs of smoke of a tank at (100, 50) with an energy, at a time and in a wind. */
function puffs(energy: number, { seconds = 1000, wind = 0, angle = 60 } = {}) {
  const { context, drawn } = recorder();
  const tank = { id: 2, x: 100, y: 50, angle, width: 28, level: smokeLevel(energy / 100) };
  drawSmoke(context, [tank], seconds, wind, "plain", false);
  return drawn;
}

describe("the damage seen on a tank", () => {
  it("has the same dents on every screen: from the id of the player and the seed of the round alone", () => {
    for (const type of TANK_TYPES) {
      expect(dentsOf(type, 3, 289)).toEqual(dentsOf(type, 3, 289));
      expect(dentsOf(type, 3, 289)).not.toEqual(dentsOf(type, 4, 289));
      expect(dentsOf(type, 3, 289)).not.toEqual(dentsOf(type, 3, 290));
    }
  });

  it("puts every dent on the body of the tank, each on a cell of its own", () => {
    for (const type of TANK_TYPES) {
      const dents = dentsOf(type, 7, 12345);
      expect(dents).toHaveLength(MOST_DENTS);
      const cells = dents.map((dent) => `${Math.floor(dent.column)},${Math.floor(dent.row)}`);
      for (const cell of cells) {
        const [column, row] = cell.split(",").map(Number);
        expect(TANK_PLANS[type][row][column]).toBe("#");
      }
      expect(new Set(cells).size).toBe(cells.length);
    }
  });

  it("gets more dents as it loses energy, none while it is whole", () => {
    expect(dentCount(1)).toBe(0);
    expect(dentCount(0.9)).toBe(0);
    expect(dentCount(0.875)).toBe(1);
    expect(dentCount(0.5)).toBe(4);
    expect(dentCount(0.05)).toBe(MOST_DENTS);
    for (let energy = 100; energy > 0; energy--)
      expect(dentCount(energy / 100)).toBeGreaterThanOrEqual(dentCount((energy + 1) / 100));
  });

  it("smokes when its bar turns yellow, and more when it turns red", () => {
    expect(smokeLevel(1)).toBe(0);
    expect(smokeLevel(0.51)).toBe(0);
    expect(smokeLevel(0.5)).toBe(1);
    expect(smokeLevel(0.26)).toBe(1);
    expect(smokeLevel(0.25)).toBe(2);
    expect(smokeLevel(0.01)).toBe(2);
    // The same limits as the colours of the bar
    for (let energy = 1; energy <= 100; energy++) {
      const colour = energyColour(energy / 100);
      expect(smokeLevel(energy / 100)).toBe(colour === "#3ddc84" ? 0 : colour === "#ffd23f" ? 1 : 2);
    }
  });

  it("draws the same dents on two screens, and keeps those it has as more come", () => {
    const draw = (energy: number, angle = 60) => {
      const { context, drawn } = recorder();
      const dents = dentsOf("heavy", 4, 289).slice(0, dentCount(energy / 100));
      drawDents(context, "heavy", 100, 50, "#ff0000", angle, dents);
      return drawn.filter((each) => each.fill === "#1d1b1a");
    };
    expect(draw(100)).toEqual([]);
    expect(draw(40)).toHaveLength(dentCount(0.4));
    expect(draw(40)).toEqual(draw(40));
    expect(draw(15).slice(0, dentCount(0.4))).toEqual(draw(40));
    // The tank turns its dents with it when its barrel points to the other side
    draw(40, 120).forEach((dent, i) => {
      expect(dent.x - 100).toBeCloseTo(100 - draw(40)[i].x);
      expect(dent.y).toBe(draw(40)[i].y);
    });
  });

  it("draws no smoke at a half and over, a wisp under it and a little more under a quarter", () => {
    for (let seconds = 1000; seconds < 1004; seconds += 0.1) {
      expect(puffs(51, { seconds })).toHaveLength(0);
      const [yellow, red] = [puffs(50, { seconds }).length, puffs(25, { seconds }).length];
      expect(yellow).toBeGreaterThan(0);
      expect(yellow).toBeLessThanOrEqual(4);
      expect(red).toBeGreaterThan(yellow);
      expect(red).toBeLessThanOrEqual(7);
    }
  });

  it("keeps the smoke faint, behind the barrel, and leans it with the wind", () => {
    const clear = puffs(10).map((puff) => Number(puff.fill.split(",")[3].replace(")", "")));
    expect(Math.max(...clear)).toBeLessThanOrEqual(0.3);
    for (const puff of puffs(10)) expect(puff.x).toBeLessThan(100);
    for (const puff of puffs(10, { angle: 120 })) expect(puff.x).toBeGreaterThan(100);
    const [calm, right, left] = [0, 100, -100].map((wind) => puffs(10, { wind }));
    calm.forEach((puff, i) => {
      expect(right[i].x).toBeGreaterThan(puff.x);
      expect(left[i].x).toBeLessThan(puff.x);
      expect(right[i].y).toBe(puff.y);
    });
  });

  it("follows a change of the wind smoothly", () => {
    expect(easeWind(null, 80, 0.016)).toBe(80);
    const next = easeWind(80, -80, 0.016);
    expect(next).toBeLessThan(80);
    expect(next).toBeGreaterThan(70);
    expect(easeWind(80, -80, 20)).toBeCloseTo(-80);
  });
});
