import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import FunkyPreview from "./FunkyPreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of the hues of a Funky Bomb (issue 383)", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/funky";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "The hues of a Funky Bomb" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/funky"]')).toBeNull();
  });

  it("shows every look beside the look of now, and one of them in the whole window", () => {
    render(<FunkyPreview />);
    const whole = screen.getAllByRole("button", { name: /, whole window$/ });
    expect(whole.map((each) => each.getAttribute("aria-label")?.slice(0, 1))).toEqual(["0", "1", "2", "3", "4", "5"]);
    fireEvent.click(whole[3]);
    const look = within(screen.getByRole("group", { name: "Look" })).getByRole("button", { name: "3" });
    expect(look.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getAllByRole("button", { name: /, whole window$/ })).toHaveLength(6);
  });

  it("plays every shot under every sky it offers", async () => {
    render(<FunkyPreview />);
    for (const group of ["Shot", "Sky"])
      for (const button of within(screen.getByRole("group", { name: group })).getAllByRole("button")) {
        fireEvent.click(button);
        expect(button.getAttribute("aria-pressed")).toBe("true");
        await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
      }
  });
});
