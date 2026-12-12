import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TANK_TYPES } from "../../shared/protocol";
import App from "../App";
import { TANK_LOOKS } from "../preview/tankLooks";
import { TANK_NAMES } from "../tanks";
import TankPreview from "./TankPreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of tanks in the look of the original", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/tanks";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "Tanks after the original" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/tanks"]')).toBeNull();
  });

  it("shows the seven icons of the original and every type in every look", () => {
    render(<TankPreview />);
    for (let icon = 1; icon <= 7; icon++) expect(screen.getAllByRole("img", { name: `Icon ${icon} of the original` }));
    for (const type of TANK_TYPES) {
      for (const look of TANK_LOOKS) {
        expect(screen.getByRole("img", { name: `${TANK_NAMES[type]}, ${look.name}` })).toBeTruthy();
      }
    }
    for (const look of TANK_LOOKS) expect(screen.getByRole("img", { name: `All types, ${look.name}` })).toBeTruthy();
  });

  it("draws the strips as big as on the screen that is chosen", () => {
    render(<TankPreview />);
    const strip = () => screen.getByRole<HTMLCanvasElement>("img", { name: "Tank, A · Pixels" });
    const laptop = strip().width;
    fireEvent.click(screen.getByRole("button", { name: "4K TV" }));
    expect(strip().width).toBe(laptop * 3);
  });
});
