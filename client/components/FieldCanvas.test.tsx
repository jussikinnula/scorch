import { act, cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import Field, { edgeWidth } from "./Field";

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
  it("has as many pixels as the display under the window, also after the window moves to a denser display", () => {
    vi.stubGlobal("innerWidth", 1920);
    vi.stubGlobal("innerHeight", 1080);
    const screenOf = display(1);
    render(<Field field={createField([1, 2], createRandom(1))} players={[]} />);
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
