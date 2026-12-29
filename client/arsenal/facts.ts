/**
 * The numbers of the reference of the weapons and the accessories (issue 415): each one is read from the data of the
 * game (`shared/weapons.ts`, `shared/accessories.ts`, `shared/economy.ts` and the simulation), never written here,
 * so that the reference changes when the game does. What depends on the settings of a game is told with the
 * setting, not as one fixed number.
 */

import {
  Accessory,
  DEFLECT_COST,
  findAccessory,
  HEAVY_SHIELD_HIT_PART,
  REPEL_COST,
  SHIELD_HIT_PART
} from "../../shared/accessories";
import { autoDefensePrice, Item, mostOf } from "../../shared/economy";
import { DEFAULT_INTEREST, DEFAULT_PARACHUTE_THRESHOLD, DEFAULT_ROUNDS, MAX_ENERGY } from "../../shared/protocol";
import { burrows, canGuide, PLASMA_LEAST, Shot } from "../../shared/sim/shots";
import {
  chargeOf,
  findWeapon,
  FUNKY_BOMBS_LEAST,
  FUNKY_BOMBS_MOST,
  LEAP_FROG_RADII,
  MAX_CHARGE,
  Weapon,
  WEAPONS
} from "../../shared/weapons";
import { formatMoney } from "../money";

/** One line of the facts of an item: what is told, and its value. */
export interface Fact {
  label: string;
  value: string;
  /** What the value depends on, or what it means, in a few words. */
  note?: string;
}

/** What one of a bundle costs: in whole dollars, but with the cents of what costs only a few, as a Tracer does. */
function priceEach({ price, bundle }: Item): string {
  const each = price / bundle;
  return each < 10 && !Number.isInteger(each) ? `$${each.toFixed(2)}` : formatMoney(Math.round(each));
}

/** What an item costs, and how many come in a purchase. */
function priceFacts(item: Item): Fact[] {
  if (!Number.isFinite(item.bundle))
    return [{ label: "Price", value: "Free", note: "Everyone always has as many as they want" }];
  if (item.id === "auto-defense") {
    return [
      {
        label: "Price",
        value: `${formatMoney(item.price)} a round`,
        note: `For each round left in the game, the later rounds counted less with interest: with ${DEFAULT_ROUNDS} rounds left and ${DEFAULT_INTEREST} % interest, ${formatMoney(autoDefensePrice(DEFAULT_ROUNDS, DEFAULT_INTEREST))}. With no interest, ${formatMoney(item.price)} whatever is left.`
      },
      { label: "Lasts", value: "The rest of the game" }
    ];
  }
  const unit = item.id === "fuel" ? "units" : undefined;
  const facts: Fact[] = [
    {
      label: "Price",
      value: `${formatMoney(item.price)} for ${unit ? `${item.bundle} ${unit}` : item.bundle}`,
      note: item.bundle > 1 ? `${priceEach(item)} each` : undefined
    },
    { label: "Carry at most", value: unit ? `${mostOf(item)} ${unit}` : String(mostOf(item)) }
  ];
  return facts;
}

/** In which games it is sold. */
const armsFact = (item: Item): Fact =>
  !Number.isFinite(item.bundle)
    ? { label: "Arms level", value: "Every game" }
    : item.armsLevel === 0
      ? { label: "Arms level", value: "Every game", note: "Sold at every arms level" }
      : {
          label: "Arms level",
          value: `${item.armsLevel} or higher`,
          note: "Not sold in a game with a lower arms level"
        };

/** The most a hit takes from a tank, as a part of a whole tank. */
const ofTank = (damage: number) => `${damage} of ${MAX_ENERGY}`;

