import { describe, expect, it } from "vitest";

import { TANK_TYPES } from "../../shared/protocol";
import { TANK_PLANS } from "../tanks";
import { energyColour } from "./Field";
import { dentCount, dentsOf, MOST_DENTS, smokeLevel } from "./damage";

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
});
