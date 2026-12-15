import { describe, expect, it } from "vitest";

import { rgb } from "./dirtTexture";
import {
  icePicture,
  MOUNTAIN_PALETTES,
  mountainFace,
  MountainKind,
  mountainRelief,
  mountainTones
} from "./mountainPicture";

const [WIDTH, HEIGHT] = [320, 180];
const KINDS: MountainKind[] = ["rock", "ice", "snow"];

/** How often each of the 16 colours is the nearest to the tone of a pixel, as parts of the picture. */
function shares(tones: Float32Array) {
  const counts = new Array(16).fill(0);
  for (const tone of tones) counts[Math.round(Math.min(1, Math.max(0, tone)) * 15)]++;
  return counts.map((count) => count / tones.length);
}

describe("the picture of a scanned mountain", () => {
  it("has sixteen colours for each kind, as the pictures of the original", () => {
    for (const kind of KINDS) expect(MOUNTAIN_PALETTES[kind]).toHaveLength(16);
  });

  it("is the same on every screen, and another for another round", () => {
    for (const kind of KINDS) {
      const { tones } = mountainTones(kind, 4, WIDTH, HEIGHT);
      expect(tones).toHaveLength(WIDTH * HEIGHT);
      expect(mountainTones(kind, 4, WIDTH, HEIGHT).tones).toEqual(tones);
      expect(mountainTones(kind, 5, WIDTH, HEIGHT).tones).not.toEqual(tones);
    }
  });

  it("uses most of the tones of its palette, as a photograph does, and none much more than the others", () => {
    for (const kind of KINDS) {
      for (const seed of [1, 2, 3]) {
        const used = shares(mountainTones(kind, seed, WIDTH, HEIGHT).tones);
        expect(used.filter((share) => share > 0.005).length).toBeGreaterThanOrEqual(10);
        expect(Math.max(...used)).toBeLessThan(0.4);
      }
    }
  });

  it("is in smooth tones between the colours of its palette, many more than its sixteen", () => {
    for (const kind of KINDS) {
      const palette = MOUNTAIN_PALETTES[kind].map(rgb);
      const picture = () => (kind === "ice" ? icePicture(5, WIDTH, HEIGHT) : mountainFace(kind, 5, WIDTH, HEIGHT));
      const { data } = picture();
      expect(picture().data).toEqual(data);
      const reds = new Set<number>();
      for (let at = 0; at < data.length; at += 4) {
        reds.add(data[at]);
        for (let k = 0; k < 3; k++) {
          const values = palette.map((color) => color[k]);
          if (data[at + k] < Math.min(...values) || data[at + k] > Math.max(...values))
            expect.fail("not of its palette");
        }
      }
      expect(reds.size).toBeGreaterThan(48);
    }
  });

  it("has a fine relief at the pixels of the screen: faint light and shadow, as much of each, over its whole face", () => {
    for (const scale of [1, 3]) {
      const { width, height, data } = mountainRelief(2, scale, 160, 90);
      expect([width, height]).toEqual([160 * scale, 90 * scale]);
      let [sum, strongest] = [0, 0];
      for (let at = 0; at < data.length; at += 4) {
        sum += data[at] ? data[at + 3] : -data[at + 3];
        strongest = Math.max(strongest, data[at + 3]);
      }
      expect(Math.abs(sum / (data.length / 4))).toBeLessThan(1);
      expect(strongest).toBeGreaterThan(8);
      expect(strongest).toBeLessThan(128);
    }
  });

  it("has the ice at the pixels of the field, as it was: its face at two to one of the original, and a fine relief", () => {
    const rough = new Float32Array(WIDTH * HEIGHT).map((_, at) => ((at * 7919) % 101) / 100);
    const smooth = mountainTones("ice", 2, WIDTH, HEIGHT, new Float32Array(WIDTH * HEIGHT).fill(0.5)).tones;
    const lit = mountainTones("ice", 2, WIDTH, HEIGHT, rough).tones;
    let changed = 0;
    for (let at = 0; at < lit.length; at++) if (Math.abs(smooth[at] - lit[at]) > 0.01) changed++;
    expect(changed / lit.length).toBeGreaterThan(0.3);
    // The same face at the pixels of the original, which are every other one of them
    const face = mountainTones("ice", 2, WIDTH / 2, HEIGHT / 2).tones;
    let off = 0;
    for (let y = 0; y < HEIGHT / 2; y++)
      for (let x = 0; x < WIDTH / 2; x++) off += Math.abs(face[(y * WIDTH) / 2 + x] - smooth[y * 2 * WIDTH + x * 2]);
    expect(off / face.length).toBeLessThan(0.02);
  });

  it("has snow on a part of the rock, more of it higher up, and none on the others", () => {
    for (const seed of [1, 2, 3]) {
      const { snow } = mountainTones("snow", seed, WIDTH, HEIGHT);
      const white = (from: number, to: number) => {
        let count = 0;
        for (let at = from * WIDTH; at < to * WIDTH; at++) if (snow[at] > 0.5) count++;
        return count / ((to - from) * WIDTH);
      };
      expect(white(0, HEIGHT)).toBeGreaterThan(0.1);
      expect(white(0, HEIGHT)).toBeLessThan(0.45);
      expect(white(0, HEIGHT / 2)).toBeGreaterThan(white(HEIGHT / 2, HEIGHT));
    }
    for (const kind of ["rock", "ice"] as const) expect(mountainTones(kind, 1, WIDTH, HEIGHT).snow).toHaveLength(0);
  });
});
