// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { Api } from "../hooks/useApiConnection";
import { MISSIONS } from "../tutorial/missions";
import { forgetDone, markDone } from "../tutorial/progress";
import Home from "./Home";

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
    expect(within(menu).getByRole("link", { name: "Weapons" })).toHaveAttribute("href", "#/reference");
    // Learn to play leads to the tutorial (#414)
    expect(within(menu).getByRole("link", { name: "Learn to play" })).toHaveAttribute("href", "#/tutorial");
    expect(within(menu).getByRole("link", { name: "Learn to play" })).toHaveAccessibleDescription(
      "Aim, fire and shop, one step at a time."
    );
  });

  it("links to the pages of text beside the game, at addresses of their own", () => {
    render(<Home api={api(true)} />);
    // Not views in the hash of the address: a search engine follows these from the front page
    expect(screen.getByRole("link", { name: "How to play" })).toHaveAttribute(
      "href",
      new URL("how-to-play/", document.baseURI).toString()
    );
    expect(screen.getByRole("link", { name: "History" })).toHaveAttribute(
      "href",
      new URL("history/", document.baseURI).toString()
    );
    // Hidden for now (client/pages/site.ts): only those who are given its address find it
    expect(screen.queryByRole("link", { name: "For Windows and Mac" })).toBeNull();
  });

  it("tells how far this device has come in the tutorial", () => {
    forgetDone();
    markDone("first-shot");
    markDone("over-the-hill");
    render(<Home api={api(true)} />);
    expect(screen.getByRole("link", { name: "Learn to play" })).toHaveAccessibleDescription(
      `Go on with the missions: 2 of ${MISSIONS.length} done.`
    );
    cleanup();
    for (const mission of MISSIONS) markDone(mission.id);
    render(<Home api={api(true)} />);
    expect(screen.getByRole("link", { name: "Learn to play" })).toHaveAccessibleDescription(
      `All ${MISSIONS.length} missions done. Play them again.`
    );
    forgetDone();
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
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(screen.getByRole("link", { name: "Learn to play" })).toHaveFocus();
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(screen.getByRole("link", { name: "Weapons" })).toHaveFocus();
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(screen.getByRole("link", { name: "Settings" })).toHaveFocus();
  });
});
