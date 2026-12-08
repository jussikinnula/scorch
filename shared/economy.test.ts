// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  autoDefensePrice,
  damageReward,
  findItem,
  isForSale,
  isUseless,
  netWorth,
  priceNow,
  sellCount,
  sellPrice,
  buyOffer,
  survivalReward,
  withInterest
} from "./economy";
import { ACCESSORIES } from "./accessories";
import { findWeapon } from "./weapons";
import { WEAPONS } from "./weapons";

describe("the economy", () => {
  it("pays for the damage to others, more for destroying a tank: 3,500 for a whole tank, as in the original", () => {
    for (const scoring of ["standard", "greedy"] as const) {
      expect(damageReward(scoring, false, 30, false)).toBe(600);
      expect(damageReward(scoring, false, 30, true)).toBe(2100);
      expect(damageReward(scoring, false, 100, true)).toBe(3500);
    }
  });

  it("takes 1,500 from a player who destroys its own whole tank, as in the original", () => {
    expect(damageReward("standard", true, 100, true)).toBe(-1500);
    expect(damageReward("standard", true, 20, false)).toBe(-300);
    expect(damageReward("basic", true, 100, true)).toBe(-1500);
  });

  it("pays only for kills in Basic scoring, as the original: 4,000 for a tank, nothing for damage", () => {
    expect(damageReward("basic", false, 30, false)).toBe(0);
    expect(damageReward("basic", false, 30, true)).toBe(4000);
    expect(damageReward("basic", true, 30, false)).toBe(0);
  });

  it("pays the last one left 5,000, or in Basic scoring 1,000 for each tank of the round, as measured", () => {
    expect(survivalReward("standard", 2)).toBe(5000);
    expect(survivalReward("greedy", 6)).toBe(5000);
    expect(survivalReward("basic", 2)).toBe(2000);
    expect(survivalReward("basic", 4)).toBe(4000);
  });

  it("counts the net worth as the money and four fifths of the price of the items, as the original", () => {
    // A Lazy Boy is $20,000 for two: one left was worth $8,000 in the measured game
    expect(netWorth(8500, { "lazy-boy": 1 })).toBe(16500);
    expect(netWorth(0, { "lazy-boy": 2 })).toBe(16000);
    // What there is no end of, and what is not known, is worth nothing
    expect(netWorth(-1500, { "baby-missile": 99, nothing: 3 })).toBe(-1500);
  });

  it("asks for Auto Defense what the original asks, by the rounds left and the interest", () => {
    // Read from the shop of the original: rounds left, interest in per cent, price
    const measured = [
      [10, 5, 12161],
      [1, 5, 1500],
      [2, 5, 2928],
      [5, 5, 6818],
      [20, 5, 19627],
      [10, 30, 6028],
      [3, 20, 3791],
      [10, 0, 1500]
    ];
    for (const [rounds, percent, price] of measured) expect(autoDefensePrice(rounds, percent)).toBe(price);
    const auto = findItem("auto-defense")!;
    expect(priceNow(auto, 10, 5)).toBe(12161);
    // The other items cost what they cost
    expect(priceNow(findItem("shield")!, 10, 5)).toBe(20000);
    // It is sold back at four fifths of what it costs now
    expect(sellPrice(auto, 1, priceNow(auto, 10, 5))).toBe(9728);
  });

  it("pays interest on money at the rate of the room, not on debts", () => {
    expect(withInterest(5000, 5)).toBe(5250);
    expect(withInterest(5000, 30)).toBe(6500);
    expect(withInterest(5000, 0)).toBe(5000);
    expect(withInterest(19, 5)).toBe(19);
    expect(withInterest(-1500, 5)).toBe(-1500);
  });

  it("sells every weapon of the arms level but the one everyone always has", () => {
    expect(WEAPONS.filter((weapon) => !isForSale(weapon, 4)).map((weapon) => weapon.id)).toEqual(["baby-missile"]);
    const basic = WEAPONS.filter((weapon) => isForSale(weapon, 0)).map((weapon) => weapon.id);
    expect(basic).toContain("missile");
    expect(basic).not.toContain("nuke");
    expect(basic).not.toContain("mirv");
  });

  it("counts as useless what the settings leave nothing to do, as the shop of the original hides them", () => {
    const settings = { traces: false, suspendDirt: 30, tunnelling: true };
    const useless = (more: Partial<typeof settings>) =>
      [...WEAPONS, ...ACCESSORIES].filter((item) => isUseless(item, { ...settings, ...more })).map((item) => item.id);
    expect(useless({})).toEqual([]);
    // With Trace Paths on every shot leaves a trace: the one the manual names
    expect(useless({ traces: true })).toEqual(["smoke-tracer"]);
    expect(useless({ suspendDirt: 0 })).toEqual(["earth-disrupter"]);
    expect(useless({ tunnelling: false })).toEqual(["contact-trigger"]);
  });

  it("sells a whole bundle, or the part that still fits under 99 for a fifth more each", () => {
    // The example of the manual: with 94 of an item sold 10 for $10,000, 5 for $6,000
    const item = { id: "x", name: "X", price: 10000, bundle: 10, armsLevel: 0 };
    expect(buyOffer(item, 0)).toEqual({ count: 10, price: 10000 });
    expect(buyOffer(item, 89)).toEqual({ count: 10, price: 10000 });
    expect(buyOffer(item, 94)).toEqual({ count: 5, price: 6000 });
    expect(buyOffer(item, 98)).toEqual({ count: 1, price: 1200 });
    expect(buyOffer(item, 99)).toBeNull();
    // To the nearest dollar, which is our own choice
    expect(buyOffer(findWeapon("tracer")!, 80)).toEqual({ count: 19, price: 11 });
    // What a player can have only one of is sold whole or not at all, at the price it has now
    const auto = findItem("auto-defense")!;
    expect(buyOffer(auto, 0, 4289)).toEqual({ count: 1, price: 4289 });
    expect(buyOffer(auto, 1, 4289)).toBeNull();
  });

  it("buys items back at four fifths of their price, a bundle or the rest of one at a time", () => {
    const missile = findWeapon("missile")!;
    expect(sellCount(missile, 12)).toBe(5);
    expect(sellCount(missile, 3)).toBe(3);
    expect(sellPrice(missile, 5)).toBe(1500);
    expect(sellPrice(missile, 3)).toBe(900);
    expect(sellPrice(findWeapon("tracer")!, 19)).toBe(7);
  });
});
