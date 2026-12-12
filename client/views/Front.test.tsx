import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Api } from "../hooks/useApiConnection";
import Front from "./Front";

const api: Api = { connected: true, mismatch: null, send: () => true, subscribe: () => () => undefined };

/** Whether the tab of the page is hidden, as the browser tells it. */
function hide(hidden: boolean) {
  Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
  fireEvent(document, new Event("visibilitychange"));
}

describe("the trial of a living front page", () => {
  afterEach(() => {
    cleanup();
    hide(false);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows the front page over a background that can be switched", () => {
    const { container } = render(<Front api={api} />);
    // The front page itself: its name, the ways to play and the code
    expect(screen.getByText("Scorch")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Single player" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start a hotseat game" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Play online" })).toBeInTheDocument();
    expect(screen.getByText("Join with a code")).toBeInTheDocument();

    const modes = screen.getByRole("group", { name: "The background of the front page" });
    // The effects on a canvas are shown first
    expect(screen.getByRole("button", { name: "A · Effects" })).toHaveAttribute("aria-pressed", "true");
    expect(container.querySelector("canvas.front__scene")).not.toBeNull();
    expect(container.querySelector("video")).toBeNull();
    expect(modes).toContainElement(screen.getByRole("button", { name: "Nuke now" }));

    fireEvent.click(screen.getByRole("button", { name: "B · Layers" }));
    expect(container.querySelector("canvas.front__scene")).not.toBeNull();

    // The still picture is the background alone: nothing is drawn, and no nuke can be set off
    fireEvent.click(screen.getByRole("button", { name: "Still" }));
    expect(container.querySelector("canvas.front__scene")).toBeNull();
    expect(container.querySelector("video")).toBeNull();
    expect(screen.queryByRole("button", { name: "Nuke now" })).toBeNull();
  });

  it("plays its video without sound, in a loop, in the page, over the still picture", () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockReturnValue();
    const { container } = render(<Front api={api} />);
    fireEvent.click(screen.getByRole("button", { name: "C · Video" }));
    const video = container.querySelector("video")!;
    expect(video.muted).toBe(true);
    expect(video.loop).toBe(true);
    expect(video.playsInline).toBe(true);
    expect(video.poster).toContain("front");
    expect([...video.querySelectorAll("source")].map((source) => source.type)).toEqual(["video/webm", "video/mp4"]);
    expect(container.querySelector("canvas.front__scene")).toBeNull();
    expect(play).toHaveBeenCalledTimes(1);

    // It stops while the tab is hidden, and goes on when the tab is seen again
    hide(true);
    expect(pause).toHaveBeenCalledTimes(1);
    hide(false);
    expect(play).toHaveBeenCalledTimes(2);
  });

  it("stays still when less motion is asked for, whatever is chosen", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      addEventListener: () => undefined,
      removeEventListener: () => undefined
    }));
    const { container } = render(<Front api={api} />);
    expect(container.querySelector("canvas.front__scene")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "C · Video" }));
    expect(container.querySelector("video")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "B · Layers" }));
    expect(container.querySelector("canvas.front__scene")).toBeNull();
    expect(screen.getByText(/Less motion is asked for/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Nuke now" })).toBeNull();
  });
});
