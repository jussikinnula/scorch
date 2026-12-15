import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import BlastPreview from "./BlastPreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

const titles = () => [...document.querySelectorAll("figcaption")].map((title) => title.textContent);
const press = (group: string, name: string | RegExp) =>
  fireEvent.click(within(screen.getByRole("group", { name: group })).getByRole("button", { name }));

describe("the trial of photorealistic explosions", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/blasts";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "Photorealistic explosions" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/blasts"]')).toBeNull();
  });

  it("shows the looks of each kind beside the look of now, and the chosen ones together", () => {
    render(<BlastPreview />);
    expect(titles()).toEqual(["0 · Now", "A · Fireball", "B · Black smoke", "C · Red fire"]);
    press("Compare", "Funky Bomb");
    expect(titles()).toEqual([
      "0 · Now",
      "A · Four-hue fire",
      "B · A hue a bomb",
      "C · Coloured smoke",
      "D · A hint of colour"
    ]);
    press("Compare", "Nukes");
    expect(titles()).toEqual(["0 · Now", "A · Fire"]);
    press("Plain", /Red fire/);
    press("Compare", /chosen ones/);
    expect(titles()[1]).toContain("Plain C · Red fire");
  });

  it("plays every shot it offers", async () => {
    render(<BlastPreview />);
    const shots = within(screen.getByRole("group", { name: "Shot" })).getAllByRole("button");
    for (const shot of shots) {
      fireEvent.click(shot);
      expect(shot.getAttribute("aria-pressed")).toBe("true");
      await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
    }
  });
});
