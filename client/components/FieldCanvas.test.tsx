import { act, cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import Field, { drawWind, edgeWidth, layoutField, windPlace } from "./Field";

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

describe("windPlace", () => {
  const field = { width: 1280, height: 720 };

  it("is at least 12 pixels of the page on a phone, however dense its display is (#338)", () => {
    for (const width of [320, 390, 440, 667]) {
      for (const ratio of [1, 2, 3]) {
        const layout = layoutField(field, width * ratio, (width * ratio * 9) / 16);
        expect(windPlace(field, layout, ratio).size / ratio).toBe(12);
      }
    }
  });

  it("is as the original has it on a field that is not small", () => {
    expect(windPlace(field, layoutField(field, 1920, 1080), 1)).toMatchObject({ size: 27 });
    expect(windPlace(field, layoutField(field, 2560, 1440), 2)).toMatchObject({ size: 36 });
  });
});

describe("The texts on a small field (#338)", () => {
  const names = ["Wolfgang Amadeus", "Commander Keenan", "Sir Jumpalot III", "Bartholomew Pigg", "Christopher Gray"];
  const said = "You will never find me behind this hill, my dear friend!!!!!";

  /** What is written in a frame of a field as wide as told, with how large each text is on the page. */
  function written(width: number, ratio: number, teams: boolean) {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue((width * 9) / 16);
    let frame = () => {};
    vi.stubGlobal("requestAnimationFrame", (next: () => void) => ((frame = next), 1));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    vi.stubGlobal("devicePixelRatio", ratio);
    const texts = new Map<string, number>();
    // Each canvas has its own scale: what is painted once, such as a tank, is on canvases of its own
    const drawing = () => {
      let scale = 1;
      const kept: number[] = [];
      const context: Record<string | symbol, unknown> = {
        font: "",
        save: () => kept.push(scale),
        restore: () => (scale = kept.pop() ?? 1),
        setTransform: (a: number) => (scale = a),
        scale: (a: number) => (scale *= a),
        getTransform: () => ({ a: scale, b: 0, c: 0, d: scale, e: 0, f: 0 }),
        measureText: (text: string) => ({
          width: text.length * 0.6 * parseFloat(/([\d.]+)px/.exec(`${context.font}`)![1])
        }),
        fillText: (text: string) =>
          texts.set(text, (parseFloat(/([\d.]+)px/.exec(`${context.font}`)![1]) * scale) / ratio),
        createLinearGradient: () => ({ addColorStop: () => {} }),
        createRadialGradient: () => ({ addColorStop: () => {} }),
        createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        getImageData: (_x: number, _y: number, w: number, h: number) => ({
          width: w,
          height: h,
          data: new Uint8ClampedArray(w * h * 4)
        })
      };
      return new Proxy(context, { get: (of, name) => (name in of ? of[name] : () => {}) });
    };
    const contexts = new WeakMap<HTMLCanvasElement, unknown>();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
      if (!contexts.has(this)) contexts.set(this, drawing());
      return contexts.get(this) as never;
    } as never);
    const ids = names.map((_, id) => id);
    const players = names.map((name, id) => ({ id, name, connected: true, tank: "tank", team: id % 2 }));
    render(
      <Field
        boxed
        field={createField(ids, createRandom(1))}
        players={players as never}
        bubbles={{ 1: said }}
        teams={teams}
        wind={-97}
      />
    );
    // The first frame is drawn before the canvas has its size
    texts.clear();
    frame();
    cleanup();
    vi.restoreAllMocks();
    return texts;
  }

  it("are large enough to be read on a phone: the names, what is said, the wind and the power of the teams", () => {
    for (const [width, ratio] of [
      [320, 2],
      [390, 3],
      [667, 3]
    ]) {
      const texts = written(width, ratio, true);
      expect([...texts.keys()]).toEqual(expect.arrayContaining([...names, "◀ Wind: 97", "3", "2"]));
      for (const [text, size] of texts) expect(size, `${text} at ${width}`).toBeGreaterThanOrEqual(9.99);
      expect(texts.get("◀ Wind: 97")).toBeCloseTo(12);
      expect([...texts.keys()].join(" ")).toContain("hill,");
    }
  });

  it("are as they were on a field that is not small", () => {
    const texts = written(1280, 1, true);
    for (const name of names) expect(texts.get(name)).toBe(15);
    expect(texts.get("◀ Wind: 97")).toBe(18);
    expect(texts.get("3")).toBe(21);
  });
});
