import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { ClientMessage, ServerMessage } from "../../shared/protocol";
import { Api } from "../hooks/useApiConnection";
import Join from "./Join";

describe("joining a hotseat game", () => {
  afterEach(cleanup);

  const page = () => {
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
    render(<Join api={api} token="abcdef" />);
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Dee" } });
    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    return { sent, tell };
  };

  it("tells plainly that a full game cannot be joined, with a way back to the front page", () => {
    const { sent, tell } = page();
    expect(sent).toContainEqual(expect.objectContaining({ type: "join", token: "abcdef", name: "Dee" }));
    tell({ type: "error", code: "room-full", re: "join" });
    expect(screen.getByRole("alert")).toHaveTextContent("The game is full.");
    expect(screen.getByRole("link", { name: "Back to the front page" })).toHaveAttribute("href", "#/");
  });

  it("tells the same once the next game has started after the time to play again", () => {
    const { tell } = page();
    tell({ type: "error", code: "wrong-phase", re: "join" });
    expect(screen.getByRole("alert")).toHaveTextContent("The game has already started.");
    expect(screen.getByRole("link", { name: "Back to the front page" })).toHaveAttribute("href", "#/");
  });

  it("offers to watch the game with the same code, also once it has started", () => {
    const { tell } = page();
    expect(screen.getByRole("link", { name: "Watch the game" })).toHaveAttribute("href", "#/watch/abcdef");
    tell({ type: "error", code: "wrong-phase", re: "join" });
    expect(screen.getByRole("alert")).toHaveTextContent("You can watch it");
    expect(screen.getByRole("link", { name: "Watch the game" })).toBeInTheDocument();
  });

  it("has no way out to offer when another try may work", () => {
    const { tell } = page();
    tell({ type: "error", code: "bad-name", re: "join" });
    expect(screen.getByRole("alert")).toHaveTextContent("That name cannot be used.");
    expect(screen.queryByRole("link", { name: "Back to the front page" })).toBeNull();
  });
});
