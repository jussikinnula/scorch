import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import StormPreview from "./StormPreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of the looks of the storm", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/storm";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "The storm" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/storm"]')).toBeNull();
  });

  it("shows the clouds, the rains and the bolts side by side, and one of each together", () => {
    render(<StormPreview />);
    for (const title of ["0 · Now", "A · Billows", "B · Shelf", "C · Mammatus", "D · Veil"]) {
      expect(screen.getByText(title, { selector: "figcaption" })).toBeTruthy();
    }
    fireEvent.click(screen.getByRole("button", { name: "Rain" }));
    for (const title of ["0 · None", "A · Drizzle", "B · Light", "C · Steady"]) {
      expect(screen.getByText(title, { selector: "figcaption" })).toBeTruthy();
    }
    fireEvent.click(screen.getByRole("button", { name: "Bolts" }));
    for (const title of ["0 · Now", "A · Branching", "B · Forked", "C · Yellow glow"]) {
      expect(screen.getByText(title, { selector: "figcaption" })).toBeTruthy();
    }
    fireEvent.click(screen.getByRole("button", { name: "Together" }));
    expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(1);
  });

  it("shows the page by night without changing the player's own choice, and puts it back", () => {
    document.documentElement.dataset.theme = "day";
    render(<StormPreview />);
    fireEvent.click(screen.getByRole("button", { name: "Night" }));
    expect(document.documentElement.dataset.theme).toBe("night");
    expect(window.localStorage.getItem("scorch.theme")).toBeNull();
    cleanup();
    expect(document.documentElement.dataset.theme).toBe("day");
  });
});
