import { cleanup, render, screen } from "@testing-library/react";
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

  it("shows how it is now first, and beside it every draft of a shield that is weak, goes up and comes down", () => {
    render(<ShieldsPreview />);
    const titles = [...document.querySelectorAll("figcaption")].map((caption) => caption.firstChild?.textContent);
    // The bubble, the hit and the bounce are chosen: only the weak, up and down drafts are left to compare
    expect(screen.queryByRole("group", { name: "Bubble" })).toBeNull();
    expect(screen.queryByRole("button", { name: "A hit" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Force Shield bounce" })).toBeNull();
    expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(4);
    expect(titles).toEqual([
      "0 · Now",
      "Weak, up and down A · Flicker and burst",
      "Weak, up and down B · Scan and gaps",
      "Weak, up and down C · Static and collapse"
    ]);
  });
});
