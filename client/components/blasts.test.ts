import { describe, expect, it, vi } from "vitest";

import { EXPLOSION_SCALES } from "../../shared/protocol";
import { EXPLOSION_GROWTH, explosionTime } from "../../shared/sim/shots";
import { carve, type Terrain } from "../../shared/sim/terrain";
import {
  ballsOfFire,
  ballTime,
  CRATER_EDGE,
  blastKind,
  drawBlast,
  hash,
  lingerOf,
  plasmaBall,
  plasmaColor,
  plasmaOpacity,
  SHOCK_TIME,
  SMOKE_LINGER,
  smokeLevel
} from "./blasts";
import { FUNKY_WISP_LINGER, WISP_LINGER } from "./fire";
import { FUNKY_HUES, REACH } from "./fireFilm";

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
  /** How wide each picture is drawn, the last the ball. */
  const widths: number[] = [];
  const context = {
    globalAlpha: 1,
    translate: () => {},
    rotate: () => {},
    scale: () => {},
    moveTo: () => {},
    lineTo: () => calls.push("ember"),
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
    drawImage: (_picture: unknown, _x: number, _y: number, width: number) => {
      calls.push("image");
      widths.push(width);
    }
  };
  return { context: context as unknown as CanvasRenderingContext2D, calls, arcs, widths };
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

  it("takes as long as the game's explosions, and only smoke is seen after", () => {
    expect(ballTime(missile, "normal")).toBe(explosionTime(40, "missile"));
    expect(ballTime(nuke, "normal")).toBe(explosionTime(150, "nuke"));
    expect(ballTime(lastBall, "normal")).toBe(explosionTime(80, "funky-bomb", true));
    expect(lingerOf(missile, "normal")).toBe(WISP_LINGER);
    expect(lingerOf(bomb, "normal")).toBe(FUNKY_WISP_LINGER);
    expect(lingerOf({ ...missile, weapon: "riot-blast" }, "normal")).toBe(0);
    expect(lingerOf(nuke, "normal")).toBe(SMOKE_LINGER);
    expect(lingerOf(lastBall, "normal")).toBe(SMOKE_LINGER);
  });

  it("grows the ball to the radius of the explosion as the game does, solid out to the edge of its crater", () => {
    // The pictures of a fire are solid out to 1 of their REACH (fireFilm.test.ts): that is put on the edge of the crater
    const pixel = 0.5;
    for (const explosion of [missile, bomb, lastBall, { ...nuke, radius: 300 }]) {
      const scale = explosion.radius === 300 ? "medium" : "normal";
      const lasts = ballTime(explosion, scale);
      for (const [time, size] of [
        [lasts * EXPLOSION_GROWTH, 1],
        [(lasts * EXPLOSION_GROWTH) / 2, 0.5],
        [lasts * 0.5, 1]
      ]) {
        const drawn = recorder();
        drawBlast(drawn.context, explosion, at + time, scale, pixel, false);
        expect(drawn.widths.at(-1)! / 2 / REACH).toBeCloseTo(explosion.radius * size + CRATER_EDGE * size + pixel);
      }
    }
  });

  it("lights what is around a bomb of a Funky Bomb in its hue, and around the others as fire does (issue 383)", async () => {
    vi.resetModules();
    const colors: string[] = [];
    const light = { addColorStop: (place: number, color: string) => place === 0 && colors.push(color) };
    const picture = { createRadialGradient: () => light, fillRect: () => {} };
    const canvas = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockImplementation(() => picture as unknown as null);
    vi.doMock("./fire", async (original) => ({ ...(await original<typeof import("./fire")>()), drawFire: () => {} }));
    try {
      const fresh = await import("./blasts");
      /** The colour of the light of an explosion that is drawn for the first time. */
      const lightOf = (explosion: typeof missile & { part?: number }) => {
        colors.length = 0;
        fresh.drawBlast(recorder().context, explosion, at + 150, "normal", 1, false);
        return colors[0]?.match(/\d+/g)?.slice(0, 3).map(Number);
      };
      expect([0, 1, 2, 3].map((part) => lightOf({ ...bomb, part }))).toEqual(FUNKY_HUES);
      expect(lightOf(missile)).toEqual([255, 130, 40]);
      expect(lightOf(lastBall)).toEqual([255, 96, 26]);
    } finally {
      canvas.mockRestore();
      vi.doUnmock("./fire");
    }
  });

  it("makes ready the fire of every weapon that has one, at its Scale, and of no other", () => {
    expect(ballsOfFire("normal")).toContainEqual({ kind: "plain", radius: 40 });
    expect(ballsOfFire("normal")).toContainEqual({ kind: "funky", radius: 40 });
    // The last ball of a Funky Bomb burns as a nuke
    expect(ballsOfFire("normal")).toContainEqual({ kind: "nuke", radius: 80 });
    expect(ballsOfFire("large")).toContainEqual({ kind: "nuke", radius: 450 });
    for (const { radius } of ballsOfFire("normal")) expect(radius).toBeGreaterThan(0);
    // Its bombs are from six tenths to a fifth more of its radius (detonate in shared/sim/shots.ts)
    const bombs = ballsOfFire("normal").filter(({ kind }) => kind === "funky");
    expect(Math.min(...bombs.map(({ radius }) => radius))).toBeCloseTo(24);
    expect(Math.max(...bombs.map(({ radius }) => radius))).toBeCloseTo(48);
  });

  it("throws a few embers from a plain explosion and a Funky Bomb, and none when less motion is asked for", () => {
    for (const explosion of [missile, bomb]) {
      const draw = (soft: boolean) => {
        const { context, calls } = recorder();
        drawBlast(context, explosion, at + 150, "normal", 1, soft);
        return calls.filter((call) => call === "ember").length;
      };
      expect(draw(false)).toBeGreaterThan(2);
      expect(draw(false)).toBeLessThan(12);
      expect(draw(true)).toBe(0);
    }
  });

  it("covers every bit of land that its crater takes", () => {
    for (const radius of [12, 40, 80, 150]) {
      const [x, y] = [300, 400];
      const terrain: Terrain = Array.from({ length: 600 }, () => [0, 800]);
      carve(terrain, x, y, radius);
      let farthest = 0;
      terrain.forEach((column, at) => {
        // The column is a unit wide; what it lost is between its runs
        const gone = column.length === 4 ? [column[1], column[2]] : null;
        if (!gone) return;
        for (const [cornerX, cornerY] of [
          [at, gone[0]],
          [at + 1, gone[0]],
          [at, gone[1]],
          [at + 1, gone[1]]
        ])
          farthest = Math.max(farthest, Math.hypot(cornerX - x, cornerY - y));
      });
      expect(farthest).toBeGreaterThan(radius);
      expect(farthest).toBeLessThanOrEqual(radius + CRATER_EDGE);
    }
  });

  it("draws the plasma solid out to its radius and a pixel more until it breaks up, and soft only outside that", () => {
    const ball = plasmaBall(50, 0.4);
    for (const shreds of [0, 100, 255]) {
      for (const distance of [0, 25, 49, 50, 50.9]) expect(plasmaOpacity(ball, distance, shreds, 0)).toBe(1);
      expect(plasmaOpacity(ball, 51.5, shreds, 0)).toBeGreaterThan(0);
      expect(plasmaOpacity(ball, 51.5, shreds, 0)).toBeLessThan(1);
      expect(plasmaOpacity(ball, 53, shreds, 0)).toBe(0);
      // Gone at the end, the edge first
      expect(plasmaOpacity(ball, 0, shreds, 1)).toBe(0);
    }
    expect(plasmaOpacity(ball, 45, 128, 0.45)).toBeLessThan(plasmaOpacity(ball, 10, 128, 0.45));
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

describe("the colours of the plasma", () => {
  it("are red, black and orange, with no white core, and run with the time", () => {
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
