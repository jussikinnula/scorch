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

const keysOf = (pad: PadSnapshot, held: PadHeld, now: number) =>
  readPad(pad, held, now).map((press) => (press.shiftKey ? `Shift+${press.key}` : press.key));

describe("a game controller", () => {
  it("presses the keys of a round: what each does is what the key does", () => {
    const action = (button: PadButton) => {
      const [press] = readPad(fakePad([button]), new Map(), 0);
      return gameKey(press, false);
    };
    expect(action("a")).toEqual({ do: "fire" });
    expect(action("rb")).toEqual({ do: "weapon", by: 1 });
    expect(action("lb")).toEqual({ do: "weapon", by: -1 });
    expect(action("y")).toEqual({ do: "inventory" });
    expect(action("menu")).toEqual({ do: "menu" });
    expect(action("view")).toEqual({ do: "status" });
    expect(action("x")).toEqual({ do: "moving", on: true });
    expect(action("left")).toEqual({ do: "turn", by: 1 });
    expect(action("right")).toEqual({ do: "turn", by: -1 });
    expect(action("up")).toEqual({ do: "power", by: 5 });
    expect(action("down")).toEqual({ do: "power", by: -5 });
    expect(action("rt")).toEqual({ do: "power", by: 50 });
    expect(action("lt")).toEqual({ do: "power", by: -50 });
  });

  it("presses B as Escape, which ends the moving of the tank", () => {
    const [press] = readPad(fakePad(["b"]), new Map(), 0);
    expect(press.key).toBe("Escape");
    expect(gameKey(press, true)).toEqual({ do: "moving", on: false });
    // With X the moving begins, and then the D-pad moves the tank
    const [left] = readPad(fakePad(["left"]), new Map(), 0);
    expect(gameKey(left, true)).toEqual({ do: "move", direction: -1 });
  });

  it("presses a key once when a button goes down, not again while it is held", () => {
    const held: PadHeld = new Map();
    expect(keysOf(fakePad(["a"]), held, 0)).toEqual([" "]);
    expect(keysOf(fakePad(["a"]), held, 5000)).toEqual([]);
    expect(keysOf(fakePad(), held, 5100)).toEqual([]);
    expect(keysOf(fakePad(["a"]), held, 5200)).toEqual([" "]);
  });

  it("repeats a held D-pad as a held key of a keyboard: after a delay, then often", () => {
    const held: PadHeld = new Map();
    const pad = fakePad(["left"]);
    const presses = readPad(pad, held, 0);
    expect(presses).toEqual([{ key: "ArrowLeft", shiftKey: false, repeat: false }]);
    expect(readPad(pad, held, REPEAT_DELAY - 1)).toEqual([]);
    expect(readPad(pad, held, REPEAT_DELAY)).toEqual([{ key: "ArrowLeft", shiftKey: false, repeat: true }]);
    expect(readPad(pad, held, REPEAT_DELAY + REPEAT_INTERVAL - 1)).toEqual([]);
    expect(readPad(pad, held, REPEAT_DELAY + REPEAT_INTERVAL)).toHaveLength(1);
  });

  it("aims with the left stick, faster the further it is pushed, and not at all near the middle", () => {
    expect(keysOf(fakePad([], [0.3, -0.2, 0.1, 0]), new Map(), 0)).toEqual([]);
    expect(keysOf(fakePad([], [-1, 0, 0, 0]), new Map(), 0)).toEqual(["ArrowLeft"]);
    expect(keysOf(fakePad([], [0, -1, 0, 0]), new Map(), 0)).toEqual(["ArrowUp"]);
    expect(keysOf(fakePad([], [0, 1, 0, 0]), new Map(), 0)).toEqual(["ArrowDown"]);

    const repeats = (x: number) => {
      const held: PadHeld = new Map();
      let count = 0;
      for (let now = 0; now <= REPEAT_DELAY + 1000; now += 1)
        count += readPad(fakePad([], [x, 0, 0, 0]), held, now).length;
      return count;
    };
    // In the second after the delay
    expect(repeats(1)).toBe(1 + 1 + Math.floor(1000 / STICK_FASTEST));
    expect(repeats(0.5)).toBe(1 + 1 + Math.floor(1000 / STICK_SLOWEST));
    expect(repeats(0.75)).toBeGreaterThan(repeats(0.5));
    expect(repeats(0.75)).toBeLessThan(repeats(1));
  });

  it("aims finely with the right stick, as the arrows with Shift", () => {
    const [press] = readPad(fakePad([], [0, 0, 0, -1]), new Map(), 0);
    expect(press).toEqual({ key: "ArrowUp", shiftKey: true, repeat: false });
    expect(gameKey(press, false)).toEqual({ do: "power", by: 1 });
    expect(keysOf(fakePad([], [0, 0, 1, 0]), new Map(), 0)).toEqual(["Shift+ArrowRight"]);
  });

  it("presses the triggers by how far they are pulled", () => {
    const pad = fakePad();
    const pulled = (value: number) => ({
      ...pad,
      buttons: pad.buttons.map((state, index) => (index === BUTTON.rt ? { pressed: value > 0.1, value } : state))
    });
    expect(keysOf(pulled(0.3), new Map(), 0)).toEqual([]);
    expect(keysOf(pulled(0.8), new Map(), 0)).toEqual(["PageUp"]);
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
