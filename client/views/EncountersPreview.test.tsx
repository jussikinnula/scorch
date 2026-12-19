import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import EncountersPreview, { encounterShare } from "./EncountersPreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of the encounters", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/encounters";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "Encounters" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/encounters"]')).toBeNull();
  });

  it("starts each encounter with its key, and tells how often they would come", () => {
    render(<EncountersPreview />);
    expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(1);
    fireEvent.keyDown(window, { key: "j" });
    fireEvent.keyDown(window, { key: "c" });
    fireEvent.click(screen.getByRole("button", { name: "Every full moon" }));
    expect(screen.getByLabelText("How often with these choices").textContent).toContain("about one round in 75");
    const share = encounterShare(1, 0.15);
    expect(share.jet).toBeCloseTo(0.075);
  });
});
