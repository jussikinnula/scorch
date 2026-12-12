import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ClientMessage, defaultSettings, PlayerInfo, RoomState, ServerMessage } from "../../shared/protocol";
import { Api } from "../hooks/useApiConnection";
import Controller from "./Controller";

const ads = vi.hoisted(() => ({ afterShop: vi.fn() }));
vi.mock("../ads/ads", async (original) => ({
  ...(await original<typeof import("../ads/ads")>()),
  adBreaks: ads
}));
vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the ads of a player who is done in the shop", () => {
  afterEach(() => {
    cleanup();
    ads.afterShop.mockReset();
  });

  const player = (id: number, name: string): PlayerInfo => ({
    id,
    name,
    connected: true,
    wins: 0,
    money: 5000,
    score: 0,
    interest: 0,
    tank: "tank",
    team: 0
  });

  /** Ann in the shop before the second round: the page, and what it has sent. */
  const shop = (mode: "online" | "hotseat") => {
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
      mode,
      phase: "shop",
      settings: defaultSettings(),
      players: [player(0, "Ann"), player(1, "Bob")],
      screen: mode === "hotseat",
      round: 1,
      turn: null,
      volley: null,
      defense: null,
      wind: 0,
      walls: "none",
      alive: [0, 1],
      shop: { time: 60000, ready: [] },
      host: 0,
      public: false,
      startsIn: null
    };
    render(<Controller api={api} room="test" online={mode === "online"} localPlayerKey="key" />);
    act(() => {
      listeners.forEach((listener) => listener({ type: "joined", room: "test", id: 0, playerKey: "key" }));
      listeners.forEach((listener) => listener({ type: "room", state }));
    });
    return sent;
  };

  it("may see an ad before the others are told that the player is ready, in an online game and in single player", () => {
    const sent = shop("online");
    fireEvent.click(screen.getByRole("button", { name: "Ready" }));
    expect(ads.afterShop).toHaveBeenCalledTimes(1);
    expect(sent.filter((message) => message.type === "ready")).toHaveLength(0);
    // Clicked again while the ad is being asked for, the player is not counted twice
    fireEvent.click(screen.getByRole("button", { name: "Ready" }));
    expect(ads.afterShop).toHaveBeenCalledTimes(1);
    act(() => ads.afterShop.mock.calls[0][0]());
    expect(sent.filter((message) => message.type === "ready")).toHaveLength(1);
  });

  it("never sees an ad on a hotseat phone", () => {
    const sent = shop("hotseat");
    fireEvent.click(screen.getByRole("button", { name: "Ready" }));
    expect(ads.afterShop).not.toHaveBeenCalled();
    expect(sent.filter((message) => message.type === "ready")).toHaveLength(1);
  });
});

