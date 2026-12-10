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
    // The flight sounds are not among them: with words they are in the System menu
    expect(buttons.map((button) => button.textContent)).toEqual(["Music off", "Effects on"]);
    for (const button of buttons) expect(button.querySelector("svg.icon")).not.toBeNull();
    // The pictures are the ones of the bar of a round, which has Flight sounds after them
    const paths = (from: HTMLElement) => [...from.querySelectorAll("path")].map((path) => path.getAttribute("d"));
    const drawn = paths(container);
    cleanup();
    const compact = render(<SoundControls compact />);
    expect(paths(compact.container).slice(0, drawn.length)).toEqual(drawn);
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

  it("has Flight sounds as a picture in the bar of a round only, off at first, and not while the effects are off", () => {
    const { unmount } = render(<SoundControls />);
    expect(screen.queryByRole("button", { name: /Flight sounds/ })).toBeNull();
    unmount();
    render(<SoundControls compact />);
    const flight = screen.getByRole("button", { name: "Flight sounds off" });
    expect(flight).toHaveAttribute("aria-pressed", "false");
    expect(flight).toHaveAttribute("data-tip", "Flight sounds off");
    fireEvent.click(flight);
    expect(screen.getByRole("button", { name: "Flight sounds on" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Effects on" }));
    expect(screen.getByRole("button", { name: "Flight sounds on" })).toBeDisabled();
  });
});
