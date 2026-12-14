import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import WindPreview from "./WindPreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of the wind in the sky", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it, and the trial of the storm stays", async () => {
    window.location.hash = "#/wind";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "The wind in the sky" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/storm";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "The wet ground" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/wind"]')).toBeNull();
  });

  it("shows the looks of the debris side by side beside now, then those of the clouds, then one large", () => {
    render(<WindPreview />);
    for (const title of ["0 · Now", "A · Leaves", "C · Dust streaks", "F · Dust motes"])
      expect(screen.getByText(title, { selector: "figcaption" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clouds side by side" }));
    for (const title of ["0 · Now", "A · Cirrus", "B · Small cumulus", "C · Thin stratus", "D · Of the round"])
      expect(screen.getByText(title, { selector: "figcaption" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "One large" }));
    expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(1);
  });

  it("has a wind from strong left to strong right", () => {
    render(<WindPreview />);
    const wind = screen.getByRole("slider", { name: "Wind" });
    fireEvent.change(wind, { target: { value: "-250" } });
    expect(screen.getByText(/Wind ← 250/)).toBeTruthy();
  });
});
