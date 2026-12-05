import { describe, expect, it } from "vitest";

import { PlayerInfo } from "../../shared/protocol";
import { overallWinner } from "./Standings";

const player = (id: number, wins: number, money: number): PlayerInfo => ({
  id,
  name: `Player ${id}`,
  wins,
  money,
  connected: true,
  tank: "tank"
});

describe("overallWinner", () => {
  it("uses round wins independently of money and connection status", () => {
    const winner = { ...player(1, 2, 0), connected: false };
    expect(overallWinner([player(0, 1, 100000), winner])).toEqual(winner);
  });

  it("returns a draw for equal scores, including zero wins", () => {
    expect(overallWinner([player(0, 1, 1000), player(1, 1, 0)])).toBeNull();
    expect(overallWinner([player(0, 0, 0), player(1, 0, 0)])).toBeNull();
  });
});
