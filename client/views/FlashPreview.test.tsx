import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import FlashPreview from "./FlashPreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of the flash of a nuke", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/flash";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "The flash of a nuke" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/flash"]')).toBeNull();
  });

  it("shows every look side by side, and one look by day and by night", () => {
    render(<FlashPreview />);
    for (const title of ["O · The original", "A · White", "B · Core", "C · Sky", "D · None"]) {
      expect(screen.getByText(title, { selector: "figcaption" })).toBeTruthy();
    }
    fireEvent.click(screen.getByRole("button", { name: "Day and night" }));
    expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(2);
    expect(screen.getByText("A · Day", { selector: "figcaption" })).toBeTruthy();
    expect(screen.getByText("A · Night", { selector: "figcaption" })).toBeTruthy();
  });
});
