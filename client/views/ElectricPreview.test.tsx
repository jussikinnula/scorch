import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import { effects } from "../sound/sound";
import ElectricPreview from "./ElectricPreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of electric light", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.location.hash = "";
  });

  const buttons = (group: string) => within(screen.getByRole("group", { name: group })).getAllByRole("button");

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/electric";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "Electric light" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/electric"]')).toBeNull();
  });

  it("has what is now first in each choice, and shows every look of the arcs beside it", () => {
    render(<ElectricPreview />);
    for (const group of ["Arcs", "Sound"]) expect(buttons(group)[0].textContent).toBe("0 · Now");
    expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: "The blue beam" }));
    expect(buttons("Beam")[0].textContent).toBe("0 · Now");
    expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(4);
  });

  it("tells what is chosen, and plays a sound that is pressed over the thunder", () => {
    const thunder = vi.spyOn(effects, "thunder").mockImplementation(() => {});
    const struck = vi.spyOn(effects, "struck").mockImplementation(() => {});
    render(<ElectricPreview />);
    fireEvent.click(buttons("Sound")[2]);
    expect(thunder).toHaveBeenCalledTimes(1);
    expect(struck).toHaveBeenCalledWith("snaps");
    expect(screen.getByLabelText("Chosen").textContent).toContain("Sound: B · Snaps");
  });
});
