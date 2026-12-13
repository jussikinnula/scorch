import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import FlamePreview from "./FlamePreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of the flames of Napalm", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/flames";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "The flames of Napalm" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/flames"]')).toBeNull();
  });

  it("shows every look side by side, and one look by day and by night", () => {
    render(<FlamePreview />);
    for (const title of ["N · Now", "A · Lower", "B · Tongues", "C · Embers", "D · Steady"]) {
      expect(screen.getByText(title, { selector: "figcaption" })).toBeTruthy();
    }
    fireEvent.click(screen.getByRole("button", { name: "Day and night" }));
    expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(2);
    expect(screen.getByText("B · Day", { selector: "figcaption" })).toBeTruthy();
    expect(screen.getByText("B · Night", { selector: "figcaption" })).toBeTruthy();
  });
});
