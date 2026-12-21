import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { ClientMessage, ServerMessage } from "../../shared/protocol";
import { Api } from "../hooks/useApiConnection";
import NewGame from "./NewGame";

describe("setting up an online game", () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  const page = (name: string) => {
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
    render(<NewGame api={api} />);
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: name } });
    const create = () => fireEvent.click(screen.getByRole("button", { name: "Start an online game" }));
    return { sent, tell, create };
  };

  it("does not create a public game with a name the word filter refuses, and tells why (issue 492)", () => {
    const { sent, create } = page("Sh1thead");
    fireEvent.click(screen.getByRole("button", { name: "Anyone" }));
    create();
    expect(sent).toEqual([]);
    expect(screen.getByRole("alert")).toHaveTextContent("That name is not allowed in a public game.");

    // The same name is the player's own business in a private game
    fireEvent.click(screen.getByRole("button", { name: "Those with the link" }));
    create();
    expect(sent).toContainEqual(expect.objectContaining({ type: "create", name: "Sh1thead", public: false }));
  });

  it("tells the same when the server refuses the name", () => {
    const { sent, tell, create } = page("Dee");
    fireEvent.click(screen.getByRole("button", { name: "Anyone" }));
    create();
    expect(sent).toContainEqual(expect.objectContaining({ type: "create", name: "Dee", public: true }));
    tell({ type: "error", code: "bad-name", re: "create" });
    expect(screen.getByRole("alert")).toHaveTextContent("That name is not allowed in a public game.");
  });
});
