import { describe, expect, it } from "vitest";

import type { TankState } from "../../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS } from "../../shared/sim/field";
import { explosionTime } from "../../shared/sim/shots";
import { drawBlast } from "./blasts";
import {
  cloudLevel,
  GATHER,
  gasColor,
  gasDensity,
  heartLevel,
  reachedBy,
  threadLevel,
  threadsOf,
  thinned
} from "./plasmaCloud";

const tank = (id: number, x: number, y = 300): TankState => ({
  id,
  x,
  y,
  angle: 50,
  power: 500,
  energy: 92,
  shield: 0,
  shieldMax: 0,
  width: TANK_WIDTHS.tank
});
/** A Plasma Blast with all its batteries, of the tank at 300, as the game has it go off. */
const blast = { x: 300, y: 300 - TANK_HEIGHT / 2, radius: 150, weapon: "plasma-blast", at: 1000 };
const lasts = explosionTime(blast.radius, blast.weapon);

describe("the cloud of a Plasma Blast (issue 385)", () => {
  it("is violet and pink, as plasma glows in air, and is not the blue of the beam and of lightning", () => {
    for (let step = 1; step <= 20; step++) {
      const [red, green, blue, alpha] = gasColor(step / 20);
      expect(green).toBeLessThan(red);
      expect(green).toBeLessThanOrEqual(blue);
      expect(alpha).toBeGreaterThan(0);
    }
    // Clear at its faintest, deep violet in its veils, pink in its body and near white where it is brightest
    expect(gasColor(0)[3]).toBe(0);
    const violet = gasColor(0.2);
    expect(violet[2]).toBeGreaterThan(violet[0]);
    const pink = gasColor(0.7);
    expect(pink[0]).toBe(255);
    expect(pink[0]).toBeGreaterThan(pink[2]);
    expect(Math.min(...gasColor(1).slice(0, 3))).toBeGreaterThan(240);
  });

  it("is densest towards the tank and ends where it stops hurting, its wisps a little past it", () => {
    for (const cloud of [0.3, 0.5, 0.7, 1]) {
      expect(gasDensity(0.1, cloud, 0)).toBeGreaterThan(gasDensity(0.6, cloud, 0));
      expect(gasDensity(1.12, cloud, 0)).toBe(0);
    }
    // The thin gas ends before the radius, and the thick reaches out past it
    expect(gasDensity(0.99, 0.2, 0)).toBe(0);
    expect(gasDensity(1.04, 0.8, 0)).toBeGreaterThan(0);
  });

  it("comes apart at its end, the edge first, and is gone when its time is over", () => {
    expect(thinned(0.5)).toBe(0);
    expect(thinned(1)).toBe(1);
    const whole = (r: number) => gasDensity(r, 0.6, 0);
    const apart = (r: number) => gasDensity(r, 0.6, 0.3);
    expect(apart(0.8) / whole(0.8)).toBeLessThan(apart(0.1) / whole(0.1));
    for (const r of [0, 0.3, 0.6, 0.9]) for (const cloud of [0, 0.5, 1]) expect(gasDensity(r, cloud, 1)).toBe(0);
    for (const level of [cloudLevel, heartLevel]) {
      expect(level(0)).toBe(0);
      expect(level(1)).toBe(0);
    }
  });

  it("gathers as a light at the tank first, then wells out, with the threads after the light", () => {
    const early = GATHER * 0.75;
    expect(heartLevel(early)).toBeGreaterThan(0.5);
    expect(heartLevel(early)).toBeGreaterThan(3 * cloudLevel(early));
    expect(threadLevel(early)).toBe(0);
    expect(cloudLevel(0.4)).toBe(1);
    expect(threadLevel(0.4)).toBe(1);
    // The light stays while the cloud is out, a little less: it does not flash and go
    expect(heartLevel(0.4)).toBeGreaterThan(0.3);
    expect(heartLevel(0.4)).toBeLessThan(heartLevel(GATHER));
  });

  it("reaches for the tanks it hurts, and not for the one that fires it", () => {
    const tanks = [tank(1, 300), tank(2, 300 + 150 + TANK_WIDTHS.tank / 2 - 1), tank(3, 300 + 150 + TANK_WIDTHS.tank)];
    expect(reachedBy(blast, blast.radius, tanks)).toEqual([
      { x: tanks[1].x, y: 300 - TANK_HEIGHT / 2, half: TANK_WIDTHS.tank / 2 }
    ]);
    const reached = reachedBy(blast, blast.radius, tanks);
    // Once the cloud has grown to the tank, one thread ends at it
    const full = threadsOf(blast, blast.radius, lasts * 0.4, lasts, reached, false);
    expect(full.some(({ points }) => points.at(-1) === reached[0])).toBe(true);
    const growing = threadsOf(blast, blast.radius * 0.3, lasts * 0.12, lasts, reached, false);
    expect(growing.some(({ points }) => points.at(-1) === reached[0])).toBe(false);
  });

  it("changes its threads every tenth of a second, but holds them when less motion is asked for", () => {
    const at = (time: number, soft: boolean) =>
      threadsOf(blast, blast.radius, time, lasts, [], soft).map(({ points }) => points);
    expect(at(lasts * 0.3, false)).toEqual(at(lasts * 0.3, false));
    expect(at(lasts * 0.3, false)).not.toEqual(at(lasts * 0.3 + 120, false));
    const [before, after] = [at(lasts * 0.3, true), at(lasts * 0.3 + 120, true)];
    expect(after).toHaveLength(before.length);
    for (const [index, points] of before.entries()) {
      const [a, b] = [points.at(-1), after[index].at(-1)];
      expect(Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.y ?? 0) - (b?.y ?? 0))).toBeLessThan(3);
    }
  });

  it("is drawn by the field as the Plasma Blast, and nothing of it is left after its time", () => {
    const calls: string[] = [];
    const context = {
      globalAlpha: 1,
      globalCompositeOperation: "source-over",
      save: () => calls.push("save"),
      restore: () => calls.push("restore"),
      drawImage: () => calls.push("image"),
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      stroke: () => calls.push("stroke"),
      arc: () => calls.push("arc")
    } as unknown as CanvasRenderingContext2D;
    expect(drawBlast(context, blast, blast.at + lasts * 0.4, "normal", 1, false)).toBe(true);
    // No shock ring, as it is no explosion: the strokes are its threads
    expect(calls).not.toContain("arc");
    expect(calls).toContain("stroke");
    calls.length = 0;
    expect(drawBlast(context, blast, blast.at + lasts, "normal", 1, false)).toBe(true);
    expect(calls.filter((call) => call !== "save" && call !== "restore")).toEqual([]);
  });
});
