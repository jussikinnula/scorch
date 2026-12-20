import { describe, expect, it } from "vitest";
import type { Terrain } from "../../shared/sim/terrain";
import {
  Caster,
  drawContactShadows,
  NO_SHADOW,
  Shadow,
  SHADOW_LOOK,
  SHADOW_LOOKS,
  SHADOW_SMOOTHING,
  shadowColumns,
  shadowGround,
  shadowOf
} from "./contactShadows";
import { smoothedTop, SURFACE_SMOOTHING } from "./Field";
import { SURFACE_LIGHT_STRENGTH } from "./surfaceLight";

const HEIGHT = 200;
/** A field of columns whose surface is at a height given by a function of the column, resting on the bottom. */
const land = (top: (x: number) => number, width = 100): Terrain =>
  Array.from({ length: width }, (_, x) => [top(x), HEIGHT]);
const flat = land(() => 120);
const tank: Caster = { x: 50, y: 120, half: 14, high: 12 };

describe("the soft shadows under the tanks, the wrecks and the trees (issue 465)", () => {
  it("lie on the surface under what casts them, a little to the right, away from the light", () => {
    const shadow = shadowOf(tank, flat, HEIGHT, "plain", SHADOW_LOOK)!;
    expect(shadow.y).toBe(120);
    expect(shadow.x).toBeGreaterThan(tank.x);
    expect(shadow.x - tank.x).toBeLessThan(tank.half / 2);
    expect(shadow.angle).toBe(0);
    expect(shadow.alpha).toBeCloseTo(SHADOW_LOOK.strength);
  });

  it("follow the slope under them", () => {
    // Down to the right, and up to the right
    const down = shadowOf(
      { ...tank, y: 100 },
      land((x) => 50 + x),
      HEIGHT,
      "plain",
      SHADOW_LOOK
    )!;
    const up = shadowOf(
      { ...tank, y: 100 },
      land((x) => 150 - x),
      HEIGHT,
      "plain",
      SHADOW_LOOK
    )!;
    expect(down.angle).toBeCloseTo(Math.PI / 4, 1);
    expect(up.angle).toBeCloseTo(-Math.PI / 4, 1);
    // Moved to the right along the surface: lower on the slope that goes down
    expect(down.y).toBeGreaterThan(100);
    expect(up.y).toBeLessThan(100);
  });

  it("are weaker under a diffuse light, as the light on the shape of the land is", () => {
    const plain = shadowOf(tank, flat, HEIGHT, "plain", SHADOW_LOOK)!;
    for (const sky of ["storm", "stars", "cavern"] as const) {
      const diffuse = shadowOf(tank, flat, HEIGHT, sky, SHADOW_LOOK)!;
      expect(diffuse.alpha).toBeCloseTo(plain.alpha * SURFACE_LIGHT_STRENGTH[sky]);
      expect(diffuse.alpha).toBeLessThan(plain.alpha);
      // And nearer to the foot, as a diffuse light casts no clear side
      expect(diffuse.x - tank.x).toBeLessThan(plain.x - tank.x);
    }
  });

  it("fade as what casts them is lifted from the dirt, and are gone high over it", () => {
    const standing = shadowOf(tank, flat, HEIGHT, "plain", SHADOW_LOOK)!;
    const falling = shadowOf({ ...tank, y: 110 }, flat, HEIGHT, "plain", SHADOW_LOOK)!;
    expect(falling.y).toBe(120);
    expect(falling.alpha).toBeLessThan(standing.alpha);
    expect(shadowOf({ ...tank, y: 60 }, flat, HEIGHT, "plain", SHADOW_LOOK)).toBeNull();
  });

  it("are not cast over no dirt, nor with no strength", () => {
    const hole = flat.map((column, x) => (x > 40 && x < 60 ? [] : column));
    expect(shadowOf(tank, hole, HEIGHT, "plain", SHADOW_LOOK)).toBeNull();
    expect(shadowOf(tank, flat, HEIGHT, "plain", NO_SHADOW)).toBeNull();
  });

  it("are compared on the trial page with none, which is how the field was drawn, and the game has one of them", () => {
    expect(SHADOW_LOOKS[0].look).toBe(NO_SHADOW);
    expect(SHADOW_LOOKS.map(({ look }) => look)).toContain(SHADOW_LOOK);
    for (const { look } of SHADOW_LOOKS.slice(1)) {
      expect(look.strength).toBeGreaterThan(0);
      // Never so dark that a tank in front of it is harder to see
      expect(look.strength).toBeLessThanOrEqual(0.6);
    }
  });

  it("darken only the columns they reach", () => {
    const shadow: Shadow = { x: 50, y: 120, angle: 0, across: 20, down: 6, alpha: 0.4 };
    expect(shadowColumns(shadow, 100)).toEqual([30, 71]);
    expect(shadowColumns({ ...shadow, x: 5 }, 100)[0]).toBe(0);
    expect(shadowColumns({ ...shadow, x: 95 }, 100)[1]).toBe(100);
  });

  it("are filled only in the dirt, under its top as it is drawn, so that the sky is never darkened", () => {
    // Bumpy land with a step, and a hole with no dirt at all
    const tops = (x: number) => 120 + (x % 3) + (x >= 55 ? 6 : 0);
    const terrain: Terrain = land(tops).map((column, x) => (x >= 62 && x < 65 ? [] : column));
    const points: { x: number; y: number }[] = [];
    let shapes = 0;
    const path = {
      moveTo: (x: number, y: number) => {
        shapes++;
        points.push({ x, y });
      },
      lineTo: (x: number, y: number) => points.push({ x, y }),
      closePath: () => undefined
    };
    const shadow = shadowOf(tank, terrain, HEIGHT, "plain", SHADOW_LOOK)!;
    shadowGround(path, shadow, terrain);
    // Two shapes, on each side of the hole, over the columns the shadow reaches
    expect(shapes).toBe(2);
    expect(Math.min(...points.map(({ x }) => x))).toBe(shadowColumns(shadow, 100)[0]);
    for (const { x, y } of points) {
      // Never above the top of the dirt as Field.tsx draws it, smoothed from a column to the next
      const column = Math.min(99, Math.floor(x));
      const drawn = Math.min(
        ...[column - 1, column]
          .filter((c) => c >= 0 && terrain[c].length > 0)
          .map((c) => smoothedTop(terrain, c, terrain[c][0], HEIGHT))
          .flat()
      );
      expect(y).toBeGreaterThanOrEqual(drawn - 1e-9);
      expect(x <= 62 || x >= 65).toBe(true);
    }
  });

  it("move the top of the dirt between columns as Field.tsx draws it", () => {
    expect(SHADOW_SMOOTHING).toBe(SURFACE_SMOOTHING);
  });

  it("draw nothing when there are none", () => {
    const calls: string[] = [];
    const context = new Proxy({} as Record<string, unknown>, {
      get: (_, key: string) => () => calls.push(key)
    }) as unknown as CanvasRenderingContext2D;
    drawContactShadows(context, [], flat);
    expect(calls).toEqual([]);
  });
});
