import { describe, expect, it } from "vitest";

import { EXPLOSION_SCALES } from "../../shared/protocol";
import { EXPLOSION_GROWTH, explosionTime } from "../../shared/sim/shots";
import {
  ballTime,
  blastKind,
  drawBlast,
  FUNKY_WAVES,
  hash,
  HOT,
  lingerOf,
  plasmaColor,
  REDS,
  SHOCK_TIME,
  SMOKE_LINGER,
  smokeLevel,
  waveColor
} from "./blasts";

const at = 1000;
const missile = { x: 300, y: 400, radius: 40, weapon: "missile", at };
const nuke = { x: 300, y: 400, radius: 150, weapon: "nuke", at };
const bomb = { x: 300, y: 400, radius: 30, weapon: "funky-bomb", part: 2, at };
const firstBall = { x: 300, y: 400, radius: 40, weapon: "funky-bomb", at };
const lastBall = { x: 300, y: 400, radius: 80, weapon: "funky-bomb", at };

/** A canvas that only writes down what is drawn on it. */
function recorder() {
  const calls: string[] = [];
  const arcs: number[] = [];
  const context = {
    globalAlpha: 1,
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    imageSmoothingEnabled: false,
    save: () => calls.push("save"),
    restore: () => calls.push("restore"),
    beginPath: () => {},
    arc: (_x: number, _y: number, radius: number) => arcs.push(radius),
    fill: () => calls.push("fill"),
    stroke: () => calls.push("stroke"),
    drawImage: () => calls.push("image"),
    createRadialGradient: () => ({ addColorStop: () => {} })
  };
  return { context: context as unknown as CanvasRenderingContext2D, calls, arcs };
}

describe("the looks of the explosions", () => {
  it("draws the plain explosions, the nukes and the Funky Bomb, and leaves the others as they were", () => {
    expect(blastKind(missile)).toBe("plain");
    for (const weapon of ["baby-missile", "mirv", "deaths-head", "roller", "leap-frog"])
      expect(blastKind({ weapon, radius: 20 })).toBe("plain");
    for (const weapon of ["baby-nuke", "nuke", "plasma-blast"]) expect(blastKind({ weapon, radius: 80 })).toBe("nuke");
    expect(blastKind(bomb)).toBe("funky");
    expect(blastKind(firstBall)).toBe("funky");
    for (const weapon of ["riot-blast", "digger", "riot-charge"])
      expect(blastKind({ weapon, radius: 20 })).toBe("other");
    const { context } = recorder();
    expect(drawBlast(context, { ...missile, weapon: "riot-blast" }, at + 100, "normal", 1, false)).toBe(false);
  });

  it("draws the last ball of a Funky Bomb as a nuke, at every Scale", () => {
    for (const scale of EXPLOSION_SCALES) {
      const factor = { normal: 1, medium: 2, large: 3 }[scale];
      expect(blastKind({ ...lastBall, radius: 80 * factor }, scale)).toBe("nuke");
      expect(blastKind({ ...firstBall, radius: 40 * factor }, scale)).toBe("funky");
    }
  });

  it("takes as long as the game's explosions, and only the smoke of a nuke is seen after", () => {
    expect(ballTime(missile, "normal")).toBe(explosionTime(40, "missile"));
    expect(ballTime(nuke, "normal")).toBe(explosionTime(150, "nuke"));
    expect(ballTime(lastBall, "normal")).toBe(explosionTime(80, "funky-bomb", true));
    expect(lingerOf(missile, "normal")).toBe(0);
    expect(lingerOf(bomb, "normal")).toBe(0);
    expect(lingerOf(nuke, "normal")).toBe(SMOKE_LINGER);
    expect(lingerOf(lastBall, "normal")).toBe(SMOKE_LINGER);
  });

  it("grows the ball to the radius of the explosion as the game does, and no further", () => {
    for (const explosion of [missile, bomb]) {
      const lasts = ballTime(explosion, "normal");
      const grown = recorder();
      drawBlast(grown.context, explosion, at + lasts * EXPLOSION_GROWTH, "normal", 1, false);
      expect(Math.max(...grown.arcs)).toBeCloseTo(explosion.radius);
      const half = recorder();
      drawBlast(half.context, explosion, at + (lasts * EXPLOSION_GROWTH) / 2, "normal", 1, false);
      expect(Math.max(...half.arcs)).toBeCloseTo(explosion.radius / 2);
      const late = recorder();
      drawBlast(late.context, explosion, at + lasts * 0.9, "normal", 1, false);
      expect(Math.max(...late.arcs)).toBeCloseTo(explosion.radius);
    }
  });

  it("draws nothing before it goes off and after it is over", () => {
    for (const explosion of [missile, nuke, bomb]) {
      const end = ballTime(explosion, "normal") + lingerOf(explosion, "normal");
      for (const time of [-10, end, end + 500]) {
        const { context, calls } = recorder();
        expect(drawBlast(context, explosion, at + time, "normal", 1, false)).toBe(true);
        expect(calls.filter((call) => call !== "save" && call !== "restore")).toEqual([]);
      }
    }
  });

  it("rings with the shock of a nuke at first, but not when less motion is asked for", () => {
    const loud = recorder();
    drawBlast(loud.context, nuke, at + SHOCK_TIME / 2, "normal", 1, false);
    expect(loud.calls).toContain("stroke");
    const calm = recorder();
    drawBlast(calm.context, nuke, at + SHOCK_TIME / 2, "normal", 1, true);
    expect(calm.calls).not.toContain("stroke");
    const later = recorder();
    drawBlast(later.context, nuke, at + SHOCK_TIME + 10, "normal", 1, false);
    expect(later.calls).not.toContain("stroke");
  });

  it("leaves smoke after a nuke that rises soon and thins to nothing", () => {
    expect(smokeLevel(0)).toBe(0);
    expect(smokeLevel(1)).toBe(0);
    expect(smokeLevel(0.2)).toBeGreaterThan(smokeLevel(0.02));
    expect(smokeLevel(0.9)).toBeLessThan(smokeLevel(0.5));
    // Drawn after the ball is gone, while the turn goes on
    const after = recorder();
    drawBlast(after.context, nuke, at + ballTime(nuke, "normal") + SMOKE_LINGER / 2, "normal", 1, false);
    expect(after.calls).toContain("image");
  });

  it("is drawn the same on every screen", () => {
    const one = recorder();
    const two = recorder();
    for (const explosion of [missile, nuke, bomb, lastBall]) {
      drawBlast(one.context, explosion, at + 700, "normal", 1, false);
      drawBlast(two.context, explosion, at + 700, "normal", 1, false);
    }
    expect(one.calls).toEqual(two.calls);
    expect(one.arcs).toEqual(two.arcs);
    expect(hash(1, 2, 3)).toBe(hash(1, 2, 3));
    expect(hash(1, 2, 3)).not.toBe(hash(1, 2, 4));
  });
});

