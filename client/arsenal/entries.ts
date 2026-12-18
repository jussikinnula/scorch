/**
 * What the reference of the weapons and the accessories (issue 415) tells of each item, in plain words, and the
 * groups it is in. Only words are written here: every number that the game can change (a price, a size, how many
 * warheads) comes from the data of the game in `shared/` (see `facts.ts`), or is put into the text from there, so
 * that the reference cannot tell something else than the game does. `entries.test.ts` checks that every item has
 * an entry, and that no text has a digit in it.
 */

import { ACCESSORIES } from "../../shared/accessories";
import { Item, ITEMS } from "../../shared/economy";
import { FUNKY_BOMBS_LEAST, FUNKY_BOMBS_MOST, LEAP_FROG_RADII, MAX_CHARGE, WEAPONS } from "../../shared/weapons";

export interface Group {
  id: string;
  title: string;
  /** What the items of the group have in common, in a line. */
  about: string;
  items: readonly string[];
}

/** The groups, by what the items do, in the order of the page. Each item is in exactly one. */
export const GROUPS: readonly Group[] = [
  {
    id: "explosives",
    title: "Explosives",
    about: "One projectile, one explosion. Bigger costs more and reloads slower.",
    items: ["baby-missile", "missile", "baby-nuke", "nuke"]
  },
  {
    id: "many",
    title: "Many explosions",
    about: "One shot that becomes several explosions: good against a tank that hides or shields itself.",
    items: ["mirv", "deaths-head", "leap-frog", "funky-bomb"]
  },
  {
    id: "rollers",
    title: "Rollers",
    about: "Land, roll downhill, and explode at a tank or at the bottom of the slope.",
    items: ["baby-roller", "roller", "heavy-roller"]
  },
  {
    id: "underground",
    title: "Underground",
    about: "Go into the dirt where they land. Diggers dig tunnels; sandhogs blow up tanks from below.",
    items: ["baby-digger", "digger", "heavy-digger", "baby-sandhog", "sandhog", "heavy-sandhog"]
  },
  {
    id: "fire",
    title: "Fire",
    about: "Liquid fire that runs downhill and burns what it lies on.",
    items: ["napalm", "hot-napalm"]
  },
  {
    id: "energy",
    title: "Energy weapons",
    about: "Not fired as projectiles: no wind, no arc. Batteries make them stronger.",
    items: ["plasma-blast", "laser"]
  },
  {
    id: "dirt",
    title: "Adding dirt",
    about: "Do no damage: they bury tanks, fill holes and build walls.",
    items: ["dirt-clod", "dirt-ball", "ton-of-dirt", "liquid-dirt", "dirt-charge"]
  },
  {
    id: "clearing",
    title: "Clearing dirt",
    about: "Do no damage: they remove dirt, to dig a tank out or to drop another one.",
    items: ["riot-bomb", "heavy-riot-bomb", "riot-charge", "riot-blast", "earth-disrupter"]
  },
  {
    id: "tracers",
    title: "Tracers",
    about: "Cheap shots that do nothing but show where a shot goes.",
    items: ["tracer", "smoke-tracer"]
  },
  {
    id: "guidance",
    title: "Guidance systems",
    about: "Chosen beside the weapon for the next shot, and used up only when they can steer it.",
    items: ["heat-guidance", "ballistic-guidance", "horz-guidance", "vert-guidance", "lazy-boy"]
  },
  {
    id: "shields",
    title: "Shields",
    about: "Put up to take the damage of the explosions of others, until they are used up.",
    items: ["mag-deflector", "shield", "force-shield", "heavy-shield", "super-mag", "auto-defense"]
  },
  {
    id: "gear",
    title: "Tank gear",
    about: "Accessories that keep the tank alive, move it or change how its shots land.",
    items: ["parachute", "battery", "fuel", "contact-trigger"]
  }
];

export interface Entry {
  /** What it is, in a line: shown under the name. */
  summary: string;
  /** What happens when it is used, and how to use it well. */
  use: string[];
  /** How it differs from the items most like it. */
  compare?: string;
}

