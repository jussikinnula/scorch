import { describe, expect, it } from "vitest";

import {
  areAllies,
  areEven,
  EMBLEM_SIZE,
  isRoundOver,
  mayChangeTeam,
  powerScale,
  teamPower,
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
  it("are two, Vanguard and Aegis, each with a name, colours and an emblem of its own", () => {
    expect(TEAM_LIST).toHaveLength(TEAMS);
    expect([0, 1].map(teamName)).toEqual(["Team Vanguard", "Team Aegis"]);
    // An emblem is shapes that are closed paths inside its square, filled with the colours of the team
    for (const { emblem, colours } of TEAM_LIST) {
      expect(emblem.length).toBeGreaterThan(2);
      for (const part of emblem) {
        expect(part.d).toMatch(/^M[-\d. A-Za-z]+Z$/);
        expect(colours[part.fill]).toMatch(/^#[0-9a-f]{6}$/);
        // The points that end a line or a curve are inside the square (the turns of an arc are not points)
        const points = part.d
          .replace(/[aA][^A-Za-z]*/g, "")
          .match(/-?\d+(\.\d+)?/g)!
          .map(Number);
        for (const point of points) {
          expect(point).toBeGreaterThanOrEqual(0);
          expect(point).toBeLessThanOrEqual(EMBLEM_SIZE);
        }
      }
      // The outline is the first shape, in the colour of the team, and each emblem uses all three colours
      expect(emblem[0].fill).toBe("main");
      expect(new Set(emblem.map((part) => part.fill)).size).toBe(3);
    }
    expect(TEAM_LIST[0].emblem).not.toEqual(TEAM_LIST[1].emblem);
    // In one colour the emblem is its outline with what is dark left out as holes: the outline comes first
    for (const { emblem, mono } of TEAM_LIST) {
      expect(mono.startsWith(emblem[0].d)).toBe(true);
      expect(mono.length).toBeGreaterThan(emblem[0].d.length);
      expect(mono).toMatch(/^M[-\d. A-Za-z]+Z$/);
    }
    expect(TEAM_LIST[0].colours.main).not.toBe(TEAM_LIST[1].colours.main);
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

  it("are made even when players have left: those of the larger team who joined last change", () => {
    const [ann, bob, cid, dee] = [{ team: 0 }, { team: 0 }, { team: 0 }, { team: 0 }];
    expect(movedToEven([ann, bob])).toEqual([bob]);
    expect(movedToEven([ann, bob, cid])).toEqual([cid]);
    expect(movedToEven([ann, bob, cid, dee])).toEqual([cid, dee]);
    expect(movedToEven([{ team: 0 }, { team: 1 }, { team: 0 }])).toEqual([]);
    expect(movedToEven([])).toEqual([]);
    // The one who joined last is not always the last of the list: a new player takes the number of one who left
    const [eve, fay, gus] = [
      { team: 1, joined: 5 },
      { team: 1, joined: 2 },
      { team: 1, joined: 3 }
    ];
    expect(movedToEven([eve, fay, gus])).toEqual([eve]);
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

describe("the power of the teams in a round", () => {
  it("is the tanks each team has left and the energy of those together", () => {
    const tanks = [
      { id: 0, energy: 100 },
      { id: 1, energy: 40 },
      { id: 2, energy: 0 },
      { id: 3, energy: 20 }
    ];
    // Players 0 and 2 are of the first team, 1 and 3 of the second
    const power = teamPower(tanks, teams);
    expect(power).toEqual([
      { tanks: 1, energy: 100 },
      { tanks: 2, energy: 60 }
    ]);
  });

  it("counts what the shields of the tanks that are left have, one for one with their energy", () => {
    const tanks = [
      { id: 0, energy: 50, shield: 100 },
      { id: 1, energy: 100, shield: 0 },
      // A destroyed tank counts for nothing, whatever its shield had
      { id: 2, energy: 0, shield: 40 },
      { id: 3, energy: 30 }
    ];
    const power = teamPower(tanks, teams);
    expect(power).toEqual([
      { tanks: 1, energy: 150 },
      { tanks: 2, energy: 130 }
    ]);
  });

  it("fills its bar on the same scale for both teams: the larger team at full energy, or more with shields", () => {
    // Players 0 and 2 are of the first team, 1 and 3 of the second: two tanks each, one of them destroyed
    const tanks = [
      { id: 0, energy: 100 },
      { id: 1, energy: 40 },
      { id: 2, energy: 0 },
      { id: 3, energy: 20 }
    ];
    expect(powerScale(tanks, teams, teamPower(tanks, teams))).toBe(200);
    // Three tanks against one: the one fills a third of its half at full energy
    const uneven = [
      { id: 0, energy: 100 },
      { id: 2, energy: 100 },
      { id: 4, energy: 100 },
      { id: 1, energy: 100 }
    ];
    expect(powerScale(uneven, { ...teams, 4: 0 }, teamPower(uneven, { ...teams, 4: 0 }))).toBe(300);
    // A team past full energy with its shields sets the scale
    const shielded = [
      { id: 0, energy: 100, shield: 150 },
      { id: 1, energy: 100 }
    ];
    expect(powerScale(shielded, teams, teamPower(shielded, teams))).toBe(250);
    expect(powerScale([], teams, teamPower([], teams))).toBe(1);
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
