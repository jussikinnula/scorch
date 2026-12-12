import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import UiPreview from "./UiPreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of the look of the interface", () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/ui";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "The look of the interface" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/ui"]')).toBeNull();
  });

  it("shows each part in the current look and in both alternatives", () => {
    const { container } = render(<UiPreview />);
    const parts = ["Plates", "Buttons", "Readouts and fields", "Tabs", "Steppers and choices", "Lamps", "Torn corners"];
    for (const part of parts) expect(screen.getByRole("heading", { name: part })).toBeTruthy();
    for (const look of ["current", "b", "c"]) {
      expect(container.querySelectorAll(`.ui__look.ui-${look}`).length).toBeGreaterThanOrEqual(parts.length);
    }
  });

  it("shows the real panels in the look that is chosen", () => {
    const { container } = render(<UiPreview />);
    const panels = container.querySelector<HTMLElement>(".ui__panels")!;
    // In the day and the night look as the device is (the test has no dark mode): the day
    expect(panels.className).toContain("ui-b");
    fireEvent.click(screen.getByRole("button", { name: "Look: Day or night as the device" }));
    fireEvent.click(screen.getByRole("button", { name: "Look: Day" }));
    expect(panels.className).toContain("ui-c");
    fireEvent.click(screen.getByRole("button", { name: "Look: Night" }));
    expect(panels.className).toContain("ui-b");
    fireEvent.click(screen.getByRole("button", { name: "Current" }));
    expect(panels.className).toContain("ui-current");
    // The panels are the real ones: a tab of the settings changes the page under it
    fireEvent.click(within(panels).getByRole("tab", { name: "Economics" }));
    expect(within(panels).getByText("Interest")).toBeTruthy();
    expect(within(panels).getByRole("button", { name: "Buy Missile" })).toBeTruthy();
  });

  it("can be without the torn corners", () => {
    const { container } = render(<UiPreview />);
    expect(container.querySelectorAll(".torn").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Torn corners" }));
    expect(container.querySelectorAll(".torn").length).toBe(0);
  });

  it("shows the bar of a round alone in one look, for a frame as wide as a phone", () => {
    const { container } = render(<UiPreview frame="bar-c" />);
    expect(container.querySelector(".ui--frame.ui-c .online .bar")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Fire/ })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "The look of the interface" })).toBeNull();
  });
});
