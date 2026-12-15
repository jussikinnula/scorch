import { describe, expect, it } from "vitest";

import {
  DIRT_TEXTURES,
  dirtLookOf,
  dirtPalette,
  dirtTile,
  FINE,
  Pixels,
  rgb,
  SOFT,
  STONE_KINDS,
  stonePixels,
  tileNoise
} from "./dirtTexture";
import { DIRT_COLORS } from "./Scenery";

/** The part of the field in a tile of the tests, in its pixels. */
const [WIDTH, HEIGHT] = [320, 180];
const hex = (color: number[]) => "#" + color.map((value) => value.toString(16).padStart(2, "0")).join("");

/** The mean of each of red, green and blue over a picture. */
function mean({ data }: Pixels) {
  const sum = [0, 0, 0];
  for (let at = 0; at < data.length; at += 4) for (let k = 0; k < 3; k++) sum[k] += data[at + k];
  return sum.map((value) => value / (data.length / 4));
}

/** How light a pixel of a picture is. */
const light = ({ width, data }: Pixels, x: number, y: number) => {
  const at = (y * width + x) * 4;
  return data[at] * 0.3 + data[at + 1] * 0.59 + data[at + 2] * 0.11;
};

/** The picture at a pixel to one of the field, each the mean of `scale` by `scale` of it. */
function shrunk(picture: Pixels, scale: number) {
  const small: number[] = [];
  for (let y = 0; y < picture.height / scale; y++)
    for (let x = 0; x < picture.width / scale; x++) {
      let sum = 0;
      for (let j = 0; j < scale; j++)
        for (let i = 0; i < scale; i++) sum += light(picture, x * scale + i, y * scale + j);
      small.push(sum / scale ** 2);
    }
  return small;
}

/** How alike two rows of numbers are, from -1 to 1, 0 when they have nothing to do with each other. */
function alike(a: number[], b: number[]) {
  const middle = (all: number[]) => all.reduce((sum, value) => sum + value, 0) / all.length;
  const [ma, mb] = [middle(a), middle(b)];
  let [ab, aa, bb] = [0, 0, 0];
  a.forEach((value, i) => {
    ab += (value - ma) * (b[i] - mb);
    aa += (value - ma) ** 2;
    bb += (b[i] - mb) ** 2;
  });
  return ab / Math.sqrt(aa * bb);
}

