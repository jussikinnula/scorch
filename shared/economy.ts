import { ACCESSORIES, findAccessory } from "./accessories";
import type { RoomSettings, ScoringMode } from "./protocol";
import { findWeapon, MAX_ITEMS, WEAPONS } from "./weapons";

/** What the shop sells: a weapon or an accessory. */
export interface Item {
  id: string;
  name: string;
  /** The price of a bundle in dollars. */
  price: number;
  /** How many are got with one purchase. Infinity: everyone always has these. */
  bundle: number;
  /** The lowest arms level (0-4) of a game where it can be bought. */
  armsLevel: number;
  /** How many a player can have at most, when it is not MAX_ITEMS. */
  most?: number;
}

/** Everything the shop knows of, the weapons first. */
export const ITEMS: readonly Item[] = [...WEAPONS, ...ACCESSORIES];

export const findItem = (id: string): Item | undefined => findWeapon(id) ?? findAccessory(id);

/** How many of an item a player can have at most. */
export const mostOf = (item: Item) => item.most ?? MAX_ITEMS;

/**
 * The money of the game: what a player earns in a round, and what is done with it between the
 * rounds. The points a player scores are money, as in the original, in one of its three Scoring Modes
 * (docs/ORIGINAL.md, "Scoring"): Basic pays only for kills and for surviving, Standard also for all
 * damage, and Greedy pays as Standard but ranks the players by what they are worth. What is marked
 * measured was read from the original, the rest are our own values.
 */

/** What the player whose tank is the last one left gets in Standard and Greedy scoring, however many played. Measured. */
export const ROUND_WIN = 5000;
/** What a player gets for each point of energy its shots take from the tanks of others. Our own value. */
export const DAMAGE_REWARD = 20;
/**
 * What a player gets on top of that for destroying the tank of another. Our own value, chosen so that
 * a whole tank is worth the measured 3,500 with the damage.
 */
export const KILL_REWARD = 1500;
/**
 * What a player loses for each point of energy its shots take from its own tank. A player who
 * destroyed its own whole tank had 1,500 less after the round: that much is measured, that it goes
 * by the point is our reading of it. Money can go below zero, as it does in the original.
 */
export const SELF_DAMAGE_PENALTY = 15;
/** What a player gets in Basic scoring for destroying the tank of another. Measured. */
export const BASIC_KILL = 4000;
/** What a player loses in Basic scoring for destroying its own tank. Measured. */
export const BASIC_SELF_KILL = 1500;
/** What the last one left gets in Basic scoring for each tank the round started with. Measured with two, three and four. */
export const BASIC_SURVIVAL = 1000;
/** How long the shop is open between two rounds at most, in milliseconds. It closes sooner when everyone is ready. */
export const SHOP_TIME = 60000;

/**
 * What a shot that took energy from a tank is worth to the one who fired it. Damage to a shield is
 * worth as much as damage to a tank (never destroyed, never its own); in Basic scoring only a tank
 * destroyed counts.
 */
export function damageReward(scoring: ScoringMode, own: boolean, amount: number, destroyed: boolean) {
  if (scoring === "basic") {
    if (!destroyed) return 0;
    return own ? -BASIC_SELF_KILL : BASIC_KILL;
  }
  if (own) return -amount * SELF_DAMAGE_PENALTY;
  return amount * DAMAGE_REWARD + (destroyed ? KILL_REWARD : 0);
}

/** What the player whose tank is the last one left of a round gets, by how many tanks the round started with. */
export const survivalReward = (scoring: ScoringMode, tanks: number) =>
  scoring === "basic" ? BASIC_SURVIVAL * tanks : ROUND_WIN;

/** Money after the interest of one round, at a rate in per cent. Debts earn none. */
export const withInterest = (money: number, percent: number) =>
  money > 0 ? money + Math.floor((money * percent) / 100) : money;

