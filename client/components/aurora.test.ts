import { afterEach, describe, expect, it, vi } from "vitest";

import type { FieldState } from "../../shared/protocol";
import {
  ARC_SHARE,
  AURORA_CHANCE,
  AURORA_DEPTH,
  auroraOf,
  AURORAS,
  bandColor,
  columnLight,
  drawAurora
} from "./aurora";
import { dirtOutline } from "./Field";
import { MOON_CHANCE } from "./skyBodies";

describe("the aurora", () => {
  it("is in some Stars rounds, fewer than have a moon, from the seed: the arc about twice as often as the pink", () => {
    const looks = Array.from({ length: 4000 }, (_, seed) => auroraOf(seed));
    const arcs = looks.filter((look) => look === "arc").length;
    const pinks = looks.filter((look) => look === "pink").length;
    expect(AURORA_CHANCE).toBeLessThan(MOON_CHANCE);
    expect(Math.abs((arcs + pinks) / looks.length - AURORA_CHANCE)).toBeLessThan(0.03);
    expect(Math.abs(arcs / (arcs + pinks) - ARC_SHARE)).toBeLessThan(0.06);
    // The same round has the same aurora on every screen
    expect(Array.from({ length: 50 }, (_, seed) => auroraOf(seed))).toEqual(looks.slice(0, 50));
  });

  it("has no hard edge: each band fades to nothing at its top and softly out under its base", () => {
    for (const look of Object.values(AURORAS)) {
      for (const band of look.bands) {
        expect(bandColor(band.colors, 1)[3]).toBeCloseTo(0);
        expect(bandColor(band.colors, 0, 1)[3]).toBeCloseTo(0);
        // From the top down to the base and on down under it, no step is large
        const alphas = [
          ...Array.from({ length: 101 }, (_, k) => bandColor(band.colors, 1 - k / 100)[3]),
          ...Array.from({ length: 100 }, (_, k) => bandColor(band.colors, 0, (k + 1) / 100)[3])
        ];
        for (let k = 1; k < alphas.length; k++) expect(Math.abs(alphas[k] - alphas[k - 1])).toBeLessThan(0.05);
      }
    }
  });

  it("pulses: its light changes over a few seconds, stays between 0 and 1, and is the same on every screen", () => {
    const phases = [1, 2, 3, 4, 5, 6, 0.5];
    for (const look of Object.values(AURORAS)) {
      const band = look.bands[0];
      const lights = Array.from({ length: 40 }, (_, k) => columnLight(look, band, 0.5, 1000 + k * 0.5, 7, phases));
      for (const light of lights) {
        expect(light).toBeGreaterThanOrEqual(0);
        expect(light).toBeLessThanOrEqual(1);
      }
      expect(Math.max(...lights) - Math.min(...lights)).toBeGreaterThan(0.15);
      expect(columnLight(look, band, 0.3, 1234, 7, phases)).toBe(columnLight(look, band, 0.3, 1234, 7, phases));
    }
  });

  /** Slopes, a peak, steps, a hollow without dirt and a piece hanging in the air, on a field 100 high. */
  const terrain = [
    ...[60, 58.5, 57, 52, 41, 30, 30.5, 38, 50, 51, 52, 20, 20, 49, 48, 47].map((top) => [top, 100]),
    [],
    [40, 45, 80, 100],
    ...[46, 45.2, 44.7, 45, 46.1, 48].map((top) => [top, 100])
  ];
  type Point = { x: number; y: number };

  /** The height of a line of points at a place across, the highest where it goes there more than once. */
  const heightAt = (lines: Point[][], x: number) => {
    let highest = Infinity;
    for (const line of lines)
      for (let i = 0; i + 1 < line.length; i++) {
        const [a, b] = [line[i], line[i + 1]];
        if (b.x <= a.x || x < a.x || x > b.x) continue;
        highest = Math.min(highest, a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x));
      }
    return highest;
  };

  it("is cut along the land as it is drawn at every size: none of it on the land, and no gap (issue 373)", () => {
    /** The shape that the sky was cut with, in pixels of the canvas. */
    let cut: Point[] = [];
    class Shape {
      points: Point[] = [];
      moveTo(x: number, y: number) {
        this.points.push({ x, y });
      }
      lineTo = this.moveTo;
      closePath() {}
    }
    vi.stubGlobal("Path2D", Shape);
    const seed = Array.from({ length: 100 }, (_, each) => each).find((each) => auroraOf(each))!;
    for (const layout of [
      { scale: 2.53, left: 0.5, top: 0.7 },
      { scale: 1.3333, left: 0, top: 3.25 },
      { scale: 0.84375, left: 12.5, top: 0 },
      { scale: 0.4, left: 0.3, top: 0.2 }
    ]) {
      let place = [layout.scale, 0, 0, layout.scale, layout.left, layout.top];
      const known: Record<string, unknown> = {
        getTransform: () => place,
        setTransform: (...to: [number[]] | number[]) =>
          (place = to.length === 1 ? (to[0] as number[]) : (to as number[])),
        clip: ({ points }: Shape) =>
          (cut = points.map(({ x, y }) => ({ x: x * place[0] + place[4], y: y * place[3] + place[5] }))),
        createLinearGradient: () => ({ addColorStop() {} }),
        createImageData: () => ({ data: new Uint8ClampedArray(4 * 66) })
      };
      const context = new Proxy(known, { get: (kept, name: string) => kept[name] ?? (() => {}) });
      const canvas = { width: 0, height: 0, getContext: () => context };
      vi.spyOn(document, "createElement").mockReturnValue(canvas as unknown as HTMLCanvasElement);
      const field = { width: terrain.length, height: 100, terrain: [...terrain], scenery: { sky: "stars", seed } };
      drawAurora(context as unknown as CanvasRenderingContext2D, field as unknown as FieldState, 0, false, layout);

      const pieces: Point[][] = [];
      dirtOutline(
        {
          moveTo: (x: number, y: number) => pieces.push([{ x, y }]),
          lineTo: (x: number, y: number) => pieces[pieces.length - 1].push({ x, y }),
          closePath() {}
        } as unknown as CanvasRenderingContext2D,
        terrain,
        layout
      );
      // The top of each piece is between its first two points
      const tops = pieces.map((piece) => piece.slice(0, 2));
      const depth = layout.top + AURORA_DEPTH * 100 * layout.scale;
      const end = layout.left + terrain.length * layout.scale;
      for (let x = layout.left + 0.013; x < end; x += 0.05) {
        const gap = Math.min(depth, heightAt(tops, x)) - heightAt([cut], x);
        expect([layout.scale, x, gap > -1e-6]).toEqual([layout.scale, x, true]);
        expect([layout.scale, x, gap < 0.3]).toEqual([layout.scale, x, true]);
      }
    }
  });

  it("is painted anew thirty times a second, and the picture that is there is spread again between (issue 508)", async () => {
    vi.resetModules();
    const fresh = await import("./aurora");
    const seed = Array.from({ length: 100 }, (_, each) => each).find((each) => fresh.auroraOf(each))!;
    /** A context that counts the pictures drawn on it. */
    const counter = () => {
      const known: Record<string, unknown> = {
        drawn: 0,
        drawImage: () => void (known.drawn = (known.drawn as number) + 1),
        getTransform: () => [1, 0, 0, 1, 0, 0],
        createLinearGradient: () => ({ addColorStop() {} }),
        createImageData: () => ({ data: new Uint8ClampedArray(4 * 66) })
      };
      return new Proxy(known, { get: (kept, name: string) => kept[name] ?? (() => {}) });
    };
    const [small, sky] = [counter(), counter()];
    const canvas = { width: 0, height: 0, getContext: () => small };
    vi.spyOn(document, "createElement").mockReturnValue(canvas as unknown as HTMLCanvasElement);
    // No land reaches up into it, so nothing is cut
    const field = { width: 100, height: 100, terrain: [], scenery: { sky: "stars", seed } } as unknown as FieldState;
    const layout = { scale: 1, left: 0, top: 0 };
    const strips = [];
    const from = 1000 * fresh.AURORA_STEP;
    for (const time of [
      from,
      from + 0.3 * fresh.AURORA_STEP,
      from + 0.9 * fresh.AURORA_STEP,
      from + fresh.AURORA_STEP
    ]) {
      const before = small.drawn as number;
      fresh.drawAurora(sky as unknown as CanvasRenderingContext2D, field, time, false, layout);
      strips.push((small.drawn as number) - before);
    }
    // Its strips are drawn in the first frame of a step, and in no other
    expect(strips[0]).toBeGreaterThan(100);
    expect(strips.slice(1, 3)).toEqual([0, 0]);
    expect(strips[3]).toBeGreaterThan(100);
    // It is in the sky in every frame
    expect(sky.drawn).toBe(4);
    // A round with another aurora is not shown the picture of this one
    const other = Array.from({ length: 200 }, (_, each) => each).find((each) => each !== seed && fresh.auroraOf(each))!;
    const before = small.drawn as number;
    fresh.drawAurora(
      sky as unknown as CanvasRenderingContext2D,
      { ...field, scenery: { sky: "stars", seed: other } } as unknown as FieldState,
      from + fresh.AURORA_STEP,
      false,
      layout
    );
    expect((small.drawn as number) - before).toBeGreaterThan(100);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
});
