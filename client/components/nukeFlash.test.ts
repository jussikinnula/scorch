import { describe, expect, it, onTestFinished, vi } from "vitest";

import { drawFlash, Flash, FLASH_REST, FLASH_TIME, flashLevel, followFlash, SOFT_FLASH } from "./nukeFlash";
import { skyLine } from "./Field";

const boom = (weapon: string, at: number, x = 300, radius = 150) => ({ x, y: 200, radius, weapon, at });

/** The flashes that begin while the explosions go off, followed frame by frame as a field draws them. */
function flashesOver(explosions: ReturnType<typeof boom>[], until: number) {
  let flash: Flash | null = null;
  const begun: Flash[] = [];
  for (let now = 0; now <= until; now += 1000 / 60) {
    const next: Flash | null = followFlash(flash, explosions, now);
    if (next && next.at !== flash?.at) begun.push(next);
    flash = next;
  }
  return begun;
}

describe("the flash of a nuke", () => {
  it("is one short pulse: up at once, then down to nothing, never up again", () => {
    expect(flashLevel(-1)).toBe(0);
    expect(flashLevel(0)).toBe(0);
    const levels = Array.from({ length: Math.ceil(FLASH_TIME / 5) + 2 }, (_, i) => flashLevel(i * 5));
    const top = levels.indexOf(Math.max(...levels));
    expect(levels[top]).toBeCloseTo(1, 1);
    expect(top * 5).toBeLessThanOrEqual(50);
    // Rises to the top and only falls after it
    for (let i = 1; i < levels.length; i++) {
      if (i <= top) expect(levels[i]).toBeGreaterThanOrEqual(levels[i - 1]);
      else expect(levels[i]).toBeLessThanOrEqual(levels[i - 1]);
    }
    expect(flashLevel(FLASH_TIME)).toBe(0);
    // Mostly gone in a third of a second
    expect(flashLevel(350)).toBeLessThan(0.2);
  });

  it("comes for a Baby Nuke and a Nuke only, and a Nuke flashes brighter than a Baby Nuke", () => {
    expect(flashesOver([boom("missile", 100)], 1000)).toEqual([]);
    expect(flashesOver([boom("napalm", 100)], 1000)).toEqual([]);
    expect(flashesOver([boom("deaths-head", 100)], 1000)).toEqual([]);
    const [baby] = flashesOver([boom("baby-nuke", 100)], 1000);
    const [nuke] = flashesOver([boom("nuke", 100)], 1000);
    expect(baby.at).toBe(100);
    expect(nuke.strength).toBe(1);
    expect(baby.strength).toBeLessThan(nuke.strength);
  });

  it("is one for nukes that go off together, at their middle and as wide as all of them", () => {
    const together = [boom("nuke", 100, 200, 150), boom("baby-nuke", 300, 400, 80)];
    const begun = flashesOver(together, 2000);
    expect(begun).toHaveLength(1);
    expect(begun[0].at).toBe(100);
    let flash: Flash | null = null;
    for (let now = 0; now <= 400; now += 16) flash = followFlash(flash, together, now);
    expect(flash!.x).toBeCloseTo(300);
    expect(flash!.radius).toBeCloseTo(100 + 150);
    expect(flash!.strength).toBe(1);
  });

  it("is one for a chain: the tanks a nuke destroys blow up as nukes after it, and do not flash again", () => {
    const chain = [boom("nuke", 100), boom("baby-nuke", 1350, 200), boom("nuke", 1650, 420)];
    expect(flashesOver(chain, 4000)).toHaveLength(1);
  });

  it("comes again for a nuke after the rest, at most a flash in three seconds", () => {
    const begun = flashesOver([boom("nuke", 100), boom("nuke", 100 + FLASH_REST + 500)], 8000);
    expect(begun.map((flash) => flash.at)).toEqual([100, 100 + FLASH_REST + 500]);
  });

  it("does not come late, for a nuke that went off before the field began to draw", () => {
    expect(followFlash(null, [boom("nuke", 0)], FLASH_TIME + 100)).toBeNull();
  });

  it("is light added under what is on the field, as bright as the pulse, and much softer for less motion", () => {
    const drawn: { alpha: number; operation: string }[] = [];
    const context = {
      globalAlpha: 1,
      globalCompositeOperation: "source-over",
      setTransform() {},
      save() {},
      restore() {},
      drawImage() {
        drawn.push({ alpha: context.globalAlpha, operation: context.globalCompositeOperation });
      }
    };
    const field = { width: 640, height: 360, terrain: [[200, 360]] };
    const layout = { scale: 2, left: 0, top: 0 };
    const flash: Flash = { at: 0, x: 0, y: 200, radius: 150, strength: 1 };
    drawFlash(context as unknown as CanvasRenderingContext2D, null, 50, field, false, layout);
    drawFlash(context as unknown as CanvasRenderingContext2D, flash, FLASH_TIME, field, false, layout);
    expect(drawn).toEqual([]);
    drawFlash(context as unknown as CanvasRenderingContext2D, flash, 45, field, false, layout);
    drawFlash(context as unknown as CanvasRenderingContext2D, flash, 45, field, true, layout);
    expect(drawn).toEqual([
      { alpha: flashLevel(45), operation: "lighter" },
      { alpha: flashLevel(45) * SOFT_FLASH, operation: "lighter" }
    ]);
  });

  it("has a picture for the field and one for its close-up, as large as its canvas shows (issue 504)", () => {
    vi.stubGlobal(
      "Path2D",
      class {
        moveTo() {}
        lineTo() {}
        closePath() {}
      }
    );
    // What is painted: each canvas made, and how often a light is painted on one
    const made: { width: number; height: number }[] = [];
    let painted = 0;
    const paint = new Proxy({} as Record<string, unknown>, {
      get: (kept, name: string) =>
        kept[name] ??
        ((...values: unknown[]) => {
          if (name === "createRadialGradient") painted++;
          void values;
          return { addColorStop() {} };
        })
    });
    vi.spyOn(document, "createElement").mockImplementation(() => {
      const canvas = { width: 0, height: 0, getContext: () => paint };
      made.push(canvas);
      return canvas as unknown as HTMLCanvasElement;
    });
    onTestFinished(() => void vi.restoreAllMocks());
    const on = (width: number, height: number) =>
      ({
        canvas: { width, height },
        globalAlpha: 1,
        globalCompositeOperation: "source-over",
        setTransform() {},
        save() {},
        restore() {},
        drawImage() {}
      }) as unknown as CanvasRenderingContext2D;
    const terrain = Array.from({ length: 1280 }, () => [400, 720]);
    const field = { width: 1280, height: 720, terrain };
    const flash: Flash = { at: 0, x: 600, y: 400, radius: 150, strength: 1 };
    // The field of a phone held upright, and the close-up under it, by turns as the two are drawn in a frame
    const whole = { scale: 0.6, left: 0, top: 0 };
    const near = { scale: 2.8, left: -1300, top: -800, near: true };
    for (let frame = 0; frame < 3; frame++) {
      drawFlash(on(780, 438), flash, 45 + frame * 16, field, false, whole);
      drawFlash(on(748, 540), flash, 45 + frame * 16, field, false, near);
    }
    // Each is painted once, and neither puts out the other
    expect(painted).toBe(2);
    expect(made).toEqual([
      { width: 768, height: 432, getContext: expect.any(Function) },
      // Not the 3584 by 2016 pixels of the whole field at the scale of the close-up
      { width: 748, height: 540, getContext: expect.any(Function) }
    ]);
  });

  it("is cut along the land as it is drawn, in whole pixels of the canvas (issue 373)", () => {
    class Shape {
      points: number[][] = [];
      moveTo(...point: number[]) {
        this.points.push(point);
      }
      lineTo = this.moveTo;
      closePath() {}
    }
    vi.stubGlobal("Path2D", Shape);
    const calls: { name: string; values: unknown[] }[] = [];
    const context = new Proxy({} as Record<string, unknown>, {
      get: (kept, name: string) =>
        kept[name] ??
        ((...values: unknown[]) => {
          calls.push({ name, values });
          return { addColorStop() {} };
        })
    });
    const canvas = { width: 0, height: 0, getContext: () => context };
    vi.spyOn(document, "createElement").mockReturnValue(canvas as unknown as HTMLCanvasElement);
    const terrain = [60, 58.5, 41, 30, 38, 50].map((top) => [top, 100]);
    const field = { width: terrain.length, height: 100, terrain };
    const layout = { scale: 1.37, left: 12.5, top: 3.25 };
    const flash: Flash = { at: 0, x: 3, y: 40, radius: 20, strength: 1 };
    drawFlash(context as unknown as CanvasRenderingContext2D, flash, 45, field, false, layout);
    // Painted and drawn with no part of a pixel between its pixels and those of the canvas
    const named = (name: string) => calls.filter((call) => call.name === name).map((call) => call.values);
    expect(named("setTransform")).toEqual([
      [1, 0, 0, 1, -12, -3],
      [1, 0, 0, 1, 0, 0]
    ]);
    expect(named("drawImage")).toEqual([[canvas, 12, 3]]);
    const line = skyLine(terrain, layout, field.height).map(({ x, y }) => [x, y]);
    expect((named("clip")[0][0] as Shape).points.slice(1, -1)).toEqual(line);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
});
