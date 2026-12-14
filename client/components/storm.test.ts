import { describe, expect, it } from "vitest";

import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import { LIGHTNING_TIME } from "./Field";
import {
  boltLevel,
  boltLines,
  cloudFlash,
  driftSpeed,
  DRIFT_CALM,
  DRIFT_FAST,
  DRIFT_SLOW,
  DRIFT_STRONG,
  DRIFT_WIND_MOST,
  DROPS,
  followStorm,
  LEADER,
  RAIN_LEAN_MOST,
  rainDrops,
  rainLean,
  rainLevel,
  SHOWER_CHANCES,
  showerStrength,
  SOFT_DRIFT,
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
  it("slants clearly to where the wind blows, never wildly, and falls straight down with no wind", () => {
    const degrees = (wind: number) => (Math.atan(rainLean(wind)) * 180) / Math.PI;
    expect(rainLean(0)).toBe(0);
    expect(rainLean(-100)).toBe(-rainLean(100));
    expect(degrees(100)).toBeGreaterThan(18);
    expect(degrees(100)).toBeLessThan(26);
    expect(rainLean(500)).toBe(RAIN_LEAN_MOST);
    expect(degrees(500)).toBeLessThan(36);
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

describe("light, medium and heavy rain", () => {
  const kinds = (strength: number) => rainDrops(field, 5000, 0, 1, false, strength).kinds;

  it("has more, longer and clearer drops the harder it rains", () => {
    const [light, medium, heavy] = [0, 1, 2].map((strength) => kinds(strength));
    const count = (each: typeof light) => each.reduce((sum, kind) => sum + kind.drops.length, 0);
    expect(count(medium)).toBeGreaterThan(1.5 * count(light));
    expect(count(heavy)).toBeGreaterThan(1.5 * count(medium));
    // Light rain is the drizzle alone; the harder kinds are longer and clearer
    expect(light[1].drops).toHaveLength(0);
    expect(light[2].drops).toHaveLength(0);
    expect(DROPS[2].length).toBeGreaterThan(DROPS[1].length);
    expect(DROPS[1].length).toBeGreaterThan(DROPS[0].length);
    expect(DROPS[2].alpha).toBeLessThan(0.35);
  });

  it("keeps each drop where it was as the rain grows: a drop never jumps", () => {
    const [some, more] = [kinds(1.3), kinds(1.7)];
    for (let kind = 0; kind < 3; kind++)
      for (const drop of some[kind].drops) expect(more[kind].drops).toContainEqual(drop);
  });

  it("comes in showers that are light, medium or heavy by chance, heavy the rarest", () => {
    const counts = [0, 0, 0];
    for (let shower = 0; shower < 4000; shower++) counts[Math.round(showerStrength(11, shower * 14000))]++;
    const [light, medium, heavy] = counts.map((count) => count / 4000);
    expect(light).toBeCloseTo(SHOWER_CHANCES[0], 1);
    expect(medium).toBeCloseTo(SHOWER_CHANCES[1], 1);
    expect(heavy).toBeGreaterThan(0.05);
    expect(heavy).toBeLessThan(medium);
  });

  it("eases from one shower to the next, the same on every screen", () => {
    for (let time = 0; time < 200000; time += 100) {
      expect(Math.abs(showerStrength(11, time + 100) - showerStrength(11, time))).toBeLessThan(0.05);
      expect(showerStrength(11, time)).toBe(showerStrength(11, time));
    }
  });
});

describe("the storm as it moves", () => {
  /** How fast the cloud drifts, in rows of the original a second. */
  const rate = (wind: number, soft = false) => driftSpeed(field, wind, soft) / (field.height / 440);

  it("drifts to the side the wind blows, and not at all without wind", () => {
    expect(rate(0)).toBe(0);
    expect(rate(30)).toBeGreaterThan(0);
    expect(rate(-30)).toBe(-rate(30));
  });

  it("drifts slowly in a light wind and faster in a strong one, rising smoothly between", () => {
    expect(rate(DRIFT_CALM)).toBeCloseTo((DRIFT_SLOW * DRIFT_CALM) / 100);
    expect(rate(DRIFT_CALM / 2)).toBeCloseTo((DRIFT_SLOW * DRIFT_CALM) / 200);
    expect(rate(DRIFT_STRONG)).toBeCloseTo(DRIFT_FAST);
    expect(rate(200)).toBeCloseTo(2 * DRIFT_FAST);
    expect(rate(500)).toBe(rate(DRIFT_WIND_MOST));
    // Never a jump, and never slower in a stronger wind
    for (let wind = 0; wind < 300; wind++) {
      expect(rate(wind + 1)).toBeGreaterThanOrEqual(rate(wind));
      expect(rate(wind + 1) - rate(wind)).toBeLessThan(0.15);
    }
  });

  it("drifts slower when less motion is asked for", () => {
    expect(rate(100, true)).toBeCloseTo(SOFT_DRIFT * rate(100));
  });

  it("is where the seed and the clock put it while the wind stays, on a screen that looked at any time", () => {
    const start = 1.7e12;
    let watched = followStorm(null, field, 100, start, false);
    for (let time = start; time <= start + 60000; time += 16) watched = followStorm(watched, field, 100, time, false);
    const late = followStorm(null, field, 100, start + 60000, false);
    expect(watched.offset).toBeCloseTo(late.offset, 3);
    expect(watched.offset).toBeGreaterThanOrEqual(0);
    expect(watched.offset).toBeLessThan(field.width);
  });

  it("follows a change of the wind smoothly", () => {
    let follow = followStorm(null, field, 100, 0, false);
    const leans = [follow.lean];
    for (let time = 16; time < 12000; time += 16) {
      follow = followStorm(follow, field, -100, time, false);
      leans.push(follow.lean);
    }
    for (let i = 1; i < leans.length; i++) expect(Math.abs(leans[i] - leans[i - 1])).toBeLessThan(0.05);
    expect(follow.lean).toBeCloseTo(rainLean(-100), 2);
    expect(follow.speed).toBeCloseTo(driftSpeed(field, -100), 0);
  });

  it("starts with the rain straight down with no wind", () => {
    expect(followStorm(null, field, 0, 0, false).lean).toBe(0);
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
