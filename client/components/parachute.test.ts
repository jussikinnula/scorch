import { describe, expect, it } from "vitest";

import {
  CANOPY_HEIGHT,
  CANOPY_LOOKS,
  clothColor,
  followParachutes,
  LEAN_MOST,
  lightCanopy,
  lineEnds,
  noParachutes,
  OPEN_TIME,
  PARACHUTE_HEIGHT,
  PARACHUTE_WIDTH,
  ParachuteMotion,
  poseOf,
  PULL_TIME,
  SINK_TIME,
  STILL
} from "./parachute";

const still: ParachuteMotion = { opens: false, sway: 0, leans: false, landing: "gone" };
const lively: ParachuteMotion = { opens: true, sway: 2, leans: true, landing: "pulled" };

describe("the canopy of a parachute", () => {
  it("is as large as the parachute of the original, at two pixels for one", () => {
    expect([PARACHUTE_WIDTH, PARACHUTE_HEIGHT]).toEqual([34, 20]);
    for (const look of CANOPY_LOOKS) {
      const lit = lightCanopy(look, "white", 2);
      // The widest row of cloth, and the rows that have cloth over the hem
      let [first, last, top] = [lit.wide, 0, lit.high];
      for (let y = 0; y < lit.high; y++) {
        for (let x = 0; x < lit.wide; x++) {
          if (lit.values[(y * lit.wide + x) * 3 + 2] < 0.5) continue;
          [first, last, top] = [Math.min(first, x), Math.max(last, x), Math.min(top, y)];
        }
      }
      const width = (last - first + 1) / lit.scale;
      expect(width, look).toBeGreaterThanOrEqual(PARACHUTE_WIDTH - 1);
      expect(width, look).toBeLessThanOrEqual(PARACHUTE_WIDTH * 1.25);
      const height = -(lit.top + top / lit.scale);
      expect(height, look).toBeGreaterThan(CANOPY_HEIGHT - 1.5);
      expect(height, look).toBeLessThanOrEqual(CANOPY_HEIGHT + 0.5);
    }
  });

  it("is lit from above, with the shadow inside seen from below", () => {
    const lit = lightCanopy("below", "white", 2);
    const lightAt = (x: number, y: number) => {
      const [px, py] = [Math.round((x - lit.left) * lit.scale), Math.round((y - lit.top) * lit.scale)];
      return lit.values[(py * lit.wide + px) * 3];
    };
    // Near the top of the dome, and under the near hem, where the far side shows from the inside
    expect(lightAt(-2, -6)).toBeGreaterThan(0.9);
    expect(lightAt(-2, 1.5)).toBeLessThan(0.5);
  });

  it("has the colour of the player only where the colouring puts it", () => {
    const share = (colour: Parameters<typeof lightCanopy>[1]) => {
      const lit = lightCanopy("round", colour, 1);
      let [sum, count] = [0, 0];
      for (let at = 0; at < lit.wide * lit.high; at++) {
        if (lit.values[at * 3 + 2] === 0) continue;
        sum += lit.values[at * 3 + 1];
        count++;
      }
      return sum / count;
    };
    expect(share("white")).toBe(0);
    expect(share("canvas")).toBe(0);
    expect(share("whole")).toBe(1);
    expect(share("gores")).toBeGreaterThan(0.35);
    expect(share("gores")).toBeLessThan(0.65);
    expect(share("band")).toBeGreaterThan(0.02);
    expect(share("band")).toBeLessThan(0.3);
  });

  it("is white in full light, bluish in shadow and dimmer at night", () => {
    expect(clothColor([1, 1, 1], 1)).toEqual([255, 255, 255]);
    const [red, , blue] = clothColor([1, 1, 1], 0.3);
    expect(blue).toBeGreaterThan(red);
    expect(clothColor([1, 1, 1], 1, "stars")[0]).toBeLessThan(clothColor([1, 1, 1], 1, "plain")[0]);
  });

  it("has three lines as the original, or one from each seam", () => {
    const three = lineEnds({ look: "round", colour: "white", lines: "three" });
    expect(three.map(({ x }) => Math.round(x))).toEqual([-17, 0, 17]);
    expect(lineEnds({ look: "round", colour: "white", lines: "seams" })).toHaveLength(7);
    // From below the far lines are seen too, lower than the near ones
    const below = lineEnds({ look: "below", colour: "white", lines: "seams" });
    expect(below).toHaveLength(12);
    expect(Math.max(...below.filter(({ far }) => far).map(({ y }) => y))).toBeGreaterThan(2);
    expect(lineEnds({ look: "below", colour: "white", lines: "three" })).toHaveLength(3);
  });
});

