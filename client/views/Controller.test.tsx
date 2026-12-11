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
