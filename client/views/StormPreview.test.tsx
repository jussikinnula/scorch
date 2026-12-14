import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import StormPreview from "./StormPreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of how the storm moves", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/storm";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "The storm" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/storm"]')).toBeNull();
  });

  it("shows the drifts, the slants and the rains side by side beside now, and the chosen ones together", () => {
    render(<StormPreview />);
    for (const title of ["0 · Now", "A · Slow", "B · Medium", "C · Fast"])
      expect(screen.getByText(title, { selector: "figcaption" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Slant" }));
    for (const title of ["0 · Now", "A · Clear", "B · Strong"])
      expect(screen.getByText(title, { selector: "figcaption" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Rain" }));
    for (const title of ["0 · Now", "A · Light", "B · Medium", "C · Heavy", "D · Random showers"])
      expect(screen.getByText(title, { selector: "figcaption" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Together" }));
    expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(1);
  });

  it("has a wind from strong left to strong right", () => {
    render(<StormPreview />);
    const wind = screen.getByRole("slider", { name: "Wind" }) as HTMLInputElement;
    expect(Number(wind.min)).toBeLessThan(-200);
    expect(Number(wind.max)).toBeGreaterThan(200);
    fireEvent.change(wind, { target: { value: "-150" } });
    expect(screen.getByText(/← 150/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "No wind" }));
    expect(wind.value).toBe("0");
  });
});
