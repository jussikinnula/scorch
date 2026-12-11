// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  addTank,
  changeWind,
  createField,
  drawWind,
  FIELD_HEIGHT,
  FIELD_WIDTH,
  removeTank,
  TANK_WIDTH,
  TANK_WIDTHS
} from "./field";
import { createRandom, randomInteger } from "./random";
import { DEFAULT_LAND, drawLand, FLAT_STEEPNESS, flatten, generateTerrain, groundAt, Land } from "./terrain";

describe("createRandom", () => {
  it("gives the same numbers for the same seed, and others for another", () => {
    const numbers = (seed: number) => {
      const random = createRandom(seed);
      return Array.from({ length: 5 }, random);
    };
    expect(numbers(1)).toEqual(numbers(1));
    expect(numbers(1)).not.toEqual(numbers(2));
  });

  it("gives numbers from 0 to 1, and whole numbers in a range", () => {
    const random = createRandom(123);
    for (let i = 0; i < 1000; i++) {
      const value = random();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
      const integer = randomInteger(random, 3, 5);
      expect([3, 4, 5]).toContain(integer);
    }
  });
});

describe("generateTerrain", () => {
  it("makes a column of plain ground for each x, inside the field", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const terrain = generateTerrain(FIELD_WIDTH, FIELD_HEIGHT, createRandom(seed));
      expect(terrain).toHaveLength(FIELD_WIDTH);
      for (const column of terrain) {
        expect(column).toHaveLength(2);
        expect(Number.isInteger(column[0])).toBe(true);
        expect(column[0]).toBeGreaterThanOrEqual(0.15 * FIELD_HEIGHT);
        expect(column[0]).toBeLessThan(FIELD_HEIGHT);
        expect(column[1]).toBe(FIELD_HEIGHT);
      }
    }
  });

  it("has no cliffs: the ground changes little from a column to the next", () => {
    for (const seed of [7, 8, 9, 10, 11]) {
      const terrain = generateTerrain(FIELD_WIDTH, FIELD_HEIGHT, createRandom(seed));
      for (let x = 1; x < terrain.length; x++) {
        expect(Math.abs(terrain[x][0] - terrain[x - 1][0])).toBeLessThanOrEqual(10);
      }
    }
  });

  it("uses the height of the field: high hills and deep valleys in every terrain", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const tops = generateTerrain(FIELD_WIDTH, FIELD_HEIGHT, createRandom(seed)).map((column) => column[0]);
      expect(Math.max(...tops) - Math.min(...tops)).toBeGreaterThan(0.44 * FIELD_HEIGHT);
      expect(Math.min(...tops)).toBeLessThan(0.36 * FIELD_HEIGHT);
      expect(Math.max(...tops)).toBeGreaterThan(0.78 * FIELD_HEIGHT);
    }
  });

  it("has no plateaus: nowhere is the ground level for long", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const tops = generateTerrain(FIELD_WIDTH, FIELD_HEIGHT, createRandom(seed)).map((column) => column[0]);
      for (let x = 0; x + 260 <= tops.length; x += 20) {
        const stretch = tops.slice(x, x + 260);
        expect(Math.max(...stretch) - Math.min(...stretch)).toBeGreaterThan(20);
      }
    }
  });

  it("is the same for the same seed", () => {
    const terrain = (seed: number) => generateTerrain(FIELD_WIDTH, FIELD_HEIGHT, createRandom(seed));
    expect(terrain(42)).toEqual(terrain(42));
    expect(terrain(42)).not.toEqual(terrain(43));
  });
});

