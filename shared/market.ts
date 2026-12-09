import type { Item } from "./economy";

/**
 * The Free Market of the original (Economics menu, off by default): the prices of the shop follow the
 * demand. What is bought a lot gets more expensive and what nobody buys gets cheaper, with a delay
 * and a little bounce. That much is from the manual. How fast and how far the prices move was not
 * measured from the original: every number here is a value of our own (docs/ORIGINAL.md, "Free Market").
 *
 * A price is its list price times a level, which starts at 1. Once between two rounds each level
 * moves, from what was bought and sold in the shop before the round: it is pulled towards a target
 * that the demand sets, and keeps a part of its last move, which is what delays it and makes it
 * bounce. Nothing in it is random, and the prices stay as they are while a shop is open.
 */

/** A price never goes below this part of its list price. Our own value. */
export const MARKET_FLOOR = 0.5;
/** A price never goes above this many times its list price. Our own value. */
export const MARKET_CEILING = 2;
/** The level a price heads for when nobody buys the item. Our own value. */
export const MARKET_IDLE = 0.8;
/**
 * How much higher the level heads for each bundle that each player bought, on average, and lower for each
 * that was sold: with a third of the players buying a bundle the price heads for its list price. Our own value.
 */
export const MARKET_DEMAND = 0.6;
/** How large a part of the way to where it is heading a level is pulled in one move. Our own value. */
export const MARKET_PULL = 0.5;
/** How large a part of its last move a level makes again: the delay and the bounce. Our own value. */
export const MARKET_MOMENTUM = 0.5;
/**
 * The most a level moves at a time. Less than what is lost by selling (SELL_RATE in shared/economy.ts) at
 * the list price, so that what is bought there is not sold with a profit one round later. Our own value.
 */
export const MARKET_STEP = 0.15;

/** The market of one game. An item that is not in a record is at its list price, has not moved, or was not traded. */
export interface Market {
  /** The price of each item as a part of its list price. */
  levels: Record<string, number>;
  /** The last move of each level. */
  moves: Record<string, number>;
  /** How many bundles of each item were bought, less those sold, since the prices last moved. */
  demand: Record<string, number>;
}

export const newMarket = (): Market => ({ levels: {}, moves: {}, demand: {} });

/**
 * Whether the market moves the price of an item: not of what there is no end of, and not of Auto
 * Defense, whose price goes by the rounds left, as measured from the original.
 */
export const isOnMarket = (item: Item) => Number.isFinite(item.bundle) && item.id !== "auto-defense";

/** The price of a bundle of an item on a market, in whole dollars. */
export const marketPrice = (market: Market, item: Item) =>
  isOnMarket(item) ? Math.max(1, Math.round(item.price * (market.levels[item.id] ?? 1))) : item.price;

/** So many of an item were bought in the shop, or sold when the number is negative. */
export function trade(market: Market, item: Item, count: number) {
  if (isOnMarket(item)) market.demand[item.id] = (market.demand[item.id] ?? 0) + count / item.bundle;
}

const within = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
/** Levels are kept to four decimals, so that they are the same wherever they are counted. */
const rounded = (value: number) => Math.round(value * 10000) / 10000;

/**
 * The prices move, once between two rounds, by what a game of so many players bought and sold since
 * they last moved.
 */
export function moveMarket(market: Market, items: readonly Item[], players: number) {
  for (const item of items) {
    if (!isOnMarket(item)) continue;
    const level = market.levels[item.id] ?? 1;
    const demand = (market.demand[item.id] ?? 0) / Math.max(1, players);
    const target = within(MARKET_IDLE + MARKET_DEMAND * demand, MARKET_FLOOR, MARKET_CEILING);
    const move = within(
      MARKET_MOMENTUM * (market.moves[item.id] ?? 0) + MARKET_PULL * (target - level),
      -MARKET_STEP,
      MARKET_STEP
    );
    const next = within(rounded(level + move), MARKET_FLOOR, MARKET_CEILING);
    market.levels[item.id] = next;
    // A price that is stopped by a limit has no move left to make again
    market.moves[item.id] = rounded(next - level);
  }
  market.demand = {};
}

/** The prices of the day: of a bundle of each of the items the market moves, by its id. */
export const marketPrices = (market: Market, items: readonly Item[]): Record<string, number> =>
  Object.fromEntries(items.filter(isOnMarket).map((item) => [item.id, marketPrice(market, item)]));
