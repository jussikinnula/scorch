import { describe, expect, it } from "vitest";

import {
  areAllies,
  areEven,
  emblemDots,
  isRoundOver,
  mayChangeTeam,
  movedToEven,
  smallerTeam,
  TEAM_LIST,
  teamName,
  teamSizes,
  teamsInPlay
} from "./teams";
import { TEAMS } from "./protocol";

/** Players 0 and 2 are in the first team, 1 and 3 in the second. */
const teams = { 0: 0, 1: 1, 2: 0, 3: 1 };

describe("the teams of a game", () => {
  it("are two, each with a name and an emblem of its own", () => {
    expect(TEAM_LIST).toHaveLength(TEAMS);
    expect([0, 1].map(teamName)).toEqual(["Team Scorch", "Team Earth"]);
    // An emblem is a square of dots, and the two are not the same picture or colour
    for (const { emblem } of TEAM_LIST) {
      expect(emblem).toHaveLength(7);
      for (const row of emblem) expect(row).toMatch(/^[.#]{7}$/);
    }
    expect(emblemDots(0)).not.toEqual(emblemDots(1));
    expect(emblemDots(0).length).toBeGreaterThan(10);
    expect(emblemDots(1)[0]).toEqual({ x: 3, y: 1 });
    expect(TEAM_LIST[0].colour).not.toBe(TEAM_LIST[1].colour);
  });

  it("stay even: a player may change its team only when both then have as many, or one of them one more", () => {
    const players = (...teams: number[]) => teams.map((team) => ({ team }));
    expect(teamSizes(players(0, 1, 0))).toEqual([2, 1]);
    expect(areEven([2, 1])).toBe(true);
    expect(areEven([2, 2])).toBe(true);
    expect(areEven([3, 1])).toBe(false);
    // One of the larger team may change, and one of the smaller may not
    expect(mayChangeTeam(players(0, 1, 0), 0, 1)).toBe(true);
    expect(mayChangeTeam(players(0, 1, 0), 1, 0)).toBe(false);
    // With teams as large nobody can change, and staying is always allowed
    expect(mayChangeTeam(players(0, 1, 0, 1), 0, 1)).toBe(false);
    expect(mayChangeTeam(players(0, 1, 0, 1), 1, 1)).toBe(true);
    // A player alone in a room has both teams to choose from
    expect(mayChangeTeam(players(0), 0, 1)).toBe(true);
  });

  it("are made even when players have left: the last of the larger team change", () => {
    const [ann, bob, cid, dee] = [{ team: 0 }, { team: 0 }, { team: 0 }, { team: 0 }];
    expect(movedToEven([ann, bob])).toEqual([bob]);
    expect(movedToEven([ann, bob, cid])).toEqual([cid]);
    expect(movedToEven([ann, bob, cid, dee])).toEqual([cid, dee]);
    expect(movedToEven([{ team: 0 }, { team: 1 }, { team: 0 }])).toEqual([]);
    expect(movedToEven([])).toEqual([]);
  });

  it("are in play only when the players are of at least two of them", () => {
    expect(teamsInPlay("standard", [{ team: 0 }, { team: 1 }])).toBe("standard");
    expect(teamsInPlay("vicious", [{ team: 1 }, { team: 1 }, { team: 0 }])).toBe("vicious");
    expect(teamsInPlay("corporate", [{ team: 1 }, { team: 1 }])).toBe("none");
    expect(teamsInPlay("standard", [])).toBe("none");
    expect(teamsInPlay("none", [{ team: 0 }, { team: 1 }])).toBe("none");
  });

  it("get a new player in the smaller of the two, the first when they are as large", () => {
    expect(smallerTeam([])).toBe(0);
    expect(smallerTeam([{ team: 0 }])).toBe(1);
    expect(smallerTeam([{ team: 0 }, { team: 1 }])).toBe(0);
    expect(smallerTeam([{ team: 1 }, { team: 1 }, { team: 0 }])).toBe(0);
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