describe("the materials of the dirt of the flat colours", () => {
  it("are moss for the green, grass in tufts for the dark green, and grains and stones for the others", () => {
    expect(DIRT_COLORS.map((color) => DIRT_TEXTURES[color])).toEqual([
      "grains",
      "grains",
      "moss",
      "tufts",
      "grains",
      "grains"
    ]);
  });

  it("take their grains and stones from the colours of the original: the dirt colours and the shades of Napalm", () => {
    for (const color of DIRT_COLORS) {
      const [base, ...others] = dirtPalette(color);
      expect(hex(base)).toBe(color);
      const sixths = [5, 4].map((n) => hex(base.map((value) => Math.round((value * n) / 6))));
      for (const other of others) expect([...DIRT_COLORS, ...sixths]).toContain(hex(other));
    }
  });

  it("are of the measured colour as a whole, so that the round is still of that colour", () => {
    for (const color of DIRT_COLORS) {
      for (const [scale, look] of [
        [1, FINE],
        [2.25, FINE],
        [1, SOFT],
        [2.25, SOFT]
      ] as const) {
        mean(dirtTile(color, 7, scale, WIDTH, HEIGHT, look)).forEach((value, k) => {
          // The bright green cannot be lit further where it is already nearly full, so its moss is a little darker
          const most = color === "#51fb51" ? 16 : 2;
          expect(Math.abs(value - rgb(color)[k])).toBeLessThanOrEqual(most);
        });
      }
    }
  });

  it("are not one flat colour, and the soft ones calm: from a pixel of the screen to the next the light changes little", () => {
    for (const color of DIRT_COLORS) {
      const tile = dirtTile(color, 3, 1.5, WIDTH, HEIGHT, dirtLookOf(color, false));
      let sum = 0;
      for (let y = 0; y < tile.height; y++)
        for (let x = 1; x < tile.width; x++) sum += Math.abs(light(tile, x, y) - light(tile, x - 1, y));
      const step = sum / (tile.height * (tile.width - 1));
      expect(step).toBeGreaterThan(1);
      // Before, at the pixels of the field, it was 5 to 9 for the dirt and 16 for the dark green (issue 302)
      if (dirtLookOf(color, false) === SOFT) expect(step).toBeLessThan(DIRT_TEXTURES[color] === "grains" ? 5 : 10);
    }
  });

  it("are fine for the pale and the brown and soft for the others, and soft for all in the Cavern", () => {
    expect(DIRT_COLORS.filter((color) => dirtLookOf(color, false) === FINE)).toEqual(["#d7d7be", "#9a6545"]);
    for (const color of DIRT_COLORS) expect(dirtLookOf(color, true)).toBe(SOFT);
    // Fine dirt has clearer grains than soft dirt: its light differs more from its mean
    const spread = (look: typeof FINE) => {
      const tile = dirtTile("#9a6545", 3, 1.5, WIDTH, HEIGHT, look);
      const small = shrunk(tile, 1);
      const middle = small.reduce((sum, value) => sum + value, 0) / small.length;
      return Math.sqrt(small.reduce((sum, value) => sum + (value - middle) ** 2, 0) / small.length);
    };
    expect(spread(FINE)).toBeGreaterThan(1.5 * spread(SOFT));
  });

  it("are the same for the same seed, and differ from round to round", () => {
    for (const color of DIRT_COLORS) {
      const { data } = dirtTile(color, 42, 1, WIDTH, HEIGHT, dirtLookOf(color, false));
      expect(dirtTile(color, 42, 1, WIDTH, HEIGHT, dirtLookOf(color, false)).data).toEqual(data);
      expect(dirtTile(color, 43, 1, WIDTH, HEIGHT, dirtLookOf(color, false)).data).not.toEqual(data);
    }
  });

  it("are drawn finer on a larger screen, with the same grains and blades in the same places", () => {
    for (const color of ["#9a6545", "#51fb51", "#248e24"]) {
      const [two, four, other] = [
        dirtTile(color, 9, 2, WIDTH, HEIGHT, dirtLookOf(color, false)),
        dirtTile(color, 9, 4, WIDTH, HEIGHT, dirtLookOf(color, false)),
        dirtTile(color, 777, 4, WIDTH, HEIGHT, dirtLookOf(color, false))
      ];
      expect([four.width, four.height]).toEqual([WIDTH * 4, HEIGHT * 4]);
      expect(alike(shrunk(two, 2), shrunk(four, 4))).toBeGreaterThan(0.6);
      expect(Math.abs(alike(shrunk(four, 4), shrunk(other, 4)))).toBeLessThan(0.1);
    }
  });

  it("go on over the edges of their tile, so that no seam is seen where it repeats", () => {
    for (const color of DIRT_COLORS) {
      const tile = dirtTile(color, 5, 2, WIDTH, HEIGHT, dirtLookOf(color, false));
      const across = (from: number, to: number) => {
        let sum = 0;
        for (let y = 0; y < tile.height; y++) sum += Math.abs(light(tile, from, y) - light(tile, to, y));
        return sum / tile.height;
      };
      let inside = 0;
      for (let x = 1; x < tile.width; x++) inside += across(x - 1, x) / (tile.width - 1);
      expect(across(tile.width - 1, 0)).toBeLessThan(inside * 1.5);
    }
  });

  /** How alike the pixels of a tile of two pixels to one of the field are with those a pixel of the field below and beside. */
  function neighbours(tile: Pixels) {
    const [here, below, beside]: number[][] = [[], [], []];
    for (let y = 0; y < tile.height - 2; y++)
      for (let x = 0; x < tile.width - 2; x++) {
        here.push(light(tile, x, y));
        below.push(light(tile, x, y + 2));
        beside.push(light(tile, x + 2, y));
      }
    return { upright: alike(here, below), across: alike(here, beside) };
  }

  it("draw the dark green as blades of grass: alike along their length, much less from one to the next", () => {
    const { upright, across } = neighbours(dirtTile("#248e24", 21, 2, WIDTH, HEIGHT, SOFT));
    expect(upright).toBeGreaterThan(2 * across);
  });

  it("draw the green as round cushions of moss, as wide as they are tall", () => {
    const { upright, across } = neighbours(dirtTile("#51fb51", 21, 2, WIDTH, HEIGHT, SOFT));
    expect(upright).toBeGreaterThan(0.3);
    expect(upright / across).toBeGreaterThan(0.8);
    expect(upright / across).toBeLessThan(1.25);
  });
});

describe("a stone", () => {
  it("is round with a soft edge, lit from above, and grows with the screen", () => {
    const palette = dirtPalette("#9a6545");
    for (let kind = 0; kind < STONE_KINDS; kind++) {
      const stone = stonePixels(palette, kind, 3, 3, 1);
      const alpha = (x: number, y: number) => stone.data[(y * stone.width + x) * 4 + 3];
      const middle = Math.floor(stone.width / 2);
      expect(alpha(middle, middle)).toBe(255);
      for (const [x, y] of [
        [0, 0],
        [stone.width - 1, 0],
        [0, stone.height - 1]
      ])
        expect(alpha(x, y)).toBe(0);
      const edge = Array.from({ length: stone.width }, (_, x) => alpha(x, middle));
      expect(edge.some((value) => value > 0 && value < 255)).toBe(true);
      expect(light(stone, middle, middle - 2)).toBeGreaterThan(light(stone, middle, middle + 2));
      expect(stonePixels(palette, kind, 3, 6, 1).width).toBeGreaterThan(stone.width);
    }
  });
});

describe("the noise of a tile", () => {
  it("is from 0 to 1 and goes on over its edges", () => {
    const noise = tileNoise(120, 60, 10, 5, 4);
    expect(Math.min(...noise)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...noise)).toBeLessThanOrEqual(1);
    for (let y = 0; y < 60; y++) expect(Math.abs(noise[y * 120] - noise[y * 120 + 119])).toBeLessThan(0.15);
    for (let x = 0; x < 120; x++) expect(Math.abs(noise[x] - noise[59 * 120 + x])).toBeLessThan(0.15);
  });
});
