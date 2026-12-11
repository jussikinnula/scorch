import { describe, expect, it } from "vitest";
import { MOUNTAIN_PALETTES, MountainKind, mountainShades } from "./mountainPicture";

const [COLUMNS, ROWS] = [320, 180];
const KINDS: MountainKind[] = ["rock", "ice", "snow"];

/** How often each shade is in a picture, as parts of it. */
function shares(shades: Uint8Array, kind: MountainKind) {
  const counts = new Array(MOUNTAIN_PALETTES[kind].length).fill(0);
  for (const shade of shades) counts[shade]++;
  return counts.map((count) => count / shades.length);
}

describe("the picture of a scanned mountain", () => {
  it("has sixteen colours for each kind, as the pictures of the original", () => {
    for (const kind of KINDS) expect(MOUNTAIN_PALETTES[kind]).toHaveLength(16);
  });

  it("is the same on every screen, and another for another round", () => {
    for (const kind of KINDS) {
      const picture = mountainShades(kind, 4, COLUMNS, ROWS);
      expect(picture).toHaveLength(COLUMNS * ROWS);
      expect(mountainShades(kind, 4, COLUMNS, ROWS)).toEqual(picture);
      expect(mountainShades(kind, 5, COLUMNS, ROWS)).not.toEqual(picture);
    }
  });

  it("uses most of the colours of its palette, as a photograph does, and none much more than the others", () => {
    for (const kind of KINDS) {
      for (const seed of [1, 2, 3]) {
        const used = shares(mountainShades(kind, seed, COLUMNS, ROWS), kind);
        expect(used.filter((share) => share > 0.005).length).toBeGreaterThanOrEqual(10);
        expect(Math.max(...used)).toBeLessThan(0.4);
      }
    }
  });

  it("has snow on a part of the rock, more of it higher up", () => {
    for (const seed of [1, 2, 3]) {
      const picture = mountainShades("snow", seed, COLUMNS, ROWS);
      // Only snow is lighter than the lightest rock
      const white = (from: number, to: number) => {
        let count = 0;
        for (let at = from * COLUMNS; at < to * COLUMNS; at++) if (picture[at] > 10) count++;
        return count / ((to - from) * COLUMNS);
      };
      expect(white(0, ROWS)).toBeGreaterThan(0.1);
      expect(white(0, ROWS)).toBeLessThan(0.45);
      expect(white(0, ROWS / 2)).toBeGreaterThan(white(ROWS / 2, ROWS));
    }
  });
});
