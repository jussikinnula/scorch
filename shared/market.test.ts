// @vitest-environment node
import { describe, expect, it } from "vitest";

import { findItem, ITEMS, sellPrice } from "./economy";
import {
  isOnMarket,
  MARKET_CEILING,
  MARKET_FLOOR,
  MARKET_IDLE,
  MARKET_STEP,
  marketPrice,
  marketPrices,
  moveMarket,
  newMarket,
  trade
} from "./market";

describe("the free market", () => {
  const missile = findItem("missile")!;
  const tracer = findItem("tracer")!;
  /** The levels of an item over so many moves of a market in which each of four players buys so many bundles of it before each. */
  const levels = (bundles: number, moves: number) => {
    const market = newMarket();
    const seen: number[] = [];
    for (let move = 0; move < moves; move++) {
      trade(market, missile, 4 * bundles * missile.bundle);
      moveMarket(market, ITEMS, 4);
      seen.push(market.levels.missile);
    }
    return seen;
  };

  it("starts with every price at its list price", () => {
    const market = newMarket();
    for (const item of ITEMS) expect(marketPrice(market, item)).toBe(item.price);
  });

  it("makes what nobody buys cheaper, with a delay and a little bounce", () => {
    // Half of the way at first, then past where it is heading, and back
    expect(levels(0, 7)).toEqual([0.9, 0.8, 0.75, 0.75, 0.775, 0.8, 0.8125]);
    const later = levels(0, 40);
    expect(later[39]).toBeCloseTo(MARKET_IDLE, 3);
  });

  it("makes what is bought a lot more expensive, no more than a step at a time", () => {
    // Everyone buys a bundle before every round: the price heads for 1.4 times the list price, and goes past it first
    expect(levels(1, 5)).toEqual([1.15, 1.3, 1.425, 1.475, 1.4625]);
    expect(levels(1, 40)[39]).toBeCloseTo(1.4, 3);
    const market = newMarket();
    trade(market, missile, 99);
    moveMarket(market, ITEMS, 1);
    expect(market.levels.missile).toBe(1 + MARKET_STEP);
    expect(marketPrice(market, missile)).toBe(Math.round(missile.price * (1 + MARKET_STEP)));
    // What was not traded went the other way
    expect(marketPrice(market, tracer)).toBe(Math.round(tracer.price * 0.9));
  });

  it("keeps every price between the floor and the ceiling", () => {
    for (const level of levels(20, 30)) expect(level).toBeLessThanOrEqual(MARKET_CEILING);
    expect(levels(20, 30)[29]).toBe(MARKET_CEILING);
    for (const level of levels(-20, 30)) expect(level).toBeGreaterThanOrEqual(MARKET_FLOOR);
    expect(levels(-20, 30)[29]).toBe(MARKET_FLOOR);
  });

  it("forgets what was bought once the prices have moved by it", () => {
    const market = newMarket();
    trade(market, missile, 20);
    trade(market, missile, -5);
    expect(market.demand).toEqual({ missile: 3 });
    moveMarket(market, ITEMS, 2);
    expect(market.demand).toEqual({});
  });

  it("does not pay to buy at the list price and sell one round later, but buying low and selling high can pay", () => {
    const market = newMarket();
    const paid = marketPrice(market, missile);
    trade(market, missile, 99);
    moveMarket(market, ITEMS, 1);
    expect(sellPrice(missile, missile.bundle, marketPrice(market, missile))).toBeLessThan(paid);

    const low = { ...newMarket(), levels: { missile: MARKET_FLOOR } };
    const cheap = marketPrice(low, missile);
    for (let round = 0; round < 2; round++) {
      trade(low, missile, 20);
      moveMarket(low, ITEMS, 2);
    }
    expect(sellPrice(missile, missile.bundle, marketPrice(low, missile))).toBeGreaterThan(cheap);
  });

  it("leaves alone what there is no end of, and Auto Defense, whose price goes by the rounds left", () => {
    const market = newMarket();
    const free = findItem("baby-missile")!;
    const defense = findItem("auto-defense")!;
    expect(isOnMarket(free)).toBe(false);
    expect(isOnMarket(defense)).toBe(false);
    trade(market, defense, 1);
    expect(market.demand).toEqual({});
    for (let move = 0; move < 5; move++) moveMarket(market, ITEMS, 2);
    expect(marketPrice(market, defense)).toBe(defense.price);
    expect(marketPrice(market, free)).toBe(free.price);
    const prices = marketPrices(market, ITEMS);
    expect(prices).not.toHaveProperty("auto-defense");
    expect(prices).not.toHaveProperty("baby-missile");
    expect(prices.missile).toBe(marketPrice(market, missile));
  });
});
