import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import DamagePreview from "./DamagePreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of hurt tanks", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/damage";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "Hurt tanks" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/damage"]')).toBeNull();
  });

  it("shows the tanks whole, yellow, red and step by step, and ten over the whole window", () => {
    render(<DamagePreview />);
    expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(4);
    for (const look of ["0 · Now", "A · Dents", "C · Scorched"])
      expect(screen.getByRole("group", { name: "Dents" }).textContent).toContain(look);
    for (const look of ["0 · Now", "A · Wisp", "D · Thread"])
      expect(screen.getByRole("group", { name: "Smoke" }).textContent).toContain(look);
    fireEvent.click(screen.getByRole("button", { name: "Ten tanks, whole window" }));
    expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(1);
  });
});
