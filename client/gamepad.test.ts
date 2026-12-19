import { describe, expect, it } from "vitest";

import {
  BUTTON,
  BUTTON_NAMES,
  PadButton,
  PadHeld,
  PadSnapshot,
  padKind,
  readPad,
  REPEAT_DELAY,
  REPEAT_INTERVAL,
  SCROLL_STEP,
  STICK_FASTEST,
  STICK_SLOWEST
} from "./gamepad";
import { gameKey } from "./keys";

/** A fake controller of the standard mapping, with these buttons pressed and the sticks where they are given. */
function fakePad(pressed: PadButton[] = [], axes: number[] = [0, 0, 0, 0], mapping = "standard"): PadSnapshot {
  const buttons = Array.from({ length: 17 }, (_, index) => {
    const on = pressed.some((name) => BUTTON[name] === index);
    return { pressed: on, value: on ? 1 : 0 };
  });
  return { mapping, buttons, axes };
}

/** The keys a controller presses now in a round, with Shift written out. */
const roundKeys = (pad: PadSnapshot, held: PadHeld, now: number) =>
  readPad(pad, held, now).flatMap(({ round }) => (round ? [round.shiftKey ? `Shift+${round.key}` : round.key] : []));
/** And in a menu, the scrolling as "scroll" and its step. */
const menuKeys = (pad: PadSnapshot, held: PadHeld, now: number) =>
  readPad(pad, held, now).flatMap(({ menu }) =>
    !menu ? [] : "scroll" in menu ? [`scroll ${menu.scroll}`] : [menu.shiftKey ? `Shift+${menu.key}` : menu.key]
  );
/** What a control does in a round, as a key of client/keys.ts. */
const action = (pad: PadSnapshot) => {
  const [press] = readPad(pad, new Map(), 0);
  return press.round ? gameKey(press.round, false) : null;
};

