import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import TanksPreview from "./TanksPreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of the tanks", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/tanks";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "Tanks" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/tanks"]')).toBeNull();
  });

  it("shows every look, the one of now first, and ten tanks over the whole window", () => {
    render(<TanksPreview />);
    const looks = within(screen.getByRole("group", { name: "Look" })).getAllByRole("button");
    expect(looks.map((look) => look.textContent)).toEqual([
      "0 · Now",
      "A · Clean metal",
      "B · Plates and rivets",
      "C · Worn paint",
      "D · Battle-worn"
    ]);
    fireEvent.click(looks[2]);
    expect(screen.getByRole("heading", { name: "B · Plates and rivets, close up" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ten tanks, whole window" }));
    expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(1);
  });
});
