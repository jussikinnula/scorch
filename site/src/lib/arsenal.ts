import { ENTRIES, GROUPS, REFERENCE_ITEMS } from "../../../client/arsenal/entries";
import { factsOf } from "../../../client/arsenal/facts";
import { screenSceneOf } from "../../../client/weaponScreen/scenes";
import { WEAPONS } from "../../../shared/weapons";

/** Every weapon and accessory, group by group: the words of the reference of the game, and the numbers of the game. */
export const ARSENAL = GROUPS.map((group) => ({
  ...group,
  items: group.items.map((id) => {
    const item = REFERENCE_ITEMS.find((each) => each.id === id)!;
    return { id, name: item.name, ...ENTRIES[id], facts: factsOf(item), scene: screenSceneOf(id)!.tells };
  })
}));

export const WEAPON_COUNT = WEAPONS.length;
export const ITEM_COUNT = REFERENCE_ITEMS.length;

/** The items that the front page shows. */
const SHOWN = [
  "nuke",
  "mirv",
  "napalm",
  "funky-bomb",
  "heavy-roller",
  "sandhog",
  "deaths-head",
  "laser",
  "dirt-ball",
  "force-shield",
  "parachute",
  "leap-frog"
];
export const SHOWCASE = SHOWN.map((id) => ARSENAL.flatMap((group) => group.items).find((item) => item.id === id)!);
