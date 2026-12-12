import { ACCESSORIES } from "../../shared/accessories";
import { isForSale } from "../../shared/economy";
import { Random } from "../../shared/sim/random";
import { DEFAULT_WEAPON, findWeapon, MAX_ITEMS, WeaponKind, WEAPONS } from "../../shared/weapons";
import { ComputerKind } from "./aim";

/**
 * The kinds of weapons a computer player knows how to use: those that hurt where they come down.
 * It does not dig, bury, or use what needs batteries.
 */
const KINDS: WeaponKind[] = ["blast", "mirv", "leapfrog", "funky", "roller", "napalm", "sandhog"];

/**
 * How a computer player shops, by how good its kind is: the weaker kinds buy fewer and simpler things. The manual
 * of the original does not tell what its computer players buy, so this is our own.
 */
type Shopper = "simple" | "middling" | "keen";
const SHOPPERS: Record<ComputerKind, Shopper> = {
  moron: "simple",
  shooter: "simple",
  poolshark: "middling",
  tosser: "middling",
  chooser: "middling",
  spoiler: "keen",
  cyborg: "keen"
};

/** How many things a computer player buys before a round at the most, and how large a part of its money it spends on them. */
const BUYS: Record<Shopper, { most: number; share: number }> = {
  simple: { most: 1, share: 0.4 },
  middling: { most: 2, share: 0.7 },
  keen: { most: 4, share: 1 }
};

/** How often a computer player fires the free weapon though it has better ones: it saves them, and has its moods. */
const SAVES: Record<Shopper, number> = { simple: 0.5, middling: 0.3, keen: 0.15 };

const usable = (id: string) => {
  const weapon = findWeapon(id);
  return id !== DEFAULT_WEAPON && weapon !== undefined && KINDS.includes(weapon.kind);
};

/**
 * What a computer player buys before a round: a few weapons of the kinds it can use, picked by
 * chance from those it can afford, so that the computer players do not all turn up with the same
 * thing. What it does not have yet tempts it more than more of what it has. The better players also
 * buy parachutes now and then, which open by themselves.
 *
 * @param counts How many of each thing the player has.
 * @param prices With Free Market: the prices of the day, by the id of the item. What is not there costs its list price.
 * @returns The ids of what to buy, in order. The same thing can be there more than once.
 */
export function chooseShopping(
  kind: ComputerKind,
  money: number,
  armsLevel: number,
  counts: Record<string, number>,
  random: Random,
  prices: Record<string, number> = {}
): string[] {
  const shopper = SHOPPERS[kind];
  const { most, share } = BUYS[shopper];
  const have = { ...counts };
  const bought: string[] = [];
  let budget = money * share;
  const priceOf = (item: { id: string; price: number }) => prices[item.id] ?? item.price;
  const fits = (item: { id: string; price: number; bundle: number }) =>
    priceOf(item) <= budget && (have[item.id] ?? 0) + item.bundle <= MAX_ITEMS;
  const buy = (item: { id: string; price: number; bundle: number }) => {
    bought.push(item.id);
    budget -= priceOf(item);
    have[item.id] = (have[item.id] ?? 0) + item.bundle;
  };

  const parachute = ACCESSORIES.find((item) => item.id === "parachute");
  if (shopper !== "simple" && parachute && isForSale(parachute, armsLevel) && !have.parachute && fits(parachute)) {
    if (random() < (shopper === "keen" ? 0.5 : 0.25)) buy(parachute);
  }
  while (bought.length < most) {
    const choices = WEAPONS.filter((weapon) => usable(weapon.id) && isForSale(weapon, armsLevel) && fits(weapon));
    if (choices.length === 0) break;
    // Three lots for what it does not have, one for what it has
    const lots = choices.flatMap((weapon) => (have[weapon.id] ? [weapon] : [weapon, weapon, weapon]));
    buy(lots[Math.floor(random() * lots.length)]);
  }
  return bought;
}

/**
 * The weapon a computer player fires next: one of those it has, by chance, or now and then the
 * free one, to save the others.
 */
export function chooseWeapon(kind: ComputerKind, counts: Record<string, number>, random: Random): string {
  const owned = Object.keys(counts)
    .filter((id) => counts[id] > 0 && usable(id))
    .sort();
  if (owned.length === 0 || random() < SAVES[SHOPPERS[kind]]) return DEFAULT_WEAPON;
  return owned[Math.floor(random() * owned.length)];
}

/**
 * The shield a computer player puts up in the Auto Defense turn: the one of those it has that takes the most
 * damage. Undefined when it has none.
 */
export function bestShield(counts: Record<string, number>): string | undefined {
  return ACCESSORIES.filter((item) => item.kind === "shield" && counts[item.id] > 0).sort(
    (a, b) => b.strength - a.strength
  )[0]?.id;
}
