import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { setSound } from "../sound/sound";
import SoundControls from "./SoundControls";

describe("SoundControls", () => {
  afterEach(() => {
    cleanup();
    setSound({ music: false, effects: true, flightSounds: "off" });
  });

  it("as pictures, keeps the names and the states of the switches", () => {
    render(<SoundControls compact />);
    const music = screen.getByRole("button", { name: "Music off" });
    expect(music).toHaveAttribute("aria-pressed", "false");
    expect(music).toHaveTextContent("");
    fireEvent.click(music);
    expect(screen.getByRole("button", { name: "Music on" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Effects on" })).toHaveAttribute("aria-pressed", "true");
  });

  it("as pictures, tells in a tip what each switch is", () => {
    render(<SoundControls compact />);
    expect(screen.getByRole("button", { name: "Music off" })).toHaveAttribute("data-tip", "Music off");
    expect(screen.getByRole("button", { name: "Effects on" })).toHaveAttribute("data-tip", "Effects on");
    // The tip follows the state, and the browser shows no tip of its own beside it
    fireEvent.click(screen.getByRole("button", { name: "Music off" }));
    expect(screen.getByRole("button", { name: "Music on" })).toHaveAttribute("data-tip", "Music on");
    for (const button of screen.getAllByRole("button")) expect(button).not.toHaveAttribute("title");
  });

  it("with words, has the same picture before the name of each switch", () => {
    const { container } = render(<SoundControls />);
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((button) => button.textContent)).toEqual(["Music off", "Effects on", "Flight sounds off"]);
    for (const button of buttons) expect(button.querySelector("svg.icon")).not.toBeNull();
    // The pictures are the ones of the bar of a round
    const paths = (from: HTMLElement) => [...from.querySelectorAll("path")].map((path) => path.getAttribute("d"));
    const drawn = paths(container);
    cleanup();
    const compact = render(<SoundControls compact />);
    expect(paths(compact.container)).toEqual(drawn);
  });

  it("has the music off and the effects on until the user chooses otherwise", () => {
    render(<SoundControls />);
    expect(screen.getByRole("button", { name: "Music off" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Effects on" })).toHaveAttribute("aria-pressed", "true");
  });

  it("turns each on and off, everywhere it is shown at once, and remembers the choice", () => {
    render(
      <>
        <SoundControls />
        <SoundControls />
      </>
    );
    fireEvent.click(screen.getAllByRole("button", { name: "Music off" })[0]);
    expect(screen.getAllByRole("button", { name: "Music on" })).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button", { name: "Effects on" })[1]);
    expect(screen.getAllByRole("button", { name: "Effects off" })).toHaveLength(2);
    expect(JSON.parse(window.localStorage.getItem("scorch.sound") ?? "{}")).toEqual({
      music: true,
      effects: false,
      flightSounds: "off",
      // The volumes are remembered with the switches, untouched by them
      volume: "desktop",
      castVolume: "tv",
      stereo: "narrow"
    });
  });

  it("has Flight sounds off at first, with its name or as a picture, and not while the effects are off", () => {
    const { unmount } = render(<SoundControls />);
    const named = screen.getByRole("button", { name: "Flight sounds off" });
    expect(named).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(named);
    expect(screen.getByRole("button", { name: "Flight sounds: height" })).toHaveTextContent("Flight sounds: height");
    unmount();
    render(<SoundControls compact />);
    const pictured = screen.getByRole("button", { name: "Flight sounds: height" });
    expect(pictured).toHaveAttribute("aria-pressed", "true");
    expect(pictured).toHaveAttribute("data-tip", "Flight sounds: height");
    fireEvent.click(screen.getByRole("button", { name: "Effects on" }));
    expect(screen.getByRole("button", { name: "Flight sounds: height" })).toBeDisabled();
  });

  it("steps the flight sounds from off to by the height, by the speed and off again, and remembers the choice", () => {
    render(<SoundControls />);
    const names = [];
    for (let i = 0; i < 4; i++) {
      const button = screen.getByRole("button", { name: /^Flight sounds/ });
      names.push(button.textContent);
      fireEvent.click(button);
    }
    expect(names).toEqual(["Flight sounds off", "Flight sounds: height", "Flight sounds: speed", "Flight sounds off"]);
    expect(JSON.parse(window.localStorage.getItem("scorch.sound") ?? "{}").flightSounds).toBe("height");
  });
});
