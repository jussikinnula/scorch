import { afterEach, describe, expect, it, vi } from "vitest";

import type { PieceOrder, PiecePainted } from "./materialPicture";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** A worker that keeps the pieces it is asked for, and paints one when the test says so. */
class Beside {
  static made: Beside[] = [];
  orders: PieceOrder[] = [];
  onmessage: ((event: MessageEvent<PiecePainted>) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    Beside.made.push(this);
  }
  postMessage(order: PieceOrder) {
    this.orders.push(order);
  }
  paint(order: PieceOrder) {
    const pixels = new Uint8ClampedArray(order.wide * order.high * 4);
    this.onmessage?.({ data: { id: order.id, pixels } } as MessageEvent<PiecePainted>);
  }
}

/** The module anew, with a canvas that takes note of what is drawn on the picture, and a round that has a material. */
async function setUp() {
  vi.resetModules();
  Beside.made = [];
  vi.stubGlobal(
    "ImageData",
    class {
      constructor(
        public data: Uint8ClampedArray,
        public width: number,
        public height: number
      ) {}
    }
  );
  const calls: string[] = [];
  const context = {
    fillStyle: "",
    fillRect: (...at: number[]) => calls.push(`fill ${context.fillStyle} ${at.join(" ")}`),
    rect: (...at: number[]) => calls.push(`rect ${at.join(" ")}`),
    clip: (rule: string) => calls.push(`clip ${rule}`),
    drawImage: (_: unknown, ...at: number[]) => calls.push(`spread ${at.join(" ")}`),
    putImageData: (image: { width: number; height: number }, x: number, y: number) =>
      calls.push(`put ${image.width}x${image.height} at ${x} ${y}`),
    save: () => {},
    restore: () => {},
    beginPath: () => {}
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
  const { materialOf, materialPicture } = await import("./materialPicture");
  const seeds = Array.from({ length: 200 }, (_, seed) => ({ sky: "shaded" as const, ground: "earth" as const, seed }));
  const scenery = seeds.find((one) => materialOf(one))!;
  return { calls, scenery, color: materialOf(scenery)!.color, materialPicture };
}

describe("the picture of the ground in a material", () => {
  it("is in the flat colour of its dirt until a worker has painted it coarsely, which does not cover the fine pieces that came first (issue 508)", async () => {
    vi.stubGlobal("Worker", Beside);
    vi.stubGlobal("navigator", { hardwareConcurrency: 3 });
    const { calls, color, scenery, materialPicture } = await setUp();
    // 400×200 points, of which the coarse picture has a quarter: 200×100
    const picture = materialPicture(scenery, 400, 200, 1)!;
    expect(calls).toEqual([`fill ${color} 0 0 400 200`]);
    expect([picture.whole, picture.done, picture.version]).toEqual([false, false, 0]);
    // The first of what the workers paint is the whole ground, coarsely; the second worker has the first fine piece
    const [first, second] = Beside.made;
    expect(first.orders[0]).toMatchObject({ detail: 0.5, left: 0, top: 0, wide: 200, high: 100 });
    expect(second.orders[0]).toMatchObject({ detail: 1, left: 0, top: 0, wide: 256, high: 128 });

    calls.length = 0;
    second.paint(second.orders[0]);
    expect(calls).toEqual(["put 256x128 at 0 0"]);
    expect([picture.whole, picture.version]).toEqual([false, 1]);

    calls.length = 0;
    first.paint(first.orders[0]);
    expect(calls).toEqual([
      "put 200x100 at 0 0",
      "rect 0 0 400 200",
      "rect 0 0 256 128",
      "clip evenodd",
      "spread 0 0 400 200"
    ]);
    expect([picture.whole, picture.version]).toEqual([true, 2]);
  });

  it("is painted coarsely on the page at once where there are no workers", async () => {
    vi.stubGlobal("Worker", undefined);
    vi.stubGlobal("requestAnimationFrame", () => 1);
    const { calls, scenery, materialPicture } = await setUp();
    const picture = materialPicture(scenery, 400, 200, 1)!;
    expect(calls).toEqual(["put 200x100 at 0 0", "rect 0 0 400 200", "clip evenodd", "spread 0 0 400 200"]);
    expect(picture.whole).toBe(true);
  });

  it("is painted on the page, coarsely and then finely, when the workers fail", async () => {
    vi.stubGlobal("Worker", Beside);
    vi.stubGlobal("navigator", { hardwareConcurrency: 2 });
    const frames: (() => void)[] = [];
    vi.stubGlobal("requestAnimationFrame", (frame: () => void) => frames.push(frame));
    const { calls, scenery, materialPicture } = await setUp();
    const picture = materialPicture(scenery, 400, 200, 1)!;
    calls.length = 0;
    Beside.made[0].onerror?.();
    expect(calls).toEqual(["put 200x100 at 0 0", "rect 0 0 400 200", "clip evenodd", "spread 0 0 400 200"]);
    expect(picture.whole).toBe(true);
    expect(frames).toHaveLength(1);
  });
});
