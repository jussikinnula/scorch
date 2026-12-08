/**
 * The accessories of a tank: what is bought in the shop beside the weapons, and used or worn instead
 * of fired. The prices, the bundle sizes and the arms levels are those of the original
 * (docs/ORIGINAL.md, "Accessories"). How much a shield takes is not known of the original: those
 * numbers are our own.
 */

import { DEFAULT_PARACHUTE_THRESHOLD } from "./protocol";

/**
 * What an accessory does:
 * - parachute: opens by itself when the tank falls far enough to be hurt, and takes the damage of the fall. One for a fall.
 * - battery: gives the tank ten of its energy back, when the player uses one.
 * - fuel: moves the tank along the ground, a unit for a pixel of the original and more uphill (shared/sim/move.ts).
 * - shield: when the player puts one up, it takes the damage of the explosions of others until it is used up.
 *   One that deflects also throws back the projectiles of others that fly into it, at a cost to itself.
 *   One that repels pushes the projectiles of others that come down over the tank up and aside, as a magnet would.
 * - guidance: steers the next shot that the player fires with it (shared/sim/guidance.ts). It is used up only by a
 *   shot it can steer.
 * - auto: Auto Defense, which puts up a shield by itself at the start of each round.
 * - trigger: the Contact Trigger, which makes the projectiles of a shot explode where they land instead of
 *   burrowing into the dirt. One is used up by a shot that would burrow.
 */
export type AccessoryKind = "parachute" | "battery" | "fuel" | "shield" | "guidance" | "auto" | "trigger";

/**
 * How a guidance system steers a shot, as the manual of the original tells (docs/ORIGINAL.md, "Guidance"):
 * - heat: near any tank of another player the projectile flies straight to it.
 * - ballistic: the power of the shot is chosen to hit the target at the angle of the turret.
 * - horizontal: level with the target the projectile flies straight to it sideways.
 * - vertical: over the target the projectile goes straight down to it.
 * - lazy: the projectile flies straight to the target, and over what is in the way.
 */
export type GuidanceKind = "heat" | "ballistic" | "horizontal" | "vertical" | "lazy";

export interface Accessory {
  id: string;
  name: string;
  kind: AccessoryKind;
  /** The price of a bundle in dollars. */
  price: number;
  /** How many are got with one purchase. */
  bundle: number;
  /** The lowest arms level (0-4) of a game where it can be bought. */
  armsLevel: number;
  /** How many a player can have at most, when it is not MAX_ITEMS. */
  most?: number;
  /** For a shield: how much damage it takes before it is gone. For a battery: how much energy it gives. */
  strength: number;
  /** For a shield: whether the projectiles of others bounce off it (the Force Shield). */
  deflects?: boolean;
  /**
   * For a shield: how hard it pushes away the projectiles of others that are above the tank, as a
   * multiple of gravity right over the tank (the Mag Deflector and the Super Mag). Our own values.
   */
  repels?: number;
  /** For a shield: whether a Laser does nothing to the tank while the shield is up (the Super Mag). */
  laserproof?: boolean;
  /** For a guidance system: how it steers. */
  guidance?: GuidanceKind;
}

