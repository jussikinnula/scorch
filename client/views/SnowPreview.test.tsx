import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import SnowPreview from "./SnowPreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of snowfall", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/snow";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "Snowfall" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/snow"]')).toBeNull();
  });

  it("shows each part of the snow apart, how it is now first", () => {
    const { container } = render(<SnowPreview />);
    const titles = () => [...container.querySelectorAll("figcaption")].map((title) => title.textContent);
    expect(titles()).toEqual(["0 · Now", "A · Fine", "B · Flakes", "C · Blown"]);
    const compare = within(screen.getByRole("group", { name: "Compare" }));
    fireEvent.click(compare.getByRole("button", { name: "Clouds" }));
    expect(titles()).toEqual(["0 · Now", "A · Even grey", "B · Heaped", "C · Torn"]);
    fireEvent.click(compare.getByRole("button", { name: "How heavily" }));
    expect(titles()).toEqual(["0 · Now", "A · Light", "B · Medium", "C · Heavy", "D · Snowstorm"]);
    fireEvent.click(compare.getByRole("button", { name: "New snow" }));
    expect(titles()).toEqual([
      "0 · Now",
      "A · As it is",
      "B · Craters",
      "C · Craters and wrecks",
      "D · All the ground"
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Whole window" }));
    expect(screen.getAllByRole("img", { name: "The playing field" })).toHaveLength(1);
  });
});
