import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import Field, { noAction, drawWind, edgeWidth, layoutField, windPlace } from "./Field";
import { canvasRatio, QUALITY_LEVELS, QualityLevel, qualityOf } from "../quality";
import DeviceSettings from "./DeviceSettings";
import WidescreenButton from "./WidescreenButton";
import { setWidescreen } from "../widescreen";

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

/** A context that draws nothing, for a field that is only to be seen drawing. */
function blank() {
  const pixels = (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
  const context: Record<string | symbol, unknown> = {
    font: "10px",
    measureText: () => ({ width: 10 }),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    createImageData: pixels,
    getImageData: (_x: number, _y: number, w: number, h: number) => pixels(w, h)
  };
  return new Proxy(context, { get: (of, name) => (name in of ? of[name] : () => {}) });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("The canvas of the big screen", () => {
  it("shows the backdrop only when there is room beside the playing field", () => {
    const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(2560);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(1080);
    onTestFinished(() => void vi.restoreAllMocks());
    display(1);
    const field = createField([1, 2], createRandom(1));
    render(<Field boxed backdrop field={field} players={[]} />);
    const canvas = screen.getByRole("img", { name: "The playing field" });
    expect(canvas).toHaveClass("field--side-margins");

    for (const resized of [1920, 1440]) {
      width.mockReturnValue(resized);
      act(() => window.dispatchEvent(new Event("resize")));
      expect(canvas).not.toHaveClass("field--side-margins");
    }
  });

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

  it("is not drawn at the size of the window before its box is measured (issue 508)", () => {
    // The window of the test is 1024×768, and the box of the field 1920×1000: the field is rendered once before it
    // has a box to measure, and all that a round paints for a size was painted for that of the window first
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1920);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(1000);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(blank() as never);
    onTestFinished(() => void vi.restoreAllMocks());
    display(1);
    // A frame asks for the next one when it is drawn: the size of the canvas at each
    const drawn: number[][] = [];
    vi.stubGlobal("requestAnimationFrame", () => {
      const canvas = screen.getByRole("img", { name: "The playing field" }) as HTMLCanvasElement;
      return drawn.push([canvas.width, canvas.height]);
    });
    vi.stubGlobal("cancelAnimationFrame", () => {});
    render(<Field boxed field={createField([1, 2], createRandom(1))} players={[]} />);
    expect(drawn).toEqual([[1920, 1000]]);
  });

  it("is drawn at once when it covers the window, which needs no measuring", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(blank() as never);
    onTestFinished(() => void vi.restoreAllMocks());
    display(1);
    let frames = 0;
    vi.stubGlobal("requestAnimationFrame", () => ++frames);
    vi.stubGlobal("cancelAnimationFrame", () => {});
    render(<Field field={createField([1, 2], createRandom(1))} players={[]} />);
    const canvas = screen.getByRole("img", { name: "The playing field" }) as HTMLCanvasElement;
    expect([canvas.width, canvas.height, frames]).toEqual([window.innerWidth, window.innerHeight, 1]);
  });
});

