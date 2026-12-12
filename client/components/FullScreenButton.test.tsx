import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FULL_SCREEN_KEY } from "../fullScreen";
import FullScreenButton from "./FullScreenButton";

describe("FullScreenButton", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    Reflect.deleteProperty(document, "fullscreenEnabled");
    Reflect.deleteProperty(document, "fullscreenElement");
    Reflect.deleteProperty(navigator, "standalone");
    window.localStorage.clear();
  });

  it("is not there when the browser cannot show a page on the whole screen, as on an iPhone", () => {
    Object.defineProperty(document, "fullscreenEnabled", { configurable: true, value: false });
    render(<FullScreenButton />);
    expect(screen.queryByRole("button", { name: "Full screen" })).toBeNull();
  });

  it("is not there when the game was opened from the home screen, which has the whole screen already", () => {
    Object.defineProperty(document, "fullscreenEnabled", { configurable: true, value: true });
    Object.defineProperty(navigator, "standalone", { configurable: true, value: true });
    render(<FullScreenButton />);
    expect(screen.queryByRole("button", { name: "Full screen" })).toBeNull();
  });

  it("asks the browser for the whole screen", () => {
    Object.defineProperty(document, "fullscreenEnabled", { configurable: true, value: true });
    const request = vi.fn(() => Promise.resolve());
    document.documentElement.requestFullscreen = request;
    render(<FullScreenButton />);
    const button = screen.getByRole("button", { name: "Full screen" });
    expect(button).toHaveAttribute("aria-pressed", "false");
    // What it does is told in a tip of our own, not in that of the browser
    expect(button).toHaveAttribute("data-tip", "Full screen");
    expect(button).not.toHaveAttribute("title");
    fireEvent.click(button);
    expect(request).toHaveBeenCalledOnce();
    expect(window.localStorage.getItem(FULL_SCREEN_KEY)).toBe("on");
  });

  it("is pressed on the whole screen, and leaves it", () => {
    let element: Element | null = null;
    Object.defineProperty(document, "fullscreenEnabled", { configurable: true, value: true });
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => element });
    const exit = vi.fn(() => Promise.resolve());
    document.exitFullscreen = exit;
    render(<FullScreenButton />);
    const button = screen.getByRole("button", { name: "Full screen" });
    act(() => {
      element = document.documentElement;
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(button).toHaveAttribute("data-tip", "Leave the full screen");
    fireEvent.click(button);
    expect(exit).toHaveBeenCalledOnce();
  });

  it("has its word beside the picture at the top of the pages", () => {
    Object.defineProperty(document, "fullscreenEnabled", { configurable: true, value: true });
    const { rerender } = render(<FullScreenButton />);
    expect(screen.getByRole("button", { name: "Full screen" })).not.toHaveTextContent("Full screen");
    rerender(<FullScreenButton labelled />);
    const button = screen.getByRole("button", { name: "Full screen" });
    expect(button).toHaveTextContent("Full screen");
    expect(button).toHaveClass("button--pictured");
  });
});