describe("the colours of the explosions", () => {
  it("are the twenty reds of the original, from black to pure red and back", () => {
    expect(REDS).toHaveLength(40);
    expect(REDS[0]).toEqual([0, 0, 0]);
    expect(REDS[1]).toEqual([12, 0, 0]);
    expect(REDS.slice(19, 21)).toEqual([
      [255, 0, 0],
      [255, 0, 0]
    ]);
    expect(REDS.at(-1)).toEqual([0, 0, 0]);
    for (const [, green, blue] of REDS) expect(green + blue).toBe(0);
  });

  it("are the measured waves of a Funky Bomb: each hue up from black in fifths and back", () => {
    expect(FUNKY_WAVES).toHaveLength(48);
    // Pink, the last of the four, comes first
    expect(FUNKY_WAVES[5]).toEqual([255, 0, 121]);
    expect(FUNKY_WAVES[1].map(Math.round)).toEqual([51, 0, 24]);
    expect(FUNKY_WAVES.at(-7)).toEqual([255, 130, 40]);
  });

  it("run outwards, blended from a band to the next, and each ball starts at a colour of its own", () => {
    const [width, pace] = [8, 60];
    // A pace later each colour is a band further out
    expect(waveColor(REDS, 40, width, 1060, pace, 0)).toEqual(waveColor(REDS, 32, width, 1000, pace, 0));
    // Half way between two bands, the colour is half way between theirs
    const [a, b] = [waveColor(REDS, 40, width, 0, pace, 0), waveColor(REDS, 48, width, 0, pace, 0)];
    expect(waveColor(REDS, 44, width, 0, pace, 0)[0]).toBeCloseTo((a[0] + b[0]) / 2);
    expect(waveColor(FUNKY_WAVES, 20, width, 0, pace, 7)).not.toEqual(waveColor(FUNKY_WAVES, 20, width, 0, pace, 0));
  });

  it("make the nukes at Medium and Large rings that run from black to a hot yellow, never white", () => {
    expect(HOT[0]).toEqual([0, 0, 0]);
    expect(HOT[19]).toEqual([255, 210, 90]);
    for (const [, , blue] of HOT) expect(blue).toBeLessThanOrEqual(90);
  });

  it("make the plasma red, black and orange, with no white core, and its colours run with the time", () => {
    const colors = Array.from({ length: 256 }, (_, value) => plasmaColor(value, 0));
    expect(Math.min(...colors.map(([red]) => red))).toBeLessThan(20);
    expect(Math.max(...colors.map(([red]) => red))).toBeCloseTo(255);
    for (const [red, green, blue] of colors) {
      expect(green).toBeLessThanOrEqual(150);
      expect(green).toBeLessThanOrEqual(red);
      expect(blue).toBeLessThanOrEqual(40);
    }
    expect(plasmaColor(100, 500)).toEqual(plasmaColor(150, 0));
    expect(plasmaColor(100, 500)).not.toEqual(plasmaColor(100, 0));
  });
});
