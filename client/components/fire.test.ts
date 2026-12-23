import { afterEach, describe, expect, it, vi } from "vitest";

import { ballTime, drawBlast, lingerOf } from "./blasts";
import { EMBERS_LINGER, FILM_SIZES, filmOf, filmTime, meltInto, picturesFor, prepareFilms, WISP_LINGER } from "./fire";
import { FILMS, FRAMES, Picture, Rgb } from "./fireFilm";

const at = 1000;
const missile = { x: 300, y: 400, radius: 40, weapon: "missile", at };
const bomb = { x: 300, y: 400, radius: 40, weapon: "funky-bomb", part: 2, at };
const nuke = { x: 300, y: 400, radius: 150, weapon: "nuke", at };
const SMOKE: Rgb = [90, 84, 80];

/** A canvas that only writes down what is drawn on it. */
function recorder() {
  const calls: string[] = [];
  const write =
    (name: string) =>
    (...values: unknown[]) =>
      void calls.push([name, ...values.filter((value) => typeof value === "number")].join(" "));
  const context = new Proxy({} as Record<string, unknown>, {
    get: (kept, name: string) => kept[name] ?? write(name),
    set: (kept, name: string, value) => {
      kept[name] = value;
      return true;
    }
  });
  return { context: context as unknown as CanvasRenderingContext2D, calls };
}

describe("the explosions of fire (issue 301)", () => {
  it("are the same on every screen, differ from place to place, and are over in time", () => {
    for (const explosion of [missile, bomb, nuke]) {
      const draw = (time: number, x = explosion.x) => {
        const { context, calls } = recorder();
        expect(drawBlast(context, { ...explosion, x }, at + time, "normal", 1, false)).toBe(true);
        return calls;
      };
      const turned = (calls: string[]) => calls.filter((call) => call.startsWith("rotate"));
      expect(draw(200)).toEqual(draw(200));
      expect(turned(draw(200))).not.toEqual(turned(draw(200, 310)));
      expect(draw(ballTime(explosion, "normal") + lingerOf(explosion, "normal"))).toEqual([]);
    }
    expect(EMBERS_LINGER).toBeLessThan(WISP_LINGER);
  });

  it("show less of the film, and not its hottest, when less motion is asked for", () => {
    expect(filmTime(0, false)).toBe(0);
    expect(filmTime(1, false)).toBe(1);
    expect(filmTime(0, true)).toBeGreaterThan(0.2);
    expect(filmTime(1, true)).toBe(1);
  });

  it("give the bombs of a Funky Bomb the four hues in turn, each with a film of its own", () => {
    expect([0, 1, 2, 3, 4].map((part) => filmOf("funky", 0.3, part).hue)).toEqual([0, 1, 2, 3, 0]);
    for (const seed of [0, 0.3, 0.99]) {
      expect(filmOf("funky", seed, 1)).toEqual(filmOf("funky", 0.5, 1));
      expect(filmOf("plain", seed, 3).hue).toBe(0);
      expect(filmOf("plain", seed, 3).film).toBeLessThan(FILMS);
    }
  });
});

describe("a picture melted into the next one", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("has a canvas of its own for each ball of a frame, so that none is painted on while it waits to be shown (issue 508)", () => {
    const frame = Array.from({ length: 32 }, () => meltInto(176));
    expect(new Set(frame).size).toBe(32);
    expect(frame.every((canvas) => canvas.width === 176 && canvas.height === 176)).toBe(true);
    // The next frame uses the same ones again, in the same order: no more are made
    expect(Array.from({ length: 32 }, () => meltInto(176))).toEqual(frame);
    // Those of another size are others
    const large = meltInto(288);
    expect(large.width).toBe(288);
    expect(frame).not.toContain(large);
  });

  /** A canvas that keeps how opaque its pixels are, from 0 to 255, as a browser does. */
  class Opacity {
    width = 0;
    height = 0;
    pixels = new Float64Array(0);
    globalAlpha = 1;
    globalCompositeOperation = "source-over";
    getContext = () => this;
    putImageData(image: { data: Uint8ClampedArray }) {
      this.pixels = Float64Array.from({ length: this.width * this.height }, (_, i) => image.data[4 * i + 3]);
    }
    drawImage(from: Opacity) {
      const before = this.pixels;
      this.pixels = from.pixels.map((pixel, i) => {
        const added = Math.round(pixel * this.globalAlpha);
        if (this.globalCompositeOperation === "copy") return added;
        const under = before[i] ?? 0;
        if (this.globalCompositeOperation === "lighter") return Math.min(255, under + added);
        return Math.round(added + under * (1 - added / 255));
      });
    }
  }

  it("is as opaque just before the picture changes as just after, and solid where both are (issue 372)", async () => {
    vi.resetModules();
    vi.stubGlobal(
      "ImageData",
      class {
        constructor(readonly data: Uint8ClampedArray) {}
      }
    );
    vi.stubGlobal("document", { createElement: () => new Opacity() });
    const { drawFire } = await import("./fire");
    for (const kind of ["nuke", "plain", "funky"] as const) {
      /** The opacity of the ball at a place in its film, counted in pictures. */
      const at = (picture: number) => {
        let drawn = new Float64Array(0);
        const context = new Proxy({} as Record<string, unknown>, {
          get: (kept, name: string) =>
            name === "drawImage" ? (image: Opacity) => (drawn = image.pixels.slice()) : (kept[name] ?? (() => {}))
        });
        const ball = { x: 0, y: 0, radius: 40, full: 40, margin: 0, age: picture / (FRAMES - 1), seed: 0.3, part: 0 };
        drawFire(context as unknown as CanvasRenderingContext2D, kind, ball, 1, false, SMOKE);
        return drawn;
      };
      for (let picture = 10; picture < FRAMES; picture++) {
        const [whole, before, after] = [picture - 1, picture - 0.001, picture].map((place) => at(place + 1e-9));
        const jump = Math.max(...before.map((pixel, i) => Math.abs(pixel - after[i])));
        expect([kind, picture, jump <= 2]).toEqual([kind, picture, true]);
        // The solid part stays solid between the two: no sky of the crater through it
        const between = at(picture - 0.37);
        expect(between.some((pixel, i) => whole[i] === 255 && after[i] === 255 && pixel < 255)).toBe(false);
      }
    }
  });
});