describe("the page of a player whose tank was destroyed", () => {
  afterEach(cleanup);

  /** Ann's tank is destroyed while Bob and Cid play on: what the page tells her. */
  const destroyed = (fastForward?: boolean) => {
    const listeners = new Set<(message: ServerMessage) => void>();
    const api: Api = {
      connected: true,
      mismatch: null,
      send: () => true,
      subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      }
    };
    const player = (id: number, name: string): PlayerInfo => ({
      id,
      name,
      connected: true,
      wins: 0,
      money: 5000,
      score: 0,
      interest: 0,
      tank: "tank",
      team: 0
    });
    const state: RoomState = {
      room: "test",
      mode: "online",
      phase: "playing",
      settings: defaultSettings(),
      players: [player(0, "Ann"), player(1, "Bob"), player(2, "Cid")],
      screen: false,
      round: 1,
      turn: { player: 1, time: 30000 },
      volley: null,
      defense: null,
      wind: 0,
      walls: "none",
      alive: [1, 2],
      shop: null,
      host: 0,
      public: false,
      startsIn: null
    };
    render(<Controller api={api} room="test" online localPlayerKey="key" fastForward={fastForward} />);
    act(() => {
      listeners.forEach((listener) => listener({ type: "joined", room: "test", id: 0, playerKey: "key" }));
      listeners.forEach((listener) => listener({ type: "room", state }));
      listeners.forEach((listener) => listener({ type: "energy", energy: 0, shield: 0 }));
    });
    return screen.getByText(/Your tank was destroyed/).textContent;
  };

  it("tells that the rest of the round is fast-forwarded only when it is, with Fast Computers", () => {
    expect(destroyed(true)).toBe("Your tank was destroyed. Fast-forwarding the rest of the round.");
    cleanup();
    // Fast Computers is off at first, as in the original: the round goes on at its usual pace
    expect(destroyed()).toBe("Your tank was destroyed.");
  });

  it("tells it over the field for a few seconds, not for the rest of the round", () => {
    vi.useFakeTimers();
    try {
      destroyed();
      act(() => vi.advanceTimersByTime(3900));
      expect(screen.queryByText(/Your tank was destroyed/)).not.toBeNull();
      act(() => vi.advanceTimersByTime(200));
      expect(screen.queryByText(/Your tank was destroyed/)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("the Auto Defense turn at the start of a round", () => {
  afterEach(cleanup);
  /** Tells the page of the last turn that the Auto Defense turn is over, and Bob's turn has begun. */
  let afterTurn = () => {};

  /** Ann owns Auto Defense and Bob does not: the page of one of them, in the turn, and what it has sent. */
  const turn = (mode: "online" | "hotseat", self: number, turns: RoomState["settings"]["turns"] = "classic") => {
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
    const player = (id: number, name: string): PlayerInfo => ({
      id,
      name,
      connected: true,
      wins: 0,
      money: 5000,
      score: 0,
      interest: 0,
      tank: "tank",
      team: 0
    });
    const state: RoomState = {
      room: "test",
      mode,
      phase: "playing",
      settings: { ...defaultSettings(), turns },
      players: [player(0, "Ann"), player(1, "Bob")],
      screen: mode === "hotseat",
      round: 1,
      turn: null,
      volley: null,
      defense: { time: 20000, owners: [0], done: [] },
      wind: 0,
      walls: "none",
      alive: [0, 1],
      shop: null,
      host: 0,
      public: false,
      startsIn: null
    };
    const counts: Record<string, number> = self === 0 ? { "auto-defense": 1, shield: 2 } : { shield: 2 };
    render(<Controller api={api} room="test" online={mode === "online"} localPlayerKey="key" />);
    const tell = (message: ServerMessage) => listeners.forEach((listener) => listener(message));
    afterTurn = () =>
      act(() => tell({ type: "room", state: { ...state, defense: null, turn: { player: 1, time: 45000 } } }));
    act(() => {
      tell({ type: "joined", room: "test", id: self, playerKey: "key" });
      tell({ type: "room", state });
      tell({ type: "aim", id: self, angle: 90, power: 500 });
      tell({ type: "energy", energy: 100, shield: 0 });
      tell({ type: "weapons", selected: "baby-missile", counts, parachutes: { deployed: true, threshold: 5 } });
    });
    return sent;
  };

  it("lets the owner put up a shield on the phone of a hotseat game, and be done with the fire button", () => {
    const sent = turn("hotseat", 0);
    // A prompt in the colour of one's own turn, with the time, at the top of the phone
    const prompt = screen.getByRole("status", { name: "Your Auto Defense" });
    expect(prompt).toHaveTextContent("Auto Defense20Raise your shields now. Then press Done.");
    expect(prompt).toHaveClass("defense--mine");
    expect(screen.queryByRole("status", { name: "Auto Defense of the others" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Use Shield" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(sent.filter((message) => message.type !== "resume")).toEqual([
      { type: "use", item: "shield" },
      { type: "done" }
    ]);
  });

  it("has the others wait, also in the live mode, with their accessories out of use", () => {
    for (const mode of ["online", "hotseat"] as const) {
      const sent = turn(mode, 1, "live");
      // A plain notice of whom they wait for, over the field of an online game and at the top of a phone
      const notice = screen.getByRole("status", { name: "Auto Defense of the others" });
      expect(notice).toHaveTextContent("Ann is raising shields. Wait: the shooting starts after.");
      expect(notice).not.toHaveClass("defense--mine");
      expect(screen.queryByRole("status", { name: "Your Auto Defense" })).toBeNull();
      if (mode === "online") expect(screen.getByRole("status", { name: "Turn" })).toHaveTextContent(/^Ann defends · /);
      expect(screen.getByRole("button", { name: "Wait" })).toBeDisabled();
      expect(screen.queryByRole("button", { name: "Done" })).toBeNull();
      if (mode === "hotseat") expect(screen.getByRole("button", { name: "Use Shield" })).toBeDisabled();
      expect(sent.filter((message) => message.type !== "resume")).toEqual([]);
      cleanup();
    }
  });

  it("tells the owner in the bar of an online game, and its fire button says Done", () => {
    const sent = turn("online", 0, "synchronous");
    expect(screen.getByRole("status", { name: "Turn" })).toHaveTextContent(/^Auto Defense · /);
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(sent.filter((message) => message.type === "done")).toHaveLength(1);
  });

  it("opens the inventory of an owner in an online game at the start of the turn, and closes it when the turn ends", () => {
    turn("online", 0);
    const inventory = screen.getByRole("dialog", { name: "Inventory" });
    expect(inventory).toContainElement(screen.getByRole("button", { name: "Use Shield" }));
    expect(screen.getByRole("button", { name: "Use Shield" })).toBeEnabled();
    // The prompt is in the open inventory, and over the field once the inventory is closed
    expect(inventory).toContainElement(screen.getByRole("status", { name: "Your Auto Defense" }));
    expect(screen.getByRole("status", { name: "Your Auto Defense" })).toHaveTextContent(/Close this, then press Done/);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "Inventory" })).toBeNull();
    expect(screen.getByRole("status", { name: "Your Auto Defense" }).closest(".online__field")).not.toBeNull();
    afterTurn();
    expect(screen.queryByRole("dialog", { name: "Inventory" })).toBeNull();
    // The prompt goes with the turn
    expect(screen.queryByRole("status", { name: "Your Auto Defense" })).toBeNull();
  });

  it("closes the inventory it opened when the turn ends", () => {
    turn("online", 0);
    expect(screen.getByRole("dialog", { name: "Inventory" })).toBeInTheDocument();
    afterTurn();
    expect(screen.queryByRole("dialog", { name: "Inventory" })).toBeNull();
    expect(screen.queryByRole("status", { name: "Your Auto Defense" })).toBeNull();
  });

  it("does not open the inventory of the others", () => {
    turn("online", 1);
    expect(screen.queryByRole("dialog", { name: "Inventory" })).toBeNull();
  });

  it("puts the shields first on the phone of a hotseat game, right under the turn, and back in their place after it", () => {
    turn("hotseat", 0);
    const order = () =>
      [
        ...document.querySelectorAll(
          '[aria-label="Turn"], [aria-label="Your Auto Defense"], [aria-label="Accessories"], [aria-label="Energy"]'
        )
      ].map((element) => element.getAttribute("aria-label"));
    expect(order()).toEqual(["Your Auto Defense", "Accessories", "Energy"]);
    afterTurn();
    expect(order()).toEqual(["Turn", "Energy", "Accessories"]);
  });
});
