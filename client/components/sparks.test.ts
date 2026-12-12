// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { startSparks } from "./sparks";

/** A canvas that can be drawn on, in sight, on a device that has or has not asked for less motion. */
function setUp(still: boolean) {
  let seen: ((entries: { isIntersecting: boolean }[]) => void) | null = null;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: typeof seen) {
        seen = callback;
      }
      observe() {}
      disconnect() {}
    }
  );
  vi.stubGlobal("matchMedia", () => ({ matches: still, addEventListener: () => {}, removeEventListener: () => {} }));
  const canvas = document.createElement("canvas");
  canvas.getContext = (() => ({})) as unknown as HTMLCanvasElement["getContext"];
  const timer = vi.spyOn(window, "setTimeout");
  const sparks = startSparks(canvas, { x: 0.5, y: 0.5, every: [20000, 70000] });
  seen!([{ isIntersecting: true }]);
  return { sparks, waits: timer.mock.calls.map((call) => call[1] ?? 0) };
}

describe("the sparks of a torn corner", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("come rarely, between the shortest and the longest wait", () => {
    const { sparks, waits } = setUp(false);
    expect(waits).toHaveLength(1);
    expect(waits[0]).toBeGreaterThanOrEqual(20000);
    expect(waits[0]).toBeLessThanOrEqual(70000);
    sparks.stop();
  });

  it("never come for a player who has asked for less motion", () => {
    const { sparks, waits } = setUp(true);
    expect(waits).toHaveLength(0);
    sparks.stop();
  });
});