describe("the pictures that are made ahead of time", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("are those that the explosions are drawn from, each once, as fine as the screen needs", () => {
    const pictures = picturesFor(
      [
        { kind: "plain", radius: 40 },
        { kind: "plain", radius: 41 },
        { kind: "funky", radius: 40 }
      ],
      SMOKE,
      1
    );
    expect(pictures).toHaveLength(FILMS * FRAMES + 4 * FRAMES);
    for (let part = 0; part < 4; part++) {
      const { hue, film } = filmOf("funky", 0.5, part);
      expect(pictures.filter((each) => each.kind === "funky" && each.hue === hue && each.film === film)).toHaveLength(
        FRAMES
      );
    }
    const sizeAt = (scale: number) => picturesFor([{ kind: "plain", radius: 40 }], SMOKE, scale)[0].size;
    expect([0.5, 2, 9].map(sizeAt)).toEqual(FILM_SIZES);
  });

  it("are made by a worker, which is stopped when they are done or when others are needed", () => {
    const workers: FakeWorker[] = [];
    class FakeWorker {
      asked: Picture[] = [];
      stopped = false;
      onmessage: (event: { data: unknown }) => void = () => {};
      constructor() {
        workers.push(this);
      }
      postMessage(pictures: Picture[]) {
        this.asked = pictures;
      }
      terminate() {
        this.stopped = true;
      }
    }
    vi.stubGlobal("Worker", FakeWorker);
    const balls = [{ kind: "nuke" as const, radius: 150 }];
    const stop = prepareFilms(balls, SMOKE, 1);
    expect(workers[0].asked).toHaveLength(FILMS * FRAMES);
    stop();
    expect(workers[0].stopped).toBe(true);

    prepareFilms(balls, SMOKE, 1);
    for (const picture of workers[1].asked)
      workers[1].onmessage({ data: { picture, pixels: new Uint8ClampedArray(4) } });
    expect(workers[1].stopped).toBe(true);
    // They are there now: nothing is made again until the sky is another
    prepareFilms(balls, SMOKE, 1);
    expect(workers).toHaveLength(2);
    prepareFilms(balls, [40, 40, 60], 1);
    expect(workers[2].asked).toHaveLength(FILMS * FRAMES);
    // Those of the sky before were let go
    prepareFilms(balls, SMOKE, 1);
    expect(workers[3].asked).toHaveLength(FILMS * FRAMES);
  });

  it("are kept for each view of the field: a close-up has those of its own scale beside those of the field", () => {
    const workers: FakeWorker[] = [];
    class FakeWorker {
      asked: Picture[] = [];
      onmessage: (event: { data: unknown }) => void = () => {};
      constructor() {
        workers.push(this);
      }
      postMessage(pictures: Picture[]) {
        this.asked = pictures;
      }
      terminate() {}
    }
    vi.stubGlobal("Worker", FakeWorker);
    const balls = [{ kind: "plain" as const, radius: 40 }];
    const make = (worker: FakeWorker) =>
      worker.asked.forEach((picture) => worker.onmessage({ data: { picture, pixels: new Uint8ClampedArray(4) } }));
    // The field of a phone held upright, and its close-up, which is several times as large (issue 504)
    prepareFilms(balls, SMOKE, 0.5, "field");
    const stopNear = prepareFilms(balls, SMOKE, 3, "close-up");
    expect(workers[0].asked.every((picture) => picture.size === FILM_SIZES[0])).toBe(true);
    expect(workers[1].asked.every((picture) => picture.size === FILM_SIZES[2])).toBe(true);
    workers.forEach(make);
    // Neither put out those of the other: nothing is left to make for either
    prepareFilms(balls, SMOKE, 0.5, "field");
    prepareFilms(balls, SMOKE, 3, "close-up");
    expect(workers).toHaveLength(2);
    // Those of a view that is gone are let go when the other asks again
    stopNear();
    prepareFilms(balls, SMOKE, 0.5, "field");
    prepareFilms(balls, SMOKE, 3, "close-up");
    expect(workers).toHaveLength(3);
    expect(workers[2].asked).toHaveLength(FILMS * FRAMES);
  });

  it("are left to be made when they are drawn where there is no worker", () => {
    vi.stubGlobal("Worker", undefined);
    expect(() => prepareFilms([{ kind: "plain", radius: 20 }], SMOKE, 1)()).not.toThrow();
  });
});
