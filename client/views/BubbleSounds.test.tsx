import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "../App";
import { loadRadio } from "../sound/radio";
import { effects } from "../sound/sound";
import BubbleSounds from "./BubbleSounds";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

describe("the trial of the sound of a speech bubble", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    window.location.hash = "";
    window.sessionStorage.clear();
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/bubble-sounds";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "A speech bubble is heard" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/bubble-sounds"]')).toBeNull();
  });

  it("has the silence of now first, and what is pressed is chosen for the game and heard", () => {
    const bubble = vi.spyOn(effects, "bubble");
    render(<BubbleSounds />);
    const list = within(screen.getByRole("list", { name: "The sound of a speech bubble" })).getAllByRole("button");
    expect(list[0].textContent).toContain("0 · Now");
    expect(list[0].getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(list[3]);
    expect(list[3].getAttribute("aria-pressed")).toBe("true");
    expect(loadRadio()).toBe("double");
    expect(bubble).toHaveBeenCalledTimes(1);
  });

  it("has a tank talk as it fires, one as the shot explodes, and the one that is destroyed", () => {
    vi.useFakeTimers();
    const bubble = vi.spyOn(effects, "bubble");
    const launch = vi.spyOn(effects, "launch");
    const explode = vi.spyOn(effects, "explode");
    render(<BubbleSounds />);
    fireEvent.click(screen.getByRole("button", { name: "With a shot and an explosion" }));
    expect(launch).toHaveBeenCalledTimes(1);
    expect(bubble).toHaveBeenCalledTimes(1);
    act(() => void vi.advanceTimersByTime(6000));
    expect(explode).toHaveBeenCalledTimes(1);
    expect(bubble).toHaveBeenCalledTimes(3);
  });
});
