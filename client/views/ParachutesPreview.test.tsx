import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import ParachutesPreview from "./ParachutesPreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of the parachutes", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/parachutes";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "Parachutes" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/parachutes"]')).toBeNull();
  });

  it("shows every look, the one of now first, with the colour and the motion chosen apart", () => {
    render(<ParachutesPreview />);
    const looks = within(screen.getByRole("group", { name: "Look" })).getAllByRole("button");
    expect(looks.map((look) => look.textContent)).toEqual([
      "0 · Now",
      "A · Two panels",
      "B · Round, from the side",
      "C · Round, from below",
      "D · Billowed"
    ]);
    for (const group of [
      "Colour",
      "Lines",
      "Opens",
      "Sways",
      "Leans with the wind",
      "After the landing",
      "Sky",
      "Wind"
    ]) {
      expect(screen.getByRole("group", { name: group })).toBeTruthy();
    }
    fireEvent.click(looks[2]);
    expect(screen.getByRole("heading", { name: "B · Round, from the side, coming down" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ten tanks, whole window" }));
    expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(1);
  });
});
