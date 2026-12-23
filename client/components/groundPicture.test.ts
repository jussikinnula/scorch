import { afterEach, describe, expect, it, vi } from "vitest";

import { rgb, STONE_CELL, STONE_KINDS } from "./dirtTexture";
import { burntPixels, groundPainted, groundPicture, patchPixels, pictureScale, stonesOf } from "./groundPicture";
import { pictureOf } from "./picture.worker";
import { PictureAsked, PictureMade, resetPictureJobs } from "./pictureJobs";

afterEach(() => void vi.restoreAllMocks());

/** Canvases that take note of what they are asked to draw. */
function canvases() {
  const calls: string[] = [];
  const contextOf = () => ({
    createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
    putImageData: () => undefined,
    createPattern: () => ({}),
    createLinearGradient: () => ({ addColorStop: (_: number, color: string) => calls.push(color) }),
    fillRect: () => calls.push("fill"),
    drawImage: () => calls.push("draw")
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(contextOf as never);
  return calls;
}

const scenery = (seed: number, sky: "shaded" | "stars" | "cavern" = "shaded") => ({
  sky,
  ground: "earth" as const,
  seed
});

describe("the picture of the ground", () => {
  it("has a pixel to one of the screen, and no more than a 4K screen has", () => {
    canvases();
    const sizes = [1, 1.5, 3].map((scale) => groundPicture(scenery(1), "#9a6545", 320, 180, scale)!);
    expect(sizes.map(({ width, height }) => [width, height])).toEqual([
      [321, 181],
      [481, 271],
      [961, 541]
    ]);
    expect(pictureScale(1280, 720, 3)).toBe(3);
    expect(pictureScale(1280, 720, 6)).toBe(3);
    expect(pictureScale(640, 360, 6)).toBe(6);
  });

  it("is made once for a round and a size, and again under another sky, as its light is another", () => {
    const calls = canvases();
    const first = groundPicture(scenery(2), "#9a6545", 160, 90, 1);
    expect(calls).toContain("draw");
    const made = calls.length;
    expect(groundPicture(scenery(2), "#9a6545", 160, 90, 1)).toBe(first);
    expect(calls).toHaveLength(made);
    expect(groundPicture(scenery(2, "stars"), "#9a6545", 160, 90, 1)).not.toBe(first);
    expect(groundPicture(scenery(2), "#9a6545", 160, 90, 2)).not.toBe(first);
  });

  it("has the light of the sky on every ground, the ice too", () => {
    const lit = (mountain?: "rock" | "ice" | "snow") => {
      const calls = canvases();
      groundPicture({ ...scenery(4), mountain }, "#9a6545", 160, 90, 1);
      return calls.some((call) => call.startsWith("rgb"));
    };
    expect([lit(), lit("rock"), lit("snow"), lit("ice")]).toEqual([true, true, true, true]);
  });

  it("has fewer stones in the Cavern, where all dirt is soft", () => {
    const stones = (sky: "shaded" | "cavern") => {
      const calls = canvases();
      groundPicture(scenery(5, sky), "#9a6545", 640, 360, 1);
      return calls.filter((call) => call === "draw").length;
    };
    expect(stones("cavern")).toBeLessThan(0.75 * stones("shaded"));
  });

  it("is not drawn where there is no canvas to draw on: the field then has its flat colour", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    expect(groundPicture(scenery(3), "#9a6545", 160, 90, 1)).toBeNull();
  });
});

describe("the patches of light and dark", () => {
  it("are soft, as much light as dark, and the same for a place on a field of any size", () => {
    const base = rgb("#9a6545");
    const { width, height, data } = patchPixels(base, 1280, 720, 5, 0.08);
    const tones = Array.from({ length: width * height }, (_, at) => {
      const alpha = data[at * 4 + 3] / 255;
      return data[at * 4] ? alpha * 0.6 : -alpha;
    });
    expect(Math.abs(tones.reduce((sum, tone) => sum + tone, 0) / tones.length)).toBeLessThan(0.02);
    expect(Math.max(...tones.map(Math.abs))).toBeLessThan(0.16);
    // Softly from one to the next
    for (let at = 1; at < width; at++) expect(Math.abs(tones[at] - tones[at - 1])).toBeLessThan(0.06);
    const small = patchPixels(base, 640, 360, 5, 0.08);
    for (let y = 0; y < small.height; y++)
      for (let x = 0; x < small.width; x++)
        expect(small.data[(y * small.width + x) * 4 + 3]).toBe(data[(y * width + x) * 4 + 3]);
  });
});

describe("the stones", () => {
  it("lie in as many of the squares as they should, each inside its square", () => {
    const stones = stonesOf(4, 1280, 720, 0.28);
    const squares = Math.ceil(1280 / STONE_CELL) * Math.ceil(720 / STONE_CELL);
    expect(stones.length / squares).toBeGreaterThan(0.25);
    expect(stones.length / squares).toBeLessThan(0.31);
    expect(new Set(stones.map(({ kind }) => kind)).size).toBe(STONE_KINDS);
    expect(new Set(stones.map(({ x, y }) => `${Math.floor(x / STONE_CELL)} ${Math.floor(y / STONE_CELL)}`)).size).toBe(
      stones.length
    );
  });
});

describe("the shadow of burnt dirt", () => {
  it("is where the marks are and a little over their tops, as dark as the pixel it is of", () => {
    const burnt = [[], [5, 8], []];
    const { data } = burntPixels(burnt, 3, 10, (_x, _y, depth) => (depth === 0 ? 0.8 : 0.4));
    const column = (x: number) => Array.from({ length: 10 }, (_, y) => data[(y * 3 + x) * 4 + 3]);
    expect(column(0)).toEqual(new Array(10).fill(0));
    expect(column(1)).toEqual([0, 0, 0, 204, 204, 204, 102, 102, 0, 0]);
  });
});

describe("the picture of a mountain (issue 508)", () => {
  /** A worker that keeps what it is asked for, and makes it when the test says so. */
  class Beside {
    static made: Beside[] = [];
    asked: PictureAsked[] = [];
    onmessage: ((event: MessageEvent<PictureMade>) => void) | null = null;
    constructor() {
      Beside.made.push(this);
    }
    postMessage(asked: PictureAsked) {
      this.asked.push(asked);
    }
    answer() {
      for (const { key, job } of this.asked.splice(0))
        this.onmessage?.({ data: { key, made: pictureOf(job) } } as MessageEvent<PictureMade>);
    }
  }
  const mountain = { sky: "shaded" as const, ground: "earth" as const, mountain: "snow" as const, seed: 4 };

  it("is in the flat colour of its dirt until its face has been made beside the page, and is then painted once", () => {
    resetPictureJobs();
    vi.stubGlobal("Worker", Beside);
    const calls: string[] = [];
    const contextOf = () => {
      const context = {
        fillStyle: "" as unknown,
        clearRect: () => calls.push("clear"),
        createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
        putImageData: () => undefined,
        createPattern: () => ({}),
        createLinearGradient: () => ({ addColorStop: () => undefined }),
        fillRect: () => calls.push(typeof context.fillStyle === "string" ? `fill ${context.fillStyle}` : "pattern"),
        drawImage: () => calls.push("draw")
      };
      return context;
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(contextOf as never);
    const before = groundPainted();
    const picture = groundPicture(mountain, "#c8c8d0", 64, 36, 1);
    expect(calls[0]).toBe("fill #c8c8d0");
    expect(calls).not.toContain("draw");
    // The same picture for the frames that follow, and nothing new to draw until the worker has answered
    expect(groundPicture(mountain, "#c8c8d0", 64, 36, 1)).toBe(picture);
    expect(groundPainted()).toBe(before);
    expect(Beside.made[0].asked).toHaveLength(1);

    calls.length = 0;
    Beside.made[0].answer();
    expect(groundPainted()).toBe(before + 1);
    // Its face spread over it and its relief as a pattern, on a cleared canvas
    expect(calls.slice(0, 3)).toEqual(["clear", "draw", "pattern"]);
    expect(groundPainted()).toBe(before + 1);
    vi.unstubAllGlobals();
    resetPictureJobs();
  });

  it("is painted at once where there is no worker", () => {
    resetPictureJobs();
    vi.stubGlobal("Worker", undefined);
    const calls = canvases();
    const before = groundPainted();
    groundPicture({ ...mountain, seed: 5 }, "#c8c8d0", 64, 36, 1);
    expect(calls.slice(0, 2)).toEqual(["draw", "fill"]);
    expect(groundPainted()).toBe(before);
    vi.unstubAllGlobals();
  });
});
