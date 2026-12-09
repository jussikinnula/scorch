import { describe, expect, it } from "vitest";

import { isClientMessage, MAX_SAY_LENGTH } from "./protocol";
import { createRandom } from "./sim/random";
import { DEATH_LINES, FIRE_LINES, pickLine, talks } from "./talk";

describe("the lines of the Talking Tanks", () => {
  it.each([
    ["firing", FIRE_LINES],
    ["being destroyed", DEATH_LINES]
  ])("are some twenty-five for %s, each one only once and fit for a speech bubble", (_, lines) => {
    expect(lines.length).toBeGreaterThanOrEqual(25);
    expect(new Set(lines).size).toBe(lines.length);
    for (const text of lines) {
      expect(text.length).toBeLessThanOrEqual(MAX_SAY_LENGTH);
      expect(text).toBe(text.trim().replace(/\s+/g, " "));
      // What a tank says by itself is something a player could have written
      expect(isClientMessage({ type: "say", text })).toBe(true);
    }
  });

  it("are no line of both lists", () => {
    expect(FIRE_LINES.filter((line) => DEATH_LINES.includes(line))).toEqual([]);
  });

  it("are picked with the generator that is given, any of them", () => {
    const random = createRandom(7);
    const picked = new Set(Array.from({ length: 500 }, () => pickLine(FIRE_LINES, random)));
    expect(picked.size).toBe(FIRE_LINES.length);
    expect(pickLine(FIRE_LINES, () => 0)).toBe(FIRE_LINES[0]);
    expect(pickLine(FIRE_LINES, () => 0.9999)).toBe(FIRE_LINES[FIRE_LINES.length - 1]);
  });
});

describe("whether a tank talks", () => {
  const never = () => {
    throw new Error("Nothing is drawn for a tank that does not talk");
  };

  it("is never when Talking Tanks is off", () => {
    expect(talks({ talkingTanks: "off", talkProbability: 100 }, true, never)).toBe(false);
    expect(talks({ talkingTanks: "off", talkProbability: 100 }, false, never)).toBe(false);
  });

  it("is only for computer players when set to Computers, and for everyone when set to All", () => {
    expect(talks({ talkingTanks: "computers", talkProbability: 100 }, false, never)).toBe(false);
    expect(talks({ talkingTanks: "computers", talkProbability: 100 }, true, () => 0.5)).toBe(true);
    expect(talks({ talkingTanks: "all", talkProbability: 100 }, false, () => 0.5)).toBe(true);
  });

  it("is as often as Talk Probability says: always at 100, never at 0", () => {
    const random = createRandom(3);
    const count = (talkProbability: number) =>
      Array.from({ length: 1000 }, () => talks({ talkingTanks: "all", talkProbability }, false, random)).filter(Boolean)
        .length;
    expect(count(100)).toBe(1000);
    expect(count(0)).toBe(0);
    expect(count(30)).toBeGreaterThan(250);
    expect(count(30)).toBeLessThan(350);
  });
});
