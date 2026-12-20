import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { ClientMessage, defaultSettings, PlayerInfo, RoomState, ServerMessage } from "../../shared/protocol";
import { PLAYER_COLORS } from "../colors";
import { RESULT_APPEARS } from "../components/standingsMotion";
import { Api } from "../hooks/useApiConnection";
import { savePlayerKey } from "../session";
import { effects } from "../sound/sound";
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
      startsIn: null,
      again: null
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
      startsIn: null,
      again: null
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
  const turn = (
    mode: "online" | "hotseat",
    self: number,
    turns: RoomState["settings"]["turns"] = "classic",
    more: Partial<React.ComponentProps<typeof Controller>> = {}
  ) => {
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
      startsIn: null,
      again: null
    };
    const counts: Record<string, number> =
      self === 0 ? { "auto-defense": 1, "contact-trigger": 1, battery: 1, shield: 2 } : { shield: 2 };
    render(
      <main>
        <Controller api={api} room="test" online={mode === "online"} localPlayerKey="key" {...more} />
      </main>
    );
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

  it("has the close-up of a tall phone in the room after the panel, where the page puts it (issues 368, 379)", () => {
    const view = vi.fn(() => <p>The close-up</p>);
    turn("online", 1, "classic", { closeUp: view });
    const close = screen.getByText("The close-up").parentElement!;
    expect(close).toHaveClass("online__close");
    expect(close.closest("section")).toHaveClass("online--close-up");
    // It is given the target of a guidance system to mark, as the field is
    expect(view).toHaveBeenLastCalledWith(expect.objectContaining({ mark: null }));
    // After the panel and before the keys of its pages in the page: index.css moves it between the field and the panel
    expect(close.previousElementSibling).toHaveClass("bar");
    expect(close.nextElementSibling).toHaveClass("bar__pages");
  });

  it("has no close-up where the page gives none", () => {
    turn("online", 1);
    expect(document.querySelector(".online__close")).toBeNull();
    expect(document.querySelector("section")!.className).not.toMatch(/online--close/);
  });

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

  it("has the shields first in the inventory of the Auto Defense turn, and in their own place in that of an ordinary turn (#356)", () => {
    turn("online", 0);
    const order = () =>
      within(screen.getByRole("dialog", { name: "Inventory" }))
        .getAllByRole("button", { name: /^(Use|Contact)/ })
        .map((button) => button.getAttribute("aria-label") ?? "Contact");
    const defense = order();
    expect(defense[0]).toBe("Use Shield");
    afterTurn();
    fireEvent.click(screen.getByRole("button", { name: "Inventory" }));
    const ordinary = order();
    expect(ordinary.at(-1)).toBe("Use Shield");
    expect([...ordinary].sort()).toEqual([...defense].sort());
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

  it("is back at the top of the phone of a hotseat game after it, where the turn and its clock are (#358)", () => {
    turn("hotseat", 0);
    const main = screen.getByRole("main");
    main.scrollTop = 120;
    // Not while it lasts: the player is choosing a shield
    fireEvent.click(screen.getByRole("button", { name: "Use Shield" }));
    expect(main.scrollTop).toBe(120);
    afterTurn();
    expect(main.scrollTop).toBe(0);
  });
});

describe("a burst of arrow keys", () => {
  afterEach(() => {
    cleanup();
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  });

  /**
   * Ann aims on her own turn of an online game, under a page that keeps the aim as the views of a game do: the presses
   * come one after another, with only the microtasks of React in between, as a fast key repeat or a script can send
   * them before the browser gets to anything else.
   */
  const burst = async (keys: string[]) => {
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
    let shown: { angle: number; power: number } | null = null;
    const Page = () => {
      const [aim, setAim] = React.useState<{ angle: number; power: number } | null>(null);
      shown = aim;
      return <Controller api={api} room="test" online localPlayerKey="key" onAim={setAim} />;
    };
    render(<Page />);
    act(() => {
      listeners.forEach((listener) => listener({ type: "joined", room: "test", id: 0, playerKey: "key" }));
      listeners.forEach((listener) => listener({ type: "room", state }));
      listeners.forEach((listener) => listener({ type: "aim", id: 0, angle: 90, power: 500 }));
    });
    // Without act, React works as in the browser: a key press is rendered in a microtask, the rest in a task later
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => {
      event.preventDefault();
      errors.push(event.error);
    };
    window.addEventListener("error", onError);
    try {
      for (const key of keys) {
        window.dispatchEvent(new KeyboardEvent("keydown", { key, cancelable: true }));
        await Promise.resolve();
      }
      // Time for what is left to be rendered, and for the throttled aim to be sent
      await new Promise((done) => setTimeout(done, 100));
    } finally {
      window.removeEventListener("error", onError);
    }
    const aims = sent.filter((message) => message.type === "aim");
    return { errors, shown: shown as { angle: number; power: number } | null, aims };
  };

  it("never runs into the limit of nested updates, and moves the aim on every press", async () => {
    const { errors, shown } = await burst([...Array(200)].map((_, i) => (i % 2 === 0 ? "ArrowLeft" : "ArrowUp")));
    expect(errors).toEqual([]);
    expect(shown).toEqual({ angle: 180, power: 1000 });
  });

  it("shows and sends the last aim, and sends it throttled", async () => {
    const { errors, shown, aims } = await burst([
      ...Array(60).fill("ArrowLeft"),
      ...Array(20).fill("ArrowDown"),
      ...Array(10).fill("ArrowRight")
    ]);
    expect(errors).toEqual([]);
    expect(shown).toEqual({ angle: 140, power: 400 });
    // At once and after the interval: not once for each press
    expect(aims.length).toBeLessThanOrEqual(3);
    expect(aims.reduce((aim, message) => ({ ...aim, ...message }), {})).toMatchObject({ angle: 140, power: 400 });
  });
});

