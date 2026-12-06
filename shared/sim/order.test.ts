import { describe, expect, it } from "vitest";

import { playOrder } from "./order";

describe("the order of the turns of a round", () => {
  // Four players, whose tanks stand from the left to the right as 2, 0, 3, 1
  const tanks = [
    { id: 0, x: 400 },
    { id: 1, x: 1100 },
    { id: 2, x: 150 },
    { id: 3, x: 800 }
  ];
  const players = [0, 1, 2, 3].map((id) => ({ id, rank: 0 }));
  const of = { players, tanks, round: 1 };

  it("goes from the left to the right from a player drawn to go first, as measured from the original", () => {
    expect(playOrder("random", of, () => 0)).toEqual([2, 0, 3, 1]);
    expect(playOrder("random", of, () => 0.3)).toEqual([0, 3, 1, 2]);
    expect(playOrder("random", of, () => 0.6)).toEqual([3, 1, 2, 0]);
    expect(playOrder("random", of, () => 0.99)).toEqual([1, 2, 0, 3]);
  });

  it("lets the last of the ranking go first with Losers-First, and the best with Winners-First", () => {
    const ranked = { ...of, players: [3, 0, 7, 1].map((rank, id) => ({ id, rank })) };
    expect(playOrder("winners-first", ranked, () => 0)).toEqual([2, 0, 3, 1]);
    expect(playOrder("losers-first", ranked, () => 0)).toEqual([1, 3, 0, 2]);
    // Those who are as good are in the order they joined in the ranking
    expect(playOrder("winners-first", of, () => 0.5)).toEqual([0, 1, 2, 3]);
    expect(playOrder("losers-first", of, () => 0.5)).toEqual([3, 2, 1, 0]);
  });

  it("passes the first turn from one player to the next each round with Round-Robin", () => {
    const first = (round: number) => playOrder("round-robin", { ...of, round }, () => 0.5);
    expect(first(1)).toEqual([0, 3, 1, 2]);
    expect(first(2)).toEqual([1, 2, 0, 3]);
    expect(first(3)).toEqual([2, 0, 3, 1]);
    expect(first(4)).toEqual([3, 1, 2, 0]);
    expect(first(5)).toEqual(first(1));
  });

  it("has every player once, and none when there are no players", () => {
    for (const mode of ["random", "losers-first", "winners-first", "round-robin"] as const) {
      expect([...playOrder(mode, of, () => 0.7)].sort()).toEqual([0, 1, 2, 3]);
      expect(playOrder(mode, { players: [], tanks: [], round: 1 }, () => 0.7)).toEqual([]);
    }
  });
});
