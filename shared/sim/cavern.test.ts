// @vitest-environment node
import { describe, expect, it } from "vitest";

import { FieldState, RANDOM_SKIES } from "../protocol";
import { createField, FIELD_HEIGHT, FIELD_WIDTH } from "./field";
import { createRandom } from "./random";
import { launch, Shot, stepShots } from "./shots";
import {
  applyTerrainOp,
  CAVERN_CEILING,
  CAVERN_GROUND,
  flatten,
  generateCavern,
  groundAt,
  hasCeiling,
  settle,
  Terrain
} from "./terrain";

const cavern = { sky: "cavern" as const, ground: "earth" as const, seed: 1 };

/** A cavern with a level ceiling whose lower edge is at one y and level ground at another. */
const caveField = (ceiling: number, ground: number): FieldState => ({
  width: FIELD_WIDTH,
  height: FIELD_HEIGHT,
  terrain: Array.from({ length: FIELD_WIDTH }, () => [0, ceiling, ground, FIELD_HEIGHT]),
  tanks: [],
  wind: 0,
  walls: "none",
  scenery: cavern
});

/** Flies a projectile until it is gone or has exploded, and tells what happened. */
const fly = (field: FieldState, shot: Shot) => {
  let shots = [shot];
  const events = [];
  for (let steps = 0; shots.length > 0 && steps < 20000 && events.length === 0; steps++) {
    const result = stepShots(field, shots);
    events.push(...result.events);
    shots = result.shots;
  }
  return { events, flying: shots };
};

describe("the land of a cavern", () => {
  it("has a ceiling that hangs from the top and a ground under it, which never meet", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const terrain = generateCavern(FIELD_WIDTH, FIELD_HEIGHT, createRandom(seed));
      expect(terrain).toHaveLength(FIELD_WIDTH);
      for (const column of terrain) {
        expect(column).toHaveLength(4);
        expect(column[0]).toBe(0);
        expect(column[1]).toBeLessThan(column[2]);
        expect(column[3]).toBe(FIELD_HEIGHT);
      }
    }
  });

  it("fills the bands measured from the original: the ceiling over the middle, the ground under it", () => {
    for (const seed of [1, 2, 3]) {
      const terrain = generateCavern(FIELD_WIDTH, FIELD_HEIGHT, createRandom(seed));
      const edges = terrain.map((column) => column[1] / FIELD_HEIGHT);
      const tops = terrain.map((column) => column[2] / FIELD_HEIGHT);
      // Within the small bumps on top of the land, which are a few pixels
      const near = 8 / FIELD_HEIGHT;
      expect(Math.min(...edges)).toBeCloseTo(CAVERN_CEILING[0], 1);
      expect(Math.max(...edges)).toBeGreaterThan(CAVERN_CEILING[1] - near);
      expect(Math.max(...edges)).toBeLessThan(CAVERN_CEILING[1] + near);
      expect(Math.min(...tops)).toBeGreaterThan(CAVERN_GROUND[0] - near);
      expect(Math.min(...tops)).toBeLessThan(CAVERN_GROUND[0] + near);
      expect(Math.max(...tops)).toBeCloseTo(CAVERN_GROUND[1], 1);
    }
  });

  it("is the same for the same seed", () => {
    const terrain = (seed: number) => generateCavern(FIELD_WIDTH, FIELD_HEIGHT, createRandom(seed));
    expect(terrain(9)).toEqual(terrain(9));
    expect(terrain(9)).not.toEqual(terrain(10));
  });

  it("is made for a field under the Cavern sky, with the tanks on the ground under the ceiling", () => {
    const field = createField([0, 1, 2, 3], createRandom(4), 0, "none", {}, "large", undefined, cavern);
    expect(hasCeiling(field)).toBe(true);
    expect(field.scenery).toEqual(cavern);
    for (const tank of field.tanks) {
      const column = field.terrain[tank.x];
      expect(column[0]).toBe(0);
      expect(tank.y).toBe(column[2]);
      expect(tank.y).toBeGreaterThan(CAVERN_GROUND[0] * FIELD_HEIGHT - 10);
    }
    // Under another sky there is no ceiling
    const plain = createField([0, 1], createRandom(4), 0, "none", {}, "large", undefined, { ...cavern, sky: "plain" });
    expect(hasCeiling(plain)).toBe(false);
    expect(plain.terrain.every((column) => column.length === 2)).toBe(true);
  });

  it("is among the skies that Random draws", () => {
    expect(RANDOM_SKIES).toContain("cavern");
    expect(RANDOM_SKIES).not.toContain("black");
  });
});

