import { describe, expect, it } from "vitest";

import { explosionTime } from "../../shared/sim/shots";
import { BLAST_NOW, BlastLook, blastKind, blastLookOf, drawBlast, hash, lingerOf } from "./blasts";

const at = 0;
const missile = { x: 300, y: 400, radius: 40, weapon: "missile", at };
const nuke = { x: 300, y: 400, radius: 150, weapon: "nuke", at };
const bomb = { x: 300, y: 400, radius: 30, weapon: "funky-bomb", part: 2, at };
const lastBall = { x: 300, y: 400, radius: 80, weapon: "funky-bomb", at };
const real: BlastLook = { plain: "debris", nuke: "fireball", funky: "fireworks" };

describe("the looks of the explosions", () => {
  it("sorts the explosions into the plain ones, the nukes and the Funky Bomb", () => {
    expect(blastKind(missile)).toBe("plain");
    expect(blastKind({ weapon: "deaths-head" })).toBe("plain");
    expect(blastKind({ weapon: "mirv" })).toBe("plain");
    expect(blastKind({ weapon: "baby-nuke" })).toBe("nuke");
    expect(blastKind(bomb)).toBe("funky");
    // The others keep the look they have
    expect(blastKind({ weapon: "riot-blast" })).toBe("other");
  });

  it("draws the last ball of a Funky Bomb as a ball of plasma, as a nuke's", () => {
    expect(blastLookOf(lastBall, real, "normal")).toEqual({ kind: "nuke", look: "plasma" });
    expect(blastLookOf(bomb, real, "normal")).toEqual({ kind: "funky", look: "fireworks" });
    expect(blastLookOf(lastBall, BLAST_NOW, "normal")).toEqual({ kind: "nuke", look: "now" });
  });

  it("leaves nothing after the ball in the look of now, so the game draws as before", () => {
    for (const explosion of [missile, nuke, bomb, lastBall]) expect(lingerOf(explosion, BLAST_NOW, "normal")).toBe(0);
    const context = {} as CanvasRenderingContext2D;
    const ground = { top: () => 500, dirt: [120, 90, 60] as [number, number, number] };
    expect(drawBlast(context, missile, 100, BLAST_NOW, "normal", ground, 1)).toBe(false);
  });

  it("only draws smoke and dust after the ball, and the ball takes as long as before", () => {
    expect(lingerOf(missile, real, "normal")).toBeGreaterThan(0);
    // The ball itself is the game's: the look does not change how long it is seen
    expect(explosionTime(missile.radius, missile.weapon)).toBe(600);
  });

  it("is the same for the same numbers, on every screen", () => {
    expect(hash(1, 2, 3)).toBe(hash(1, 2, 3));
    expect(hash(1, 2, 3)).not.toBe(hash(1, 2, 4));
    for (let i = 0; i < 100; i++) {
      const value = hash(i, i * 7);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});
