import { describe, expect, it } from "vitest";

import { PLAYER_COLORS } from "../colors";
import {
  CANOPY_HEIGHT,
  clothColor,
  dyed,
  followParachutes,
  GORES,
  LEAN_MOST,
  lightCanopy,
  lineEnds,
  noParachutes,
  OPEN_TIME,
  PARACHUTE_HEIGHT,
  PARACHUTE_WIDTH,
  poseOf,
  PULL_TIME,
  SOFT_TIME,
  STILL,
  SWAY
} from "./parachute";

describe("the canopy of a parachute", () => {
  it("is as large as the parachute of the original, at two pixels for one", () => {
    expect([PARACHUTE_WIDTH, PARACHUTE_HEIGHT]).toEqual([34, 20]);
    const lit = lightCanopy(2);
    // The widest row of cloth, and the highest row that has cloth
    let [first, last, top] = [lit.wide, 0, lit.high];
    for (let y = 0; y < lit.high; y++) {
      for (let x = 0; x < lit.wide; x++) {
        if (lit.values[(y * lit.wide + x) * 3 + 2] < 0.5) continue;
        [first, last, top] = [Math.min(first, x), Math.max(last, x), Math.min(top, y)];
      }
    }
    const width = (last - first + 1) / lit.scale;
    expect(width).toBeGreaterThanOrEqual(PARACHUTE_WIDTH - 1);
    expect(width).toBeLessThanOrEqual(PARACHUTE_WIDTH + 3);
    const height = -(lit.top + top / lit.scale);
    expect(height).toBeGreaterThan(CANOPY_HEIGHT - 1.5);
    expect(height).toBeLessThanOrEqual(CANOPY_HEIGHT + 0.5);
  });

  it("is lit from above, with the shadow inside seen from below", () => {
    const lit = lightCanopy(2);
    const lightAt = (x: number, y: number) => {
      const [px, py] = [Math.round((x - lit.left) * lit.scale), Math.round((y - lit.top) * lit.scale)];
      return lit.values[(py * lit.wide + px) * 3];
    };
    // Near the top of the dome, and under the near hem, where the far side shows from the inside
    expect(lightAt(-2, -6)).toBeGreaterThan(0.9);
    expect(lightAt(-2, 1.5)).toBeLessThan(0.5);
  });

  it("has every other gore in the colour of the player, and the others white", () => {
    const lit = lightCanopy(2);
    // Across the dome above the hem: the share of the colour from the left tip to the right one
    const row = Math.round((-3.5 - lit.top) * lit.scale);
    const shares: number[] = [];
    for (let x = 0; x < lit.wide; x++) {
      if (lit.values[(row * lit.wide + x) * 3 + 2] < 1) continue;
      const share = lit.values[(row * lit.wide + x) * 3 + 1];
      // Not the pixels on a seam, which have some of both
      if (share < 0.2 || share > 0.8) shares.push(Math.round(share));
    }
    const runs = shares.filter((share, i) => i === 0 || share !== shares[i - 1]);
    // The gores of the front, and at the tips a sliver of the next ones of the far side, which billow past them
    expect(runs.length).toBeGreaterThanOrEqual(GORES);
    expect(runs.length).toBeLessThanOrEqual(GORES + 2);
    runs.forEach((share, i) => expect(share).toBe((runs[0] + i) % 2));
    const coloured = shares.filter((share) => share === 1).length / shares.length;
    expect(coloured).toBeGreaterThan(0.35);
    expect(coloured).toBeLessThan(0.65);
  });

  it("is white in full light, bluish in shadow and dimmer at night", () => {
    expect(clothColor([1, 1, 1], 1)).toEqual([255, 255, 255]);
    const [red, , blue] = clothColor([1, 1, 1], 0.3);
    expect(blue).toBeGreaterThan(red);
    expect(clothColor([1, 1, 1], 1, "stars")[0]).toBeLessThan(clothColor([1, 1, 1], 1, "plain")[0]);
  });

  it("tells the gores of every player from the white ones and from each other, under every sky", () => {
    const apart = (a: number[], b: number[]) => Math.hypot(...a.map((part, i) => part - b[i]));
    for (const sky of ["plain", "shaded", "sunset", "storm", "stars"] as const) {
      const white = clothColor([1, 1, 1], 0.9, sky);
      const gores = PLAYER_COLORS.map((color) => clothColor(dyed(color), 0.9, sky));
      // The palest colour of a player is a pink, which is the nearest to white
      for (const gore of gores) expect(apart(gore, white), sky).toBeGreaterThan(40);
      gores.forEach((gore, i) =>
        gores.slice(i + 1).forEach((other) => expect(apart(gore, other), sky).toBeGreaterThan(40))
      );
    }
  });

  it("has a line from each seam, the far ones lower than the near ones", () => {
    const ends = lineEnds();
    expect(ends).toHaveLength(2 * GORES);
    const near = ends.filter(({ far }) => !far);
    expect(near).toHaveLength(GORES + 1);
    // The three of the original are among them: the tips and the middle of the front
    expect(near.map(({ x }) => Math.round(x))).toEqual(expect.arrayContaining([-17, 0, 17]));
    expect(Math.min(...ends.filter(({ far }) => far).map(({ y }) => y))).toBeGreaterThan(0);
    expect(Math.max(...near.map(({ y }) => y))).toBeLessThanOrEqual(1e-9);
  });
});

