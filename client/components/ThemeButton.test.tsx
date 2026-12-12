// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { THEME_KEY } from "../theme";
import ThemeButton from "./ThemeButton";

describe("ThemeButton", () => {
  beforeEach(() => {
    // A device in its light mode
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("is a picture with a tip that tells the look and the next one, and steps through the three", () => {
    render(<ThemeButton />);
    const button = screen.getByRole("button", { name: "Look: Day or night as the device" });
    expect(button).toHaveAttribute("data-tip", "Day or night as the device. Next: Day");
    expect(button).toHaveTextContent("");
    fireEvent.click(button);
    expect(window.localStorage.getItem(THEME_KEY)).toBe("day");
    fireEvent.click(screen.getByRole("button", { name: "Look: Day" }));
    expect(window.localStorage.getItem(THEME_KEY)).toBe("night");
    fireEvent.click(screen.getByRole("button", { name: "Look: Night" }));
    expect(window.localStorage.getItem(THEME_KEY)).toBeNull();
  });

  it("is a row with its name in a menu", () => {
    render(<ThemeButton row />);
    const button = screen.getByRole("button", { name: "Look: Day or night as the device" });
    expect(button).toHaveTextContent("Look: as the device");
    expect(button).not.toHaveAttribute("data-tip");
  });

  it("has a short word beside its picture at the top of a page, which tells the look that is chosen", () => {
    render(<ThemeButton labelled />);
    const button = screen.getByRole("button", { name: "Look: Day or night as the device" });
    expect(button).toHaveTextContent("Auto");
    fireEvent.click(button);
    expect(screen.getByRole("button", { name: "Look: Day" })).toHaveTextContent("Day");
    fireEvent.click(screen.getByRole("button", { name: "Look: Day" }));
    expect(screen.getByRole("button", { name: "Look: Night" })).toHaveTextContent("Night");
  });
});