describe("the choice to play again on the phone of a hotseat game", () => {
  afterEach(() => {
    cleanup();
    savePlayerKey("test", null);
  });

  const player = (id: number, name: string, wins: number): PlayerInfo => ({
    id,
    name,
    connected: true,
    wins,
    money: 0,
    score: 0,
    interest: 0,
    tank: "tank",
    team: 0
  });

  /** Ann's phone at the end of a game that Bob won, while the players choose whether to play again. */
  const finished = () => {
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
    const tell = (message: ServerMessage) => act(() => listeners.forEach((listener) => listener(message)));
    const state = (chosen: number[], joined: number[] = []): RoomState => ({
      room: "test",
      mode: "hotseat",
      phase: "finished",
      settings: { ...defaultSettings(), rounds: 1 },
      players: [player(0, "Ann", 0), player(1, "Bob", 1)],
      screen: true,
      round: 1,
      turn: null,
      volley: null,
      defense: null,
      wind: 0,
      walls: "none",
      alive: [],
      shop: null,
      host: null,
      public: false,
      startsIn: null,
      again: { time: 25000, chosen, joined, full: false }
    });
    // The phone joined the room from its QR code: it has the key of its player
    savePlayerKey("test", "key");
    render(<Controller api={api} room="test" />);
    tell({ type: "joined", room: "test", id: 0, playerKey: "key" });
    tell({ type: "room", state: state([]) });
    return { sent, tell, state };
  };

  it("offers Play again with the time that is left, and tells the server the choice", () => {
    const { sent, tell, state } = finished();
    expect(screen.getByText("Bob wins the game!")).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Play again" })).toHaveTextContent(
      "The next game starts in 25 s with those who choose to play again."
    );
    const again = screen.getByRole("button", { name: "Play again" });
    // Playing again and leaving are on one row under the standings
    expect(again.parentElement).toBe(screen.getByRole("button", { name: "Leave the game" }).parentElement);
    fireEvent.click(again);
    expect(sent).toContainEqual({ type: "again" });

    // Once the server has the choice, the phone tells that the player is in, and has nothing more to press for it
    tell({ type: "room", state: state([1, 0]) });
    expect(screen.getByRole("status", { name: "Play again" })).toHaveTextContent(
      "You are in the next game. It starts in 25 s, or when everyone has chosen."
    );
    expect(screen.queryByRole("button", { name: "Play again" })).toBeNull();
    expect(screen.getByRole("button", { name: "Leave the game" })).toBeInTheDocument();
  });

  it("tells a player who joined during the countdown that it is in the next game, without a result of the last", () => {
    const { tell, state } = finished();
    // Ann joined from the QR code on the results: Bob won the game before her
    tell({ type: "room", state: { ...state([0], [0]), players: [player(0, "Ann", 0), player(1, "Bob", 1)] } });
    expect(screen.getByRole("status", { name: "Play again" })).toHaveTextContent(
      "You joined the next game. It starts in 25 s, or when everyone has chosen."
    );
    expect(screen.queryByText("Bob wins the game!")).toBeNull();
    expect(screen.getByRole("heading", { name: "Ann" })).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.queryByRole("button", { name: "Play again" })).toBeNull();
    expect(screen.getByRole("button", { name: "Leave the game" })).toBeInTheDocument();
  });

  it("tells a player who did not choose that the next game started without it, with a way to the front page", () => {
    const { tell } = finished();
    tell({ type: "error", code: "left-out" });
    expect(screen.getByRole("heading", { name: "The next game started without you." })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the front page" })).toHaveAttribute("href", "#/");
    expect(screen.queryByRole("button", { name: "Play again" })).toBeNull();
  });
});