const words = ["none", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
/** A small number as a word, so that the texts read as text; a larger one in digits. */
export const inWords = (count: number) => words[count] ?? String(count);

/** The entry of each item, by its id. */
export const ENTRIES: Record<string, Entry> = {
  "baby-missile": {
    summary: "The basic shot. Everyone always has as many as they want.",
    use: [
      "A small explosion where it lands. Several hits are needed to destroy a tank.",
      "It never runs out, and it reloads fastest in Live: use it to find the range, and to finish off damaged tanks."
    ],
    compare: "A Missile takes more energy and makes a bigger hole, but has to be bought."
  },
  missile: {
    summary: "A bigger, harder-hitting Baby Missile.",
    use: ["A medium explosion where it lands. Cheap, and the workhorse of the early rounds."],
    compare: "Reaches further than a Baby Missile, for a small price. The Baby Nuke is the next step up."
  },
  "baby-nuke": {
    summary: "A large explosion that destroys a tank it lands next to.",
    use: [
      "Takes a big bowl out of the ground. Even a near miss hurts, so it forgives a rough aim.",
      "Mind your own tank: an explosion this big reaches far."
    ],
    compare: "A Nuke reaches much further, and costs more."
  },
  nuke: {
    summary: "The biggest single explosion in the game.",
    use: [
      "Flattens a hill and anything on it. The flash lights up the whole field.",
      "Never fire it at a tank close to your own: you are likely inside the explosion too."
    ],
    compare: "Bought one at a time. Use a Baby Nuke when the target is near you."
  },
  mirv: {
    summary: "Splits into several warheads at the top of its flight.",
    use: [
      "Fire it high: at the top of its arc it splits and the warheads fan out and rain down over a wide area.",
      "If it hits something before the top, it goes off there as one warhead and throws the others on.",
      "A guidance system cannot steer it, and is not used up."
    ],
    compare: "Spreads its damage wide. Death's Head is the same idea with more and bigger warheads."
  },
  "deaths-head": {
    summary: "A huge MIRV: more warheads, each one larger.",
    use: [
      "Fire it high, as a MIRV. Its warheads cover a large part of the field, so it hits tanks that hide behind hills.",
      "A guidance system cannot steer it, and is not used up."
    ],
    compare: "Only at the top arms level, bought one at a time."
  },
  "leap-frog": {
    summary: `Explodes ${inWords(LEAP_FROG_RADII.length)} times, each blast bigger, leaping on after each.`,
    use: [
      "After each of the first explosions it jumps on in the same direction and goes off again, larger.",
      "The first blasts wear down a shield, so the last one gets through: good against shielded tanks."
    ],
    compare: "Hits a line of ground along its way, where a MIRV spreads over a wide area."
  },
  "funky-bomb": {
    summary: `Explodes and throws ${inWords(FUNKY_BOMBS_LEAST)} to ${inWords(FUNKY_BOMBS_MOST)} bombs around itself.`,
    use: [
      "Each bomb flies its own way and explodes where it lands, so the damage is scattered unpredictably around the hit."
    ],
    compare: "Less precise than a MIRV, but it all comes down around where it hits."
  },
  "baby-roller": {
    summary: "Rolls downhill from where it lands, then explodes.",
    use: [
      "It never rolls up: it explodes at a tank, or where the ground ahead starts to rise.",
      "Aim above a tank that sits in a valley, and it rolls down to it. A shield is ground to it: it rolls off the ring."
    ],
    compare: "Small and cheap, in big bundles. The Roller and the Heavy Roller explode bigger."
  },
  roller: {
    summary: "A roller with a medium explosion.",
    use: ["Rolls downhill from where it lands and explodes at a tank or at the foot of the slope."],
    compare: "Between the Baby Roller and the Heavy Roller in size and price."
  },
  "heavy-roller": {
    summary: "A roller with a large explosion.",
    use: ["Rolls downhill as the others, and the big explosion hurts a tank even when it stops a little short."],
    compare: "The biggest roller explosion, delivered to the bottom of a valley."
  },
  "dirt-clod": {
    summary: "Makes a small ball of dirt where it lands.",
    use: [
      "There is no explosion: a ball of dirt appears, and what hangs in the air falls.",
      "Bury a tank to make it hard to hit, or to make its own shots tunnel into the dirt."
    ],
    compare: "The smallest of the dirt balls. A Dirt Ball and a Ton of Dirt make larger ones."
  },
  "dirt-ball": {
    summary: "Makes a ball of dirt where it lands.",
    use: ["Buries a tank, or builds a wall between you and another tank."],
    compare: "Between the Dirt Clod and the Ton of Dirt."
  },
  "ton-of-dirt": {
    summary: "Makes a huge ball of dirt where it lands.",
    use: ["Buries anything near where it lands, or builds a mountain to hide behind."],
    compare: "The biggest of the dirt balls."
  },
  "liquid-dirt": {
    summary: "Liquid dirt that runs downhill, fills holes and then sets.",
    use: [
      "Oozes out where it lands, flows into the lowest places and sets there.",
      "Fill the crater a tank is hiding in, or flood a valley to bury the tank at its bottom."
    ],
    compare: "A ball of dirt stays where it lands; Liquid Dirt goes where the ground is lowest."
  },
  "dirt-charge": {
    summary: "Throws a wedge of dirt from the turret, the way it points.",
    use: [
      "Not a projectile: the dirt is thrown out from your own tank, so wind and range do not matter.",
      "Build a wall in front of your tank, or pile dirt on a tank right next to you."
    ],
    compare: "The opposite of a Riot Charge, which takes a wedge of dirt away."
  },
  "riot-bomb": {
    summary: "Removes a ball of dirt where it lands. Does no damage.",
    use: [
      "Dig a buried tank out, or take the ground from under another tank so that it falls and is hurt by the fall.",
      "Safe to use next to your own tank."
    ],
    compare: "The Heavy Riot Bomb removes a bigger ball."
  },
  "heavy-riot-bomb": {
    summary: "Removes a large ball of dirt where it lands. Does no damage.",
    use: ["Big enough to drop a tank into a deep hole: the fall takes energy unless it has a parachute."],
    compare: "Bigger than a Riot Bomb, in a smaller bundle."
  },
  "riot-charge": {
    summary: "Removes a wedge of dirt from the turret, the way it points.",
    use: [
      "Not a projectile: it clears the dirt right in front of your own tank. Use it when you are buried.",
      "Point the turret where you want to shoot next, and clear the way."
    ],
    compare: "The Riot Blast clears a longer and wider wedge."
  },
  "riot-blast": {
    summary: "Removes a long, wide wedge of dirt from the turret.",
    use: ["Not a projectile: it clears a wide path from your tank. For digging out of a deep burial."],
    compare: "Reaches further than a Riot Charge and is wider."
  },
  "earth-disrupter": {
    summary: "Makes all the dirt that hangs in the air fall.",
    use: [
      "Matters only in a game with Suspend Dirt, where dirt can be left hanging over holes.",
      "Drop the hanging dirt onto the tanks under it, or clear the air above your own."
    ],
    compare: "The shop hides it when Suspend Dirt is off, unless Useless Items is on."
  },
  "baby-digger": {
    summary: "One head that digs a long, winding tunnel into the dirt.",
    use: [
      "Lands and digs: the dirt above the tunnel falls a moment later. It does nothing to a tank.",
      "Use it to bring down the ground under a tank, or to open a way through a hill."
    ],
    compare: "One long tunnel, where a Digger digs several shorter ones."
  },
  digger: {
    summary: "Several heads that dig winding tunnels into the dirt.",
    use: ["Lands and digs a cave-like spread of tunnels. It does nothing to a tank, but the dirt above falls."],
    compare: "Wider than the Baby Digger. The Heavy Digger has more heads."
  },
  "heavy-digger": {
    summary: "Many heads that dig winding tunnels into the dirt.",
    use: ["Digs out a large hollow under where it lands, and the dirt above falls."],
    compare: "The most heads of the diggers."
  },
  "baby-sandhog": {
    summary: "Tunnelling heads that set off charges under the ground.",
    use: [
      "Each head digs straight tunnels that turn now and then, and explodes along them. A head that reaches a tank goes off there.",
      "A shield does not stop the charges: they come from below. Aim at the ground near a shielded tank."
    ],
    compare: "Unlike a digger, a sandhog damages tanks."
  },
  sandhog: {
    summary: "More heads and stronger charges than the Baby Sandhog.",
    use: ["Digs under a wide area and blows it up from below, shield or no shield."],
    compare: "Between the Baby Sandhog and the Heavy Sandhog."
  },
  "heavy-sandhog": {
    summary: "The most and longest tunnels, with the most charges.",
    use: ["Undermines a large area. Fire it into a hill under a tank that hides behind a strong shield."],
    compare: "The strongest of the sandhogs, in a small bundle."
  },
  napalm: {
    summary: "Spills burning liquid that flows downhill and burns.",
    use: [
      "It spills where it lands and runs down the slope into the hollows, and burns for a moment.",
      "The deeper it lies at a tank, the more it takes: it is deadly in a valley, weak on a hilltop.",
      "Land it uphill of a tank and let it run down."
    ],
    compare: "Hot Napalm burns harder and there is more of it."
  },
  "hot-napalm": {
    summary: "More napalm, and hotter.",
    use: ["Flows and burns as Napalm, and destroys a tank it pools around."],
    compare: "More expensive and only at the top arms level, in a small bundle."
  },
  "plasma-blast": {
    summary: "A burst of energy around your own tank.",
    use: [
      "Not a projectile: it goes off around the tank that fires it, through the dirt, and damages the other tanks it reaches.",
      `The more batteries it uses, the larger it is: the power you set decides how many, up to ${inWords(MAX_CHARGE)}. It never hurts your own tank.`,
      "Use it when another tank is close."
    ],
    compare: "Where the turret points does not matter. The Laser reaches across the field in one line."
  },
  laser: {
    summary: "A straight beam from the turret, through dirt and shields.",
    use: [
      "Not a projectile: the beam goes straight the way the turret points, through hills, and damages every other tank on its way.",
      `Shields do not stop it, except the Super Mag. The more batteries it uses, the stronger it is: the power you set decides how many, up to ${inWords(MAX_CHARGE)}.`
    ],
    compare: "No arc and no wind: aim the turret straight at the tank."
  },
  tracer: {
    summary: "Shows where a shot would go, and does nothing else.",
    use: [
      "Its path is drawn on the field as a line in your colour: fire it, then correct the aim before firing a real weapon."
    ],
    compare: "The cheapest way to find the range. The Smoke Tracer costs more."
  },
  "smoke-tracer": {
    summary: "A tracer that leaves a trail behind it.",
    use: ["Its path is drawn on the field as a line in your colour, as that of a Tracer."],
    compare: "Useless with Trace Paths on, where every shot leaves a trail; the shop then hides it."
  },
  "heat-guidance": {
    summary: "Steers the shot straight to a tank it passes close to.",
    use: [
      "When the shot comes near the tank of another player, it turns and flies straight at it.",
      "It needs no target: it finds its own. The shot still has to come close, so aim well."
    ],
    compare: "The only guidance system that does not ask for a target."
  },
  "ballistic-guidance": {
    summary: "Sets the power for you to hit the target at the angle you chose.",
    use: [
      "Choose the target and the angle; the power is chosen so that the shot lands on the target, with the wind.",
      "If no power can reach it at that angle, the shot goes as you aimed it."
    ],
    compare: "It only sets the power: the shot still flies a normal arc, and a hill in the way stops it."
  },
  "horz-guidance": {
    summary: "Turns the shot sideways to the target once it is level with it.",
    use: [
      "Aim to come down past the target: at the height of the target the shot turns and flies straight at it.",
      "Good for a tank on a cliff or under an overhang."
    ],
    compare: "Vert Guidance turns down instead, when the shot is above the target."
  },
  "vert-guidance": {
    summary: "Drops the shot straight down when it is over the target.",
    use: [
      "Aim to fly over the target: right above it the shot turns and falls straight down on it.",
      "Good against a tank in a deep hole."
    ],
    compare: "Horz Guidance turns sideways instead, at the height of the target."
  },
  "lazy-boy": {
    summary: "Flies straight to the target, over anything in the way.",
    use: [
      "The shot goes in a straight line to the target from the start, climbing over hills in the way.",
      "The surest way to hit, at a high price."
    ],
    compare: "Needs no aim at all, unlike the other guidance systems."
  },
  parachute: {
    summary: "Opens by itself when the tank falls far enough to be hurt.",
    use: [
      "When the ground goes from under the tank, a parachute opens and the fall does no damage. One is used for a fall.",
      "In the inventory you can turn them off and set how big a fall is worth one."
    ],
    compare: "Protects against falls only, not explosions."
  },
  battery: {
    summary: "Gives the tank energy back, or powers the energy weapons.",
    use: [
      "Use one from the inventory to get some energy back. A tank with more energy can also fire with more power.",
      "The Plasma Blast and the Laser use batteries when they are fired, which makes them stronger."
    ],
    compare: "The only way to repair a tank during a round."
  },
  fuel: {
    summary: "Fuel to move the tank along the ground.",
    use: [
      "Move left or right with the move buttons: a step uses fuel, and climbing uses more.",
      "A tank cannot climb a steep step, and one that goes down a steep step slides and falls.",
      "Move out of a valley, away from a tank that has your range, or closer for a Plasma Blast."
    ],
    compare: "The Bunker is a fixed emplacement: it cannot buy or use fuel."
  },
  "contact-trigger": {
    summary: "Makes the next shot explode on the surface instead of burrowing.",
    use: [
      "Normally a missile goes a little into the dirt before it explodes. Armed with a Contact Trigger, it explodes as it touches.",
      "One covers all the warheads of a shot, and is used up only by a shot that would have burrowed."
    ],
    compare: "Useless with Tunneling off, where everything explodes on contact; the shop then hides it."
  },
  "mag-deflector": {
    summary: "A weak shield that pushes falling projectiles up and aside.",
    use: [
      "Put it up from the inventory. Projectiles of others that come down over the tank are pushed away, as by a magnet, and each one pushed wears it down.",
      "A fast shot still gets through. It also takes some of the damage of explosions."
    ],
    compare: "Cheap and weak. The Super Mag pushes much harder."
  },
  shield: {
    summary: "Takes the damage of explosions until it is used up.",
    use: [
      "Put it up from the inventory. A ring is drawn around the tank, and the explosions of others take from the shield instead of the tank.",
      "A projectile that hits the ring directly does not explode, and costs the shield a little. It never protects from your own shots."
    ],
    compare: "The Force Shield and the Heavy Shield last longer."
  },
  "force-shield": {
    summary: "A shield that throws projectiles back.",
    use: [
      "Projectiles of others that fly into it bounce off, at a cost to the shield. It also takes the damage of explosions."
    ],
    compare: "Stronger than a Shield, and the bouncing keeps many shots from going off next to the tank."
  },
  "heavy-shield": {
    summary: "A strong shield with a thick ring.",
    use: ["Takes a lot of damage before it is gone, and a direct hit wears it less than a Shield."],
    compare: "Lasts longest of the plain shields, but does not push or throw back."
  },
  "super-mag": {
    summary: "The strongest shield: it pushes projectiles away and stops the Laser.",
    use: [
      "As strong as a Heavy Shield, and it pushes the projectiles of others that come over the tank away, hard.",
      "The only shield that a Laser does not go through."
    ],
    compare: "The best defence there is, at the highest price."
  },
  "auto-defense": {
    summary: "Lets you put up your defences at the start of every round.",
    use: [
      "Bought once, it lasts the rest of the game. At the start of each round, before the first shot, its owners get a turn of their own to put up a shield, use batteries and set their parachutes.",
      "In the classic mode a shield is otherwise put up only on your own turn, when it may be too late."
    ],
    compare: "Useful only with a shield to put up. Its price depends on how many rounds are left."
  }
};

/** The id of each item in the order of the page: group by group. */
export const ORDER: readonly string[] = GROUPS.flatMap((group) => group.items);

/** The group an item is in. */
export const groupOf = (id: string) => GROUPS.find((group) => group.items.includes(id));

/** Whether an item is a weapon, not an accessory. */
export const isWeapon = (item: Item) => WEAPONS.some((weapon) => weapon.id === item.id);

/** Every item, in the order of the page. */
export const REFERENCE_ITEMS: readonly Item[] = ORDER.map((id) => ITEMS.find((item) => item.id === id)!);

export { ACCESSORIES, WEAPONS };
