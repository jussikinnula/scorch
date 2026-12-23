import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ShotState } from "../../shared/protocol";
import { WEAPONS } from "../../shared/weapons";
import { shapeOf } from "../projectileShapes";
import type { ShapeAsked, ShapePainted } from "./projectile.worker";

/** A worker in the place of the real one: it keeps what it is asked, and answers when the test says so. */
class Beside {
  static all: Beside[] = [];
  asked: ShapeAsked[] = [];
  onmessage: ((event: { data: ShapePainted }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    Beside.all.push(this);
  }
  postMessage(order: ShapeAsked) {
    this.asked.push(order);
  }
  terminate() {}
  async answer() {
    const { paintAll } = await import("./projectile.worker");
    for (const order of this.asked.splice(0)) paintAll(order, (data) => this.onmessage?.({ data }));
  }
}

/** The pixels of the pictures that were put on canvases, in the order they were made. */
let made: Uint8ClampedArray[] = [];

beforeEach(() => {
  // The page decides once whether it has a worker: each test has a page of its own
  vi.resetModules();
  Beside.all = [];
  made = [];
  vi.stubGlobal(
    "ImageData",
    class {
      data: Uint8ClampedArray;
      constructor(wide: number, high: number) {
        this.data = new Uint8ClampedArray(wide * high * 4);
      }
    }
  );
  vi.stubGlobal("document", {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({ putImageData: (image: { data: Uint8ClampedArray }) => void made.push(image.data) })
    })
  });
});
afterEach(() => void vi.unstubAllGlobals());

const context = () =>
  new Proxy({} as Record<string, unknown>, {
    get: (kept, name: string) => kept[name] ?? (() => {}),
    set: (kept, name: string, value) => ((kept[name] = value), true)
  }) as unknown as CanvasRenderingContext2D;
// A weapon whose projectile is its picture alone: no flame or light of its own, and it points the way it flies
const plains = WEAPONS.filter(({ id }) => {
  const shape = shapeOf(id);
  return shape && !shape.flame && !shape.light && !shape.phases && !shape.tumbles;
}).map(({ id }) => id);
const [plain, ...rest] = plains;
const missile: ShotState = { id: 1, owner: 0, weapon: plain, x: 100, y: 100 };
const flight = (to: number) => ({ from: to, to, turned: 0, turning: 0, warhead: false });
const view = { at: 0, now: 100, scale: 2, size: 0.75, soft: false };
/** The time a test of a long game may take, in ms: it paints more pictures than are kept, some 2700 of them. */
const LONG = 30_000;
/** The frames of a long game: other weapons at other sizes in every direction, each a picture of its own. */
function* others(ways: number, wayAngle: (index: number) => number) {
  for (let size = 1; ; size++)
    for (const weapon of rest)
      for (let way = 0; way < ways; way++)
        yield [{ ...missile, id: 2, weapon }, flight(wayAngle(way)), { ...view, scale: (size + 1) / 3 }] as const;
}

