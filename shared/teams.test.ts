import { describe, expect, it } from "vitest";

import { areAllies, isRoundOver, smallerTeam, teamMark, teamName, teamsInPlay } from "./teams";

/** Players 0 and 2 are in the first team, 1 and 3 in the second. */
const teams = { 0: 0, 1: 1, 2: 0, 3: 1 };

describe("the teams of a game", () => {
  it("are marked with a letter", () => {
    expect([0, 1, 2, 3].map(teamMark)).toEqual(["A", "B", "C", "D"]);
    expect(teamName(1)).toBe("Team B");
  });

  it("are in play only when the players are of at least two of them", () => {
    expect(teamsInPlay("standard", [{ team: 0 }, { team: 1 }])).toBe("standard");
    expect(teamsInPlay("vicious", [{ team: 2 }, { team: 2 }, { team: 0 }])).toBe("vicious");
    expect(teamsInPlay("corporate", [{ team: 1 }, { team: 1 }])).toBe("none");
    expect(teamsInPlay("standard", [])).toBe("none");
    expect(teamsInPlay("none", [{ team: 0 }, { team: 1 }])).toBe("none");
  });

  it("get a new player in the smaller of the first two, the first when they are as large", () => {
    expect(smallerTeam([])).toBe(0);
    expect(smallerTeam([{ team: 0 }])).toBe(1);
    expect(smallerTeam([{ team: 0 }, { team: 1 }])).toBe(0);
    expect(smallerTeam([{ team: 1 }, { team: 1 }, { team: 0 }])).toBe(0);
    // The other teams are only for those who choose them
    expect(smallerTeam([{ team: 2 }, { team: 3 }, { team: 0 }])).toBe(1);
  });
});

describe("allies", () => {
  const everyone = [0, 1, 2, 3];

  it("are the players of the same team, in a game of teams", () => {
    for (const mode of ["standard", "corporate", "vicious"] as const) {
      expect(areAllies(mode, teams, everyone, 0, 2)).toBe(true);
      expect(areAllies(mode, teams, everyone, 0, 1)).toBe(false);
    }
    expect(areAllies("none", teams, everyone, 0, 2)).toBe(false);
  });

  it("are never a tank and itself, or a player that is not there", () => {
    expect(areAllies("standard", teams, everyone, 0, 0)).toBe(false);
    expect(areAllies("standard", teams, everyone, 7, 8)).toBe(false);
  });

  it("stay allies in a Vicious game only while a tank of another team is left", () => {
    expect(areAllies("vicious", teams, [0, 2, 3], 0, 2)).toBe(true);
    expect(areAllies("vicious", teams, [0, 2], 0, 2)).toBe(false);
    expect(areAllies("standard", teams, [0, 2], 0, 2)).toBe(true);
  });
});

describe("the end of a round", () => {
  it("is when at most one tank is left, with or without teams", () => {
    for (const mode of ["none", "standard", "corporate", "vicious"] as const) {
      expect(isRoundOver(mode, teams, [])).toBe(true);
      expect(isRoundOver(mode, teams, [3])).toBe(true);
      expect(isRoundOver(mode, teams, [0, 1])).toBe(false);
    }
  });

  it("is when the tanks left are of one team, with Standard and Corporate teams", () => {
    expect(isRoundOver("standard", teams, [0, 2])).toBe(true);
    expect(isRoundOver("corporate", teams, [1, 3])).toBe(true);
    expect(isRoundOver("standard", teams, [0, 2, 3])).toBe(false);
  });

  it("is not when a team is left, without teams and in a Vicious game", () => {
    expect(isRoundOver("none", teams, [0, 2])).toBe(false);
    expect(isRoundOver("vicious", teams, [0, 2])).toBe(false);
  });
});
