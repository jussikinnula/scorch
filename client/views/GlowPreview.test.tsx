import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import { GLOW_LOOK } from "../components/landGlow";
import GlowPreview, { LOOKS } from "./GlowPreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of the light of fires at night", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/glow";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "The light of fires at night" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/glow"]')).toBeNull();
  });

  it("shows the looks side by side beside the land of now, one of them the game's", () => {
    render(<GlowPreview />);
    for (const title of ["0 · Now", "A · Faint", "B · Warm", "C · Bright", "D · Far"])
      expect(screen.getByText(title, { selector: "figcaption" })).toBeTruthy();
    expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(LOOKS.length);
    expect(LOOKS.filter((look) => look.look === GLOW_LOOK)).toHaveLength(1);
    expect(LOOKS[0].look).toBeNull();
  });

  it("chooses the sky, the fire and the size, and fires again", () => {
    render(<GlowPreview />);
    for (const name of ["Cavern", "Napalm", "Burning wreck", "Nuke", "Big screen", "Fire again (Space)"]) {
      fireEvent.click(screen.getByRole("button", { name }));
      expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(LOOKS.length);
    }
    fireEvent.keyDown(window, { key: " " });
  });
});
