import { cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DesktopBridge } from "../desktop";
import { textPage } from "../pages/inApp";
import { parseRoute, TEXT_VIEWS } from "../routes";
import Home from "./Home";
import TextPage from "./TextPage";

const home = () =>
  render(<Home api={{ connected: true, mismatch: null, send: () => true, subscribe: () => () => {} }} />);

describe("the pages of text in the application", () => {
  beforeEach(() => {
    window.scorchDesktop = {
      updateState: vi.fn(async () => ({ status: "idle" as const })),
      onUpdate: vi.fn(() => () => {}),
      checkForUpdate: vi.fn(),
      restart: vi.fn(),
      exit: vi.fn()
    } satisfies DesktopBridge;
  });
  afterEach(() => {
    cleanup();
    delete window.scorchDesktop;
  });

  it("are opened from the front page in the application itself, and in a browser as pages of the site", () => {
    const names = ["How to play", "History", "Privacy"];
    const { unmount } = home();
    expect(names.map((name) => screen.getByRole("link", { name }).getAttribute("href"))).toEqual([
      "#/how-to-play",
      "#/history",
      "#/privacy"
    ]);
    // Who plays in the application has it already
    expect(screen.queryByRole("link", { name: "For Windows and Mac" })).toBeNull();
    unmount();
    delete window.scorchDesktop;
    home();
    for (const name of names) expect(screen.getByRole("link", { name }).getAttribute("href")).not.toContain("#");
  });

  it.each(TEXT_VIEWS)("%s has its name, its text and the way back", (view) => {
    const { container } = render(<TextPage view={view} />);
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(screen.getAllByRole("heading", { level: 3 }).length).toBeGreaterThan(2);
    expect(container.textContent!.length).toBeGreaterThan(1500);
    expect(screen.getByRole("link", { name: "Close" })).toHaveAttribute("href", "#/");
  });

  it.each(TEXT_VIEWS)("%s leads to views of the game, and only to other sites in the browser", (view) => {
    const page = new DOMParser().parseFromString(textPage(view).html, "text/html");
    for (const link of page.querySelectorAll("a")) {
      const href = link.getAttribute("href")!;
      if (link.target === "_blank") expect(href).toMatch(/^https:\/\//);
      else expect(href === "#/" || parseRoute(href).view !== "home", href).toBe(true);
    }
    // The pictures are those of the build, not the paths of the page
    for (const picture of page.querySelectorAll("img")) expect(picture.getAttribute("src")).not.toMatch(/^\.\./);
  });

  it("tells that the application has no ads and counts nothing, unlike the site", () => {
    render(<TextPage view="privacy" />);
    expect(screen.getByText(/The application itself has no ads, counts nothing/)).toBeInTheDocument();
  });
});
