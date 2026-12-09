import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { setSound } from "../sound/sound";
import SoundControls from "./SoundControls";

describe("SoundControls", () => {
  afterEach(() => {
    cleanup();
    setSound({ music: false, effects: true, flightTone: false });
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

  it("as pictures, tells in a tip what each switch is, and what the flight tone does", () => {
    render(<SoundControls compact />);
    expect(screen.getByRole("button", { name: "Music off" })).toHaveAttribute("data-tip", "Music off");
    expect(screen.getByRole("button", { name: "Effects on" })).toHaveAttribute("data-tip", "Effects on");
    expect(screen.getByRole("button", { name: "Flight tone off" })).toHaveAttribute(
      "data-tip",
      "Flight tone off: a tone that follows the height of what flies"
    );
    // The tip follows the state, and the browser shows no tip of its own beside it
    fireEvent.click(screen.getByRole("button", { name: "Music off" }));
    expect(screen.getByRole("button", { name: "Music on" })).toHaveAttribute("data-tip", "Music on");
    for (const button of screen.getAllByRole("button")) expect(button).not.toHaveAttribute("title");
  });

  it("with words, has the same picture before the name of each switch", () => {
    const { container } = render(<SoundControls />);
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((button) => button.textContent)).toEqual(["Music off", "Effects on", "Tone off"]);
    for (const button of buttons) expect(button.querySelector("svg.icon")).not.toBeNull();
    // The pictures are the ones of the bar of a round
    const paths = (from: HTMLElement) => [...from.querySelectorAll("path")].map((path) => path.getAttribute("d"));
    const drawn = paths(container);
    cleanup();
    const compact = render(<SoundControls compact />);
    expect(paths(compact.container)).toEqual(drawn);
    // The names say what the music and the effects are; the flight tone has a tip here too
    expect(compact.getByRole("button", { name: "Flight tone off" })).toHaveAttribute("data-tip");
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
      flightTone: false
    });
  });

  it("has the flight tone off until it is turned on, and remembers it", () => {
    render(<SoundControls />);
    const tone = screen.getByRole("button", { name: "Flight tone off" });
    expect(tone).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(tone);
    expect(screen.getByRole("button", { name: "Flight tone on" })).toHaveAttribute("aria-pressed", "true");
    expect(JSON.parse(window.localStorage.getItem("scorch.sound") ?? "{}")).toMatchObject({ flightTone: true });
  });

  it("does not offer the flight tone while the effects are off: it is one of them", () => {
    render(<SoundControls compact />);
    expect(screen.getByRole("button", { name: "Flight tone off" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Effects on" }));
    expect(screen.getByRole("button", { name: "Flight tone off" })).toBeDisabled();
  });
});