describe("the time of one's own turn while a list covers the bar (issue 265)", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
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

  /** Ann's page in a round, on her turn or on Bob's, with 30 s of it left: what it sent, and how it vibrated. */
  const round = (mode: "online" | "hotseat", turn: number) => {
    vi.useFakeTimers();
    const vibrate = vi.fn();
    vi.stubGlobal("navigator", { ...window.navigator, vibrate });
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
      phase: "playing",
      settings: defaultSettings(),
      players: [player(0, "Ann"), player(1, "Bob")],
      screen: mode === "hotseat",
      round: 1,
      turn: { player: turn, time: 30000 },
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
    render(<Controller api={api} room="test" online={mode === "online"} localPlayerKey="key" />);
    const tell = (message: ServerMessage) => listeners.forEach((listener) => listener(message));
    act(() => {
      tell({ type: "joined", room: "test", id: 0, playerKey: "key" });
      tell({ type: "room", state });
      tell({ type: "aim", id: 0, angle: 90, power: 500 });
      tell({ type: "energy", energy: 80, shield: 0 });
      tell({
        type: "weapons",
        selected: "baby-missile",
        counts: { missile: 2, battery: 1 },
        parachutes: { deployed: true, threshold: 5 }
      });
    });
    return { sent, vibrate, tell };
  };

  it("is silent on the phone of a hotseat game when its player says something: the big screen is heard", () => {
    const bubble = vi.spyOn(effects, "bubble");
    const { tell } = round("hotseat", 0);
    act(() => tell({ type: "say", id: 0, text: "Catch!" }));
    expect(document.body).toHaveTextContent("Catch!");
    expect(bubble).not.toHaveBeenCalled();
    bubble.mockRestore();
  });

  it("shows the time left at the top of the open weapon list, and warns in red in the last ten seconds", () => {
    for (const mode of ["online", "hotseat"] as const) {
      const { vibrate } = round(mode, 0);
      fireEvent.click(screen.getByRole("button", { name: "Weapon" }));
      const list = screen.getByRole("radiogroup", { name: "Weapons" });
      expect(screen.getByRole("timer", { name: "Time left" })).toHaveTextContent("Your turn · 30 s");
      expect(list).toContainElement(screen.getByRole("timer", { name: "Time left" }));
      expect(screen.getByRole("timer", { name: "Time left" })).not.toHaveClass("clock--hurry");
      // Once for the turn that came; the warning has not come yet
      expect(vibrate).toHaveBeenCalledTimes(1);
      act(() => vi.advanceTimersByTime(20500));
      const clock = screen.getByRole("timer", { name: "Time left" });
      expect(clock).toHaveTextContent("Hurry! 10 s left");
      expect(clock).toHaveClass("clock--hurry");
      expect(screen.getByRole("status", { name: "Turn" })).toHaveClass(
        mode === "online" ? "bar__turn--hurry" : "controller__turn--hurry"
      );
      // And the phone is felt once more, once
      expect(vibrate).toHaveBeenCalledTimes(2);
      act(() => vi.advanceTimersByTime(3000));
      expect(vibrate).toHaveBeenCalledTimes(2);
      cleanup();
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it("has the clock of the turn in a part of its own in the bar, so that a narrow bar cuts only the text (#321)", () => {
    round("online", 0);
    const turn = screen.getByRole("status", { name: "Turn" });
    expect(turn).toHaveTextContent("Your turn · 30");
    expect(turn.querySelector(".bar__turn-text")).toHaveTextContent(/^Your turn$/);
    expect(turn.querySelector(".bar__turn-clock")).toHaveTextContent(/^· 30$/);
  });

  it("shows the time left at the top of the open inventory of an online game", () => {
    round("online", 0);
    fireEvent.click(screen.getByRole("button", { name: "Inventory" }));
    const inventory = screen.getByRole("dialog", { name: "Inventory" });
    expect(inventory).toContainElement(screen.getByRole("timer", { name: "Time left" }));
    expect(screen.getByRole("timer", { name: "Time left" })).toHaveTextContent("Your turn · 30 s");
  });

  it("shows no time in the lists on someone else's turn", () => {
    round("online", 1);
    fireEvent.click(screen.getByRole("button", { name: "Weapon" }));
    expect(screen.queryByRole("timer")).toBeNull();
  });

  it("sends a weapon chosen in the list at once, not when the list closes: one chosen at the last moment is not lost", () => {
    const { sent } = round("hotseat", 0);
    act(() => vi.advanceTimersByTime(29500));
    fireEvent.click(screen.getByRole("button", { name: "Weapon" }));
    fireEvent.click(screen.getByText("Missile"), { detail: 1 });
    expect(sent.filter((message) => message.type === "weapon")).toEqual([{ type: "weapon", weapon: "missile" }]);
  });
});

describe("the two pages of the controls on a phone held sideways (#325)", () => {
  afterEach(cleanup);

  /** Ann in a round against Bob, on her own turn at first. */
  const round = (
    localPlayerKey?: string,
    counts: Record<string, number> = { missile: 5, shield: 1, "contact-trigger": 2 }
  ) => {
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
    const tell = (message: ServerMessage) => act(() => listeners.forEach((listener) => listener(message)));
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
    const turnOf = (id: number) =>
      tell({
        type: "room",
        state: {
          room: "test",
          mode: "online",
          phase: "playing",
          settings: { ...defaultSettings(), tunnelling: true },
          players: [player(0, "Ann"), player(1, "Bob")],
          screen: false,
          round: 1,
          turn: { player: id, time: 30000 },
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
        }
      });
    savePlayerKey("test", "key");
    const { container } = render(<Controller api={api} room="test" online localPlayerKey={localPlayerKey} />);
    tell({ type: "joined", room: "test", id: 0, playerKey: "key" });
    turnOf(0);
    tell({ type: "aim", id: 0, angle: 60, power: 500 });
    tell({
      type: "weapons",
      selected: "missile",
      counts,
      parachutes: { deployed: true, threshold: 5 }
    });
    const more = () => container.querySelector(".bar")!.classList.contains("bar--more");
    const open = (name: RegExp) => fireEvent.click(screen.getByRole("button", { name }));
    return { more, open, turnOf, sent, tell, container };
  };

  it("shows the shot first, and turns back to it when the turn is over, not when it begins", () => {
    const { more, open, turnOf } = round();
    expect(more()).toBe(false);
    open(/^More$/);
    expect(more()).toBe(true);
    turnOf(1);
    expect(more()).toBe(false);
    // While another aims one can look at the other page, and no key changes under the finger as one's turn begins
    open(/^More$/);
    turnOf(0);
    expect(more()).toBe(true);
    open(/^Aim$/);
    expect(more()).toBe(false);
  });

  it("takes no press on the steps of the aim just after the panel has turned back by itself (#361)", () => {
    vi.useFakeTimers();
    onTestFinished(() => void vi.useRealTimers());
    const { more, open, turnOf, sent } = round(undefined, { missile: 5, fuel: 10 });
    const power = () => screen.getByRole("status", { name: "Power value" }).textContent;
    const aims = () => sent.filter((message) => message.type === "aim").length;
    open(/^More$/);
    open(/^Move right$/);
    turnOf(1);
    expect(more()).toBe(false);
    // The arrow of the fuel was where + of the power is now, and the one who drives presses on
    open(/^More power$/);
    act(() => void vi.advanceTimersByTime(800));
    open(/^More power$/);
    open(/^Turn the turret left$/);
    expect(power()).toBe("500");
    expect(aims()).toBe(0);
    // And after it the aim is changed while the other plays, as before
    act(() => void vi.advanceTimersByTime(300));
    open(/^More power$/);
    expect(power()).toBe("505");
    // One who had the page of the aim open all the time is not held up
    turnOf(0);
    turnOf(1);
    open(/^More power$/);
    expect(power()).toBe("510");
    // Nor one who turns the page back on purpose
    open(/^More$/);
    open(/^Aim$/);
    open(/^More power$/);
    expect(power()).toBe("515");
  });

  it("keeps the inventory open when the page turns under it", () => {
    const { more, open, turnOf } = round();
    open(/^More$/);
    open(/^Inventory$/);
    turnOf(1);
    expect(more()).toBe(false);
    expect(screen.queryByRole("dialog", { name: "Inventory" })).not.toBeNull();
  });

  it("tells on the page of the shot that something on the other page is armed for it", () => {
    const { open } = round();
    const mark = () => screen.queryByRole("img", { name: "Something is armed for the next shot" });
    expect(mark()).toBeNull();
    open(/^Contact/);
    expect(mark()).not.toBeNull();
  });

  it("arms and disarms a Contact Trigger in the inventory too, and tells on its button that one is armed", () => {
    const { open } = round();
    const mark = () => screen.queryByRole("img", { name: "A Contact Trigger is armed" });
    const contact = () =>
      within(screen.getByRole("dialog", { name: "Inventory" })).getByRole("button", { name: /^Contact/ });
    open(/^Inventory$/);
    fireEvent.click(contact());
    expect(contact()).toHaveAttribute("aria-pressed", "true");
    expect(mark()).not.toBeNull();
    fireEvent.click(contact());
    expect(contact()).toHaveAttribute("aria-pressed", "false");
    expect(mark()).toBeNull();
  });

  it("says what is written behind Say, and closes it; single player has no one to say it to", () => {
    const { open, sent } = round();
    open(/^Say something to the others$/);
    const dialog = screen.getByRole("dialog", { name: "Say something to the others" });
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "Hello" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Say" }));
    expect(sent).toContainEqual({ type: "say", text: "Hello" });
    expect(screen.queryByRole("dialog", { name: "Say something to the others" })).toBeNull();
    cleanup();
    round("key");
    expect(screen.queryByRole("button", { name: "Say something to the others" })).toBeNull();
  });

  it("are there on a low phone held upright only for one who owns what is on the second page (#345)", () => {
    const owns = (counts: Record<string, number>) => {
      cleanup();
      const { container, tell } = round(undefined, counts);
      const has = () => container.querySelector(".controller")!.classList.contains("online--owns");
      return { has, tell };
    };
    // A weapon is on the page of the shot, and Auto Defense has no control in a round
    expect(owns({}).has()).toBe(false);
    expect(owns({ missile: 5, "auto-defense": 1 }).has()).toBe(false);
    for (const item of ["fuel", "heat-guidance", "contact-trigger", "shield", "battery", "parachute"]) {
      expect(owns({ [item]: 1 }).has(), item).toBe(true);
    }
    // The last shield, which is up, can still be lowered
    const last = owns({});
    last.tell({ type: "energy", energy: 100, shield: 50 });
    expect(last.has()).toBe(true);
  });

  it("tells the list of the result how many rows share its height (#341)", () => {
    const { container, tell } = round();
    vi.useFakeTimers();
    tell({ type: "roundOver", round: 1, winner: 0 });
    act(() => vi.advanceTimersByTime(RESULT_APPEARS));
    vi.useRealTimers();
    const list = container.querySelector<HTMLElement>(".online__result .standings")!;
    expect(list.style.getPropertyValue("--players")).toBe("2");
  });

  it("has a thumb stick on the field on one's own turn, which aims as the buttons do and sends the same aim (#378)", () => {
    vi.useFakeTimers();
    onTestFinished(() => void vi.useRealTimers());
    const { container, turnOf, sent, tell } = round();
    const stick = () => container.querySelector<HTMLElement>(".online__field .stick");
    const angle = () => screen.getByRole("status", { name: "Angle" }).textContent;
    const power = () => screen.getByRole("status", { name: "Power value" }).textContent;
    expect(stick()).not.toBeNull();
    // Not for a screen reader: the buttons do the same
    expect(stick()).toHaveAttribute("aria-hidden", "true");
    stick()!.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 }) as DOMRect;
    // Pushed all the way to the left for a second the turret turns left, and the power stays
    fireEvent.pointerDown(stick()!, { pointerId: 1, clientX: 0, clientY: 50 });
    act(() => void vi.advanceTimersByTime(1000));
    fireEvent.pointerUp(stick()!, { pointerId: 1 });
    // From 60 degrees to the right over the top: to the left
    expect(angle()).toContain("←");
    expect(power()).toBe("500");
    // Let go, the aim stays and nothing is fired
    act(() => void vi.advanceTimersByTime(500));
    const after = angle();
    act(() => void vi.advanceTimersByTime(500));
    expect(angle()).toBe(after);
    expect(sent.some((message) => message.type === "fire")).toBe(false);
    // The aim is sent as from the buttons, no more often than one in AIM_INTERVAL
    const aims = sent.filter((message) => message.type === "aim");
    expect(aims.length).toBeGreaterThan(1);
    expect(aims.length).toBeLessThanOrEqual(1000 / 50 + 2);
    // Pushed up it gives more power
    fireEvent.pointerDown(stick()!, { pointerId: 2, clientX: 50, clientY: 0 });
    act(() => void vi.advanceTimersByTime(300));
    fireEvent.pointerUp(stick()!, { pointerId: 2 });
    expect(Number(power())).toBeGreaterThan(500);
    // Not on the turn of another, and not while a point of the field is chosen for a guidance system
    turnOf(1);
    expect(stick()).toBeNull();
    turnOf(0);
    expect(stick()).not.toBeNull();
    tell({
      type: "weapons",
      selected: "missile",
      counts: { missile: 5, "ballistic-guidance": 1 },
      parachutes: { deployed: true, threshold: 5 }
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Guidance" }), { target: { value: "ballistic-guidance" } });
    expect(stick()).toBeNull();
  });

  it("has no thumb stick once it is turned off in the menu of the game", () => {
    onTestFinished(() => window.localStorage.clear());
    const { container } = round();
    fireEvent.click(screen.getByRole("button", { name: "System menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Thumb stick on" }));
    expect(container.querySelector(".stick")).toBeNull();
    cleanup();
    expect(round().container.querySelector(".stick")).toBeNull();
  });
});

describe("the name of the player in the bar of a round (#344)", () => {
  afterEach(() => {
    cleanup();
    delete document.documentElement.dataset.theme;
  });

  const css = readFileSync(resolve(process.cwd(), "client", "index.css"), "utf8");

  /** The relative luminance of a colour, and the contrast of two, as WCAG 2 has them. */
  const channels = (color: string) =>
    color.startsWith("#")
      ? [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16))
      : color.match(/\d+/g)!.slice(0, 3).map(Number);
  const luminance = (color: string) => {
    const [r, g, b] = channels(color).map((value) => {
      const part = value / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
    return (light + 0.05) / (dark + 0.05);
  };
  /** Both ends of the face of the bar in a look. */
  const faces = (root: string) => {
    const face = new RegExp(
      `^${root} \\{[^}]*--ui-face: linear-gradient\\(180deg, (#\\w{6}) 0%, (#\\w{6}) 100%\\);`,
      "m"
    );
    return face.exec(css)!.slice(1);
  };

  it("can be read with every colour by day and by night, and has the colour in a square before it", () => {
    const style = document.createElement("style");
    style.textContent = css;
    document.head.append(style);
    try {
      PLAYER_COLORS.forEach((color, id) => {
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
        const player = { connected: true, wins: 0, money: 0, score: 0, interest: 0, tank: "tank", team: 0 } as const;
        const state: RoomState = {
          room: "test",
          mode: "online",
          phase: "playing",
          settings: defaultSettings(),
          players: [{ ...player, id, name: "Ann" }],
          screen: false,
          round: 1,
          turn: null,
          volley: null,
          defense: null,
          wind: 0,
          walls: "none",
          alive: [id],
          shop: null,
          host: id,
          public: false,
          startsIn: null,
          again: null
        };
        const { container, unmount } = render(<Controller api={api} room="test" online localPlayerKey="key" />);
        act(() => {
          listeners.forEach((listener) => listener({ type: "joined", room: "test", id, playerKey: "key" }));
          listeners.forEach((listener) => listener({ type: "room", state }));
        });
        const name = container.querySelector<HTMLElement>(".bar__name")!;
        expect(name).toHaveTextContent("Ann");
        for (const [theme, root] of [
          ["day", ":root"],
          ["night", ':root\\[data-theme="night"\\]']
        ]) {
          document.documentElement.dataset.theme = theme;
          for (const face of faces(root)) {
            expect(contrast(getComputedStyle(name).color, face), `${color} ${theme}`).toBeGreaterThanOrEqual(4.5);
          }
        }
        const square = name.querySelector<HTMLElement>(".players__color")!;
        expect(channels(square.style.background), color).toEqual(channels(color));
        unmount();
      });
    } finally {
      style.remove();
    }
  });
});

describe("the controls when something comes in between (#337, #354)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const LOST = "Connection lost. Reconnecting…";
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

  /** Ann in a round against Bob, on her own turn at first, with a connection that can be lost. */
  const round = (
    mode: "online" | "hotseat",
    change: Partial<RoomState> = {},
    playerKey = "key",
    counts: Record<string, number> = { missile: 5, shield: 1, "horz-guidance": 1, "contact-trigger": 2, fuel: 10 }
  ) => {
    const listeners = new Set<(message: ServerMessage) => void>();
    const sent: ClientMessage[] = [];
    const line = { open: true };
    const subscribe: Api["subscribe"] = (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    };
    const send: Api["send"] = (message) => {
      if (line.open) sent.push(message);
      return line.open;
    };
    const page = (connected: boolean) => (
      <Controller
        api={{ connected, mismatch: null, send, subscribe }}
        room="test"
        online={mode === "online"}
        localPlayerKey={playerKey}
      />
    );
    const tell = (message: ServerMessage) => act(() => listeners.forEach((listener) => listener(message)));
    const state: RoomState = {
      room: "test",
      mode,
      phase: "playing",
      settings: { ...defaultSettings(), tunnelling: true },
      players: [player(0, "Ann"), player(1, "Bob")],
      screen: mode === "hotseat",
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
      again: null,
      ...change
    };
    const { rerender } = render(page(true));
    tell({ type: "joined", room: "test", id: 0, playerKey });
    tell({ type: "room", state });
    tell({ type: "aim", id: 0, angle: 60, power: 500 });
    tell({
      type: "weapons",
      selected: "missile",
      counts,
      parachutes: { deployed: true, threshold: 5 }
    });
    return {
      sent,
      line,
      /** The connection is lost, or comes back, and the page is told of it. */
      connect: (connected: boolean) => {
        line.open = connected;
        rerender(page(connected));
      },
      room: (next: Partial<RoomState>) => tell({ type: "room", state: { ...state, ...next } }),
      destroy: () => tell({ type: "energy", energy: 0, shield: 0 }),
      fired: () => sent.filter((message) => message.type === "fire")
    };
  };
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

  for (const mode of ["online", "hotseat"] as const) {
    it(`tells in the place of the turn that the connection is lost, until it is back (${mode})`, () => {
      const { connect } = round(mode);
      expect(screen.queryByText(LOST)).toBeNull();
      expect(screen.getByRole("status", { name: "Turn" })).toHaveTextContent(/^Your turn/);
      connect(false);
      expect(screen.getByText(LOST)).toBeVisible();
      // The turn and its clock would stand still
      expect(screen.queryByRole("status", { name: "Turn" })).toBeNull();
      connect(true);
      expect(screen.queryByText(LOST)).toBeNull();
      expect(screen.getByRole("status", { name: "Turn" })).toHaveTextContent(/^Your turn/);
      expect(screen.getByRole("button", { name: "Fire" })).toBeEnabled();
    });

    it(`tells it in every way to play, and when the tank is destroyed (${mode})`, () => {
      for (const turns of ["classic", "synchronous", "live"] as const) {
        const { connect, destroy } = round(mode, { turn: null, settings: { ...defaultSettings(), turns } });
        connect(false);
        expect(screen.getAllByText(LOST)).toHaveLength(1);
        connect(true);
        destroy();
        connect(false);
        expect(screen.getAllByText(LOST)).toHaveLength(1);
        cleanup();
      }
    });

    it(`has what would send something out of use while there is no connection (${mode})`, () => {
      const { connect, sent } = round(mode);
      connect(false);
      const before = sent.length;
      expect(screen.getByRole("button", { name: "Wait" })).toBeDisabled();
      expect(screen.queryByRole("button", { name: "Fire" })).toBeNull();
      expect(screen.getByRole("button", { name: "Move left" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Weapon" }).closest("[inert]")).not.toBeNull();
      // The aim stays as the server knows it
      press("More power");
      expect(screen.getByRole("status", { name: "Power value" })).toHaveTextContent("500");
      fireEvent.keyDown(window, { key: "ArrowUp" });
      fireEvent.keyDown(window, { key: " " });
      expect(screen.getByRole("status", { name: "Power value" })).toHaveTextContent("500");
      connect(true);
      expect(sent.slice(before).map((message) => message.type)).toEqual(["resume"]);
      press("More power");
      expect(screen.getByRole("status", { name: "Power value" })).toHaveTextContent("505");
    });

    it(`keeps what was chosen for a shot that did not leave, and not after one that did (${mode})`, () => {
      const { line, connect, fired } = round(mode);
      const guidance = () => screen.getByRole("combobox", { name: "Guidance" });
      fireEvent.change(guidance(), { target: { value: "horz-guidance" } });
      press(/^Contact/);
      const targeted = screen.queryByRole("combobox", { name: "Target" });
      if (targeted) fireEvent.change(targeted, { target: { value: "1" } });
      else if (screen.queryByRole("group", { name: "Target" })) press("Bob");
      // The connection is gone, and the page does not know it yet
      line.open = false;
      press("Fire");
      expect(fired()).toEqual([]);
      expect(guidance()).toHaveValue("horz-guidance");
      expect(screen.getByRole("button", { name: /^Contact/ })).toHaveAttribute("aria-pressed", "true");
      connect(false);
      connect(true);
      press("Fire");
      expect(fired()).toEqual([{ type: "fire", guidance: "horz-guidance", target: 1, contact: true }]);
      expect(guidance()).toHaveValue("");
      expect(screen.getByRole("button", { name: /^Contact/ })).toHaveAttribute("aria-pressed", "false");
    });

    it(`keeps what was chosen when the page is loaded again in the round, on one's own turn and another's (${mode})`, () => {
      for (const turn of [
        { player: 0, time: 30000 },
        { player: 1, time: 30000 }
      ]) {
        round(mode, { turn });
        const guidance = () => screen.getByRole("combobox", { name: "Guidance" });
        fireEvent.change(guidance(), { target: { value: "horz-guidance" } });
        press(/^Contact/);
        const targeted = screen.queryByRole("combobox", { name: "Target" });
        if (targeted) fireEvent.change(targeted, { target: { value: "1" } });
        else if (screen.queryByRole("group", { name: "Target" })) press("Bob");
        // The page is loaded again: a new one, with nothing in its memory
        cleanup();
        const { fired, room } = round(mode, { turn });
        expect(guidance()).toHaveValue("horz-guidance");
        expect(screen.getByRole("button", { name: /^Contact/ })).toHaveAttribute("aria-pressed", "true");
        room({ turn: { player: 0, time: 30000 } });
        press("Fire");
        expect(fired()).toEqual([{ type: "fire", guidance: "horz-guidance", target: 1, contact: true }]);
        // What was fired is not chosen again by another load
        cleanup();
        round(mode, { turn });
        expect(guidance()).toHaveValue("");
        cleanup();
      }
    });

    it(`does not bring back what was chosen in another round or another game (${mode})`, () => {
      round(mode);
      fireEvent.change(screen.getByRole("combobox", { name: "Guidance" }), { target: { value: "horz-guidance" } });
      press(/^Contact/);
      cleanup();
      // The next round
      round(mode, { round: 2 });
      expect(screen.getByRole("combobox", { name: "Guidance" })).toHaveValue("");
      expect(screen.getByRole("button", { name: /^Contact/ })).toHaveAttribute("aria-pressed", "false");
      cleanup();
      // The same round of another game, with another key: and the shop before it forgets the choices too
      round(mode);
      fireEvent.change(screen.getByRole("combobox", { name: "Guidance" }), { target: { value: "horz-guidance" } });
      cleanup();
      round(mode, {}, "another key");
      expect(screen.getByRole("combobox", { name: "Guidance" })).toHaveValue("");
      cleanup();
      const { room } = round(mode);
      fireEvent.change(screen.getByRole("combobox", { name: "Guidance" }), { target: { value: "horz-guidance" } });
      room({ phase: "shop", turn: null, shop: { time: 60000, ready: [] } });
      cleanup();
      round(mode);
      expect(screen.getByRole("combobox", { name: "Guidance" })).toHaveValue("");
    });

    it(`does not bring back a guidance system that is used up meanwhile (${mode})`, () => {
      round(mode);
      fireEvent.change(screen.getByRole("combobox", { name: "Guidance" }), { target: { value: "horz-guidance" } });
      cleanup();
      round(mode, {}, "key", { missile: 5, "contact-trigger": 2, fuel: 10 });
      expect(screen.queryByRole("combobox", { name: "Guidance" })).toBeNull();
      expect(screen.getByRole("button", { name: "Fire" })).toBeEnabled();
    });

    it(`does not fire with the second tap of a double tap on Done (${mode})`, () => {
      const { room, fired, sent } = round(mode, { turn: null, defense: { time: 20000, owners: [0], done: [] } });
      press("Done");
      room({ turn: { player: 0, time: 30000 }, defense: null });
      // FIRE is there at once, and takes no press yet: neither of a finger nor of a key
      act(() => vi.advanceTimersByTime(250));
      press("Fire");
      fireEvent.keyDown(window, { key: " " });
      expect(fired()).toEqual([]);
      expect(sent.filter((message) => message.type === "done")).toHaveLength(1);
      act(() => vi.advanceTimersByTime(300));
      press("Fire");
      expect(fired()).toHaveLength(1);
    });

    it(`fires at once when one's turn begins in any other way (${mode})`, () => {
      const { room, fired } = round(mode, { turn: { player: 1, time: 30000 } });
      room({ turn: { player: 0, time: 30000 } });
      press("Fire");
      expect(fired()).toHaveLength(1);
    });
  }

  it("closes the lists that would cover the lost connection", () => {
    const { connect } = round("online");
    press("Weapon");
    expect(screen.getByRole("radiogroup", { name: "Weapons" })).toBeInTheDocument();
    connect(false);
    expect(screen.queryByRole("radiogroup", { name: "Weapons" })).toBeNull();
    connect(true);
    press("Inventory");
    expect(screen.getByRole("dialog", { name: "Inventory" })).toBeInTheDocument();
    connect(false);
    expect(screen.queryByRole("dialog", { name: "Inventory" })).toBeNull();
  });
});

describe("the screen of a phone that is kept awake (#421)", () => {
  const request = vi.fn();
  let released: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    released = vi.fn(async () => {});
    request.mockReset();
    request.mockImplementation(async () => ({ released: false, release: released }));
    Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request } });
  });
  afterEach(() => {
    cleanup();
    delete (navigator as { wakeLock?: unknown }).wakeLock;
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

  /** Ann's phone in a game of the given mode, and a way to tell it a new phase of the game. */
  const phone = async (mode: "online" | "hotseat", phase: RoomState["phase"]) => {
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
    const state = (phase: RoomState["phase"]): RoomState => ({
      room: "test",
      mode,
      phase,
      settings: defaultSettings(),
      players: [player(0, "Ann"), player(1, "Bob")],
      screen: mode === "hotseat",
      round: phase === "lobby" ? 0 : 1,
      turn: null,
      volley: null,
      defense: null,
      wind: 0,
      walls: "none",
      alive: [0, 1],
      shop: phase === "shop" ? { time: 60000, ready: [] } : null,
      host: 0,
      public: false,
      startsIn: null,
      again: null
    });
    const tell = (phase: RoomState["phase"]) =>
      act(async () => listeners.forEach((listener) => listener({ type: "room", state: state(phase) })));
    const view = render(<Controller api={api} room="test" online={mode === "online"} localPlayerKey="key" />);
    await act(async () =>
      listeners.forEach((listener) => listener({ type: "joined", room: "test", id: 0, playerKey: "key" }))
    );
    await tell(phase);
    return { tell, view };
  };

  it("is asked for on a hotseat phone from the lobby on, and released when the game is finished", async () => {
    const { tell } = await phone("hotseat", "lobby");
    expect(request).toHaveBeenCalledWith("screen");
    await tell("shop");
    expect(request).toHaveBeenCalledTimes(1);
    expect(released).not.toHaveBeenCalled();
    await tell("finished");
    expect(released).toHaveBeenCalledTimes(1);
  });

  it("is asked for on the page of an online game too, and released when the page is left", async () => {
    const { view } = await phone("online", "shop");
    expect(request).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(released).toHaveBeenCalledTimes(1);
  });

  it("is not asked for on the result of a game", async () => {
    await phone("hotseat", "finished");
    expect(request).not.toHaveBeenCalled();
  });
});
