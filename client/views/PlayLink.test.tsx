import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { defaultSettings, PlayerInfo, RoomState, ServerMessage } from "../../shared/protocol";
import { Api } from "../hooks/useApiConnection";
import Play from "./Play";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the link of an online lobby", () => {
  const player: PlayerInfo = {
    id: 0,
    name: "Ann",
    connected: true,
    wins: 0,
    money: 0,
    score: 0,
    interest: 0,
    tank: "tank",
    team: 0
  };
  const state: RoomState = {
    room: "test",
    mode: "online",
    phase: "lobby",
    settings: defaultSettings(),
    players: [player],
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
    startsIn: null,
    again: null
  };

  /** Ann alone in the lobby of the game abcdef. */
  const lobby = () => {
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
    render(<Play api={api} room="test" />);
    act(() => {
      for (const message of [
        { type: "joined", room: "test", id: 0, playerKey: "key" },
        { type: "token", token: "abcdef" },
        { type: "room", state }
      ] as ServerMessage[])
        listeners.forEach((listener) => listener(message));
    });
    return screen.getByLabelText("Invite players with this link") as HTMLInputElement;
  };
  const press = async (name: string) => {
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name }));
    });
  };
  const status = () => screen.getByRole("status", { name: "" });

  let execCommand: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    // jsdom has none of these
    execCommand = vi.fn(() => false);
    document.execCommand = execCommand as unknown as typeof document.execCommand;
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("copies the link with the Clipboard API, as on a secure page", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    const field = lobby();
    await press("Copy");
    expect(writeText).toHaveBeenCalledWith(field.value);
    expect(field.value).toContain("abcdef");
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(execCommand).not.toHaveBeenCalled();
  });

  it("copies the link the old way where there is no Clipboard API (#422)", async () => {
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
    execCommand.mockReturnValue(true);
    lobby();
    await press("Copy");
    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
  });

  it("says so, and leaves the link selected, when it cannot be copied at all (#422)", async () => {
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
    const field = lobby();
    await press("Copy");
    expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();
    expect(screen.getByText(/could not be copied here.*copy it by hand/)).toBeInTheDocument();
    expect(document.activeElement).toBe(field);
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, field.value.length]);
  });

  it("falls back to the old way when the Clipboard API refuses (#422)", async () => {
    vi.stubGlobal("navigator", {
      ...navigator,
      clipboard: { writeText: () => Promise.reject(new DOMException("Denied", "NotAllowedError")) }
    });
    lobby();
    await press("Copy");
    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(screen.getByText(/could not be copied here/)).toBeInTheDocument();
  });

  it("has no Share key where the browser cannot share (#370)", () => {
    vi.stubGlobal("navigator", { ...navigator, share: undefined });
    lobby();
    expect(screen.queryByRole("button", { name: "Share" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();
  });

  it("shares the link and the code through the list of the phone (#370)", async () => {
    const share = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", { ...navigator, share });
    const field = lobby();
    await press("Share");
    expect(share).toHaveBeenCalledWith({
      title: "SCORCH",
      text: "Join my game of SCORCH. The code of the game: ABC DEF",
      url: field.value
    });
    expect(status()).toHaveTextContent("");
  });

  it("tells nothing when the list is closed without sharing, but tells when sharing fails (#370)", async () => {
    const share = vi.fn(() => Promise.reject(new DOMException("Cancelled", "AbortError")));
    vi.stubGlobal("navigator", { ...navigator, share });
    lobby();
    await press("Share");
    expect(status()).toHaveTextContent("");

    share.mockImplementation(() => Promise.reject(new DOMException("No", "NotAllowedError")));
    await press("Share");
    expect(screen.getByText("The link could not be shared. Copy it instead.")).toBeInTheDocument();
  });
});