/** What a weapon does, in numbers. */
function weaponFacts(weapon: Weapon): Fact[] {
  const facts: Fact[] = [];
  const radius = (value: string, note?: string) =>
    facts.push({
      label: "Explosion radius",
      value,
      note: note ?? "In pixels of the original; Explosion Scale makes it larger"
    });
  switch (weapon.kind) {
    case "blast":
    case "roller":
      radius(String(weapon.radius));
      break;
    case "mirv":
      facts.push({ label: "Warheads", value: String(weapon.warheads) });
      radius(String(weapon.radius), "Of each warhead, in pixels of the original");
      break;
    case "leapfrog":
      facts.push({ label: "Explosions", value: String(LEAP_FROG_RADII.length) });
      radius(LEAP_FROG_RADII.join(", "), "Of each explosion in turn, in pixels of the original");
      break;
    case "funky":
      facts.push({ label: "Bombs", value: `${FUNKY_BOMBS_LEAST} to ${FUNKY_BOMBS_MOST}`, note: "By chance" });
      radius(String(weapon.radius), "Of the first explosion; the bombs have sizes of their own");
      break;
    case "dirt":
      facts.push({ label: "Ball of dirt", value: `Radius ${weapon.radius}`, note: "In pixels of the original" });
      break;
    case "riot":
      facts.push({ label: "Hole", value: `Radius ${weapon.radius}`, note: "In pixels of the original" });
      break;
    case "charge":
      facts.push({
        label: weapon.dirt ? "Throws dirt" : "Clears dirt",
        value: `${weapon.radius} far, ${(weapon.spread ?? 0) * 2}° wide`,
        note: "From the turret, the way it points"
      });
      break;
    case "digger":
      facts.push({ label: "Heads", value: String(weapon.warheads) });
      facts.push({
        label: "Tunnel",
        value: `${weapon.tunnel} steps long`,
        note: "Of each head, a pixel of the original a step"
      });
      break;
    case "sandhog":
      facts.push({ label: "Heads", value: String(weapon.warheads) });
      facts.push({
        label: "Charges",
        value: `${weapon.charges} a head`,
        note: "Along its tunnel, the last at its end"
      });
      radius(String(weapon.radius), "Of each charge, in pixels of the original");
      break;
    case "plasma":
      radius(`${PLASMA_LEAST} to ${weapon.radius}`, `With no batteries to ${MAX_CHARGE}, in pixels of the original`);
      break;
  }
  if (weapon.damage > 0) {
    if (weapon.kind === "plasma" || weapon.kind === "laser") {
      facts.push({
        label: "Damage",
        value: `${Math.round(weapon.damage * chargeOf(0))} to ${weapon.damage}`,
        note: `Of ${MAX_ENERGY}, with no batteries to ${MAX_CHARGE}; ${weapon.kind === "plasma" ? "less further away" : "the same to every tank it passes"}`
      });
      facts.push({
        label: "Batteries",
        value: `Up to ${MAX_CHARGE} a shot`,
        note: "The power of the shot chooses how many"
      });
    } else if (weapon.kind === "napalm") {
      facts.push({
        label: "Damage",
        value: `Up to ${ofTank(weapon.damage)}`,
        note: "The deeper it lies at a tank, the more"
      });
    } else {
      facts.push({
        label: "Damage",
        value: `Up to ${ofTank(weapon.damage)}`,
        note:
          weapon.kind === "sandhog"
            ? "Of each charge, at its middle; a shield does not stop it"
            : "At the middle; less further out"
      });
    }
  } else {
    facts.push({
      label: "Damage",
      value: "None",
      note: weapon.kind === "riot" || weapon.kind === "digger" ? "A fall it causes can hurt" : undefined
    });
  }
  facts.push({ label: "Reload in Live", value: `${weapon.reload} s` });
  if (burrows({ tunnelling: true }, {} as Shot, weapon)) {
    facts.push({ label: "Burrows", value: "Yes", note: "With Tunneling on, unless a Contact Trigger is armed" });
  }
  if (Number.isFinite(weapon.bundle)) {
    facts.push({ label: "Guidance", value: canGuide(weapon) ? "Can be steered" : "Cannot be steered" });
  }
  return facts;
}

/** What an accessory does, in numbers. */
function accessoryFacts(accessory: Accessory): Fact[] {
  const facts: Fact[] = [];
  switch (accessory.kind) {
    case "shield": {
      facts.push({
        label: "Strength",
        value: String(accessory.strength),
        note: "The damage it takes before it is gone"
      });
      const part =
        accessory.id === "heavy-shield" || accessory.id === "super-mag" ? HEAVY_SHIELD_HIT_PART : SHIELD_HIT_PART;
      if (!accessory.repels) {
        facts.push({
          label: "Direct hit",
          value: `−${Math.round(part * 100)} %`,
          note: "Of its full strength; the projectile does not explode"
        });
      }
      if (accessory.deflects)
        facts.push({ label: "Throws back", value: "Yes", note: `Each bounce costs ${DEFLECT_COST}` });
      if (accessory.repels)
        facts.push({
          label: "Pushes away",
          value: `${accessory.repels} × gravity`,
          note: `Each push costs ${REPEL_COST}`
        });
      facts.push({ label: "Laser", value: accessory.laserproof ? "Stops it" : "Goes through" });
      break;
    }
    case "battery":
      facts.push({ label: "Energy", value: `+${accessory.strength}`, note: `Up to ${MAX_ENERGY}` });
      facts.push({ label: "Energy weapons", value: `Up to ${MAX_CHARGE} a shot` });
      break;
    case "parachute":
      facts.push({
        label: "Opens",
        value: `For a fall that takes more than ${DEFAULT_PARACHUTE_THRESHOLD}`,
        note: "The safety threshold, which each player can change"
      });
      break;
    case "guidance":
      facts.push({
        label: "Target",
        value: accessory.guidance === "heat" ? "Finds its own" : "A tank or a point you choose"
      });
      facts.push({
        label: "Cannot steer",
        value: WEAPONS.filter((weapon) => !canGuide(weapon) && Number.isFinite(weapon.bundle))
          .map((weapon) => weapon.name)
          .join(", ")
      });
      break;
    case "fuel":
      facts.push({ label: "A step", value: "1 unit", note: "And 1 more for each pixel climbed" });
      break;
    case "trigger":
      facts.push({
        label: "Works on",
        value: WEAPONS.filter((weapon) => burrows({ tunnelling: true }, {} as Shot, weapon))
          .map((weapon) => weapon.name)
          .join(", "),
        note: "The weapons that burrow"
      });
      break;
  }
  return facts;
}

/** All the facts of an item, in the order they are shown: what it does first, then what it costs and where. */
export function factsOf(item: Item): Fact[] {
  // The item itself is read, not the one of the same id in the lists: what is shown is what was given
  const weapon = findWeapon(item.id) ? (item as Weapon) : undefined;
  const accessory = findAccessory(item.id) ? (item as Accessory) : undefined;
  return [
    ...(weapon ? weaponFacts(weapon) : accessory ? accessoryFacts(accessory) : []),
    ...priceFacts(item),
    armsFact(item)
  ];
}

/** How far the explosion of a weapon reaches at the most, in pixels of the original, for the picture of its size. Null when it has none. */
export function reachOf(weapon: Weapon): number | null {
  if (weapon.kind === "digger" || weapon.kind === "laser" || weapon.radius <= 0) return null;
  if (weapon.kind === "leapfrog") return Math.max(...LEAP_FROG_RADII);
  return weapon.radius;
}