describe("how a parachute moves", () => {
  it("opens from a narrow bundle in a moment", () => {
    expect(poseOf({ opened: 5 }, 0, 5, 0).wide).toBeLessThan(0.3);
    expect(poseOf({ opened: 5 }, 0, 5 + OPEN_TIME / 2, 0).wide).toBeGreaterThan(0.6);
    const open = poseOf({ opened: 5 }, 0, 5 + OPEN_TIME, 0);
    expect(open.wide).toBeGreaterThan(0.97);
    expect(open.reach).toBe(1);
    expect(open.alpha).toBe(1);
    expect(OPEN_TIME).toBeLessThan(0.3);
  });

  it("leans with the wind, to the side the wind blows to, and no further than its most", () => {
    // Over a whole sway, the middle of where it is held
    const lean = (wind: number) => {
      const leans = Array.from({ length: 300 }, (_, i) => poseOf({ opened: 0 }, 0, 3 + i / 20, wind).lean);
      return (Math.max(...leans) + Math.min(...leans)) / 2;
    };
    expect(lean(0)).toBeCloseTo(0, 2);
    expect(lean(100)).toBeGreaterThan(0.15);
    expect(lean(-100)).toBeCloseTo(-lean(100), 2);
    expect(lean(500)).toBeLessThanOrEqual(LEAN_MOST + 0.01);
  });

  it("sways a little, each tank at a pace of its own", () => {
    const leans = (id: number) => Array.from({ length: 300 }, (_, i) => poseOf({ opened: 0 }, id, 3 + i / 20, 0).lean);
    const most = Math.max(...leans(1).map(Math.abs));
    expect(most).toBeGreaterThan(SWAY * 0.8);
    expect(most).toBeLessThan(SWAY * 1.4);
    expect(leans(1)[0]).not.toBeCloseTo(leans(2)[0]);
  });

  it("is pulled into the tank after the landing: drawn together and down to the top of the tank", () => {
    const at = (after: number) => poseOf({ opened: 0, landed: 3 }, 0, 3 + after, 100);
    expect(at(0).reach).toBe(1);
    // It only comes nearer and narrower, with no step
    const steps = Array.from({ length: 21 }, (_, i) => at((PULL_TIME * i) / 20));
    steps.slice(1).forEach((pose, i) => {
      expect(pose.reach).toBeLessThan(steps[i].reach);
      // But for its breathing, which goes on
      expect(pose.wide).toBeLessThanOrEqual(steps[i].wide + 0.01);
      expect(steps[i].reach - pose.reach).toBeLessThan(0.12);
    });
    expect(at(PULL_TIME / 2).wide).toBeLessThan(0.6);
    const end = at(PULL_TIME);
    expect(end.reach).toBeCloseTo(0);
    expect(end.lean).toBeCloseTo(0);
    expect(end.alpha).toBeCloseTo(0);
  });

  it("only fades in and out with less motion asked for", () => {
    for (const age of [0.5, 0.9, 1.3]) expect(poseOf({ opened: 0 }, 1, age, 100, true)).toEqual(STILL);
    const coming = poseOf({ opened: 0 }, 1, SOFT_TIME / 2, 100, true);
    const going = poseOf({ opened: 0, landed: 3 }, 1, 3 + SOFT_TIME / 2, 100, true);
    for (const pose of [coming, going]) {
      expect(pose.alpha).toBeCloseTo(0.5);
      expect({ ...pose, alpha: 1 }).toEqual(STILL);
    }
    expect(poseOf({ opened: 0, landed: 3 }, 1, 3 + SOFT_TIME, 100, true).alpha).toBe(0);
  });
});

describe("the parachutes that are seen", () => {
  const all = new Set([1, 2]);

  it("are those of the tanks that hang, and for a moment those of the tanks that have landed", () => {
    const chutes = noParachutes();
    followParachutes(chutes, new Set([1, 2]), all, 0.5);
    expect([...chutes.of.keys()]).toEqual([1, 2]);
    expect(chutes.of.get(1)).toEqual({ opened: 0.5 });
    followParachutes(chutes, new Set([2]), all, 0.1);
    expect(chutes.of.get(1)?.landed).toBeCloseTo(0.6);
    followParachutes(chutes, new Set([2]), all, PULL_TIME / 2);
    expect(chutes.of.has(1)).toBe(true);
    followParachutes(chutes, new Set([2]), all, PULL_TIME / 2);
    expect([...chutes.of.keys()]).toEqual([2]);
  });

  it("open anew for a new fall", () => {
    const chutes = noParachutes();
    followParachutes(chutes, new Set([1]), all, 0.1);
    followParachutes(chutes, new Set(), all, 0.1);
    followParachutes(chutes, new Set([1]), all, 0.1);
    expect(chutes.of.get(1)).toEqual({ opened: chutes.time });
  });

  it("are not left over a tank that is destroyed in the air or just as it lands", () => {
    const chutes = noParachutes();
    followParachutes(chutes, new Set([1, 2]), all, 0.5);
    // One is destroyed while it hangs, and is still shown coming down
    followParachutes(chutes, new Set([1, 2]), new Set([2]), 0.016);
    expect([...chutes.of.keys()]).toEqual([2]);
    followParachutes(chutes, new Set([1, 2]), new Set([2]), 0.016);
    expect(chutes.of.has(1)).toBe(false);
    // The other lands, and is destroyed while it pulls its parachute in
    followParachutes(chutes, new Set(), new Set([2]), 0.016);
    expect(chutes.of.has(2)).toBe(true);
    followParachutes(chutes, new Set(), new Set(), 0.016);
    expect(chutes.of.size).toBe(0);
  });
});
