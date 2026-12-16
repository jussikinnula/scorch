import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ServerMessage } from "../../shared/protocol";
import { Api } from "../hooks/useApiConnection";
import HotseatSetup from "./HotseatSetup";
import NewGame from "./NewGame";

describe("a game that the server does not create (#340)", () => {
  afterEach(() => {
    cleanup();
    Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  });

  it.each([
    ["online", "Start an online game", (api: Api) => <NewGame api={api} />],
    ["hotseat", "Open the game", (api: Api) => <HotseatSetup api={api} />]
  ])("is told beside the button that was pressed, for an %s game, and is brought into view", (_, name, page) => {
    // The test page has no layout and no scrolling of its own
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled(this);
    };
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
    const refuse = () =>
      act(() => listeners.forEach((listener) => listener({ type: "error", code: "busy", re: "create" })));

    render(page(api));
    const input = screen.queryByLabelText("Your name");
    if (input) fireEvent.change(input, { target: { value: "Dee" } });
    const button = screen.getByRole("button", { name });
    fireEvent.click(button);
    refuse();

    const error = screen.getByRole("alert");
    expect(error).toHaveTextContent("The server has as many games as it takes right now.");
    expect(error.nextElementSibling).toBe(button);
    expect(scrolled).toHaveBeenLastCalledWith(error.parentElement);

    // Another press is answered too, also when the answer is the same
    fireEvent.click(button);
    expect(screen.queryByRole("alert")).toBeNull();
    refuse();
    expect(scrolled).toHaveBeenLastCalledWith(screen.getByRole("alert").parentElement);
    expect(scrolled).toHaveBeenCalledTimes(2);
  });
});
