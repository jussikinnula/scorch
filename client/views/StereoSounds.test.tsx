import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import { effects, setSound, soundSettings } from "../sound/sound";
import StereoSounds from "./StereoSounds";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of where the effects are heard (issue 411)", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    setSound({ stereo: "narrow", flightSounds: "off" });
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/stereo";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "Where the sounds are heard" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/stereo"]')).toBeNull();
  });

  it("chooses how wide the effects are spread for the game of this device", () => {
    render(<StereoSounds />);
    const ways = within(screen.getByRole("list", { name: "How wide the effects are spread" })).getAllByRole("button");
    expect(ways.map((way) => way.querySelector("strong")?.textContent)).toEqual(["Wide", "Narrow", "Mono"]);
    expect(ways[1]).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(ways[0]);
    expect(soundSettings().stereo).toBe("wide");
    expect(ways[0]).toHaveAttribute("aria-pressed", "true");
  });

  it("plays each sound at the left, in the middle and at the right", () => {
    const explode = vi.spyOn(effects, "explode").mockImplementation(() => {});
    render(<StereoSounds />);
    fireEvent.click(screen.getByRole("button", { name: "Explosion left" }));
    fireEvent.click(screen.getByRole("button", { name: "Explosion middle" }));
    fireEvent.click(screen.getByRole("button", { name: "Explosion right" }));
    const places = explode.mock.calls.map(([, at]) => at as number);
    expect(places[0]).toBeLessThan(0.1);
    expect(places[1]).toBe(0.5);
    expect(places[2]).toBeGreaterThan(0.9);
  });

  it("sets off the warheads of a MIRV at once, each at its own place, and sweeps five from the left to the right", () => {
    vi.useFakeTimers();
    const explode = vi.spyOn(effects, "explode").mockImplementation(() => {});
    render(<StereoSounds />);
    fireEvent.click(screen.getByRole("button", { name: "MIRV: five at once" }));
    expect(new Set(explode.mock.calls.map(([, at]) => at)).size).toBe(5);
    explode.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Five explosions, left to right" }));
    act(() => void vi.advanceTimersByTime(3000));
    expect(explode.mock.calls.map(([, at]) => at)).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });

  it("drives a tank across, and its engine follows it", () => {
    vi.useFakeTimers();
    const driving = vi.spyOn(effects, "driving").mockImplementation(() => {});
    render(<StereoSounds />);
    fireEvent.click(screen.getByRole("button", { name: "A tank drives across" }));
    act(() => void vi.advanceTimersByTime(3000));
    const places = driving.mock.calls.map(([, at]) => at as number);
    expect(places[0]).toBeCloseTo(0.1);
    expect(places[places.length - 1]).toBeCloseTo(0.9);
  });
});