/** Whether a weapon is sold in a shop of an arms level: all but those there is no end of and those of a higher level. */
export const isForSale = (weapon: Item, armsLevel: number) =>
  Number.isFinite(weapon.bundle) && weapon.armsLevel <= armsLevel;

/**
 * Whether the settings of a game make an item useless, as the shop of the original hides such items
 * unless Useless Items is on. The manual names the Smoke Tracer with Trace Paths on, where every shot
 * leaves a trace; the other two are our own reading of the same rule: an Earth Disrupter when no dirt
 * hangs in the air, and a Contact Trigger when nothing tunnels.
 */
export const isUseless = (item: Item, settings: Pick<RoomSettings, "traces" | "suspendDirt" | "tunnelling">) =>
  (item.id === "smoke-tracer" && settings.traces) ||
  (item.id === "earth-disrupter" && settings.suspendDirt === 0) ||
  (item.id === "contact-trigger" && !settings.tunnelling);

/**
 * How much more an item costs when only a part of a bundle is sold, because a whole one would take the
 * player past the most it can have. The manual of the original: about 20 % more per item.
 */
export const PART_RATE = 1.2;

/**
 * What the shop sells of an item to a player who has so many of it: a whole bundle at its price, or the
 * part of one that still fits, at more per item (the example of the manual: with 94 of an item sold 10
 * for $10,000, 5 for $6,000). Null when the player has all it can have. How the original rounds the
 * price of a part is not measured: ours is rounded to the nearest dollar.
 */
export function buyOffer(item: Item, owned: number, price = item.price): { count: number; price: number } | null {
  const count = Math.min(item.bundle, mostOf(item) - owned);
  if (count <= 0) return null;
  if (count >= item.bundle) return { count, price };
  return { count, price: Math.round((price / item.bundle) * count * PART_RATE) };
}

/**
 * What the shop pays for an item that is sold back, as a part of what it costs. Our own value: the
 * manual of the original only says that items are usually sold at a loss.
 */
export const SELL_RATE = 0.8;

/** How many of a weapon are sold at a time: a bundle, or what the player has left of one. */
export const sellCount = (weapon: Item, owned: number) => Math.min(owned, weapon.bundle);

/** What the shop pays for a number of a weapon, at the price it is sold at now. */
export const sellPrice = (weapon: Item, count: number, price = weapon.price) =>
  Math.floor((price / weapon.bundle) * count * SELL_RATE);

/**
 * What Auto Defense costs, which lasts for the rest of the game: as measured from the original, $1,500 for
 * each round that is left, each round after the next counted at what it is worth now with the interest of
 * the room (docs/ORIGINAL.md, "Auto Defense"). With no interest the original asks only $1,500, however many
 * rounds are left: that is measured too.
 */
export function autoDefensePrice(roundsLeft: number, percent: number) {
  const base = findAccessory("auto-defense")!.price;
  if (percent <= 0) return base;
  let price = 0;
  for (let round = 0; round < Math.max(1, roundsLeft); round++) price += base / (1 + percent / 100) ** round;
  return Math.floor(price + 1e-9);
}

/** What an item costs in the shop now, with so many rounds left in a room of an interest rate: only Auto Defense changes. */
export const priceNow = (item: Item, roundsLeft: number, percent: number) =>
  item.id === "auto-defense" ? autoDefensePrice(roundsLeft, percent) : item.price;

/**
 * What a player is worth, which Greedy scoring ranks the players by: the money, and what the shop
 * would pay for everything the player has. The original counts the items at four fifths of their
 * price, as measured, which is what our shop pays for them.
 */
export function netWorth(money: number, owned: Record<string, number>, price = (item: Item) => item.price) {
  let worth = money;
  for (const [id, count] of Object.entries(owned)) {
    const item = findItem(id);
    if (item && Number.isFinite(item.bundle) && count > 0) worth += sellPrice(item, count, price(item));
  }
  return worth;
}
