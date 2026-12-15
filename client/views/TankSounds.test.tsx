import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import { loadWreck } from "../sound/wreck";
import TankSounds from "./TankSounds";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of the sounds of a tank that blows up", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
    window.sessionStorage.clear();
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/tank-sounds";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "A tank that blows up is heard" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/tank-sounds"]')).toBeNull();
  });

  it("has the sound of now first, and what is pressed is chosen for the game", () => {
    render(<TankSounds />);
    const list = within(screen.getByRole("list", { name: "As the tank blows up" })).getAllByRole("button");
    expect(list[0].textContent).toContain("0 · Now");
    expect(list[0].getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(list[3]);
    expect(list[3].getAttribute("aria-pressed")).toBe("true");
    expect(loadWreck().blow).toBe("hull");
  });
});
