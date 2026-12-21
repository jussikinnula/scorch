import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ClientMessage, defaultSettings, PlayerInfo, RoomState, ServerMessage } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { savePlayerKey } from "../session";
import Play from "../views/Play";
import { Api } from "./useApiConnection";
import { hideMuted } from "./useLocalMutes";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

const player = (id: number, name: string, more: Partial<PlayerInfo> = {}): PlayerInfo => ({
  id,
  name,
  connected: true,
  wins: 0,
  money: 0,
  score: 0,
  interest: 0,
  tank: "tank",
  team: 0,
  ...more
});

const lobby: RoomState = {
  room: "test",
  mode: "online",
  phase: "lobby",
  settings: defaultSettings(),
  players: [player(0, "Ann"), player(1, "Bob"), player(2, "Cid")],
  screen: false,
  round: 0,
  turn: null,
  volley: null,
  defense: null,
  wind: 0,
  walls: "none",
  alive: [],
  shop: null,
  host: 0,
  public: true,
  startsIn: null,
  again: null
};

describe("hiding what is muted on this device (issue 417)", () => {
  it("hides the name of a muted player and drops its speech bubbles, and nobody else's", () => {
    const muted = { 2: "Cid" };
    const shown = hideMuted({ type: "room", state: lobby }, muted, "test");
    expect(shown?.type === "room" && shown.state.players.map((one) => one.name)).toEqual(["Ann", "Bob", "Player 3"]);
    expect(hideMuted({ type: "say", id: 2, text: "Boo" }, muted, "test")).toBeNull();
    expect(hideMuted({ type: "say", id: 1, text: "Hi" }, muted, "test")).toEqual({ type: "say", id: 1, text: "Hi" });
  });

  it("does not mute a new player who gets the id of one who was muted and left", () => {
    const state = { ...lobby, players: [player(0, "Ann"), player(1, "Bob"), player(2, "Dee")] };
    const shown = hideMuted({ type: "room", state }, { 2: "Cid" }, "test");
    expect(shown?.type === "room" && shown.state.players[2].name).toBe("Dee");
  });
});

describe("muting in an online game (issue 417)", () => {
  afterEach(() => {
    cleanup();
    sessionStorage.clear();
    localStorage.clear();
  });

  /** The page of an online game as the player of an id sees it, with what it has sent. */
  const play = (self: number, state: RoomState = lobby) => {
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
    const receive = (message: ServerMessage) => act(() => listeners.forEach((listener) => listener(message)));
    // The device is a player of the room, as after joining it
    savePlayerKey("test", "key");
    render(<Play api={api} room="test" />);
    receive({ type: "joined", room: "test", id: self, playerKey: "key" });
    receive({ type: "room", state });
    return { sent, receive };
  };
  /** The names in the list of the players of the lobby. */
  const names = () =>
    [...document.querySelectorAll(".players__name")].map((element) => element.textContent?.replace(" (you)", ""));

  it("lets a player mute another on this device only: the name is hidden at once, and nothing is sent", () => {
    const { sent } = play(1);
    fireEvent.click(screen.getByRole("button", { name: "Mute Cid" }));
    expect(names()).toEqual(["Ann", "Bob", "Player 3"]);
    expect(sent.filter((message) => message.type === "mute")).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: "Unmute Player 3" }));
    expect(names()).toEqual(["Ann", "Bob", "Cid"]);
  });

  it("keeps the mute when the page is loaded again in the same room", () => {
    play(1);
    fireEvent.click(screen.getByRole("button", { name: "Mute Cid" }));
    cleanup();
    play(1);
    expect(names()).toEqual(["Ann", "Bob", "Player 3"]);
  });

  it("lets the host mute a player for everyone, which the server does", () => {
    const { sent, receive } = play(0);
    fireEvent.click(screen.getByRole("button", { name: "Mute Bob for everyone" }));
    expect(sent.filter((message) => message.type === "mute")).toEqual([{ type: "mute", id: 1, muted: true }]);

    receive({
      type: "room",
      state: { ...lobby, players: [player(0, "Ann"), player(1, "Player 2", { muted: true }), player(2, "Cid")] }
    });
    fireEvent.click(screen.getByRole("button", { name: "Unmute Player 2 for everyone" }));
    expect(sent.filter((message) => message.type === "mute").pop()).toEqual({ type: "mute", id: 1, muted: false });
  });

  it("lets a player mute another during a round, from the System menu", () => {
    const { receive } = play(1, { ...lobby, phase: "playing", round: 1, alive: [0, 1, 2] });
    receive({ type: "field", field: createField([0, 1, 2], () => 0.5, 0, "none") });
    receive({ type: "energy", energy: 100, shield: 0 });
    fireEvent.click(screen.getByRole("button", { name: "System menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Mute players" }));
    const dialog = screen.getByRole("dialog", { name: "Mute players" });
    expect(dialog.textContent).toContain("on this device only");
    fireEvent.click(screen.getByRole("button", { name: "Mute Ann" }));
    expect(screen.getByRole("button", { name: "Unmute Player 1" })).toHaveProperty("ariaPressed", "true");
  });

  it("tells a player the host has muted that it cannot say anything, though it still plays", () => {
    const { receive } = play(1, {
      ...lobby,
      phase: "playing",
      round: 1,
      alive: [0, 1, 2],
      players: [player(0, "Ann"), player(1, "Player 2", { muted: true }), player(2, "Cid")]
    });
    receive({ type: "field", field: createField([0, 1, 2], () => 0.5, 0, "none") });
    receive({ type: "energy", energy: 100, shield: 0 });
    for (const say of screen.getAllByRole("button", { name: "The host has muted you" })) {
      expect(say).toHaveProperty("disabled", true);
    }
    expect(screen.queryByRole("button", { name: "Say something to the others" })).toBeNull();
  });
});
