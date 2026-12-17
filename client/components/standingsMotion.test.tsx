import { act, cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { defaultSettings, PlayerInfo, ROUND_PAUSE, RoomState, ServerMessage, TeamMode } from "../../shared/protocol";
import { explosionTime } from "../../shared/sim/shots";
import { Api } from "../hooks/useApiConnection";
import { saveHostKey, savePlayerKey } from "../session";
import Controller from "../views/Controller";
import Play from "../views/Play";
import Screen from "../views/Screen";
import Standings, { leadersOf } from "./Standings";
import { countAt, paceOf, RESULT_APPEARS, RESULT_LATEST, RESULT_READ, shareAt } from "./standingsMotion";
import WinnerPortrait from "./WinnerPortrait";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

const player = (id: number, name: string, wins: number, score: number, team = 0): PlayerInfo => ({
  id,
  name,
  connected: true,
  wins,
  score,
  money: score,
  interest: 0,
  tank: "tank",
  team
});

interface Played {
  element: Element;
  frames: Keyframe[];
  delay: number;
  duration: number;
}

// jsdom neither animates nor lays out: what would be played is kept, and each row of a list is 20 pixels high
let played: Played[];
const rowOf = (element: Element) => (element.parentElement ? [...element.parentElement.children].indexOf(element) : 0);
beforeEach(() => {
  played = [];
  vi.useFakeTimers();
  Object.defineProperties(HTMLElement.prototype, {
    animate: {
      configurable: true,
      value(this: Element, frames: Keyframe[], { delay, duration }: { delay: number; duration: number }) {
        played.push({ element: this, frames, delay, duration });
        return { cancel: () => {} };
      }
    },
    offsetTop: {
      configurable: true,
      get(this: Element) {
        return rowOf(this) * 20;
      }
    },
    offsetHeight: { configurable: true, get: () => 20 }
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  for (const name of ["animate", "offsetTop", "offsetHeight"])
    delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
});

/** The rows that move, and from how far. */
const moving = () =>
  played
    .filter(({ element, frames }) => element.matches("li") && frames[0].transform)
    .map(({ element, frames }) => [(element as HTMLElement).dataset.player, frames[0].transform]);
const row = (name: string) => screen.getByLabelText(`Score of ${name}`).closest("li")!;

const BEFORE = [player(0, "Ann", 1, 6000), player(1, "Bob", 0, 1000), player(2, "Cid", 1, 5000)];
const AFTER = [player(0, "Ann", 1, 6200), player(1, "Bob", 0, 400), player(2, "Cid", 2, 13500)];

describe("the standings after a round (#317)", () => {
  it("have the new order and the new numbers from the start, with what each player gained", () => {
    render(<Standings players={AFTER} scoring="standard" before={{ round: 3, players: BEFORE }} />);
    expect([...document.querySelectorAll(".standings__name")].map((name) => name.textContent)).toEqual([
      "Cid",
      "Ann",
      "Bob"
    ]);
    const wins = screen.getByLabelText("Rounds won by Cid");
    expect(wins.querySelector(".visually-hidden")).toHaveTextContent("2");
    // What is seen counts from the old number, and is not read out
    expect(wins.querySelector("[aria-hidden]")).toHaveTextContent("1");
    expect(row("Cid")).toHaveTextContent("up 1");
    expect(row("Cid")).toHaveTextContent("+$8,500");
    expect(row("Ann")).toHaveTextContent("down 1");
    expect(row("Bob")).toHaveTextContent("$-600");
    expect(row("Bob")).not.toHaveTextContent(/up|down/);
  });

  it("move each row from its old place, and count to the new numbers", () => {
    render(<Standings players={AFTER} scoring="standard" before={{ round: 3, players: BEFORE }} />);
    expect(moving()).toEqual([
      ["0", "translateY(-20px)"],
      ["2", "translateY(20px)"]
    ]);
    const places = () => [...document.querySelectorAll(".standings__place")].map((place) => place.textContent);
    expect(places()).toEqual(["2", "1", "3"]);
    vi.advanceTimersByTime(ROUND_PAUSE);
    expect(places()).toEqual(["1", "2", "3"]);
    const money = screen.getByLabelText("Score of Cid");
    expect(money.querySelector("[aria-hidden]")).toHaveTextContent("$13,500");
  });

  it("are done while the result is shown, with time left to read them", () => {
    // A plate that came late has less time for the change, and as much to be read
    for (const waited of [RESULT_APPEARS, 1500, RESULT_LATEST]) {
      cleanup();
      played = [];
      const before = { round: 3, players: BEFORE };
      const { unmount } = render(
        <Standings players={AFTER} scoring="standard" before={before} pace={paceOf(waited)} />
      );
      expect(played.length).toBeGreaterThan(0);
      const left = ROUND_PAUSE - waited - RESULT_READ;
      for (const { delay, duration } of played) expect(delay + duration).toBeLessThanOrEqual(left + 1);
      vi.advanceTimersByTime(left + 32);
      const money = screen.getByLabelText("Score of Cid");
      expect(money.querySelector("[aria-hidden]"), String(waited)).toHaveTextContent("$13,500");
      unmount();
    }
    // Usually nothing has to be hurried, and one that came when there is hardly any time is there at once
    expect(paceOf(RESULT_APPEARS)).toBe(1);
    expect(paceOf(ROUND_PAUSE)).toBeGreaterThan(100);
    expect(shareAt(0)).toEqual({ counted: 0, moved: 0 });
    expect(countAt("money", 1000, 1555, 0.5)).toBe(1280);
    expect(countAt("money", 1000, 1555, 1)).toBe(1555);
  });

  it("go on from where they are when the numbers are corrected, as if they had been there from the start", () => {
    const before = { round: 3, players: BEFORE };
    const { rerender } = render(<Standings players={BEFORE} scoring="standard" before={before} />);
    vi.advanceTimersByTime(400);
    played = [];
    rerender(<Standings players={AFTER} scoring="standard" before={before} />);
    const gain = played.find(({ element }) => element.matches(".standings__gain"))!;
    cleanup();
    played = [];
    render(<Standings players={AFTER} scoring="standard" before={before} />);
    expect(played.find(({ element }) => element.matches(".standings__gain"))!.delay - gain.delay).toBe(400);
  });

  it("do not move with reduced motion, but tell the same", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
    render(<Standings players={AFTER} scoring="standard" before={{ round: 3, players: BEFORE }} />);
    expect(played).toEqual([]);
    expect(screen.getByLabelText("Rounds won by Cid").querySelector("[aria-hidden]")).toHaveTextContent("2");
    expect(row("Cid")).toHaveTextContent("up 1");
  });

  it("tell no change of place after the first round, where the places were the order of joining", () => {
    render(<Standings players={AFTER} scoring="standard" before={{ round: 1, players: BEFORE }} />);
    expect(row("Cid")).not.toHaveTextContent("up");
    expect(row("Cid")).toHaveTextContent("+$8,500");
  });

  it("only have the look in the shop and at the end of the game", () => {
    render(<Standings players={AFTER} scoring="standard" />);
    expect(played).toEqual([]);
    expect(document.querySelector(".standings__gain, .standings__move, [data-count]")).toBeNull();
    expect(document.querySelectorAll(".standings__halo")).toHaveLength(1);
  });

  it("mark one's own row, but not the one that is called You in single player (#335)", () => {
    render(<Standings players={[player(0, "You", 1, 0), player(1, "Bob", 0, 0)]} scoring="standard" self={0} />);
    expect(screen.getByText("You")).toHaveTextContent(/^You$/);
    cleanup();
    render(<Standings players={BEFORE} scoring="standard" self={0} />);
    expect(screen.getByText(/Ann/)).toHaveTextContent("Ann (you)");
  });
});

describe("the halo", () => {
  const of = (players: PlayerInfo[], teams: TeamMode = "none") => [...leadersOf(players, "standard", teams)];

  it("is of everyone who leads, and of nobody before a round is won", () => {
    expect(of(BEFORE)).toEqual([0, 2]);
    expect(of(AFTER)).toEqual([2]);
    expect(of([player(0, "Ann", 0, 500), player(1, "Bob", 0, 0)])).toEqual([]);
    expect([...leadersOf(AFTER, "greedy", "none")]).toEqual([2]);
    expect([...leadersOf([player(0, "Ann", 1, 500), player(1, "Bob", 0, 500)], "greedy", "none")]).toEqual([]);
  });

  it("is of the team that leads, but in a Vicious game of the player", () => {
    const players = [player(0, "Ann", 2, 0, 0), player(1, "Bob", 1, 0, 1), player(2, "Cid", 2, 0, 0)];
    expect(of(players, "standard")).toEqual([0, 2]);
    expect(of(players, "corporate")).toEqual([0, 2]);
    expect(of([player(0, "Ann", 2, 0, 0), player(1, "Bob", 1, 0, 0)], "vicious")).toEqual([0]);
  });
});

describe("the portrait of the winner", () => {
  const portrait = (outcome: React.ComponentProps<typeof WinnerPortrait>["outcome"]) => {
    cleanup();
    return render(<WinnerPortrait outcome={outcome} />).container;
  };

  it("is the tank of the player or the emblem of the team, and is not there in a draw", () => {
    expect(portrait({ byTeam: false, team: null, winner: AFTER[2] }).querySelector("canvas")).not.toBeNull();
    expect(portrait({ byTeam: true, team: 1, winner: null }).querySelector("[data-fine-emblem=Aegis]")).not.toBeNull();
    expect(portrait({ byTeam: false, team: null, winner: null })).toBeEmptyDOMElement();
    expect(portrait(null)).toBeEmptyDOMElement();
  });
});

describe.each(["a player", "the big screen", "the phone of a hotseat game"])("the result of a round for %s", (who) => {
  const online = who === "a player";
  const onField = who !== "the phone of a hotseat game";
  /** The view in a room, from the shop before the round or, as after a reload, from the middle of the round. */
  const open = (from: "shop" | "round") => {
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
    const tell = (message: ServerMessage) => act(() => listeners.forEach((listener) => listener(message)));
    const room = (phase: RoomState["phase"], round: number, players: PlayerInfo[]) =>
      tell({
        type: "room",
        state: {
          room: "test",
          mode: online ? "online" : "hotseat",
          phase,
          settings: { ...defaultSettings(), rounds: 9 },
          players,
          screen: !online,
          round,
          turn: null,
          volley: null,
          defense: null,
          wind: 0,
          walls: "none",
          alive: [0, 1, 2],
          shop: phase === "shop" ? { time: 60000, ready: [] } : null,
          host: 0,
          public: false,
          startsIn: null,
          again: null
        }
      });
    savePlayerKey("test", "key");
    saveHostKey("test", "key");
    if (online) render(<Play api={api} room="test" />);
    else render(onField ? <Screen api={api} room="test" /> : <Controller api={api} room="test" />);
    tell({ type: "joined", room: "test", id: 0, playerKey: "key" });
    if (from === "shop") room("shop", 3, BEFORE);
    room("playing", 3, BEFORE);
    tell({ type: "energy", energy: 70, shield: 0 });
    return { tell, room };
  };
  const over: ServerMessage = { type: "roundOver", round: 3, winner: 2 };
  /** Until the plate is there when no explosion is waited for. */
  const appears = () => act(() => void vi.advanceTimersByTime(RESULT_APPEARS));
  const plate = () => document.querySelector(".online__result, .game__result");
  const numbers = () => [
    row("Cid").querySelector("[data-count=money]")?.getAttribute("data-from"),
    row("Cid").querySelector("[data-count=money]")?.getAttribute("data-to")
  ];

  it("has the right numbers before and after, whichever message comes first", () => {
    for (const first of ["result", "state"]) {
      cleanup();
      played = [];
      const { tell, room } = open("shop");
      if (first === "result") tell(over);
      room("playing", 3, AFTER);
      if (first === "state") tell(over);
      appears();
      expect(numbers(), first).toEqual(["5000", "13500"]);
      expect(moving(), first).toEqual([
        ["0", "translateY(-20px)"],
        ["2", "translateY(20px)"]
      ]);
    }
  });

  it("plays the change once, though the room is told again while it is shown", () => {
    const { tell, room } = open("shop");
    tell(over);
    room("playing", 3, AFTER);
    appears();
    const once = played.length;
    act(() => vi.advanceTimersByTime(2500));
    room("playing", 3, [AFTER[0], { ...AFTER[1], connected: false }, AFTER[2]]);
    expect(played).toHaveLength(once);
    // And the next round has one of its own
    room("shop", 4, AFTER);
    tell({ type: "energy", energy: 100, shield: 0 });
    room("playing", 4, AFTER);
    tell({ type: "energy", energy: 70, shield: 0 });
    tell({ type: "roundOver", round: 4, winner: 2 });
    room("playing", 4, [AFTER[0], AFTER[1], { ...AFTER[2], wins: 3, score: 20000 }]);
    appears();
    expect(numbers()).toEqual(["13500", "20000"]);
    expect(played.length).toBeGreaterThan(once);
  });

  it("plays nothing after a reload in the middle of the round, and tells the standings as they are", () => {
    const { tell, room } = open("round");
    tell(over);
    room("playing", 3, AFTER);
    appears();
    expect(played).toEqual([]);
    expect(screen.getByLabelText("Score of Cid")).toHaveTextContent(/^\$13,500$/);
    expect(document.querySelector(".standings__gain")).toBeNull();
  });

  if (!onField) {
    it("starts the change on the phone when the plate comes to the big screen", () => {
      const { tell } = open("shop");
      tell(over);
      expect(played.length).toBeGreaterThan(0);
      for (const { delay } of played) expect(delay).toBeGreaterThanOrEqual(RESULT_APPEARS);
    });
    return;
  }

  it("is on a plate that comes a moment after the end of the round, with no explosion to wait for", () => {
    const { tell } = open("shop");
    // One that is over by then is not waited for
    tell({ type: "explode", x: 100, y: 100, radius: 20, weapon: "baby-missile" });
    tell(over);
    act(() => vi.advanceTimersByTime(RESULT_APPEARS - 1));
    expect(plate()).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(plate()).not.toBeNull();
  });

  it("waits with the plate until the last explosion has been seen", () => {
    const { tell } = open("shop");
    // As when the round is hurried: the nuke is seen for 2.3 seconds, and the round is over 0.6 seconds after it went off
    tell({ type: "explode", x: 100, y: 100, radius: 150, weapon: "nuke" });
    act(() => vi.advanceTimersByTime(600));
    tell(over);
    act(() => vi.advanceTimersByTime(explosionTime(150, "nuke") - 600 - 2));
    expect(plate()).toBeNull();
    act(() => vi.advanceTimersByTime(4));
    expect(plate()).not.toBeNull();
  });

  it("does not wait for ever: the plate comes while there is time to read it", () => {
    const { tell } = open("shop");
    // At the largest Scale a nuke is seen for longer than there is
    tell({ type: "explode", x: 100, y: 100, radius: 450, weapon: "nuke" });
    tell(over);
    act(() => vi.advanceTimersByTime(RESULT_LATEST - 1));
    expect(plate()).toBeNull();
    act(() => vi.advanceTimersByTime(2));
    expect(plate()).not.toBeNull();
  });
});