describe("how a parachute moves", () => {
  it("is whole, straight and still as in the original when nothing of the motion is chosen", () => {
    for (const age of [0, 0.1, 1, 3]) expect(poseOf({ opened: 0 }, 3, age, 200, still)).toEqual(STILL);
  });

  it("opens from a narrow bundle in a moment", () => {
    const motion = { ...still, opens: true };
    expect(poseOf({ opened: 5 }, 0, 5, 0, motion).wide).toBeLessThan(0.3);
    expect(poseOf({ opened: 5 }, 0, 5 + OPEN_TIME / 2, 0, motion).wide).toBeGreaterThan(0.6);
    expect(poseOf({ opened: 5 }, 0, 5 + OPEN_TIME, 0, motion)).toEqual(STILL);
    expect(OPEN_TIME).toBeLessThan(0.3);
  });

  it("leans with the wind, to the side the wind blows to, and no further than its most", () => {
    const motion = { ...still, leans: true };
    const lean = (wind: number) => poseOf({ opened: 0 }, 0, 2, wind, motion).lean;
    expect(lean(0)).toBe(0);
    expect(lean(100)).toBeGreaterThan(0.15);
    expect(lean(-100)).toBeCloseTo(-lean(100));
    expect(lean(500)).toBeLessThanOrEqual(LEAN_MOST);
  });

  it("sways each tank at a pace of its own, and not at all with less motion asked for", () => {
    const motion = { ...still, sway: 2 as const };
    const leans = [0.5, 0.9, 1.3].map((age) => poseOf({ opened: 0 }, 1, age, 0, motion).lean);
    expect(new Set(leans.map((lean) => lean.toFixed(3))).size).toBe(3);
    expect(poseOf({ opened: 0 }, 1, 0.9, 0, motion).lean).not.toBeCloseTo(
      poseOf({ opened: 0 }, 2, 0.9, 0, motion).lean
    );
    for (const age of [0.5, 0.9, 1.3]) {
      const soft = poseOf({ opened: 0 }, 1, age, 100, lively, true);
      expect([soft.lean, soft.wide, soft.high]).toEqual([0, 1, 1]);
    }
  });

  it("is pulled into the tank after the landing: drawn together and down to the top of the tank", () => {
    const at = (after: number) => poseOf({ opened: 0, landed: 3 }, 0, 3 + after, 100, lively);
    expect(at(PULL_TIME / 2).reach).toBeLessThan(0.75);
    expect(at(PULL_TIME / 2).wide).toBeLessThan(0.6);
    const end = at(PULL_TIME);
    expect(end.reach).toBeCloseTo(0);
    expect(end.alpha).toBeCloseTo(0);
    expect(end.lean).toBeCloseTo(0);
  });

  it("or sinks together to the side it leaned to, and fades", () => {
    const motion = { ...lively, landing: "sinks" as const };
    const at = (after: number, wind: number) => poseOf({ opened: 0, landed: 3 }, 0, 3 + after, wind, motion);
    expect(at(SINK_TIME, 100).lean).toBeGreaterThan(1);
    expect(at(SINK_TIME, -100).lean).toBeLessThan(-1);
    expect(at(SINK_TIME / 2, 100).slack).toBeCloseTo(0.5);
    expect(at(SINK_TIME, 100).alpha).toBe(0);
  });
});

describe("the parachutes that are seen", () => {
  it("are those of the tanks that hang, and for a moment those of the tanks that have landed", () => {
    const chutes = noParachutes();
    followParachutes(chutes, new Set([1, 2]), 0.5, "pulled");
    expect([...chutes.of.keys()]).toEqual([1, 2]);
    expect(chutes.of.get(1)).toEqual({ opened: 0.5 });
    followParachutes(chutes, new Set([2]), 0.1, "pulled");
    expect(chutes.of.get(1)?.landed).toBeCloseTo(0.6);
    followParachutes(chutes, new Set([2]), PULL_TIME / 2, "pulled");
    expect(chutes.of.has(1)).toBe(true);
    followParachutes(chutes, new Set([2]), PULL_TIME / 2, "pulled");
    expect([...chutes.of.keys()]).toEqual([2]);
  });

  it("are gone at once when that is chosen, and open anew for a new fall", () => {
    const chutes = noParachutes();
    followParachutes(chutes, new Set([1]), 0.5, "gone");
    followParachutes(chutes, new Set(), 0.1, "gone");
    expect(chutes.of.size).toBe(0);
    followParachutes(chutes, new Set([1]), 0.1, "sinks");
    followParachutes(chutes, new Set(), 0.1, "sinks");
    followParachutes(chutes, new Set([1]), 0.1, "sinks");
    expect(chutes.of.get(1)).toEqual({ opened: chutes.time });
  });
});
