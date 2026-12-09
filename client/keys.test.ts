import { describe, expect, it } from "vitest";

import { gameKey, POWER_KEY_FINE, POWER_KEY_STEP, POWER_PAGE_STEP } from "./keys";

const press = (key: string, shiftKey = false, moving = false) => gameKey({ key, shiftKey }, moving);

describe("the keys of a round", () => {
  it("aim with the arrows as in the original: Shift is for fine aiming, the pages for fast", () => {
    expect(press("ArrowLeft")).toEqual({ do: "turn", by: 1 });
    expect(press("ArrowRight")).toEqual({ do: "turn", by: -1 });
    expect(press("ArrowUp")).toEqual({ do: "power", by: POWER_KEY_STEP });
    expect(press("ArrowDown")).toEqual({ do: "power", by: -POWER_KEY_STEP });
    expect(press("ArrowUp", true)).toEqual({ do: "power", by: POWER_KEY_FINE });
    expect(POWER_KEY_FINE).toBeLessThan(POWER_KEY_STEP);
    expect(press("PageUp")).toEqual({ do: "power", by: POWER_PAGE_STEP });
    expect(press("PageDown")).toEqual({ do: "power", by: -POWER_PAGE_STEP });
  });

  it("fire with the space bar or Enter, and change the weapon with Tab either way", () => {
    expect(press(" ")).toEqual({ do: "fire" });
    expect(press("Enter")).toEqual({ do: "fire" });
    expect(press("Tab")).toEqual({ do: "weapon", by: 1 });
    expect(press("Tab", true)).toEqual({ do: "weapon", by: -1 });
  });

  it("choose the guidance system with G, as in the original", () => {
    expect(press("g")).toEqual({ do: "guidance" });
    expect(press("-")).toEqual({ do: "contact" });
    expect(press("G", true)).toEqual({ do: "guidance" });
  });

  it("use a battery with B and open the inventory with I, whether the letter is small or capital", () => {
    expect(press("b")).toEqual({ do: "battery" });
    expect(press("B", true)).toEqual({ do: "battery" });
    expect(press("i")).toEqual({ do: "inventory" });
  });

  it("set the parachutes deployed or passive with P, as in the original", () => {
    expect(press("p")).toEqual({ do: "parachutes" });
    expect(press("P", true)).toEqual({ do: "parachutes" });
  });

  it("choose a shield with S and engage it with E, as in the original", () => {
    expect(press("s")).toEqual({ do: "shield", engage: false });
    expect(press("E", true)).toEqual({ do: "shield", engage: true });
  });

  it("open the inventory with T too, tell the state of the game with U, and answer K", () => {
    expect(press("t")).toEqual({ do: "inventory" });
    expect(press("u")).toEqual({ do: "status" });
    expect(press("k")).toEqual({ do: "kibitz" });
  });

  it("retreat with R and open the System Menu with F1", () => {
    expect(press("r")).toEqual({ do: "retreat" });
    expect(press("F1")).toEqual({ do: "menu" });
  });

  it("move the tank with the arrows after F, until F or Escape, and with A and D at any time", () => {
    expect(press("f")).toEqual({ do: "moving", on: true });
    expect(press("ArrowLeft", false, true)).toEqual({ do: "move", direction: -1 });
    expect(press("ArrowRight", false, true)).toEqual({ do: "move", direction: 1 });
    // Up and down still change the power
    expect(press("ArrowUp", false, true)).toEqual({ do: "power", by: POWER_KEY_STEP });
    expect(press("f", false, true)).toEqual({ do: "moving", on: false });
    expect(press("Escape", false, true)).toEqual({ do: "moving", on: false });
    expect(press("Escape")).toBeNull();
    expect(press("a")).toEqual({ do: "move", direction: -1 });
    expect(press("d")).toEqual({ do: "move", direction: 1 });
  });

  it("do nothing with the other keys", () => {
    expect(press("x")).toBeNull();
    expect(press("Shift", true)).toBeNull();
  });
});
