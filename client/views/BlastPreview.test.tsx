import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import BlastPreview from "./BlastPreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

const titles = (list: string[]) => {
  for (const title of list) expect(screen.getByText(title, { selector: "figcaption" })).toBeTruthy();
};

describe("the trial of the looks of the explosions", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/blasts";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "The explosions" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/blasts"]')).toBeNull();
  });

  it("shows the looks of each kind beside the look of now, and the chosen ones together", () => {
    render(<BlastPreview />);
    titles(["0 · Now", "A · Original bands", "B · Hot bands", "C · Fireball", "D · Fireball, shock and debris"]);
    const view = screen.getByRole("group", { name: "View" });
    fireEvent.click(view.querySelectorAll("button")[1]);
    titles(["0 · Now", "A · Smooth plasma", "B · Lit plasma", "C · Fireball and cloud"]);
    fireEvent.click(view.querySelectorAll("button")[2]);
    titles(["0 · Now", "A · Smooth waves", "B · Neon rings", "C · Fireworks"]);
    fireEvent.click(view.querySelectorAll("button")[3]);
    expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(2);
  });

  it("shows the page by night without changing the player's own choice, and puts it back", () => {
    document.documentElement.dataset.theme = "day";
    render(<BlastPreview />);
    fireEvent.click(screen.getByRole("button", { name: "Night" }));
    expect(document.documentElement.dataset.theme).toBe("night");
    expect(window.localStorage.getItem("scorch.theme")).toBeNull();
    cleanup();
    expect(document.documentElement.dataset.theme).toBe("day");
  });
});
