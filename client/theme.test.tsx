import { act, cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { nextThemeChoice, setThemeChoice, THEME_KEY, themeOf, useTheme, useThemeOnPage } from "./theme";

/** A device in its light or dark mode, which can change while the page is open. */
function device(dark: boolean) {
  const listeners = new Set<() => void>();
  const media = {
    get matches() {
      return dark;
    },
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener)
  };
  vi.spyOn(window, "matchMedia").mockImplementation(() => media as unknown as MediaQueryList);
  return (now: boolean) => {
    dark = now;
    listeners.forEach((listener) => listener());
  };
}

function Page() {
  useThemeOnPage();
  return null;
}

function Shown() {
  const { choice, theme } = useTheme();
  return <p>{`${choice} ${theme}`}</p>;
}

describe("the day and the night look", () => {
  beforeEach(() => {
    window.localStorage.clear();
    if (!window.matchMedia) window.matchMedia = (() => null) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("follows the device until the player chooses", () => {
    expect(themeOf("auto", false)).toBe("day");
    expect(themeOf("auto", true)).toBe("night");
    expect(themeOf("day", true)).toBe("day");
    expect(themeOf("night", false)).toBe("night");
  });

  it("changes when the device changes its mode", () => {
    const set = device(false);
    render(<Shown />);
    expect(screen.getByText("auto day")).toBeTruthy();
    act(() => set(true));
    expect(screen.getByText("auto night")).toBeTruthy();
  });

  it("remembers a choice by hand on the device, and forgets it for auto", () => {
    device(true);
    render(<Shown />);
    act(() => setThemeChoice("day"));
    expect(screen.getByText("day day")).toBeTruthy();
    expect(window.localStorage.getItem(THEME_KEY)).toBe("day");
    act(() => setThemeChoice("auto"));
    expect(screen.getByText("auto night")).toBeTruthy();
    expect(window.localStorage.getItem(THEME_KEY)).toBeNull();
  });

  it("steps from auto to day to night and back", () => {
    expect(nextThemeChoice("auto")).toBe("day");
    expect(nextThemeChoice("day")).toBe("night");
    expect(nextThemeChoice("night")).toBe("auto");
  });

  it("tells the root of the page which look it is in, so that the styles follow the device and the choice", () => {
    const set = device(false);
    render(<Page />);
    expect(document.documentElement.dataset.theme).toBe("day");
    act(() => set(true));
    expect(document.documentElement.dataset.theme).toBe("night");
    act(() => setThemeChoice("day"));
    expect(document.documentElement.dataset.theme).toBe("day");
  });
});