describe("a game controller", () => {
  it("presses the keys of a round: what each does is what the key does", () => {
    const button = (name: PadButton) => action(fakePad([name]));
    expect(button("rt")).toEqual({ do: "fire" });
    expect(button("a")).toEqual({ do: "inventory" });
    expect(button("lt")).toEqual({ do: "shield", engage: true });
    expect(button("x")).toEqual({ do: "battery" });
    expect(button("y")).toEqual({ do: "guidance" });
    expect(button("rb")).toEqual({ do: "weapon", by: 1 });
    expect(button("lb")).toEqual({ do: "weapon", by: -1 });
    expect(button("menu")).toEqual({ do: "menu" });
    expect(button("view")).toEqual({ do: "status" });
    expect(button("b")).toBeNull();
    expect(roundKeys(fakePad(["b"]), new Map(), 0)).toEqual(["Escape"]);
  });

  it("aims and sets the power a step at a time with the D-pad, as the arrows with Shift", () => {
    const button = (name: PadButton) => action(fakePad([name]));
    expect(button("left")).toEqual({ do: "turn", by: 1 });
    expect(button("right")).toEqual({ do: "turn", by: -1 });
    expect(button("up")).toEqual({ do: "power", by: 1 });
    expect(button("down")).toEqual({ do: "power", by: -1 });
  });

  it("aims and sets the power with the right stick, as the arrows", () => {
    expect(action(fakePad([], [0, 0, 0, -1]))).toEqual({ do: "power", by: 5 });
    expect(action(fakePad([], [0, 0, 0, 1]))).toEqual({ do: "power", by: -5 });
    expect(action(fakePad([], [0, 0, -1, 0]))).toEqual({ do: "turn", by: 1 });
    expect(action(fakePad([], [0, 0, 1, 0]))).toEqual({ do: "turn", by: -1 });
  });

  it("moves the tank with the left stick to the sides, as A and D, and does nothing up or down in a round", () => {
    expect(action(fakePad([], [-1, 0, 0, 0]))).toEqual({ do: "move", direction: -1 });
    expect(action(fakePad([], [1, 0, 0, 0]))).toEqual({ do: "move", direction: 1 });
    expect(roundKeys(fakePad([], [0, -1, 0, 0]), new Map(), 0)).toEqual([]);
    expect(roundKeys(fakePad([], [0, 1, 0, 0]), new Map(), 0)).toEqual([]);
  });

  it("goes through a menu with the left stick and the D-pad, chooses with A and scrolls with the right stick", () => {
    expect(menuKeys(fakePad(["up"]), new Map(), 0)).toEqual(["ArrowUp"]);
    expect(menuKeys(fakePad(["right"]), new Map(), 0)).toEqual(["ArrowRight"]);
    expect(menuKeys(fakePad([], [0, 1, 0, 0]), new Map(), 0)).toEqual(["ArrowDown"]);
    expect(menuKeys(fakePad([], [-1, 0, 0, 0]), new Map(), 0)).toEqual(["ArrowLeft"]);
    expect(menuKeys(fakePad(["a"]), new Map(), 0)).toEqual([" "]);
    expect(menuKeys(fakePad(["b"]), new Map(), 0)).toEqual(["Escape"]);
    expect(menuKeys(fakePad(["rb"]), new Map(), 0)).toEqual(["Tab"]);
    expect(menuKeys(fakePad(["lb"]), new Map(), 0)).toEqual(["Shift+Tab"]);
    expect(menuKeys(fakePad(["menu"]), new Map(), 0)).toEqual(["F1"]);
    expect(menuKeys(fakePad([], [0, 0, 0, 1]), new Map(), 0)).toEqual([`scroll ${SCROLL_STEP}`]);
    expect(menuKeys(fakePad([], [0, 0, 0, -1]), new Map(), 0)).toEqual([`scroll ${-SCROLL_STEP}`]);
    // What only a round has does nothing in a menu: the triggers fire nothing there, nor X or Y
    expect(menuKeys(fakePad(["rt", "lt", "x", "y", "view"], [0, 0, 1, 0]), new Map(), 0)).toEqual([]);
  });

  it("presses a key once when a button goes down, not again while it is held", () => {
    const held: PadHeld = new Map();
    expect(roundKeys(fakePad(["rt"]), held, 0)).toEqual([" "]);
    expect(roundKeys(fakePad(["rt"]), held, 5000)).toEqual([]);
    expect(roundKeys(fakePad(), held, 5100)).toEqual([]);
    expect(roundKeys(fakePad(["rt"]), held, 5200)).toEqual([" "]);
  });

  it("repeats a held D-pad as a held key of a keyboard: after a delay, then often", () => {
    const held: PadHeld = new Map();
    const pad = fakePad(["left"]);
    const left = { round: { key: "ArrowLeft", shiftKey: true }, menu: { key: "ArrowLeft", shiftKey: false } };
    expect(readPad(pad, held, 0)).toEqual([{ ...left, repeat: false }]);
    expect(readPad(pad, held, REPEAT_DELAY - 1)).toEqual([]);
    expect(readPad(pad, held, REPEAT_DELAY)).toEqual([{ ...left, repeat: true }]);
    expect(readPad(pad, held, REPEAT_DELAY + REPEAT_INTERVAL - 1)).toEqual([]);
    expect(readPad(pad, held, REPEAT_DELAY + REPEAT_INTERVAL)).toHaveLength(1);
  });

  it("aims with the right stick faster the further it is pushed, and not at all near the middle", () => {
    expect(roundKeys(fakePad([], [0.3, -0.2, 0.1, 0.4]), new Map(), 0)).toEqual([]);
    const repeats = (x: number) => {
      const held: PadHeld = new Map();
      let count = 0;
      for (let now = 0; now <= REPEAT_DELAY + 1000; now += 1)
        count += readPad(fakePad([], [0, 0, x, 0]), held, now).length;
      return count;
    };
    // In the second after the delay
    expect(repeats(1)).toBe(1 + 1 + Math.floor(1000 / STICK_FASTEST));
    expect(repeats(0.5)).toBe(1 + 1 + Math.floor(1000 / STICK_SLOWEST));
    expect(repeats(0.75)).toBeGreaterThan(repeats(0.5));
    expect(repeats(0.75)).toBeLessThan(repeats(1));
  });

  it("presses the triggers by how far they are pulled", () => {
    const pad = fakePad();
    const pulled = (value: number) => ({
      ...pad,
      buttons: pad.buttons.map((state, index) => (index === BUTTON.rt ? { pressed: value > 0.1, value } : state))
    });
    expect(roundKeys(pulled(0.3), new Map(), 0)).toEqual([]);
    expect(roundKeys(pulled(0.8), new Map(), 0)).toEqual([" "]);
  });

  it("reads only the standard mapping, where the buttons are known", () => {
    expect(readPad(fakePad(["a"], [0, 0, 0, 0], ""), new Map(), 0)).toEqual([]);
  });

  it("names the buttons as on the controller: Xbox, or PlayStation by its maker", () => {
    expect(padKind("Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)")).toBe("xbox");
    expect(padKind("DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)")).toBe("playstation");
    expect(padKind("054c-09cc-Wireless Controller")).toBe("playstation");
    expect(padKind("Wireless Controller (STANDARD GAMEPAD)")).toBe("playstation");
    expect(padKind("Some other pad")).toBe("xbox");
    expect(BUTTON_NAMES.xbox.a).toBe("A");
    expect(BUTTON_NAMES.playstation.a).toBe("Cross");
    expect(BUTTON_NAMES.playstation.b).toBe("Circle");
    expect(BUTTON_NAMES.playstation.x).toBe("Square");
    expect(BUTTON_NAMES.playstation.y).toBe("Triangle");
  });
});