describe("the pictures of a projectile, where they can be painted beside the page", () => {
  it("are asked for once for a shape and a size, in every direction, and then only put on a canvas", async () => {
    vi.stubGlobal("Worker", Beside);
    const { drawProjectile, paintShape, WAYS, wayAngle } = await import("./projectiles");
    // The first frame cannot wait: the page paints the one picture it needs
    expect(drawProjectile(context(), missile, flight(0), view)).toBe(true);
    const [worker] = Beside.all;
    expect(worker.asked).toEqual([{ key: `${plain}|whole`, weapon: plain, kind: "whole", scale: 1.5 }]);
    expect(made).toHaveLength(1);

    await worker.answer();
    // All the directions were painted beside the page; the page has still put only one on a canvas
    expect(made).toHaveLength(1);
    const turned = wayAngle(7);
    drawProjectile(context(), missile, flight(turned), view);
    drawProjectile(context(), { ...missile, id: 2 }, flight(turned), view);
    expect(worker.asked).toHaveLength(0);
    expect(made).toHaveLength(2);
    // The same pixels as the page paints itself
    expect(made[1]).toEqual(paintShape(shapeOf(plain)!, turned, 0, 1.5).values);
    // And nothing was painted for a direction that no projectile has pointed in
    expect(WAYS).toBeGreaterThan(2);
  });

  it("are painted by the page as before when the worker has not made them yet, or fails", async () => {
    vi.stubGlobal("Worker", Beside);
    const { drawProjectile, paintShape, wayAngle } = await import("./projectiles");
    drawProjectile(context(), missile, flight(0), view);
    Beside.all[0].onerror?.();
    drawProjectile(context(), missile, flight(wayAngle(5)), view);
    expect(made).toHaveLength(2);
    expect(made[1]).toEqual(paintShape(shapeOf(plain)!, wayAngle(5), 0, 1.5).values);
  });

  it(
    "are let go one at a time in a long game, and never the one in flight (issue 511)",
    async () => {
      const { drawProjectile, WAYS, wayAngle } = await import("./projectiles");
      drawProjectile(context(), missile, flight(0), view);
      expect(made).toHaveLength(1);
      // More pictures than are kept, of other sizes, while the first projectile flies on as it was
      let again = 0;
      for (const [shot, way, seen] of others(WAYS, wayAngle)) {
        drawProjectile(context(), shot, way, seen);
        const before = made.length;
        drawProjectile(context(), missile, flight(0), view);
        again += made.length - before;
        if (made.length > 2700) break;
      }
      // Its picture was not made anew, as it would be had they all been let go when they were too many
      expect(again).toBe(0);
    },
    LONG
  );

  it(
    "are asked for again when a picture that was let go is needed",
    async () => {
      vi.stubGlobal("Worker", Beside);
      const { drawProjectile, WAYS, wayAngle } = await import("./projectiles");
      drawProjectile(context(), missile, flight(0), view);
      const [worker] = Beside.all;
      await worker.answer();
      // A long while of other pictures, which the page paints as the worker does not answer
      for (const [shot, way, seen] of others(WAYS, wayAngle)) {
        drawProjectile(context(), shot, way, seen);
        if (made.length > 2700) break;
      }
      worker.asked = [];
      const before = made.length;
      // The first is no longer kept: the page paints it now, and the frame after has its shape painted beside the page
      drawProjectile(context(), missile, flight(0), view);
      expect(made).toHaveLength(before + 1);
      expect(worker.asked).toHaveLength(0);
      drawProjectile(context(), missile, flight(0), view);
      expect(worker.asked).toEqual([{ key: `${plain}|whole`, weapon: plain, kind: "whole", scale: 1.5 }]);
      // Once, however many frames pass before the worker answers
      drawProjectile(context(), missile, flight(wayAngle(3)), view);
      expect(worker.asked).toHaveLength(1);
    },
    LONG
  );

  it("are stood in for by a coarse one on a large screen until the worker has made them (issue 508)", async () => {
    vi.stubGlobal("Worker", Beside);
    const { drawProjectile, paintShape, roughScale, wayAngle } = await import("./projectiles");
    // A 4K screen: a pixel of the field is three of the picture
    const large = { ...view, scale: 4 };
    expect(roughScale(3)).toBe(1);
    expect(drawProjectile(context(), missile, flight(0), large)).toBe(true);
    const [worker] = Beside.all;
    expect(worker.asked).toEqual([{ key: `${plain}|whole`, weapon: plain, kind: "whole", scale: 3 }]);
    // The page painted a ninth of the pixels, not the picture in full
    const full = paintShape(shapeOf(plain)!, 0, 0, 3).values;
    expect(made).toHaveLength(1);
    expect(made[0]).toEqual(paintShape(shapeOf(plain)!, 0, 0, 1, 2).values);
    expect(made[0].length).toBeLessThan(full.length / 4);
    // The same frame again, and another shot the same way: the stand-in is painted once
    drawProjectile(context(), { ...missile, id: 2 }, flight(0), large);
    expect(made).toHaveLength(1);

    await worker.answer();
    // From then on the pictures are those of the worker, in full
    drawProjectile(context(), missile, flight(0), large);
    drawProjectile(context(), missile, flight(wayAngle(9)), large);
    expect(made).toHaveLength(3);
    expect(made[1]).toEqual(full);
    expect(made[2]).toEqual(paintShape(shapeOf(plain)!, wayAngle(9), 0, 3).values);
    expect(worker.asked).toHaveLength(0);
  });

  it("are painted in full by the page on a large screen too when the worker fails, or there is none", async () => {
    vi.stubGlobal("Worker", Beside);
    const { drawProjectile, paintShape, wayAngle } = await import("./projectiles");
    const large = { ...view, scale: 4 };
    drawProjectile(context(), missile, flight(0), large);
    Beside.all[0].onerror?.();
    drawProjectile(context(), missile, flight(wayAngle(5)), large);
    expect(made[1]).toEqual(paintShape(shapeOf(plain)!, wayAngle(5), 0, 3).values);
    // And the one that was stood in for is painted in full now
    drawProjectile(context(), missile, flight(0), large);
    expect(made[2]).toEqual(paintShape(shapeOf(plain)!, 0, 0, 3).values);
  });

  it("are not stood in for where the pictures are small: the page paints the one it needs", async () => {
    vi.stubGlobal("Worker", Beside);
    const { drawProjectile, paintShape, roughScale } = await import("./projectiles");
    expect(roughScale(1.5)).toBe(1.5);
    drawProjectile(context(), missile, flight(0), view);
    expect(made[0]).toEqual(paintShape(shapeOf(plain)!, 0, 0, 1.5).values);
  });

  it("are painted by the page where there is no worker", async () => {
    const { drawProjectile } = await import("./projectiles");
    expect(drawProjectile(context(), missile, flight(0), view)).toBe(true);
    expect(made).toHaveLength(1);
  });
});
