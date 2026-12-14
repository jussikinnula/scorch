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

  it("opens zoomed in on every look beside the dry ground of now, in heavy rain, and shows them side by side", () => {
    render(<StormPreview />);
    const looks = ["0 · Now", "A · Dark", "B · Dark with sheen", "C · Sky in it", "D · Blue specks"];
    for (const title of [...looks, "E · Specks that soak in", "F · Specks on damp dirt", "G · Soaked"])
      expect(screen.getByText(title, { selector: "figcaption" })).toBeTruthy();
    expect(screen.getByText("H · Soaked, with puddles", { selector: "figcaption" })).toBeTruthy();
    expect(document.querySelectorAll(".storm__zoom")).toHaveLength(9);
    const pressed = (group: string) =>
      within(screen.getByRole("group", { name: group }))
        .getAllByRole("button")
        .find((button) => button.getAttribute("aria-pressed") === "true")?.textContent;
    expect(pressed("Rain")).toBe("Heavy");
    expect(pressed("Depth")).toBe("2 pixels");
    expect(pressed("Strength")).toBe("Clear");
    fireEvent.click(screen.getByRole("button", { name: "Side by side" }));
    expect(document.querySelectorAll(".storm__zoom")).toHaveLength(0);
    expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(9);
    fireEvent.click(screen.getByRole("button", { name: "One large" }));
    expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(1);
  });

  it("shows the same spot dry and wet", () => {
    render(<StormPreview />);
    fireEvent.click(screen.getByRole("button", { name: "Show it dry (before)" }));
    expect(screen.getByRole("button", { name: "Showing it dry: show it wet" }).getAttribute("aria-pressed")).toBe(
      "true"
    );
    fireEvent.click(screen.getByRole("button", { name: "Showing it dry: show it wet" }));
    expect(screen.getByRole("button", { name: "Show it dry (before)" })).toBeTruthy();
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
