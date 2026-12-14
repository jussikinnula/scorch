import { describe, expect, it } from "vitest";
import { MOUNTAIN_PALETTES, MountainKind, mountainTones } from "./mountainPicture";

const [WIDTH, HEIGHT] = [320, 180];
const KINDS: MountainKind[] = ["rock", "ice", "snow"];
/** No fine relief, so that only the face of the mountain is seen. */
const FLAT = new Float32Array(WIDTH * HEIGHT).fill(0.5);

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
      const { tones } = mountainTones(kind, 4, WIDTH, HEIGHT, FLAT);
      expect(tones).toHaveLength(WIDTH * HEIGHT);
      expect(mountainTones(kind, 4, WIDTH, HEIGHT, FLAT).tones).toEqual(tones);
      expect(mountainTones(kind, 5, WIDTH, HEIGHT, FLAT).tones).not.toEqual(tones);
    }
  });

  it("uses most of the tones of its palette, as a photograph does, and none much more than the others", () => {
    for (const kind of KINDS) {
      for (const seed of [1, 2, 3]) {
        const used = shares(mountainTones(kind, seed, WIDTH, HEIGHT, FLAT).tones);
        expect(used.filter((share) => share > 0.005).length).toBeGreaterThanOrEqual(10);
        expect(Math.max(...used)).toBeLessThan(0.4);
      }
    }
  });

  it("has its fine relief: the same face with it is lit differently from pixel to pixel", () => {
    const rough = new Float32Array(WIDTH * HEIGHT).map((_, at) => ((at * 7919) % 101) / 100);
    const flat = mountainTones("rock", 2, WIDTH, HEIGHT, FLAT).tones;
    const lit = mountainTones("rock", 2, WIDTH, HEIGHT, rough).tones;
    let changed = 0;
    for (let at = 0; at < flat.length; at++) if (Math.abs(flat[at] - lit[at]) > 0.01) changed++;
    expect(changed / flat.length).toBeGreaterThan(0.3);
  });

  it("has snow on a part of the rock, more of it higher up, and none on the others", () => {
    for (const seed of [1, 2, 3]) {
      const { snow } = mountainTones("snow", seed, WIDTH, HEIGHT, FLAT);
      const white = (from: number, to: number) => {
        let count = 0;
        for (let at = from * WIDTH; at < to * WIDTH; at++) if (snow[at] > 0.5) count++;
        return count / ((to - from) * WIDTH);
      };
      expect(white(0, HEIGHT)).toBeGreaterThan(0.1);
      expect(white(0, HEIGHT)).toBeLessThan(0.45);
      expect(white(0, HEIGHT / 2)).toBeGreaterThan(white(HEIGHT / 2, HEIGHT));
    }
    for (const kind of ["rock", "ice"] as const)
      expect(mountainTones(kind, 1, WIDTH, HEIGHT, FLAT).snow).toHaveLength(0);
  });
});
