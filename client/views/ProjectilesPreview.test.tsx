import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import ProjectilesPreview from "./ProjectilesPreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

const titles = () => [...document.querySelectorAll("figcaption")].map((title) => title.textContent);
const press = (group: string, name: string | RegExp) =>
  fireEvent.click(within(screen.getByRole("group", { name: group })).getByRole("button", { name }));

describe("the trial of the weapons in flight", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/projectiles";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "The weapons in flight" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/projectiles"]')).toBeNull();
  });

  it("shows each thing to choose beside the dot of now", () => {
    render(<ProjectilesPreview />);
    expect(titles()).toEqual(["0 · Now", "A · Lit metal", "B · Drawn", "C · Icons of the shop"]);
    press("Compare", "Size");
    expect(titles()).toEqual(["0 · Now", "S · Small", "M · Middle", "L · Large"]);
    press("Compare", "Humour");
    expect(titles()).toEqual(["0 · Now", "0 · None", "A · A wink", "B · All of it"]);
    press("Compare", "Flame");
    expect(titles()).toEqual(["0 · Now", "0 · No flame", "A · A small flame", "B · A flame with light"]);
    press("Compare", "Dirt");
    expect(titles()).toEqual(["0 · Now", "A · Lumps", "B · Brown missiles"]);
    press("Compare", "Bomb Icon Small");
    expect(titles()).toEqual(["0 · Now", "A · Half the picture", "B · The dot of now"]);
  });

  it("plays every shot it offers", async () => {
    render(<ProjectilesPreview />);
    const weapon = screen.getByLabelText("Weapon", { selector: "select" }) as HTMLSelectElement;
    for (const { value } of [...weapon.options]) {
      fireEvent.change(weapon, { target: { value } });
      expect(weapon.value).toBe(value);
      await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    }
  });
});
