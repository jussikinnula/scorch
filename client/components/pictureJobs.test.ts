import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buffersOf, pictureOf } from "./picture.worker";
import {
  deferred,
  ordered,
  PictureAsked,
  PictureJob,
  PictureMade,
  picturesArrived,
  picturesIdle,
  picturesMissed,
  resetPictureJobs
} from "./pictureJobs";
import { moonPixels } from "./skyBodies";
import { snowCloudShape } from "./snowCloud";
import { drawStars, starPixels, starSize, starsOf } from "./stars";

/** A worker of the test: it keeps what it is asked for, and answers when the test says so. */
class Beside {
  static made: Beside[] = [];
  asked: PictureAsked[] = [];
  onmessage: ((event: MessageEvent<PictureMade>) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    Beside.made.push(this);
  }
  postMessage(asked: PictureAsked) {
    this.asked.push(asked);
  }
  /** Makes all that was asked for, as picture.worker.ts does, and tells the page. */
  answer() {
    for (const { key, job } of this.asked.splice(0))
      this.onmessage?.({ data: { key, made: pictureOf(job) } } as MessageEvent<PictureMade>);
  }
}

const cloud: PictureJob = { t: "snowCloud", seed: 5, across: 40 };
const onPage = () => snowCloudShape(5, 40);

beforeEach(() => {
  Beside.made = [];
  resetPictureJobs();
  vi.stubGlobal("Worker", Beside);
});
afterEach(() => vi.unstubAllGlobals());

describe("a picture that takes long to work out (issue 508)", () => {
  it("is made on the page at once for what does not say that it can wait", () => {
    expect(ordered("cloud", cloud, onPage)).toEqual(onPage());
    expect(Beside.made).toEqual([]);
    expect(picturesMissed()).toBe(0);
  });

  it("is made beside the page for what can wait, which is told that it is not ready and then gets it", () => {
    expect(deferred(() => ordered("cloud", cloud, onPage))).toBeNull();
    expect(deferred(() => ordered("cloud", cloud, onPage))).toBeNull();
    // Asked of the worker once, however many frames ask for it
    expect(Beside.made[0].asked).toEqual([{ key: "cloud", job: cloud }]);
    expect([picturesMissed(), picturesArrived(), picturesIdle()]).toEqual([2, 0, false]);

    Beside.made[0].answer();
    expect([picturesArrived(), picturesIdle()]).toEqual([1, true]);
    // The same as the page makes, and kept for the next that asks, whether it can wait or not
    expect(deferred(() => ordered("cloud", cloud, onPage))).toEqual(onPage());
    expect(ordered("cloud", cloud, () => null)).toEqual(onPage());
    expect(picturesMissed()).toBe(2);
  });

  it("is given once where it is not to be kept, as one as large as the screen", () => {
    deferred(() => ordered("cloud", cloud, onPage, false));
    Beside.made[0].answer();
    expect(deferred(() => ordered("cloud", cloud, onPage, false))).toEqual(onPage());
    expect(deferred(() => ordered("cloud", cloud, onPage, false))).toBeNull();
  });

  it("is made on the page where there is no worker, or the worker fails", () => {
    expect(deferred(() => ordered("cloud", cloud, onPage))).toBeNull();
    Beside.made[0].onerror?.();
    // What waited is told to draw again, and gets its picture from the page
    expect([picturesArrived(), picturesIdle()]).toEqual([1, true]);
    expect(deferred(() => ordered("cloud", cloud, onPage))).toEqual(onPage());

    resetPictureJobs();
    vi.stubGlobal("Worker", undefined);
    expect(deferred(() => ordered("cloud", cloud, onPage))).toEqual(onPage());
  });

  it("is the same from the worker as from the page, and its pixels are handed over without copying", () => {
    const phase = { lit: 0.6, waxing: true };
    const moon = pictureOf({ t: "moon", radius: 9, phase }) as ReturnType<typeof moonPixels>;
    expect(moon).toEqual(moonPixels(9, phase));
    expect(buffersOf(moon)).toEqual([moon.pixels.buffer]);
    const stars = pictureOf({ t: "stars", seed: 3, columns: 640, width: 64, height: 36, size: 1 });
    expect(stars).toEqual(starPixels(starsOf(3, 640), 64, 36, 1));
    const mountain = pictureOf({
      t: "mountain",
      kind: "snow",
      seed: 2,
      columns: 9,
      rows: 7,
      fine: 1,
      wide: 8,
      high: 6
    }) as { face: { data: Uint8ClampedArray }; relief: { data: Uint8ClampedArray } };
    expect(buffersOf(mountain)).toEqual([mountain.face.data.buffer, mountain.relief.data.buffer]);
  });
});

describe("the stars of a sky that can wait for them (issue 508)", () => {
  it("are left out, and the sky is dark, until they have been made beside the page", () => {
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
      drawImage: (_: unknown, ...at: number[]) => calls.push(`picture ${at.join(" ")}`)
    };
    const put = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ putImageData: put } as never);
    const draw = () => deferred(() => drawStars(context as never, 10, 20, 64, 36, 3, 1));

    draw();
    expect(calls).toEqual(["fill rgb(20, 20, 40) 10 20 64 36"]);
    expect(put).not.toHaveBeenCalled();

    Beside.made[0].answer();
    draw();
    expect(calls[1]).toBe("picture 10 20");
    expect(put.mock.calls[0][0].data).toEqual(starPixels(starsOf(3, (64 / 36) * 440), 64, 36, starSize(36, 1)));
    vi.restoreAllMocks();
  });
});
