import { describe, expect, it } from "vitest";

import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import { boltLevel, boltLines, cloudFlash, RAIN_LEAN_MOST, rainDrops, rainLean, rainLevel } from "./storm";

const field = createField([0, 1], createRandom(243), 0, "none", {}, "large", DEFAULT_LAND, {
  sky: "storm",
  ground: "earth",
  seed: 243
});

describe("the flashes inside the storm cloud", () => {
  /** The times at which a flash is lit, every 10 ms over a span. */
  const lit = (seed: number, from: number, to: number, soft = false) => {
    const times: number[] = [];
    for (let time = from; time < to; time += 10)
      if ((cloudFlash(seed, time, soft)?.level ?? 0) > 0.05) times.push(time);
    return times;
  };

  it("are the same for the same seed and time, on every screen", () => {
    for (let time = 0; time < 20000; time += 137) expect(cloudFlash(7, time)).toEqual(cloudFlash(7, time));
  });

  it("come now and then, a few in a minute", () => {
    const times = lit(7, 1e12, 1e12 + 60000);
    // How many separate flashes: lit times more than half a second apart
    const flashes = times.filter((time, i) => i === 0 || time - times[i - 1] > 500).length;
    expect(flashes).toBeGreaterThan(4);
    expect(flashes).toBeLessThan(30);
  });

  it("never flash more than three times in a second", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const times = lit(seed, 0, 120000);
      // A pulse is a run of lit times; count the pulses that begin in each second
      const pulses = times.filter((time, i) => i === 0 || time - times[i - 1] > 10);
      for (const start of pulses)
        expect(pulses.filter((time) => time >= start && time < start + 1000).length).toBeLessThanOrEqual(3);
    }
  });

  it("are dimmer and rarer when less motion is asked for", () => {
    let [loud, soft] = [0, 0];
    for (let time = 0; time < 120000; time += 10) {
      loud = Math.max(loud, cloudFlash(9, time)?.level ?? 0);
      soft = Math.max(soft, cloudFlash(9, time, true)?.level ?? 0);
    }
    expect(soft).toBeGreaterThan(0);
    expect(soft).toBeLessThanOrEqual(0.3);
    expect(lit(9, 0, 120000, true).length).toBeLessThan(lit(9, 0, 120000).length * 2);
  });
});

describe("the rain", () => {
  it("leans to where the wind blows, a little and no more than RAIN_LEAN_MOST", () => {
    expect(rainLean(0)).toBe(0);
    expect(rainLean(100)).toBeGreaterThan(0);
    expect(rainLean(-100)).toBeLessThan(0);
    expect(rainLean(100)).toBeLessThan(0.3);
    expect(rainLean(500)).toBe(RAIN_LEAN_MOST);
  });

  it("falls only in the air, never into the dirt, the same on every screen", () => {
    const { drops } = rainDrops(field, "steady", 123456, 80, 1);
    expect(drops.length).toBeGreaterThan(50);
    for (const drop of drops) {
      expect(drop.x).toBeGreaterThanOrEqual(0);
      expect(drop.x).toBeLessThan(field.width);
      expect(drop.y).toBeLessThanOrEqual(field.terrain[Math.floor(drop.x)][0]);
    }
    expect(rainDrops(field, "steady", 123456, 80, 1)).toEqual(rainDrops(field, "steady", 123456, 80, 1));
  });

  it("is light: a few hundred drops at most, fewer when it comes and goes and when calmer", () => {
    const count = (look: "drizzle" | "light" | "steady", level = 1, soft = false) =>
      rainDrops(field, look, 5000, 0, level, soft).drops.length;
    expect(count("drizzle")).toBeLessThan(count("light"));
    expect(count("light")).toBeLessThan(count("steady"));
    expect(count("steady")).toBeLessThan(800);
    expect(count("light", 0.5)).toBeLessThan(count("light"));
    expect(count("light", 1, true)).toBeLessThan(count("light"));
  });

  it("comes and goes in showers, or falls all the time", () => {
    const levels = Array.from({ length: 300 }, (_, i) => rainLevel(3, i * 1000, true));
    expect(levels.some((level) => level === 0)).toBe(true);
    expect(levels.some((level) => level === 1)).toBe(true);
    expect(rainLevel(3, 12345, false)).toBe(1);
  });
});

describe("the bolt of a strike", () => {
  const beam = { x1: 400, y1: 0, x2: 400, y2: 500 };

  it("runs from the top of the field to where it strikes, branching on the way, the same every time", () => {
    for (const look of ["branching", "forked"] as const) {
      const lines = boltLines(beam, look);
      expect(lines).toEqual(boltLines(beam, look));
      const channel = lines[0];
      expect(channel.level).toBe(0);
      expect(channel.points[0]).toEqual({ x: 400, y: 0 });
      expect(channel.points.at(-1)).toEqual({ x: 400, y: 500 });
      const branches = lines.filter((line) => line.level === 1);
      expect(branches.length).toBeGreaterThanOrEqual(4);
      // Each branch leaves the channel, and goes down from there
      for (const branch of branches) {
        expect(channel.points).toContainEqual(branch.points[0]);
        expect(branch.points.at(-1)!.y).toBeGreaterThan(branch.points[0].y);
      }
    }
  });

  it("is shown only while a strike is, and flickers but not when calmer", () => {
    expect(boltLevel(-1, 450, "branching", 3)).toBe(0);
    expect(boltLevel(450, 450, "branching", 3)).toBe(0);
    const levels = Array.from({ length: 450 }, (_, i) => boltLevel(i, 450, "branching", 3));
    expect(Math.max(...levels)).toBeCloseTo(1, 1);
    // Down and up again: a flicker
    const rises = levels.filter((level, i) => i > 60 && level > levels[i - 1] + 0.05).length;
    expect(rises).toBeGreaterThan(0);
    const soft = Array.from({ length: 40 }, (_, i) => boltLevel(60 + i * 10, 450, "branching", 3, true));
    expect(soft.every((level, i) => i === 0 || level <= soft[i - 1] + 1e-9)).toBe(true);
  });
});
