// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { Api } from "../hooks/useApiConnection";
import Home from "./Home";
import { homeLayout } from "./homeMenu";

const api = (connected: boolean): Api => ({
  connected,
  mismatch: null,
  send: () => true,
  subscribe: () => () => {}
});

describe("the front page", () => {
  afterEach(cleanup);

  it("has one menu: the ways to play, then Learn to play, the weapons, the settings and what is new", () => {
    render(<Home api={api(true)} />);
    const menu = screen.getByRole("navigation", { name: "Menu" });
    const names = Array.from(menu.querySelectorAll("[data-menu-entry] .home__label")).map((label) => label.textContent);
    expect(names).toEqual([
      "Single player",
      "Start a hotseat game",
      "Play online",
      "Learn to play",
      "Weapons",
      "Settings",
      "What's new"
    ]);
    expect(within(menu).getByRole("link", { name: "Settings" })).toHaveAttribute("href", "#/settings");
    expect(within(menu).getByRole("link", { name: "What's new" })).toHaveAttribute("href", "#/changelog");
    // The places kept for the tutorial (#414) and the weapon reference (#415) cannot be chosen yet
    expect(within(menu).getByRole("button", { name: "Learn to play" })).toBeDisabled();
    expect(within(menu).getByRole("button", { name: "Learn to play" })).toHaveAccessibleDescription(
      "Aim, fire and shop, one step at a time. Soon"
    );
    expect(within(menu).getByRole("button", { name: "Weapons" })).toBeDisabled();
  });

  it("cannot set up a hotseat game without the server", () => {
    render(<Home api={api(false)} />);
    expect(screen.getByRole("button", { name: "Start a hotseat game" })).toBeDisabled();
  });

  it("goes through the menu with the arrows, from the first way to play", () => {
    render(<Home api={api(true)} />);
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(screen.getByRole("link", { name: "Single player" })).toHaveFocus();
    fireEvent.keyDown(window, { key: "ArrowDown" });
    fireEvent.keyDown(window, { key: "ArrowDown" });
    // Learn to play and Weapons are passed while they cannot be chosen
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(screen.getByRole("link", { name: "Settings" })).toHaveFocus();
  });

  it("takes the layout of the menu that is tried from the address", () => {
    expect(homeLayout("")).toBe("list");
    expect(homeLayout("?menu=ways")).toBe("ways");
    expect(homeLayout("?menu=plate")).toBe("plate");
    expect(homeLayout("?menu=nonsense")).toBe("list");
  });
});
