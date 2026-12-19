import { act, cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ClientMessage, defaultSettings, PlayerInfo, RoomState, ServerMessage } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { Api } from "../hooks/useApiConnection";
import Watch from "./Watch";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("watching a game", () => {
  afterEach(cleanup);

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
  const lobby: RoomState = {
    room: "room1",
    mode: "online",
    phase: "lobby",
    settings: defaultSettings(),
    players: [player(0, "Ann"), player(1, "Bob")],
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
    public: false,
    startsIn: 60000,
    again: null,
    spectators: 2
  };

  /** The page of watching the game of the code abcdef, what it has sent, and how to tell it something. */
  const page = (connected = true) => {
    const listeners = new Set<(message: ServerMessage) => void>();
    const sent: ClientMessage[] = [];
    const api = (connected: boolean): Api => ({
      connected,
      mismatch: null,
      send: (message) => {
        sent.push(message);
        return true;
      },
      subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      }
    });
    const view = render(<Watch api={api(connected)} token="abcdef" />);
    const tell = (message: ServerMessage) => act(() => listeners.forEach((listener) => listener(message)));
    const reconnect = () => {
      view.rerender(<Watch api={api(false)} token="abcdef" />);
      view.rerender(<Watch api={api(true)} token="abcdef" />);
    };
    return { sent, tell, reconnect, view };
  };

  it("asks to watch with the code, and again after the connection was lost", () => {
    const { sent, tell, reconnect } = page();
    expect(sent).toEqual([{ type: "watch", token: "abcdef" }]);
    expect(screen.getByRole("status")).toHaveTextContent("Connecting to the server…");
    tell({ type: "watching", room: "room1" });
    sent.length = 0;
    reconnect();
    expect(sent).toEqual([{ type: "watch", token: "abcdef" }]);
  });

  it("asks again once it shows the room, as the state may have come before it could be shown", () => {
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
    render(<Watch api={api} token="abcdef" />);
    const tell = (message: ServerMessage) => listeners.forEach((listener) => listener(message));
    // Both in one go, before the page is drawn again: the state is lost
    act(() => {
      tell({ type: "watching", room: "room1" });
      tell({ type: "room", state: lobby });
    });
    expect(screen.queryByRole("heading", { name: "Waiting for players" })).toBeNull();
    expect(sent).toEqual([
      { type: "watch", token: "abcdef" },
      { type: "watch", token: "abcdef" }
    ]);
    // The server answers the second as the first
    act(() => {
      tell({ type: "watching", room: "room1" });
      tell({ type: "room", state: lobby });
    });
    expect(screen.getByRole("heading", { name: "Waiting for players" })).toBeInTheDocument();
  });

  it("shows the lobby with who has joined and the QR code of joining, with nothing of the host's", () => {
    const { tell } = page();
    tell({ type: "watching", room: "room1" });
    tell({ type: "room", state: lobby });
    expect(screen.getByRole("heading", { name: "Waiting for players" })).toBeInTheDocument();
    expect(screen.getByText("Ann")).toBeInTheDocument();
    expect(screen.getByText("2 watching")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "QR code for joining the game" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Start the game" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Remove/ })).toBeNull();
  });

  it("shows the field of a round in the middle of it, with nothing to aim or fire with", () => {
    const { tell } = page();
    tell({ type: "watching", room: "room1" });
    tell({
      type: "room",
      state: { ...lobby, phase: "playing", round: 1, turn: { player: 1, time: 20000 }, alive: [0, 1], startsIn: null }
    });
    tell({ type: "field", field: createField([0, 1], () => 0.5, 0, "none") });
    expect(screen.getByRole("status", { name: "Turn" })).toHaveTextContent("Bob");
    expect(screen.getByLabelText("Energy of Ann")).toHaveTextContent("100");
    expect(screen.getByRole("link", { name: "Stop watching" })).toHaveAttribute("href", "#/");
    for (const name of [/fire/i, /power/i, /angle/i, /weapon/i, /shop/i]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
  });

  it("tells plainly when the code is not of a game, and does not ask again", () => {
    const { sent, tell, reconnect } = page();
    tell({ type: "error", code: "bad-token", re: "watch" });
    expect(screen.getByRole("heading")).toHaveTextContent("There is no game with this code.");
    expect(screen.getByRole("link", { name: "Back to the front page" })).toHaveAttribute("href", "#/");
    reconnect();
    expect(sent).toHaveLength(1);
  });

  it("tells when the game is watched by as many as it can be", () => {
    const { tell } = page();
    tell({ type: "error", code: "room-full", re: "watch" });
    expect(screen.getByRole("heading")).toHaveTextContent("As many are watching this game as can.");
  });

  it("tells that the game has ended when its room is gone, also when that is found after a lost connection", () => {
    const first = page();
    first.tell({ type: "watching", room: "room1" });
    first.tell({ type: "room", state: lobby });
    first.tell({ type: "error", code: "no-room" });
    expect(screen.getByRole("heading")).toHaveTextContent("This game has ended.");
    cleanup();

    const second = page();
    second.tell({ type: "watching", room: "room1" });
    second.reconnect();
    second.tell({ type: "error", code: "bad-token", re: "watch" });
    expect(screen.getByRole("heading")).toHaveTextContent("This game has ended.");
  });

  it("stops watching when the page is left, so that the device is not sent the field any more", () => {
    const { sent, tell, view } = page();
    tell({ type: "watching", room: "room1" });
    view.unmount();
    expect(sent.at(-1)).toEqual({ type: "leave" });
  });
});
