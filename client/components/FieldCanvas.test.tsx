import { act, cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import Field, { drawWind, edgeWidth, layoutField } from "./Field";

/** A display of a density, which tells the queries of the page when its density changes, as a browser does. */
function display(ratio: number) {
  const listeners = new Set<() => void>();
  vi.stubGlobal("devicePixelRatio", ratio);
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === `(resolution: ${window.devicePixelRatio}dppx)`,
    media: query,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener)
  }));
  return {
    /** Moves the window to a display of another density, without changing the size of the window. */
    change(next: number) {
      vi.stubGlobal("devicePixelRatio", next);
      act(() => [...listeners].forEach((listener) => listener()));
    }
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("The canvas of the big screen", () => {
  it("has as many pixels as the display under its box, also after the window moves to a denser display", () => {
    // The big screen has the field in a box above the bar of the round (#255): the box is 1920×1080 here
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1920);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(1080);
    onTestFinished(() => void vi.restoreAllMocks());
    const screenOf = display(1);
    render(<Field boxed field={createField([1, 2], createRandom(1))} players={[]} />);
    const canvas = screen.getByRole("img", { name: "The playing field" }) as HTMLCanvasElement;
    expect([canvas.width, canvas.height]).toEqual([1920, 1080]);

    screenOf.change(2);
    expect([canvas.width, canvas.height]).toEqual([3840, 2160]);

    screenOf.change(1.5);
    expect([canvas.width, canvas.height]).toEqual([2880, 1620]);
  });
});

describe("edgeWidth", () => {
  it("is 2 pixels up to Full HD and grows with the canvas in whole steps beyond it", () => {
    expect(edgeWidth(360)).toBe(2);
    expect(edgeWidth(1080)).toBe(2);
    expect(edgeWidth(1440)).toBe(2);
    expect(edgeWidth(2160)).toBe(4);
    expect(edgeWidth(2880)).toBe(6);
    expect(edgeWidth(4320)).toBe(8);
  });
});

describe("drawWind", () => {
  it("writes the wind in the light blue of the original over a dark edge, so that it is read on a light sky (#255)", () => {
    const calls: string[] = [];
    const context: Record<string, unknown> = {
      font: "",
      textAlign: "",
      textBaseline: "",
      lineWidth: 0,
      lineJoin: "",
      strokeStyle: "",
      fillStyle: "",
      strokeText: (text: string, x: number, y: number) =>
        calls.push(`stroke ${context.strokeStyle} ${context.lineWidth} ${text} ${x} ${y}`),
      fillText: (text: string, x: number, y: number) => calls.push(`fill ${context.fillStyle} ${text} ${x} ${y}`)
    };
    const field = { width: 640, height: 440 };
    // A field drawn at twice its size: the wind is 22 pixels high, 40 from the right edge and 20 from the top
    drawWind(context as unknown as CanvasRenderingContext2D, field as never, layoutField(field, 1280, 880), -22);
    expect(context.font).toBe('500 22px "Oxanium", "IBM VGA", ui-monospace, monospace');
    expect(calls).toEqual(["stroke rgba(0, 0, 0, 0.6) 4.4 ◀ Wind: 22 1240 20", "fill #a2a2ff ◀ Wind: 22 1240 20"]);
  });
});