export const ACCESSORIES: readonly Accessory[] = [
  {
    id: "heat-guidance",
    name: "Heat Guidance",
    kind: "guidance",
    price: 10000,
    bundle: 6,
    armsLevel: 2,
    strength: 0,
    guidance: "heat"
  },
  {
    id: "ballistic-guidance",
    name: "Ballistic Guidance",
    kind: "guidance",
    price: 10000,
    bundle: 2,
    armsLevel: 2,
    strength: 0,
    guidance: "ballistic"
  },
  {
    id: "horz-guidance",
    name: "Horz Guidance",
    kind: "guidance",
    price: 15000,
    bundle: 5,
    armsLevel: 1,
    strength: 0,
    guidance: "horizontal"
  },
  {
    id: "vert-guidance",
    name: "Vert Guidance",
    kind: "guidance",
    price: 20000,
    bundle: 5,
    armsLevel: 1,
    strength: 0,
    guidance: "vertical"
  },
  {
    id: "lazy-boy",
    name: "Lazy Boy",
    kind: "guidance",
    price: 20000,
    bundle: 2,
    armsLevel: 3,
    strength: 0,
    guidance: "lazy"
  },
  { id: "parachute", name: "Parachute", kind: "parachute", price: 10000, bundle: 8, armsLevel: 2, strength: 0 },
  { id: "battery", name: "Battery", kind: "battery", price: 5000, bundle: 10, armsLevel: 2, strength: 10 },
  {
    id: "fuel",
    name: "Fuel Tank",
    kind: "fuel",
    price: 10000,
    // The original sells ten Fuel Tanks of ten units: here what a player has of fuel is counted in units,
    // as the original shows it when the tank moves, and at most 99 Fuel Tanks of it
    bundle: 100,
    armsLevel: 3,
    strength: 0,
    most: 990
  },
  {
    id: "mag-deflector",
    name: "Mag Deflector",
    kind: "shield",
    price: 10000,
    bundle: 2,
    armsLevel: 2,
    // It is weak: it takes little, and pushes less than it takes to turn a fast projectile
    strength: 50,
    repels: 1.6
  },
  { id: "shield", name: "Shield", kind: "shield", price: 20000, bundle: 3, armsLevel: 3, strength: 100 },
  {
    id: "force-shield",
    name: "Force Shield",
    kind: "shield",
    price: 25000,
    bundle: 3,
    armsLevel: 3,
    strength: 150,
    deflects: true
  },
  { id: "heavy-shield", name: "Heavy Shield", kind: "shield", price: 30000, bundle: 2, armsLevel: 4, strength: 200 },
  {
    id: "super-mag",
    name: "Super Mag",
    kind: "shield",
    price: 40000,
    bundle: 2,
    armsLevel: 4,
    strength: 200,
    repels: 2.6,
    laserproof: true
  },
  {
    id: "auto-defense",
    name: "Auto Defense",
    kind: "auto",
    // The price of the manual, for a game with one round left: the shop asks more for more rounds (autoDefensePrice)
    price: 1500,
    bundle: 1,
    armsLevel: 3,
    strength: 0,
    // Once bought, it lasts for the rest of the game
    most: 1
  },
  {
    id: "contact-trigger",
    name: "Contact Trigger",
    kind: "trigger",
    price: 1000,
    bundle: 25,
    armsLevel: 3,
    strength: 0
  }
];

export const findAccessory = (id: string) => ACCESSORIES.find((accessory) => accessory.id === id);

/** The guidance systems, in the order of the shop: the order the G key goes through them. */
export const GUIDANCE = ACCESSORIES.filter((accessory) => accessory.kind === "guidance");

/** Whether a guidance system steers to a target the player chooses: all but Heat Guidance, which finds its own. */
export const isTargeted = (accessory: Accessory) => accessory.kind === "guidance" && accessory.guidance !== "heat";

/**
 * A parachute opens only when the fall would take more energy than this from the tank, as in the
 * original, where it is the default of a setting of the player (the safety threshold): a small fall is
 * not worth a parachute.
 */
export const PARACHUTE_THRESHOLD = DEFAULT_PARACHUTE_THRESHOLD;

/** How much of itself a shield that repels loses for each projectile it pushes. Our own value. */
export const REPEL_COST = 10;
/** How far to each side of a tank and how high above it a shield that repels reaches, in pixels. Our own values. */
export const REPEL_WIDTH = 70;
export const REPEL_HEIGHT = 220;

/**
 * The part of its full strength that a shield loses when a projectile of another hits it directly, as measured from
 * the original (docs/ORIGINAL.md, "Shields"): a Shield a tenth, a Heavy Shield 7 hundredths. The projectile does
 * not explode.
 */
export const SHIELD_HIT_PART = 0.1;
export const HEAVY_SHIELD_HIT_PART = 0.07;

/** How much of itself a shield that deflects loses each time a projectile bounces off it. Our own value. */
export const DEFLECT_COST = 30;
