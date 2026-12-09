import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import FullScreenButton from "./FullScreenButton";

describe("FullScreenButton", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    Reflect.deleteProperty(document, "fullscreenEnabled");
  });

  it("is not there when the browser cannot show a page on the whole screen, as on an iPhone", () => {
    Object.defineProperty(document, "fullscreenEnabled", { configurable: true, value: false });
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
  });
});
