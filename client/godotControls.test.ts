import { expect, it } from "vitest";

import { BUTTON_NAMES, PAD_HELP, PadButton, PadHeld, readPad } from "./gamepad";
import { gameKey } from "./keys";

/**
 * What the keys and a game controller do in a round, as examples in a file for the experimental game in Godot, which
 * has them too (issue 529): godot/controls_test.gd compares them. When this test fails, a control has changed: the file
 * is written again with `npx vitest --run client/godotControls.test.ts -u`, and godot/controls.gd changes with it.
 */
it("tells the controls to the game in Godot", async () => {
  // prettier-ignore
  const names = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "PageUp", "PageDown", " ", "Enter", "Tab", "Escape", "F1", "-", "F2", "Home", ..."abcdefghijklmnopqrstuvwxyz"];
  const keys = names.flatMap((key) =>
    [false, true].flatMap((shift) =>
      [false, true].map((moving) => ({ key, shift, moving, action: gameKey({ key, shiftKey: shift }, moving) }))
    )
  );
  // Each button and each way of each stick by itself, held for a while and let go, and a stick pushed further and further
  const pushes: { buttons: Record<number, number>; axes: number[] }[] = [
    ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15].map((at) => ({ buttons: { [at]: 1 }, axes: [0, 0, 0, 0] })),
    ...[0, 1, 2, 3].flatMap((at) =>
      [-1, 1].map((way) => ({ buttons: {}, axes: [0, 1, 2, 3].map((axis) => (axis === at ? way : 0)) }))
    ),
    ...[0.4, 0.6, 0.8].map((far) => ({ buttons: { 7: far }, axes: [0, 0, far, -far] }))
  ];
  const held: PadHeld = new Map();
  let at = 0;
  const pad = pushes.flatMap((push) =>
    [0, 10, 290, 310, 330, 480, 1000, null].map((after) => {
      const { buttons, axes } = after === null ? { buttons: {}, axes: [0, 0, 0, 0] } : push;
      const now = at + (after ?? 1100);
      if (after === null) at += 2000;
      const snapshot = {
        mapping: "standard",
        buttons: Array.from({ length: 17 }, (_, index) => {
          const value = (buttons as Record<number, number>)[index] ?? 0;
          return { pressed: value > 0, value };
        }),
        axes
      };
      const presses = readPad(snapshot, held, now)
        .filter(({ round }) => round !== null)
        .map(({ round, repeat }) => `${round!.shiftKey ? "+" : ""}${round!.key}${repeat ? "~" : ""}`);
      return { at: now, buttons, axes, presses: presses.join(" ") };
    })
  );
  // What the list of the buttons tells, godot/help.gd, with their names on both kinds of a controller
  const help = PAD_HELP.map(({ buttons, what }) => {
    const names = (kind: "xbox" | "playstation") =>
      buttons.flatMap((button) => BUTTON_NAMES[kind][button as PadButton] ?? []);
    return { buttons, what, xbox: names("xbox"), playstation: names("playstation") };
  });
  const lines = (examples: object[]) => examples.map((each) => `    ${JSON.stringify(each)}`).join(",\n");
  const file = `{\n  "keys": [\n${lines(keys)}\n  ],\n  "pad": [\n${lines(pad)}\n  ],\n  "help": [\n${lines(help)}\n  ]\n}\n`;
  await expect(file).toMatchFileSnapshot("./fixtures/controls.json");
});
