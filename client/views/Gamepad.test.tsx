// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ClientMessage, defaultSettings, PlayerInfo, RoomState, ServerMessage } from "../../shared/protocol";
import { BUTTON, PadButton, PadHeld, readPad } from "../gamepad";
import { Api } from "../hooks/useApiConnection";
import { pressKey } from "../padKeys";
import Controller from "./Controller";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

/**
 * A game controller in a round of single player or of an online game (issue 428): the page is the one of the keyboard,
 * and the controller is a fake one, whose buttons are pressed one at a time.
 */
describe("a game controller in a round", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // The page has no layout here: each element is a row under the one before it, in the order of the page
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const at = Array.from(document.body.querySelectorAll("*")).indexOf(this);
      return {
        left: 0,
        top: at * 40,
        width: 100,
        height: 30,
        right: 100,
        bottom: at * 40 + 30,
        x: 0,
        y: at * 40
      } as DOMRect;
    });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const player = (id: number, name: string): PlayerInfo => ({
    id,
    name,
    connected: true,
    wins: 0,
    money: 0,
    score: 0,
    interest: 0,
    tank: "tank",
    team: 0
  });

  /** Ann on her own turn of an online game against Bob, with a controller. */
  const round = () => {
    const listeners = new Set<(message: ServerMessage) => void>();
    const sent: ClientMessage[] = [];
    const api: Api = {
      connected: true,
      mismatch: null,
      send: (message) => {
        sent.push(message);
        return true;
      },
      subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      }
    };
    const state: RoomState = {
      room: "test",
      mode: "online",
      phase: "playing",
      settings: defaultSettings(),
      players: [player(0, "Ann"), player(1, "Bob")],
      screen: false,
      round: 1,
      turn: { player: 0, time: 30000 },
      volley: null,
      defense: null,
      wind: 0,
      walls: "none",
      alive: [0, 1],
      shop: null,
      host: 0,
      public: false,
      startsIn: null,
      again: null
    };
    render(<Controller api={api} room="test" online localPlayerKey="key" />);
    const tell = (message: ServerMessage) => act(() => listeners.forEach((listener) => listener(message)));
    tell({ type: "joined", room: "test", id: 0, playerKey: "key" });
    tell({ type: "room", state });
    tell({ type: "aim", id: 0, angle: 60, power: 500 });
    tell({
      type: "weapons",
      selected: "missile",
      counts: { missile: 5, "baby-nuke": 2, shield: 1, battery: 2, fuel: 10 },
      parachutes: { deployed: true, threshold: 5 }
    });
    // Each press is a button that goes down and comes up again, or a stick pushed all the way and let go
    const held: PadHeld = new Map();
    let now = 0;
    const read = (buttons: { pressed: boolean; value: number }[], axes: number[]) => {
      now += 50;
      act(() => readPad({ mapping: "standard", buttons, axes }, held, now).forEach((key) => pressKey(key)));
    };
    const pad = (button: PadButton) => {
      for (const pressed of [true, false]) {
        const buttons = Array.from({ length: 17 }, (_, index) => {
          const on = pressed && BUTTON[button] === index;
          return { pressed: on, value: on ? 1 : 0 };
        });
        read(buttons, [0, 0, 0, 0]);
      }
    };
    const stick = (axis: number, sign: 1 | -1) => {
      const none = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
      read(
        none,
        [0, 1, 2, 3].map((each) => (each === axis ? sign : 0))
      );
      read(none, [0, 0, 0, 0]);
    };
    const value = (name: string) => screen.getAllByRole("status", { name })[0].textContent;
    return { sent, pad, stick, value };
  };

  it("aims with the right stick and the D-pad, changes the weapon with the bumpers and fires with RT", () => {
    const { sent, pad, stick, value } = round();
    expect(value("Angle")).toMatch(/^60°/);
    stick(2, -1);
    expect(value("Angle")).toMatch(/^61°/);
    pad("left");
    expect(value("Angle")).toMatch(/^62°/);
    stick(3, -1);
    expect(value("Power value")).toBe("505");
    pad("up");
    expect(value("Power value")).toBe("506");
    pad("rb");
    expect(sent.filter((message) => message.type === "weapon").at(-1)).toEqual({ type: "weapon", weapon: "baby-nuke" });
    act(() => vi.advanceTimersByTime(1000));
    pad("rt");
    expect(sent.filter((message) => message.type === "fire")).toHaveLength(1);
    expect(sent.filter((message) => message.type === "aim").at(-1)).toMatchObject({ angle: 62, power: 506 });
  });

  it("moves the tank with the left stick, and engages the shield with LT", () => {
    const { sent, pad, stick } = round();
    stick(0, -1);
    stick(0, 1);
    // Up and down move nothing
    stick(1, -1);
    expect(sent.filter((message) => message.type === "move")).toEqual([
      { type: "move", direction: -1 },
      { type: "move", direction: 1 }
    ]);
    pad("lt");
    expect(sent.filter((message) => message.type === "use")).toEqual([{ type: "use", item: "shield" }]);
    expect(sent.filter((message) => message.type === "fire")).toEqual([]);
  });

  it("opens the inventory with A, goes through it with the D-pad, chooses with A and closes it with B", () => {
    const { pad, sent } = round();
    pad("a");
    const list = screen.getByRole("dialog");
    expect(list).toContainElement(document.activeElement as HTMLElement);
    expect(document.activeElement).toHaveTextContent("Close");
    // The keys of the game do nothing while it is open: the D-pad goes from one control of the list to the next, past
    // the battery, which cannot be used with full energy
    pad("up");
    expect(document.activeElement).toHaveAccessibleName("Use Shield");
    pad("up");
    expect(document.activeElement).toHaveAccessibleName("Use Shield");
    pad("a");
    expect(sent.filter((message) => message.type === "use")).toEqual([{ type: "use", item: "shield" }]);
    pad("b");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(sent.filter((message) => message.type === "fire")).toEqual([]);
  });

  it("opens the System Menu with Menu, and B closes it", () => {
    const { pad } = round();
    pad("menu");
    expect(screen.getByRole("dialog", { name: /System/i })).toBeVisible();
    pad("b");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