describe("the land settings", () => {
  const tops = (seed: number, land: Partial<Land>) =>
    generateTerrain(FIELD_WIDTH, FIELD_HEIGHT, createRandom(seed), { ...DEFAULT_LAND, ...land }).map(
      (column) => column[0]
    );
  // How much the ground goes up and down along the field, column by column
  const roughness = (values: number[]) =>
    values.slice(1).reduce((sum, value, x) => sum + Math.abs(value - values[x]), 0) / (values.length - 1);
  // How much the ground goes up and down within a few columns, after the wide hills are taken out
  const bumps = (values: number[]) =>
    values.slice(4, -4).reduce((sum, value, i) => {
      const x = i + 4;
      const around = (values[x - 4] + values[x + 4]) / 2;
      return sum + Math.abs(value - around);
    }, 0);

  it("make the land the same as before at the defaults of the original", () => {
    for (const seed of [1, 2, 3])
      expect(generateTerrain(FIELD_WIDTH, FIELD_HEIGHT, createRandom(seed), DEFAULT_LAND)).toEqual(
        generateTerrain(FIELD_WIDTH, FIELD_HEIGHT, createRandom(seed))
      );
  });

  it("make a flat field with no bumpiness and no slope", () => {
    for (const seed of [1, 2, 3]) {
      const values = tops(seed, { bumpiness: 0, slope: 0 });
      expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(1);
    }
  });

  it("make the land bumpier the more bumpiness there is", () => {
    for (const seed of [1, 2, 3]) {
      const amounts = [0, 20, 60, 100].map((bumpiness) => bumps(tops(seed, { bumpiness })));
      for (let i = 1; i < amounts.length; i++) expect(amounts[i]).toBeGreaterThan(amounts[i - 1]);
    }
  });

  it("make the hills steeper the more slope there is, and keep the land inside the field", () => {
    for (const seed of [1, 2, 3]) {
      const values = [0, 20, 60, 100].map((slope) => tops(seed, { slope }));
      for (let i = 1; i < values.length; i++) expect(roughness(values[i])).toBeGreaterThan(roughness(values[i - 1]));
      for (const land of values) {
        expect(Math.min(...land)).toBeGreaterThanOrEqual(0.05 * FIELD_HEIGHT);
        expect(Math.max(...land)).toBeLessThan(FIELD_HEIGHT);
      }
    }
  });

  it("keep the land from getting steeper than a pixel a column with Flatten Peaks, by taking dirt off the tops", () => {
    for (const seed of [1, 2, 3]) {
      const steep = tops(seed, { slope: 100, bumpiness: 100 });
      const flattened = tops(seed, { slope: 100, bumpiness: 100, flattenPeaks: true });
      for (let x = 1; x < flattened.length; x++) {
        expect(Math.abs(flattened[x] - flattened[x - 1])).toBeLessThanOrEqual(FLAT_STEEPNESS);
        expect(flattened[x]).toBeGreaterThanOrEqual(steep[x]);
      }
      expect(flattened).not.toEqual(steep);
    }
  });

  it("are drawn for a round with Random Land: anything in the range, the peaks flattened some of the time", () => {
    const random = createRandom(4);
    const lands = Array.from({ length: 200 }, () => drawLand(random));
    for (const land of lands) {
      for (const value of [land.bumpiness, land.slope]) {
        expect(Number.isInteger(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(100);
      }
    }
    expect(Math.min(...lands.map((land) => land.slope))).toBeLessThan(10);
    expect(Math.max(...lands.map((land) => land.bumpiness))).toBeGreaterThan(90);
    expect(lands.some((land) => land.flattenPeaks)).toBe(true);
    expect(lands.some((land) => !land.flattenPeaks)).toBe(true);
  });

  it("reach createField", () => {
    const flat = createField([0, 1], createRandom(1), 0, "none", {}, "large", {
      bumpiness: 0,
      slope: 0,
      flattenPeaks: false
    });
    const values = flat.terrain.map((column) => column[0]);
    expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(1);
  });
});

describe("the ground", () => {
  it("is found at an x, also outside the field and in an empty column", () => {
    const terrain = [[100, 200], [150, 200], []];
    expect(groundAt(terrain, 0, 200)).toBe(100);
    expect(groundAt(terrain, 1.4, 200)).toBe(150);
    expect(groundAt(terrain, -5, 200)).toBe(100);
    expect(groundAt(terrain, 2, 200)).toBe(200);
    expect(groundAt(terrain, 99, 200)).toBe(200);
  });

  it("can be made level", () => {
    const terrain = [
      [10, 50],
      [20, 50],
      [30, 50],
      [40, 50],
      [50, 50]
    ];
    flatten(terrain, 2, 1, 50);
    expect(terrain.map((column) => column[0])).toEqual([10, 30, 30, 30, 50]);
  });
});

describe("the field", () => {
  it("has a tank for each player, on the ground and inside the field", () => {
    const field = createField([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], createRandom(5));
    expect(field).toMatchObject({ width: FIELD_WIDTH, height: FIELD_HEIGHT });
    expect(field.tanks.map((tank) => tank.id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

    for (const tank of field.tanks) {
      expect(tank.x).toBeGreaterThan(TANK_WIDTH);
      expect(tank.x).toBeLessThan(FIELD_WIDTH - TANK_WIDTH);
      expect(tank.y).toBe(groundAt(field.terrain, tank.x, FIELD_HEIGHT));
      // The ground is level under the whole tank
      for (let x = tank.x - TANK_WIDTH / 2; x <= tank.x + TANK_WIDTH / 2; x++) expect(field.terrain[x][0]).toBe(tank.y);
    }
  });

  it("is of the size asked for, and has room for ten of the widest tanks also when it is small", () => {
    expect(createField([0, 1], createRandom(1), 0, "none", {}, "medium")).toMatchObject({ width: 960, height: 540 });
    expect(createField([0, 1], createRandom(1), 0, "none", {}, "huge")).toMatchObject({ width: 1600, height: 900 });
    const widest = Math.max(...Object.values(TANK_WIDTHS));
    const ids = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (const seed of [1, 2, 3, 4, 5]) {
      const widths = Object.fromEntries(ids.map((id) => [id, widest]));
      const field = createField(ids, createRandom(seed), 0, "none", widths, "small");
      expect(field).toMatchObject({ width: 640, height: 360 });
      expect(field.terrain).toHaveLength(640);
      for (const tank of field.tanks) {
        expect(tank.x - widest / 2).toBeGreaterThan(0);
        expect(tank.x + widest / 2).toBeLessThan(640);
        expect(tank.y).toBeLessThan(360);
        // The level spot of a neighbour has not changed the ground under the tank
        for (let x = tank.x - widest / 2; x <= tank.x + widest / 2; x++) expect(field.terrain[x][0]).toBe(tank.y);
      }
    }
  });

  it("puts a tank that joins a small field inside it", () => {
    const field = createField([0, 1], createRandom(3), 0, "none", {}, "small");
    const tank = addTank(field, 2);
    expect(tank.x).toBeGreaterThan(40);
    expect(tank.x).toBeLessThan(600);
  });

  it("keeps the tanks apart from each other", () => {
    for (const seed of [1, 2, 3]) {
      const xs = createField([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], createRandom(seed))
        .tanks.map((tank) => tank.x)
        .sort((a, b) => a - b);
      for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(2 * TANK_WIDTH);
    }
  });

  it("aims the tanks up and towards the middle, at half power", () => {
    for (const tank of createField([0, 1, 2, 3], createRandom(9)).tanks) {
      expect(tank.angle).toBe(tank.x < FIELD_WIDTH / 2 ? 60 : 120);
      expect(tank.power).toBe(500);
    }
  });

  it("puts the players in a random order, the same for the same seed", () => {
    const order = (seed: number) =>
      [...createField([0, 1, 2, 3, 4, 5], createRandom(seed)).tanks].sort((a, b) => a.x - b.x).map((tank) => tank.id);
    expect(order(1)).toEqual(order(1));
    expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => order(seed).join())).size).toBeGreaterThan(1);
  });

  it("adds a tank in the widest gap, and removes one", () => {
    const field = createField([0, 1], createRandom(3));
    const [left, right] = field.tanks.map((tank) => tank.x).sort((a, b) => a - b);

    const added = addTank(field, 2);
    expect(field.tanks.map((tank) => tank.id)).toEqual([0, 1, 2]);
    expect(added.y).toBe(groundAt(field.terrain, added.x, FIELD_HEIGHT));
    expect(Math.min(Math.abs(added.x - left), Math.abs(added.x - right))).toBeGreaterThan(2 * TANK_WIDTH);

    removeTank(field, 0);
    expect(field.tanks.map((tank) => tank.id)).toEqual([1, 2]);
  });
});

describe("the wind of a round", () => {
  it("is mostly light and sometimes strong, to either side, within what is allowed", () => {
    const random = createRandom(7);
    const winds = Array.from({ length: 2000 }, () => drawWind(200, random));
    const strengths = winds.map(Math.abs).sort((a, b) => a - b);
    expect(strengths[strengths.length - 1]).toBeLessThanOrEqual(200);
    expect(winds.every(Number.isInteger)).toBe(true);
    // As in the original at a Max. Wind of 200: about 30 on average, half of them under 27
    const mean = strengths.reduce((sum, wind) => sum + wind, 0) / strengths.length;
    expect(mean).toBeGreaterThan(25);
    expect(mean).toBeLessThan(35);
    expect(strengths[1000]).toBeGreaterThan(15);
    expect(strengths[1000]).toBeLessThan(27);
    // A wind over 100 is rare
    expect(strengths.filter((wind) => wind > 100).length).toBeLessThan(100);
    const right = winds.filter((wind) => wind > 0).length;
    expect(right).toBeGreaterThan(850);
    expect(right).toBeLessThan(1150);
  });

  it("is strong about as often as docs/ORIGINAL.md tells: 90 in a round of twenty, 190 hardly ever", () => {
    const random = createRandom(11);
    const strengths = Array.from({ length: 40000 }, () => Math.abs(drawWind(200, random)));
    const share = (least: number) => strengths.filter((wind) => wind >= least).length / strengths.length;
    expect(share(90)).toBeGreaterThan(0.04);
    expect(share(90)).toBeLessThan(0.06);
    expect(share(190)).toBeLessThan(0.004);
  });

  it("drifts with Changing Wind as a walk of small steps: about 25 in a hundred shots", () => {
    const random = createRandom(13);
    let drift = 0;
    const rounds = 2000;
    for (let round = 0; round < rounds; round++) {
      let wind = 0;
      for (let shot = 0; shot < 100; shot++) wind = changeWind(wind, 200, random);
      drift += Math.abs(wind);
    }
    expect(drift / rounds).toBeGreaterThan(20);
    expect(drift / rounds).toBeLessThan(30);
  });

  it("is none when no wind is allowed", () => {
    expect(drawWind(0, createRandom(1))).toBe(0);
  });

  it("changes by at most five at a time, any change as often, and stays within what is allowed", () => {
    const random = createRandom(3);
    const changes = Array.from({ length: 2200 }, () => changeWind(40, 200, random) - 40);
    expect(Math.min(...changes)).toBe(-5);
    expect(Math.max(...changes)).toBe(5);
    for (let change = -5; change <= 5; change++) {
      const count = changes.filter((candidate) => candidate === change).length;
      expect(count).toBeGreaterThan(140);
      expect(count).toBeLessThan(260);
    }
    for (let draw = 0; draw < 200; draw++) {
      expect(changeWind(199, 200, random)).toBeLessThanOrEqual(200);
      expect(changeWind(-199, 200, random)).toBeGreaterThanOrEqual(-200);
    }
  });
});
