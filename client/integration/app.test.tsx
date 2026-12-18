import React from "react";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Backend, BrowserWebSocket, startBackend } from "../../test/backend";
import { PROTOCOL_VERSION } from "../../shared/protocol";
import App from "../App";
import { VERSION } from "../changelog";

// These tests run the real backend, and the frontend connects to it over a real WebSocket.
vi.setConfig({ testTimeout: 15000 });

describe("the app with the backend", () => {
  let backend: Backend | null = null;

  beforeEach(() => {
    vi.stubGlobal("WebSocket", BrowserWebSocket);
    vi.stubGlobal("__API_URL__", "");
    vi.stubGlobal("__COMMIT__", "");
    vi.stubGlobal("__PLAYER_TESTING_MODE__", false);
    window.location.hash = "";
  });

  afterEach(async () => {
    await backend?.stop();
    backend = null;
    vi.unstubAllGlobals();
  });

  it("shows whether there is a connection to the backend", async () => {
    backend = await startBackend({ allowedOrigins: [window.location.origin] });
    const { unmount } = render(<App apiUrl={backend.url} />);

    expect(
      await screen.findByRole("status", { name: "Connected to the server" }, { timeout: 5000 })
    ).toBeInTheDocument();
    expect(backend.connections()).toBe(1);

    await backend.stop();
    backend = null;
    expect(
      await screen.findByRole("status", { name: "No connection to the server" }, { timeout: 5000 })
    ).toBeInTheDocument();
    unmount();
  });

  it("shows the view of the address", async () => {
    render(<App apiUrl="" />);
    // The front page: the two ways to play, and nothing else
    expect(screen.getByRole("link", { name: "Play online" })).toBeInTheDocument();
    // The switch of the look is beside the switches of the sound, and the page is in the look it says
    expect(screen.getByRole("button", { name: "Look: Day or night as the device" })).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe("day");
    expect(screen.getByRole("button", { name: "Start a hotseat game" })).toBeDisabled();
    expect(screen.queryByLabelText("Your name")).toBeNull();
    // The version of the game is told in the corner and under the menu, both leading to what is new, which is also in
    // the menu (issue 427)
    expect(screen.getByRole("status", { name: "No connection to the server" })).toHaveTextContent(`v${VERSION}`);
    expect(screen.getByRole("link", { name: `Version ${VERSION}` })).toHaveAttribute("href", "#/changelog");
    expect(screen.getByRole("link", { name: "What's new" })).toHaveAttribute("href", "#/changelog");
    await act(async () => {
      window.location.hash = "#/changelog";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(screen.getByRole("heading", { name: "What's new" })).toBeInTheDocument();
    expect(screen.getByRole("article", { name: `Version ${VERSION}` })).toBeInTheDocument();

    // The lobby of the online games, and the page a new one is set up on
    await act(async () => {
      window.location.hash = "#/online";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(screen.getByRole("heading", { name: "Online games" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Show games" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Start a hotseat game" })).toBeNull();
    await act(async () => {
      window.location.hash = "#/online/new";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(screen.getByRole("heading", { name: "New online game" })).toBeInTheDocument();
    expect(screen.getByLabelText("Your name")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Who can join" })).toBeInTheDocument();
    expect(screen.getByLabelText("Rounds")).toBeInTheDocument();

    await act(async () => {
      window.location.hash = "#/play/abc";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    // The view of an online game, which waits for the server here
    expect(document.querySelector(".app--play")).not.toBeNull();
    expect(screen.queryByRole("heading", { name: "New online game" })).toBeNull();
  });

  describe("with a backend of another version of the protocol", () => {
    /** A backend that greets with the given version, and counts what is sent to it. */
    const backendOf = (protocol: number) => {
      const sent: string[] = [];
      class OtherVersion {
        static OPEN = 1;
        readyState = 1;
        onopen: (() => void) | null = null;
        onmessage: ((event: { data: string }) => void) | null = null;
        onclose: (() => void) | null = null;
        onerror: (() => void) | null = null;
        constructor() {
          setTimeout(() => {
            this.onopen?.();
            this.onmessage?.({ data: JSON.stringify({ type: "hello", protocol }) });
          });
        }
        send(data: string) {
          sent.push(data);
        }
        close() {}
      }
      vi.stubGlobal("WebSocket", OtherVersion);
      return sent;
    };

    it("tells that the page must be loaded again when the backend is newer, and sends nothing", async () => {
      const sent = backendOf(PROTOCOL_VERSION + 1);
      window.location.hash = "#/screen/abc";
      render(<App apiUrl="http://localhost:1" />);

      expect(await screen.findByRole("alert")).toHaveTextContent("The game has been updated. Reload the page");
      expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
      // Not connected as far as the views can tell: nothing was asked of the backend
      expect(screen.getByRole("status", { name: "No connection to the server" })).toBeInTheDocument();
      expect(sent).toEqual([]);
    });

    it("tells to wait when the backend is older, and sends nothing", async () => {
      const sent = backendOf(PROTOCOL_VERSION - 1);
      render(<App apiUrl="http://localhost:1" />);

      expect(await screen.findByRole("alert")).toHaveTextContent("The server is being updated.");
      expect(screen.queryByRole("button", { name: "Reload" })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Start a hotseat game" })).toBeDisabled();
      expect(sent).toEqual([]);
    });
  });

  it("does not tell about versions when the backend speaks the same one", async () => {
    backend = await startBackend({ allowedOrigins: [window.location.origin] });
    render(<App apiUrl={backend.url} />);
    await screen.findByRole("status", { name: "Connected to the server" }, { timeout: 5000 });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
