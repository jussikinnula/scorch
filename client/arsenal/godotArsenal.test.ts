import { expect, it } from "vitest";

import { ITEMS } from "../../shared/economy";
import { findWeapon } from "../../shared/weapons";
import { FINE_ICONS } from "../fineIcons";
import { ICON_HEIGHT, ICON_WIDTH, iconRuns, ICONS } from "../icons";
import { sceneOf } from "./demo";
import { ENTRIES, groupOf } from "./entries";
import { factsOf, reachOf } from "./facts";

/** The chip of the grey of the original that the black icons are on, and how far it goes around them. */
const CHIP = "#c6c8cd";
const AROUND = 1;

/** The icon of an item as a picture of its own, as `WeaponIcon` draws it. */
function picture(id: string) {
  const [wide, high] = [ICON_WIDTH + 2 * AROUND, ICON_HEIGHT + 2 * AROUND];
  const shapes = FINE_ICONS[id];
  const cuts = shapes?.filter(({ cut }) => cut) ?? [];
  const drawn = shapes
    ? shapes
        .filter(({ cut }) => !cut)
        .map(({ d, fill = "none", stroke, width, dash, offset }) => {
          const line = stroke
            ? ` stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="${dash ? "butt" : "round"}"` +
              (dash ? ` stroke-dasharray="${dash}" stroke-dashoffset="${offset ?? 0}"` : "")
            : "";
          return `<path d="${d}" fill="${fill}" fill-rule="evenodd"${line}/>`;
        })
    : ICONS[id]
      ? iconRuns(ICONS[id]).map(
          (run) => `<rect x="${run.x}" y="${run.y}" width="${run.width}" height="1" fill="${run.color}"/>`
        )
      : [];
  // What is cut out shows the chip behind the icon, and so it is drawn in its colour
  const tunnels = cuts.map(
    ({ d, width }) =>
      `<path d="${d}" fill="none" stroke="${CHIP}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
  );
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${high}" viewBox="${-AROUND} ${-AROUND} ${wide} ${high}">` +
    // What has no icon in the original takes the same room, with nothing in it
    (drawn.length > 0
      ? `<rect x="${-AROUND}" y="${-AROUND}" width="${wide}" height="${high}" rx="2" fill="${CHIP}"/>`
      : "") +
    `${[...drawn, ...tunnels].join("")}</svg>`
  );
}

/**
 * The icons of the weapons and the accessories and what the reference tells of them, as a file for the game in Godot
 * (issue 529), so that its shop shows the same. When this test fails, one of them has changed: the file is written
 * again with `npx vitest --run client/arsenal/godotArsenal.test.ts -u`.
 */
it("tells the weapons and the accessories to the game in Godot", async () => {
  const lines = ITEMS.map((item) => {
    const weapon = findWeapon(item.id);
    const { summary, use, compare } = ENTRIES[item.id];
    const scene = sceneOf(item.id);
    const told = {
      name: item.name,
      group: groupOf(item.id)?.title,
      icon: picture(item.id),
      summary,
      facts: factsOf(item),
      reach: (weapon && reachOf(weapon)) ?? 0,
      use,
      compare,
      // Which tank has the item in its scene (ItemDemo.tsx)
      scene: scene ? (scene.buy?.them?.includes(item.id) ? "them" : "you") : undefined
    };
    return `  ${JSON.stringify(item.id)}: ${JSON.stringify(told)}`;
  });
  const file = `{\n${lines.join(",\n")}\n}\n`;
  expect(Object.keys(JSON.parse(file))).toHaveLength(ITEMS.length);
  await expect(file).toMatchFileSnapshot("../../godot/arsenal.json");
});
