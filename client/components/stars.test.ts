import { afterEach, describe, expect, it, vi } from "vitest";

import { drawScenery } from "./Scenery";
import { hasMoon } from "./skyBodies";
import { STAR_DENSITY, Star, drawStars, starPixels, starSize, starsOf } from "./stars";

/** The width of the field in pixels of the original. */
const COLUMNS = 635;
const NIGHT = [0x14, 0x14, 0x28];

/** How many pixels of a sky are lit, and the middle of their light in parts of its width and height. */
function lit(pixels: Uint8ClampedArray, width: number, height: number) {
  let [count, light, x, y] = [0, 0, 0, 0];
  for (let i = 0; i < width * height; i++) {
    const more = pixels[i * 4] - NIGHT[0];
    if (more <= 0) continue;
    count++;
    light += more;
    x += more * ((i % width) + 0.5);
    y += more * (Math.floor(i / width) + 0.5);
  }
  return { count, x: x / light / width, y: y / light / height };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the stars", () => {
  it("are as dense as in the original: 35 in a thousand pixels at the top, about a quarter of that at the bottom", () => {
    const band = (from: number, to: number) => {
      let count = 0;
      for (let seed = 0; seed < 20; seed++)
        count += starsOf(seed, COLUMNS).filter(({ y }) => y >= from && y < to).length;
      return count / (20 * COLUMNS * 440 * (to - from));
    };
    expect(STAR_DENSITY).toBe(0.035);
    expect(band(0, 0.05)).toBeGreaterThan(0.032);
    expect(band(0, 0.05)).toBeLessThan(0.037);
    expect(band(0.95, 1)).toBeGreaterThan(0.008);
    expect(band(0.95, 1)).toBeLessThan(0.011);
  });

  it("are other stars in another round", () => {
    expect(starsOf(1, COLUMNS)).toEqual(starsOf(1, COLUMNS));
    expect(starsOf(1, COLUMNS)).not.toEqual(starsOf(2, COLUMNS));
  });

  it("are drawn by the sky of a round, the same ones at the same places on a screen of any size", () => {
    let seed = 1;
    while (hasMoon(seed)) seed++;
    const skies: { width: number; height: number; data: Uint8ClampedArray }[] = [];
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
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      putImageData: (image: (typeof skies)[number]) => skies.push(image)
    } as unknown as null);
    const drawn = vi.fn();
    const context = { fillRect() {}, drawImage: drawn } as unknown as CanvasRenderingContext2D;
    const sizes = [1, 2.5, 4].map((scale) => [COLUMNS * scale, 440 * scale]);
    for (const [width, height] of sizes)
      drawScenery(context, 10.4, 0, width, height, { sky: "stars", ground: "earth", seed });
    // On whole pixels, so that the points are not smeared
    expect(drawn.mock.calls.map(([, x, y]) => [x, y])).toEqual(sizes.map(() => [10, 0]));

    const bright = starsOf(seed, COLUMNS).filter(({ light }) => light > 0.9);
    expect(bright.length).toBeGreaterThan(100);
    for (const { width, height, data } of skies)
      for (const { x, y } of bright) {
        const at = Math.min(height - 1, Math.floor(y * height)) * width + Math.min(width - 1, Math.floor(x * width));
        expect(data[at * 4]).toBeGreaterThan(NIGHT[0] + 40);
      }
  });

  it("are finer on the small field of a phone, so that they light no more of the sky than on a laptop", () => {
    let pixels = new Uint8ClampedArray();
    vi.stubGlobal(
      "ImageData",
      class {
        constructor(data: Uint8ClampedArray<ArrayBuffer>) {
          pixels = data;
        }
      }
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ putImageData() {} } as unknown as null);
    const context = { drawImage() {} } as unknown as CanvasRenderingContext2D;
    /** The share of the sky that is clearly lit, on a field of a size in pixels of the page. */
    const share = (width: number, height: number, ratio: number) => {
      drawStars(context, 0, 0, width * ratio, height * ratio, 7, ratio);
      let bright = 0;
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > 100) bright++;
      return bright / (pixels.length / 4);
    };
    const laptop = share(1280, 720, 1);
    expect(laptop).toBeGreaterThan(0.005);
    // Held upright and sideways: still a sky full of stars, but not one that is heavy with them
    for (const [width, height] of [
      [409, 230],
      [668, 376]
    ]) {
      expect(share(width, height, 3)).toBeGreaterThan(laptop / 2);
      expect(share(width, height, 3)).toBeLessThan(laptop * 2);
    }
  });

  it("have their full size on a laptop and on anything larger", () => {
    for (const height of [620, 720, 1080, 2160]) expect(starSize(height, 1)).toBe(1);
    expect(starSize(1440, 2)).toBe(2);
    expect(starSize(230 * 3, 3)).toBeLessThan(0.5 * 3);
  });

  it("do not grow with the field, only with the density of the display", () => {
    const star = (light: number): Star[] => [{ x: 0.5, y: 0.5, light, tint: 0.5 }];
    const size = (light: number, scale: number, ratio = 1) => {
      const [width, height] = [100 * scale + 1, 60 * scale + 1];
      return lit(starPixels(star(light), width, height, ratio), width, height);
    };
    for (const light of [0.3, 0.7, 1]) {
      const small = size(light, 1);
      expect(small.count).toBeGreaterThan(0);
      for (const scale of [2, 5]) expect(size(light, scale).count).toBe(small.count);
      expect(small.x).toBeCloseTo(0.5, 5);
      expect(small.y).toBeCloseTo(0.5, 5);
    }
    // Twice the pixels to a pixel of the page: about four times the pixels of a bright star
    expect(size(1, 2, 2).count / size(1, 2).count).toBeGreaterThan(3);
    expect(size(1, 2, 2).count / size(1, 2).count).toBeLessThan(5);
    // A bright star is larger than a faint one
    expect(size(1, 1).count).toBeGreaterThan(2 * size(0.3, 1).count);
  });

  it("are soft points: brightest in the middle, fading into the night, some bluish and some warm", () => {
    const row = (tint: number) => {
      const pixels = starPixels([{ x: 0.5, y: 0.5, light: 1, tint }], 41, 41, 3);
      return Array.from({ length: 21 }, (_, i) => [
        ...pixels.slice((20 * 41 + 20 + i) * 4, (20 * 41 + 20 + i) * 4 + 3)
      ]);
    };
    const white = row(0.5);
    for (let i = 1; i < white.length; i++) expect(white[i][0]).toBeLessThanOrEqual(white[i - 1][0]);
    expect(white[0][0]).toBeGreaterThan(240);
    expect(white.at(-1)).toEqual(NIGHT);
    expect(row(0.1)[0][2]).toBeGreaterThan(row(0.1)[0][0]);
    expect(row(0.9)[0][0]).toBeGreaterThan(row(0.9)[0][2]);
  });

  it("at the edge of the field stay on it", () => {
    const corners = [0, 1].flatMap((x) => [0, 1].map((y) => ({ x, y, light: 1, tint: 0.5 })));
    const pixels = starPixels(corners, 20, 10, 2);
    expect(pixels).toHaveLength(20 * 10 * 4);
    // Nothing of them comes round to the other side: the middle is the night
    expect([...pixels.slice((5 * 20 + 10) * 4, (5 * 20 + 10) * 4 + 4)]).toEqual([...NIGHT, 255]);
  });
});
