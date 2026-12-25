import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "../App";

/** A window that is as large as that of a computer, or not. */
const windowIs = (wide: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: wide && query.includes("min-width: 900px"),
    addEventListener: () => {},
    removeEventListener: () => {}
  }));

const go = (hash: string) =>
  act(async () => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });

const menu = () => document.querySelector(".home__menu");

describe("a page of the main menu", () => {
  beforeEach(() => {
    vi.stubGlobal("__API_URL__", "");
    vi.stubGlobal("__COMMIT__", "");
    vi.stubGlobal("__PLAYER_TESTING_MODE__", false);
    window.location.hash = "";
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.location.hash = "";
  });

  it.each([
    ["#/settings", "Settings"],
    ["#/changelog", "What's new"],
    ["#/reference", "Weapons and accessories"]
  ])("%s opens over the front page on a computer, which cannot be used under it", async (hash, name) => {
    windowIs(true);
    render(<App apiUrl="" />);
    const before = menu();
    await go(hash);
    const dialog = screen.getByRole("dialog", { name });
    expect(dialog).toContainElement(screen.getByRole("link", { name: "Close" }));
    expect(dialog).toHaveFocus();
    // The same front page as before, not one made anew
    expect(menu()).toBe(before);
    expect(menu()!.closest("[inert]")).not.toBeNull();
    fireEvent.keyDown(dialog, { key: "ArrowDown" });
    expect(dialog).toHaveFocus();
  });

  it("is closed by Escape and by a click beside it, not by one on it", async () => {
    windowIs(true);
    render(<App apiUrl="" />);
    await go("#/changelog");
    fireEvent.click(screen.getByRole("heading", { name: "What's new" }));
    expect(window.location.hash).toBe("#/changelog");
    fireEvent.click(screen.getByRole("dialog"));
    expect(window.location.hash).toBe("#/");
    await go("#/settings");
    // It took the key, which then does not leave the whole screen too (client/fullScreen.ts)
    expect(fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })).toBe(false);
    expect(window.location.hash).toBe("#/");
    await go("#/");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(menu()!.closest("[inert]")).toBeNull();
  });

  it("lets Escape clear the search before it closes the page", async () => {
    windowIs(true);
    render(<App apiUrl="" />);
    await go("#/reference");
    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "dirt" } });
    fireEvent.keyDown(search, { key: "Escape" });
    expect(window.location.hash).toBe("#/reference");
    fireEvent.change(search, { target: { value: "" } });
    fireEvent.keyDown(search, { key: "Escape" });
    expect(window.location.hash).toBe("#/");
  });

  it("is a page of its own on a phone", async () => {
    windowIs(false);
    render(<App apiUrl="" />);
    await go("#/changelog");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(menu()).toBeNull();
    expect(screen.getByRole("link", { name: "Close" })).toHaveAttribute("href", "#/");
  });
});