describe("Extend to widescreen", () => {
  it("uses the same setting in the menu and the shortcut and keeps both edges targetable", () => {
    const wide = 2000;
    const high = 720;
    const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(wide);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(high);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const field = createField([1, 2], createRandom(1));
    const cavern = createField([1, 2], createRandom(1), 0, "none", {}, "large", DEFAULT_LAND, {
      sky: "cavern",
      ground: "earth",
      seed: 1
    });
    const onPoint = vi.fn();
    const round = (map: typeof field) => (
      <>
        <DeviceSettings />
        <WidescreenButton shortcut />
        <Field boxed extendToWidescreen field={map} players={[]} onPoint={onPoint} quality="ultra" />
      </>
    );
    display(1);
    setWidescreen(false);
    onTestFinished(() => {
      setWidescreen(false);
      vi.restoreAllMocks();
    });
    const { rerender } = render(round(field));
    const canvas = screen.getByRole<HTMLCanvasElement>("img", { name: "The playing field" });
    vi.spyOn(canvas, "getBoundingClientRect").mockImplementation(() => new DOMRect(0, 0, canvas.clientWidth, high));
    const [setting, shortcut] = screen.getAllByRole("button", { name: "Extend to widescreen" });
    expect(setting).toHaveAttribute("aria-pressed", "false");
    expect(canvas.width).toBe(wide);
    fireEvent.click(setting);
    expect(shortcut).toHaveAttribute("aria-pressed", "true");
    expect([canvas.width, canvas.height]).toEqual([field.width, field.height]);
    fireEvent.click(canvas, { clientX: 0, clientY: 0 });
    fireEvent.click(canvas, { clientX: wide, clientY: high });
    expect(onPoint.mock.calls).toEqual([[{ x: 0, y: 0 }], [{ x: field.width, y: field.height }]]);

    rerender(round(cavern));
    expect(canvas.width).toBe(wide);
    rerender(round(field));
    expect(canvas.width).toBe(field.width);
    width.mockReturnValue(960);
    fireEvent.resize(window);
    expect(canvas.width).toBe(960);
    width.mockReturnValue(wide);
    fireEvent.resize(window);
    expect(canvas.width).toBe(field.width);
    fireEvent.click(shortcut);
    expect(setting).toHaveAttribute("aria-pressed", "false");
    expect(canvas.width).toBe(wide);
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

  /**
   * What is written in a frame of a field as wide as told, with how large each text is on the page: in pixels of the
   * canvas, which has fewer of them than the device at a lower quality of the graphics (#413).
   */
  function written(width: number, ratio: number, teams: boolean, quality: QualityLevel = "ultra") {
    const drawnRatio = canvasRatio(ratio, width, (width * 9) / 16, qualityOf(quality));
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
          texts.set(text, (parseFloat(/([\d.]+)px/.exec(`${context.font}`)![1]) * scale) / drawnRatio),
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
        quality={quality}
      />
    );
    // What the next frame writes
    texts.clear();
    frame();
    cleanup();
    vi.restoreAllMocks();
    return texts;
  }

  it("are large enough to be read on a phone at every quality: the names, what is said, the wind and the power of the teams", () => {
    for (const [width, ratio, quality] of QUALITY_LEVELS.flatMap((quality) =>
      [
        [320, 2],
        [390, 3],
        [667, 3]
      ].map(([width, ratio]) => [width, ratio, quality] as const)
    )) {
      const texts = written(width, ratio, true, quality);
      expect([...texts.keys()]).toEqual(expect.arrayContaining([...names, "◀ Wind: 97", "3", "2"]));
      for (const [text, size] of texts) expect(size, `${text} at ${width}, ${quality}`).toBeGreaterThanOrEqual(9.99);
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

describe("The weapons in flight by the Bomb Icon (#374)", () => {
  const [at, ahead] = [
    { x: 400, y: 100 },
    { x: 700, y: 100 }
  ];

  /**
   * What is drawn of a missile and a tracer in flight: the radius of their dots, how many pictures at the missile,
   * and how many round marks of another colour are around them, as a trail was.
   */
  function drawn(bombIcon: "big" | "small" | "invisible") {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1280);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(720);
    onTestFinished(() => void vi.restoreAllMocks());
    let frame = () => {};
    vi.stubGlobal("requestAnimationFrame", (next: () => void) => ((frame = next), 1));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    vi.stubGlobal(
      "ImageData",
      class {
        data: Uint8ClampedArray;
        constructor(
          public width: number,
          public height: number
        ) {
          this.data = new Uint8ClampedArray(width * height * 4);
        }
      }
    );
    const dots: { x: number; radius: number }[] = [];
    let pictures = 0;
    let trail = 0;
    let place = { x: NaN, y: NaN };
    const context: Record<string | symbol, unknown> = {
      font: "",
      translate: (x: number, y: number) => (place = { x, y }),
      restore: () => (place = { x: NaN, y: NaN }),
      drawImage: () => {
        if (place.x === at.x && place.y === at.y) pictures++;
      },
      arc: (x: number, y: number, radius: number) => {
        if (context.fillStyle === "#fff" && [at.x, ahead.x].includes(x) && y === 100) dots.push({ x, radius });
        else if (Math.abs(y - 100) < 20 && x > at.x - 40 && x < ahead.x + 40) trail++;
      },
      getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
      measureText: () => ({ width: 10 }),
      createLinearGradient: () => ({ addColorStop: () => {} }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
      createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      getImageData: (_x: number, _y: number, w: number, h: number) => ({
        width: w,
        height: h,
        data: new Uint8ClampedArray(w * h * 4)
      })
    };
    const all = new Proxy(context, { get: (of, name) => (name in of ? of[name] : () => {}) });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(all as never);
    const shots = [
      { id: 1, owner: 0, weapon: "missile", ...at },
      { id: 2, owner: 0, weapon: "tracer", ...ahead }
    ];
    const action = { ...noAction(), shots, previous: shots, at: 0 };
    render(<Field field={{ ...createField([0, 1], createRandom(1)), bombIcon }} players={[]} action={action} />);
    dots.length = pictures = trail = 0;
    frame();
    cleanup();
    return { dots, pictures, trail };
  }

  it("are a picture by Big, where the tracer stays a light", () => {
    expect(drawn("big")).toEqual({ dots: [{ x: ahead.x, radius: 1.5 }], pictures: 1, trail: 0 });
  });

  it("are the small dot by Small, and nothing at all by Invisible", () => {
    const { dots, pictures, trail } = drawn("small");
    expect(pictures).toBe(0);
    expect(trail).toBe(0);
    expect(dots).toEqual([
      { x: at.x, radius: 1.5 },
      { x: ahead.x, radius: expect.any(Number) }
    ]);
    expect(drawn("invisible")).toEqual({ dots: [], pictures: 0, trail: 0 });
  });
});
