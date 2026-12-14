import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import StormPreview from "./StormPreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of the wet ground of a storm", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/storm";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "The wet ground" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/storm"]')).toBeNull();
  });

  it("shows the specks side by side beside the dry ground of now, and one of them large", () => {
    render(<StormPreview />);
    for (const title of ["0 · Now", "D · Blue specks", "E · Specks that soak in", "F · Specks on damp dirt"])
      expect(screen.getByText(title, { selector: "figcaption" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "One large" }));
    expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(1);
  });

  it("stops the rain to let the ground dry, and lets it rain again", () => {
    render(<StormPreview />);
    fireEvent.click(screen.getByRole("button", { name: "Stop the rain" }));
    expect(screen.getByText(/^Dry; the ground is/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Rain again" }));
    expect(screen.getByRole("button", { name: "Stop the rain" })).toBeTruthy();
  });

  it("tries the looks on each dirt colour and each scanned mountain", () => {
    render(<StormPreview />);
    const grounds = screen.getByRole("group", { name: "Ground" });
    for (const ground of ["Pale", "Brown", "Green", "Dark green", "Clay", "Light green", "Rock", "Ice", "Snow"]) {
      fireEvent.click(within(grounds).getByRole("button", { name: ground }));
      expect(within(grounds).getByRole("button", { name: ground }).getAttribute("aria-pressed")).toBe("true");
    }
  });
});