describe("the ceiling", () => {
  it("is not the ground: what lands, lands on the dirt under it", () => {
    const terrain: Terrain = [[0, 100, 400, 720], [300, 720], []];
    expect(groundAt(terrain, 0, 720, true)).toBe(400);
    expect(groundAt(terrain, 0, 720)).toBe(0);
    // A column whose ceiling is gone is plain ground, and one with nothing has its ground at the bottom
    expect(groundAt(terrain, 1, 720, true)).toBe(300);
    expect(groundAt(terrain, 2, 720, true)).toBe(720);
  });

  it("stays where it is when the ground is made level for a tank", () => {
    const terrain: Terrain = [
      [0, 100, 400, 720],
      [0, 120, 410, 720],
      [0, 90, 420, 720]
    ];
    flatten(terrain, 1, 1, 720, true);
    expect(terrain).toEqual([
      [0, 100, 410, 720],
      [0, 120, 410, 720],
      [0, 90, 410, 720]
    ]);
  });

  it("does not fall, and what is cut off from it falls to the ground", () => {
    const terrain: Terrain = [
      [0, 100, 400, 720],
      [0, 50, 80, 100, 400, 720],
      [0, 100, 200, 210, 400, 720]
    ];
    settle(terrain, 720, true);
    expect(terrain).toEqual([
      [0, 100, 400, 720],
      [0, 50, 380, 720],
      [0, 100, 390, 720]
    ]);
  });

  it("keeps the marks of burnt dirt in it, while those in what falls fall with it", () => {
    const terrain: Terrain = [[0, 100, 200, 210, 400, 720]];
    const burnt: Terrain = [[50, 60, 200, 205]];
    applyTerrainOp(terrain, { op: "settle" }, 720, burnt, true);
    expect(terrain).toEqual([[0, 100, 390, 720]]);
    expect(burnt).toEqual([[50, 60, 390, 395]]);
  });

  it("falls as any dirt under another sky, where dirt at the top of the field is not a ceiling", () => {
    const terrain: Terrain = [[0, 100, 400, 720]];
    settle(terrain, 720);
    expect(terrain).toEqual([[300, 720]]);
  });

  it("joins the dirt that is piled up to it when the cave below it is full", () => {
    const terrain: Terrain = [[0, 100, 100, 400, 400, 720]];
    settle(terrain, 720, true);
    expect(terrain).toEqual([[0, 720]]);
  });

  it("takes liquid dirt that is poured as ground would, on the ground under it", () => {
    const terrain: Terrain = Array.from({ length: 40 }, () => [0, 100, 400, 720]);
    applyTerrainOp(terrain, { op: "pour", x: 20, amount: 40 }, 720, undefined, true);
    for (const column of terrain) {
      expect(column.slice(0, 2)).toEqual([0, 100]);
      expect(column[2]).toBeLessThanOrEqual(400);
    }
    expect(terrain.some((column) => column[2] < 400)).toBe(true);
  });

  it("stops a shot that flies into it, which explodes there as on any dirt", () => {
    const field = caveField(200, 600);
    const shot = launch({ id: 0, x: 640, y: 600, angle: 90, power: 500, energy: 100, shield: 0, shieldMax: 0 }, 1);
    const { events } = fly(field, shot);
    const blast = events.find((event) => event.event === "explode");
    expect(blast).toBeDefined();
    expect(blast).toMatchObject({ x: 640 });
    expect((blast as { y: number }).y).toBeLessThanOrEqual(205);
    expect((blast as { y: number }).y).toBeGreaterThan(150);
  });

  it("swallows a shot that goes up over the top of the field through a hole in it", () => {
    const field = caveField(200, 600);
    // A shaft through the ceiling over the tank
    for (let x = 620; x <= 660; x++) field.terrain[x] = [600, FIELD_HEIGHT];
    const shot = launch({ id: 0, x: 640, y: 600, angle: 90, power: 600, energy: 100, shield: 0, shieldMax: 0 }, 1);
    const { events, flying } = fly(field, shot);
    expect(events.filter((event) => event.event === "explode")).toEqual([]);
    expect(flying).toEqual([]);
    // Under an open sky the same shot comes back down
    const open = { ...field, scenery: { ...cavern, sky: "plain" as const } };
    expect(fly(open, shot).events.some((event) => event.event === "explode")).toBe(true);
  });
});
