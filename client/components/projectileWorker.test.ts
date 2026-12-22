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
const plain = WEAPONS.find(({ id }) => {
  const shape = shapeOf(id);
  return shape && !shape.flame && !shape.light && !shape.phases && !shape.tumbles;
})!.id;
const missile: ShotState = { id: 1, owner: 0, weapon: plain, x: 100, y: 100 };
const flight = (to: number) => ({ from: to, to, turned: 0, turning: 0, warhead: false });
const view = { at: 0, now: 100, scale: 2, size: 0.75, soft: false };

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

  it("are painted by the page where there is no worker", async () => {
    const { drawProjectile } = await import("./projectiles");
    expect(drawProjectile(context(), missile, flight(0), view)).toBe(true);
    expect(made).toHaveLength(1);
  });
});
