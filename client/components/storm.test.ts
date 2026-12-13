import { describe, expect, it } from "vitest";

import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import { LIGHTNING_TIME } from "./Field";
import {
  boltLevel,
  boltLines,
  cloudFlash,
  LEADER,
  RAIN_LEAN_MOST,
  rainDrops,
  rainLean,
  rainLevel,
  SOFT_LIGHT,
  STRIKE_LIGHT
} from "./storm";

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

  it("are dimmer when less motion is asked for", () => {
    let [loud, soft] = [0, 0];
    for (let time = 0; time < 120000; time += 10) {
      loud = Math.max(loud, cloudFlash(9, time)?.level ?? 0);
      soft = Math.max(soft, cloudFlash(9, time, true)?.level ?? 0);
    }
    expect(soft).toBeGreaterThan(0);
    expect(soft).toBeLessThanOrEqual(0.3);
    expect(loud).toBeGreaterThan(soft);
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
    const { drops } = rainDrops(field, 123456, 80, 1);
    expect(drops.length).toBeGreaterThan(50);
    for (const drop of drops) {
      expect(drop.x).toBeGreaterThanOrEqual(0);
      expect(drop.x).toBeLessThan(field.width);
      expect(drop.y).toBeLessThanOrEqual(field.terrain[Math.floor(drop.x)][0]);
    }
    expect(rainDrops(field, 123456, 80, 1)).toEqual(rainDrops(field, 123456, 80, 1));
  });

  it("is a drizzle: a couple of hundred drops at most, fewer between showers and when calmer", () => {
    const count = (level: number, soft = false) => rainDrops(field, 5000, 0, level, soft).drops.length;
    expect(count(1)).toBeLessThan(250);
    expect(count(0.5)).toBeLessThan(count(1));
    expect(count(1, true)).toBeLessThan(count(1));
    expect(count(0)).toBe(0);
  });

  it("comes and goes in showers, falling some of the time", () => {
    const levels = Array.from({ length: 3000 }, (_, i) => rainLevel(3, i * 1000));
    expect(levels.some((level) => level === 0)).toBe(true);
    expect(levels.some((level) => level === 1)).toBe(true);
    const raining = levels.filter((level) => level > 0).length / levels.length;
    expect(raining).toBeGreaterThan(0.15);
    expect(raining).toBeLessThan(0.6);
  });
});

describe("the bolt of a strike", () => {
  const beam = { x1: 400, y1: 0, x2: 400, y2: 500 };

  it("runs from the top of the field to where it strikes, forking on the way, the same every time", () => {
    const lines = boltLines(beam);
    expect(lines).toEqual(boltLines({ ...beam }));
    const channel = lines[0];
    expect(channel.level).toBe(0);
    expect(channel.points[0]).toEqual({ x: 400, y: 0 });
    expect(channel.points.at(-1)).toEqual({ x: 400, y: 500 });
    const branches = lines.filter((line) => line.level === 1);
    expect(branches.length).toBeGreaterThanOrEqual(7);
    // Each branch leaves the channel, and goes down from there
    for (const branch of branches) {
      expect(channel.points).toContainEqual(branch.points[0]);
      expect(branch.points.at(-1)!.y).toBeGreaterThan(branch.points[0].y);
    }
    // Another strike has a bolt of its own
    const other = boltLines({ x1: 700, y1: 0, x2: 700, y2: 500 })[0].points.map((point) => point.x - 700);
    expect(other).not.toEqual(channel.points.map((point) => point.x - 400));
  });

  it("is shown only while a strike is, with a faint leader and then a flicker", () => {
    expect(boltLevel(-1, LIGHTNING_TIME, 3)).toBe(0);
    expect(boltLevel(LIGHTNING_TIME, LIGHTNING_TIME, 3)).toBe(0);
    expect(boltLevel(LEADER / 2, LIGHTNING_TIME, 3)).toBeLessThan(0.5);
    const levels = Array.from({ length: LIGHTNING_TIME }, (_, age) => boltLevel(age, LIGHTNING_TIME, 3));
    expect(Math.max(...levels)).toBeCloseTo(1, 1);
    // Down and up again after the first stroke: a flicker
    const rises = levels.filter((level, age) => age > LEADER + 5 && level > levels[age - 1] + 0.05).length;
    expect(rises).toBeGreaterThan(0);
  });

  it("does not flicker when less motion is asked for, and lights the sky less", () => {
    const soft = Array.from({ length: 300 }, (_, i) => boltLevel(LEADER + 1 + i, LIGHTNING_TIME, 3, true));
    expect(soft.every((level, i) => i === 0 || level <= soft[i - 1] + 1e-9)).toBe(true);
    expect(SOFT_LIGHT).toBeLessThan(0.5);
  });

  it("lights the sky by the amounts measured in the original", () => {
    // #6161db for #20209a at the top, #3030aa for #10108a at row 200 of 440
    expect(STRIKE_LIGHT[0]).toEqual([0, 0x61 - 0x20]);
    expect(STRIKE_LIGHT[1][0]).toBeCloseTo(200 / 440, 2);
    expect(STRIKE_LIGHT[1][1]).toBe(0x30 - 0x10);
  });
});
