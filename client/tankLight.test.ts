import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LightAsked, LightMade } from "./tankLight.worker";

/** A canvas that remembers the pictures put on it, at a size of its own. */
function recorder(scale: number) {
  const images: { wide: number; high: number; at: number[] }[] = [];
  const context = {
    lineWidth: 1,
    strokeStyle: {},
    getTransform: () => ({ a: scale, b: 0, c: 0, d: scale, e: 0, f: 0 }),
    setTransform() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    clip() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    createImageData: (wide: number, high: number) => ({ data: new Uint8ClampedArray(wide * high * 4) }),
    putImageData() {},
    drawImage: (image: HTMLCanvasElement, ...at: number[]) =>
      void images.push({ wide: image.width, high: image.height, at })
  };
  return { context: context as unknown as CanvasRenderingContext2D, images };
}

/** A worker in the place of the real one: it keeps what it is asked, and answers when the test says so. */
class Beside {
  static all: Beside[] = [];
  asked: LightAsked[] = [];
  onmessage: ((event: { data: LightMade }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    Beside.all.push(this);
  }
  postMessage(order: LightAsked) {
    this.asked.push(order);
  }
  terminate() {}
  /** Shapes and lights all that was asked for, as the real worker does, and tells the page. */
  async answer() {
    const { lightOf } = await import("./tankLight.worker");
    for (const { key, order, scale } of this.asked.splice(0))
      this.onmessage?.({ data: { key, lit: lightOf(order, scale) } });
  }
}

beforeEach(() => {
  // The page decides once whether it has a worker: each test has a page of its own
  vi.resetModules();
  Beside.all = [];
  vi.stubGlobal("document", {
    createElement: () => ({ width: 0, height: 0, getContext: () => recorder(1).context })
  });
});
afterEach(() => void vi.unstubAllGlobals());

const FINE = Math.ceil(34 * 2.25);
const ROUGH = 34;

describe("the tanks, where they can be shaped and lit beside the page", () => {
  it("are all rough in a frame that may not wait, and fine once the worker has made them: no frame shapes one", async () => {
    vi.stubGlobal("Worker", Beside);
    const { drawTankBody } = await import("./tankPaint");
    const frame = () => {
      const canvas = recorder(2.25);
      const allowance = { left: 1 };
      for (const color of ["#3cb44b", "#e6194b"])
        drawTankBody(canvas.context, "car", 100, 100, color, 60, undefined, allowance);
      // The allowance is for what the page shapes and lights itself
      expect(allowance.left).toBe(1);
      return canvas.images;
    };
    const first = frame();
    expect(first.map(({ wide }) => wide)).toEqual([ROUGH, ROUGH]);
    // In the same place and at the same size as the fine ones
    expect(first.map(({ at }) => at[2])).toEqual([FINE, FINE]);
    const [worker] = Beside.all;
    // Asked for once, however many frames and colours need it
    frame();
    expect(worker.asked).toEqual([
      { key: "car|false|2.25", order: { of: "tank", type: "car", flipped: false }, scale: 2.25 }
    ]);
    await worker.answer();
    expect(frame().map(({ wide }) => wide)).toEqual([FINE, FINE]);
    expect(Beside.all).toHaveLength(1);
  });

  it("are the same pictures as the page makes itself", async () => {
    const { lightOf } = await import("./tankLight.worker");
    const { lightTank } = await import("./tankPaint");
    const { lightWreck } = await import("./wreckPaint");
    expect(lightOf({ of: "tank", type: "heavy", flipped: true }, 3.2)).toEqual(lightTank("heavy", true, 3.2));
    const wreck = { look: "open" as const, turret: false, plates: 3 };
    expect(lightOf({ of: "wreck", type: "tank", flipped: false, wreck, only: false }, 2)).toEqual(
      lightWreck("tank", false, wreck, false, 2)
    );
    expect(lightOf({ of: "wreck", type: "tank", flipped: false, wreck, only: true }, 2)).toEqual(
      lightWreck("tank", false, wreck, true, 2)
    );
  });

  it("are painted at once where no allowance is given, as a picture that is kept needs the fine one", async () => {
    vi.stubGlobal("Worker", Beside);
    const { drawTankBody } = await import("./tankPaint");
    const canvas = recorder(2.25);
    drawTankBody(canvas.context, "car", 100, 100, "#3cb44b", 60);
    expect(canvas.images.map(({ wide }) => wide)).toEqual([FINE]);
    expect(Beside.all).toHaveLength(0);
  });

  it("are shaped and lit by the page again, one in a frame, when the worker fails", async () => {
    vi.stubGlobal("Worker", Beside);
    const { drawTankBody } = await import("./tankPaint");
    const frame = () => {
      const canvas = recorder(2.25);
      const allowance = { left: 1 };
      for (const type of ["tank", "car"] as const)
        drawTankBody(canvas.context, type, 100, 100, "#3cb44b", 60, undefined, allowance);
      return canvas.images.map(({ wide }) => wide);
    };
    expect(frame()).toEqual([28, ROUGH]);
    Beside.all[0].onerror?.();
    expect(frame()).toEqual([63, ROUGH]);
    expect(frame()).toEqual([63, FINE]);
    expect(Beside.all).toHaveLength(1);
  });
});

describe("the wreck of a tank that is about to blow up, where it can be shaped and lit beside the page", () => {
  const wreck = { look: "open" as const, turret: false, plates: 6 };

  it("is asked for with its plates and its turret at once, painted when they are made, and not shaped in a frame", async () => {
    vi.stubGlobal("Worker", Beside);
    const { prepareWreck, drawWreck } = await import("./wreckPaint");
    const canvas = recorder(2.25);
    const allowance = { left: 1 };
    prepareWreck(canvas.context, "car", 120, "#3cb44b", wreck, allowance);
    const [worker] = Beside.all;
    expect(worker.asked.map(({ key }) => key)).toEqual([
      "wreck|car|true|open|false|6|false|2.25",
      "wreck|car|false|burnt|true|0|false|2.25",
      "wreck|car|true|burnt|true|0|true|2.25"
    ]);
    // Nothing is painted before it is made, and a second frame asks for nothing again
    prepareWreck(canvas.context, "car", 120, "#3cb44b", wreck, allowance);
    expect(worker.asked).toHaveLength(3);
    expect(allowance.left).toBe(1);

    await worker.answer();
    const made = vi.spyOn(document, "createElement");
    prepareWreck(canvas.context, "car", 120, "#3cb44b", wreck, allowance);
    // The three fine pictures, the wreck and the turret that are put together from them, and the wear of its barrel
    expect(made).toHaveBeenCalledTimes(6);
    expect(allowance.left).toBe(1);
    // Drawn from what is kept: nothing is painted when the tank blows up
    made.mockClear();
    drawWreck(canvas.context, "car", 100, 100, "#3cb44b", 120, wreck, { left: 0 });
    expect(made).not.toHaveBeenCalled();
  });

  it("is rough when it is drawn before it is made, and that picture is not kept in the place of the fine one", async () => {
    vi.stubGlobal("Worker", Beside);
    const { drawWreck } = await import("./wreckPaint");
    const draw = () => {
      const canvas = recorder(2.25);
      const kept = recorder(1);
      const pictures: { width: number }[] = [];
      vi.stubGlobal("document", {
        createElement: () => {
          const picture = { width: 0, height: 0, getContext: () => kept.context };
          pictures.push(picture);
          return picture;
        }
      });
      drawWreck(canvas.context, "car", 100, 100, "#3cb44b", 60, wreck, { left: 1 });
      // What the wreck with its barrels is put together from: a rough picture or a fine one
      return { from: kept.images.at(-1)?.wide, painted: pictures.length };
    };
    expect(draw().from).toBe(ROUGH);
    expect(draw().from).toBe(ROUGH);
    await Beside.all[0].answer();
    expect(draw().from).toBe(FINE);
    // And then it is kept
    expect(draw().painted).toBe(0);
  });
});
