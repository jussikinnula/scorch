import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import ShieldsPreview from "./ShieldsPreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of the shields", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/shields";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "Shields as bubbles" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/shields"]')).toBeNull();
  });

  it("shows how it is now first, and every draft of what is compared beside it", () => {
    render(<ShieldsPreview />);
    const panes = () => screen.getAllByRole("img", { name: "The playing field" });
    const titles = () => [...document.querySelectorAll("figcaption")].map((caption) => caption.firstChild?.textContent);
    // The bubble is chosen: what is compared first is a hit
    expect(screen.queryByRole("group", { name: "Bubble" })).toBeNull();
    expect(panes()).toHaveLength(5);
    expect(titles()[0]).toBe("0 · Now");
    for (const [compare, count] of [
      ["Force Shield bounce", 4],
      ["Weak, up and down", 4],
      ["The chosen ones beside now", 2],
      ["A hit", 5]
    ] as const) {
      fireEvent.click(screen.getByRole("button", { name: compare }));
      expect(panes()).toHaveLength(count);
      expect(titles()[0]).toBe("0 · Now");
    }
  });
});
