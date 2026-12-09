import { describe, expect, it } from "vitest";

import { PlayerInfo } from "../../shared/protocol";
import { gameOutcome, overallWinner, ranked, winningTeam } from "./Standings";

const player = (id: number, wins: number, money: number, score = 0): PlayerInfo => ({
  id,
  name: `Player ${id}`,
  wins,
  money,
  score,
  interest: 0,
  connected: true,
  tank: "tank",
  team: 0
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

describe("a game of teams", () => {
  /** Players 0 and 2 are in the first team, 1 and 3 in the second. */
  const inTeams = (wins: number[]) => wins.map((won, id) => ({ ...player(id, won, 0), team: id % 2 }));

  it("is won by the team that won the most rounds, with all of its players", () => {
    expect(winningTeam(inTeams([2, 1, 2, 1]))).toBe(0);
    expect(winningTeam(inTeams([0, 3, 0, 3]))).toBe(1);
    expect(gameOutcome(inTeams([2, 1, 2, 1]), { scoring: "standard", teams: "standard" })).toEqual({
      byTeam: true,
      team: 0,
      winner: null
    });
    // Whatever the scoring: the richest player does not win a game of teams alone
    const rich = inTeams([1, 2, 1, 2]).map((one) => (one.id === 0 ? { ...one, score: 90000 } : one));
    expect(gameOutcome(rich, { scoring: "greedy", teams: "corporate" })).toMatchObject({ byTeam: true, team: 1 });
  });

  it("is a draw when no team won more rounds than the others", () => {
    expect(winningTeam(inTeams([1, 1, 1, 1]))).toBeNull();
    expect(winningTeam(inTeams([0, 0, 0, 0]))).toBeNull();
    expect(gameOutcome(inTeams([1, 1, 1, 1]), { scoring: "standard", teams: "standard" })).toEqual({
      byTeam: true,
      team: null,
      winner: null
    });
  });

  it("is won by a player in a Vicious game, where only the last tank wins a round", () => {
    const players = inTeams([2, 1, 0, 1]);
    expect(gameOutcome(players, { scoring: "standard", teams: "vicious" })).toEqual({
      byTeam: false,
      team: null,
      winner: players[0]
    });
  });

  it("is won by a player with no teams, and when everyone is in the same team", () => {
    const players = inTeams([2, 1, 0, 1]);
    expect(gameOutcome(players, { scoring: "standard", teams: "none" }).winner).toEqual(players[0]);
    const together = players.map((one) => ({ ...one, team: 1 }));
    expect(gameOutcome(together, { scoring: "standard", teams: "standard" })).toMatchObject({
      byTeam: false,
      winner: { id: 0 }
    });
  });
});
