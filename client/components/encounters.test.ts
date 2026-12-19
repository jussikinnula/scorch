import { describe, expect, it } from "vitest";

import type { Scenery, Sky } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import {
  CYCLIST_TIME,
  drawEncounters,
  ENCOUNTER_CHANCES,
  encounterAt,
  encounterOf,
  hasFullMoon,
  JET_SKIES,
  JET_TIME,
  JET_TRAIL,
  jetPlace
} from "./encounters";
import { landTop } from "./skyBodies";

const START = Date.UTC(2027, 0, 1);
const scenery = (sky: Sky, seed: number): Scenery => ({ sky, ground: "earth", seed });
const seeds = (count: number) => Array.from({ length: count }, (_, seed) => seed);

/** The starts of the encounters seen in a round over a time, looked for every half a second. */
function startsOver(round: Scenery, length: number) {
  const starts = new Set<number>();
  for (let time = START; time < START + length; time += 500) {
    const one = encounterAt(round, time);
    if (one) starts.add(one.start);
  }
  return [...starts];
}

describe("the encounters of the sky", () => {
  it("are none in most rounds, and only in their own skies", () => {
    for (const sky of ["storm", "cavern", "black"] as const)
      expect(seeds(500).filter((seed) => encounterOf(scenery(sky, seed)))).toEqual([]);
    const day = seeds(2000).map((seed) => encounterOf(scenery("plain", seed)));
    expect(new Set(day)).toEqual(new Set([null, "jet"]));
    const share = day.filter(Boolean).length / day.length;
    expect(share).toBeGreaterThan(ENCOUNTER_CHANCES.jet - 0.03);
    expect(share).toBeLessThan(ENCOUNTER_CHANCES.jet + 0.03);
    expect(JET_SKIES).not.toContain("stars");
  });

  it("bring the cyclist only across a full moon, and only in some of the full moons", () => {
    const night = seeds(5000).filter((seed) => encounterOf(scenery("stars", seed)) === "cyclist");
    expect(night.length).toBeGreaterThan(0);
    for (const seed of night) expect(hasFullMoon(seed)).toBe(true);
    const full = seeds(5000).filter(hasFullMoon);
    expect(night.length).toBeLessThan(full.length);
    expect(night.length / full.length).toBeCloseTo(ENCOUNTER_CHANCES.cyclist, 1);
  });

  it("are the same for the same seed and time, on every screen", () => {
    const round = scenery(
      "shaded",
      seeds(500).find((seed) => encounterOf(scenery("shaded", seed)))!
    );
    const [first] = startsOver(round, ENCOUNTER_CHANCES.period);
    expect(encounterAt(round, first + 1234)).toEqual(encounterAt({ ...round }, first + 1234));
  });

  it("come once in each period of a round that has one, and last as long as they should", () => {
    const seed = seeds(500).find((each) => encounterOf(scenery("sunset", each)))!;
    const round = scenery("sunset", seed);
    const starts = startsOver(round, 3 * ENCOUNTER_CHANCES.period);
    expect(starts.length).toBe(3);
    const [first] = starts;
    expect(encounterAt(round, first + JET_TIME + JET_TRAIL - 1)).not.toBeNull();
    expect(encounterAt(round, first + JET_TIME + JET_TRAIL + 1)).toBeNull();
    const night = scenery(
      "stars",
      seeds(5000).find((each) => encounterOf(scenery("stars", each)))!
    );
    const [moon] = startsOver(night, ENCOUNTER_CHANCES.period);
    expect(encounterAt(night, moon + CYCLIST_TIME + 1)).toBeNull();
  });

  it("fly the jet over the highest land", () => {
    for (const seed of seeds(40)) {
      const field = createField([0, 1], createRandom(seed), 0, "none", {}, "large", undefined, scenery("plain", seed));
      const one = { kind: "jet" as const, start: 0, leftward: seed % 2 === 0, height: 1 };
      for (let ms = 0; ms <= JET_TIME; ms += 1000) {
        const at = jetPlace(field, one, ms);
        if (at.seen) expect(at.y).toBeLessThan(landTop(field.terrain, field.height));
      }
    }
  });

  it("are not drawn when less motion is asked for", () => {
    const seed = seeds(500).find((each) => encounterOf(scenery("plain", each)))!;
    const field = createField([0, 1], createRandom(seed), 0, "none", {}, "large", undefined, scenery("plain", seed));
    // Somewhere in the middle of the jet's way
    const [start] = startsOver(field.scenery!, ENCOUNTER_CHANCES.period);
    let calls = 0;
    const context = new Proxy({} as CanvasRenderingContext2D, {
      get: () => () => {
        calls++;
        return { addColorStop: () => {} };
      },
      set: () => true
    });
    drawEncounters(context, field, start + JET_TIME / 2, true, 0);
    expect(calls).toBe(0);
    drawEncounters(context, field, start + JET_TIME / 2, false, 0);
    expect(calls).toBeGreaterThan(0);
  });
});
