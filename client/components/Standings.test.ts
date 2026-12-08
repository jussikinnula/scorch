import { describe, expect, it } from "vitest";

import { PlayerInfo } from "../../shared/protocol";
import { overallWinner, ranked } from "./Standings";

const player = (id: number, wins: number, money: number, score = 0): PlayerInfo => ({
  id,
  name: `Player ${id}`,
  wins,
  money,
  score,
  interest: 0,
  connected: true,
  tank: "tank"
});

describe("overallWinner", () => {
  it("uses round wins independently of money and connection status", () => {
    const winner = { ...player(1, 2, 0), connected: false };
    expect(overallWinner([player(0, 1, 100000, 100000), winner], "standard")).toEqual(winner);
    expect(overallWinner([player(0, 1, 100000, 100000), winner], "basic")).toEqual(winner);
  });

  it("returns a draw for equal scores, including zero wins", () => {
    expect(overallWinner([player(0, 1, 1000), player(1, 1, 0)], "standard")).toBeNull();
    expect(overallWinner([player(0, 0, 0), player(1, 0, 0)], "standard")).toBeNull();
    expect(overallWinner([player(0, 2, 0, 5000), player(1, 0, 0, 5000)], "greedy")).toBeNull();
  });

  it("goes by the net worth with Greedy scoring, not by the rounds won", () => {
    const rich = player(1, 0, 0, 16000);
    expect(overallWinner([player(0, 3, 0, 9000), rich], "greedy")).toEqual(rich);
  });
});

describe("ranked", () => {
  it("puts one with a win above one with more points, as the original does", () => {
    const [first] = ranked([player(0, 0, 0, 6500), player(1, 1, 0, 4000)], "basic");
    expect(first.id).toBe(1);
  });
});
