// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { setSound, soundSettings } from "../sound/sound";
import SystemMenu, { MenuStep } from "./SystemMenu";

describe("SystemMenu", () => {
  afterEach(cleanup);

  it("wipes the traces at once, and has only what it was given to do", () => {
    const onClear = vi.fn();
    render(<SystemMenu onClear={onClear} />);
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    const menu = screen.getByRole("dialog", { name: "System menu" });
    expect(menu).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retreat from the round" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Mass kill" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Clear the traces" }));
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks before a retreat and before a Mass Kill, and does nothing when the answer is no", () => {
    const onRetreat = vi.fn();
    const onMassKill = vi.fn();
    render(<SystemMenu compact onRetreat={onRetreat} canRetreat onMassKill={onMassKill} />);
    fireEvent.click(screen.getByRole("button", { name: "System menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Retreat from the round" }));
    expect(screen.getByRole("alertdialog", { name: "Retreat from the round?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onRetreat).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "System menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Retreat from the round" }));
    fireEvent.click(screen.getByRole("button", { name: "Retreat" }));
    expect(onRetreat).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alertdialog")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "System menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Mass kill" }));
    fireEvent.click(screen.getByRole("button", { name: "Kill them all" }));
    expect(onMassKill).toHaveBeenCalledTimes(1);
  });

  it("does not let a player retreat when it cannot be done now", () => {
    render(<SystemMenu onRetreat={() => {}} canRetreat={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    expect(screen.getByRole("button", { name: "Retreat from the round" })).toBeDisabled();
  });

  it("opens for a key at the question it stands for, keeps the keys of the game out, and closes with Escape", () => {
    const opener: React.MutableRefObject<((step: MenuStep) => void) | null> = { current: null };
    const game = vi.fn();
    window.addEventListener("keydown", game);
    const { rerender } = render(<SystemMenu onRetreat={() => {}} canRetreat={false} opener={opener} />);
    // R does nothing when the player cannot retreat now
    act(() => opener.current?.("retreat"));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    rerender(<SystemMenu onRetreat={() => {}} canRetreat opener={opener} />);
    act(() => opener.current?.("retreat"));
    expect(screen.getByRole("alertdialog", { name: "Retreat from the round?" })).toBeInTheDocument();
    // The safe answer is the one at hand
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    fireEvent.keyDown(window, { key: " " });
    expect(game).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    act(() => opener.current?.("menu"));
    expect(screen.getByRole("dialog", { name: "System menu" })).toBeInTheDocument();
    window.removeEventListener("keydown", game);
  });

  it("lists the tanks for Reassign Players, and turns one over at once", () => {
    const onAssign = vi.fn();
    const computers = [
      { value: "moron", name: "Moron" },
      { value: "cyborg", name: "Cyborg" }
    ];
    const reassign = {
      tanks: [
        { id: 0, name: "You", control: "human", choices: [{ value: "human", name: "You" }, ...computers] },
        { id: 1, name: "Moron 1", control: "moron", choices: computers }
      ],
      onAssign
    };
    render(<SystemMenu compact reassign={reassign} />);
    fireEvent.click(screen.getByRole("button", { name: "System menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Reassign players" }));
    expect(screen.getByRole("dialog", { name: "Reassign players" })).toBeInTheDocument();
    const own = screen.getByRole<HTMLSelectElement>("combobox", { name: "You" });
    const other = screen.getByRole<HTMLSelectElement>("combobox", { name: "Moron 1" });
    expect(own.value).toBe("human");
    // Only the tank of the player can be the player's
    expect([...other.options].map((option) => option.value)).toEqual(["moron", "cyborg"]);
    // The words of its choices keep a styled menu as wide as its widest (#288)
    expect(own.dataset.labels).toBe("You\nMoron\nCyborg");
    fireEvent.change(own, { target: { value: "cyborg" } });
    expect(onAssign).toHaveBeenCalledWith(0, "cyborg");
    fireEvent.change(other, { target: { value: "cyborg" } });
    expect(onAssign).toHaveBeenCalledWith(1, "cyborg");
    // The list stays open for the next tank, until it is closed
    expect(screen.getByRole("dialog", { name: "Reassign players" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("has no Reassign Players where there are no computer players", () => {
    const opener: React.MutableRefObject<((step: MenuStep) => void) | null> = { current: null };
    render(<SystemMenu onClear={() => {}} onMassKill={() => {}} opener={opener} />);
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    expect(screen.queryByRole("button", { name: "Reassign players" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    act(() => opener.current?.("reassign"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("has a picture before the name of each thing in it", () => {
    render(
      <SystemMenu
        onClear={() => {}}
        onRetreat={() => {}}
        canRetreat
        onMassKill={() => {}}
        reassign={{ tanks: [], onAssign: () => {} }}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    const dialog = screen.getByRole("dialog", { name: "System menu" });
    for (const name of [
      "Clear the traces",
      "Retreat from the round",
      "Mass kill",
      "Reassign players",
      "Music off",
      "Effects on",
      "Flight sounds off"
    ])
      expect(within(dialog).getByRole("button", { name }).querySelector("svg.icon")).not.toBeNull();
  });

  it("has the switches of the music and the effects too, the same as at the top of the page", () => {
    render(<SystemMenu compact />);
    fireEvent.click(screen.getByRole("button", { name: "System menu" }));
    const music = screen.getByRole("button", { name: "Music off" });
    expect(music).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(music);
    expect(screen.getByRole("button", { name: "Music on" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Effects on" }));
    expect(screen.getByRole("button", { name: "Effects off" })).toHaveAttribute("aria-pressed", "false");
    expect(JSON.parse(window.localStorage.getItem("scorch.sound") ?? "{}")).toMatchObject({
      music: true,
      effects: false
    });
    setSound({ music: false, effects: true, flightSounds: "off" });
  });

  describe("Flight Sounds", () => {
    afterEach(() => setSound({ music: false, effects: true, flightSounds: "off" }));

    it("are a switch in the menu with its picture, off until it is pressed, and remembered", () => {
      render(<SystemMenu compact />);
      fireEvent.click(screen.getByRole("button", { name: "System menu" }));
      const flight = screen.getByRole("button", { name: "Flight sounds off" });
      expect(flight).toHaveAttribute("aria-pressed", "false");
      expect(flight.querySelector("svg.icon")).not.toBeNull();
      fireEvent.click(flight);
      const on = screen.getByRole("button", { name: "Flight sounds: height" });
      expect(on).toHaveAttribute("aria-pressed", "true");
      expect(JSON.parse(window.localStorage.getItem("scorch.sound") ?? "{}")).toMatchObject({ flightSounds: "height" });
    });

    it("cannot be turned on while the effects are off: they are one of them", () => {
      setSound({ effects: false });
      render(<SystemMenu />);
      fireEvent.click(screen.getByRole("button", { name: "Menu" }));
      const flight = screen.getByRole("button", { name: "Flight sounds off" });
      expect(flight).toBeDisabled();
    });
  });

  describe("Stereo (issue 411)", () => {
    afterEach(() => setSound({ effects: true, stereo: "narrow" }));

    it("is a switch in the menu with its picture that steps through wide, narrow and mono, and is remembered", () => {
      setSound({ stereo: "wide" });
      render(<SystemMenu compact />);
      fireEvent.click(screen.getByRole("button", { name: "System menu" }));
      const wide = screen.getByRole("button", { name: "Stereo: wide" });
      expect(wide).toHaveAttribute("aria-pressed", "true");
      expect(wide.querySelector("svg.icon")).not.toBeNull();
      fireEvent.click(wide);
      fireEvent.click(screen.getByRole("button", { name: "Stereo: narrow" }));
      expect(screen.getByRole("button", { name: "Mono sound" })).toHaveAttribute("aria-pressed", "false");
      expect(JSON.parse(window.localStorage.getItem("scorch.sound") ?? "{}")).toMatchObject({ stereo: "mono" });
    });

    it("cannot be changed while the effects are off: it is of them", () => {
      setSound({ effects: false });
      render(<SystemMenu />);
      fireEvent.click(screen.getByRole("button", { name: "Menu" }));
      expect(screen.getByRole("button", { name: "Stereo: narrow" })).toBeDisabled();
    });
  });

  it("has the switch of the day and the night look, which the bar of a round has no room for", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
    render(<SystemMenu compact />);
    fireEvent.click(screen.getByRole("button", { name: "System menu" }));
    const menu = screen.getByRole("dialog", { name: "System menu" });
    fireEvent.click(within(menu).getByRole("button", { name: "Look: Day or night as the device" }));
    expect(within(menu).getByRole("button", { name: "Look: Day" })).toHaveTextContent("Look: day");
    vi.unstubAllGlobals();
  });

  it("sets the volume of this device, or on the remote control of a cast the volume of the TV", () => {
    setSound({ volume: "desktop", castVolume: "tv" });
    const { unmount } = render(<SystemMenu />);
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    let volume = within(screen.getByRole("dialog", { name: "System menu" })).getByRole("group", { name: "Volume" });
    expect(within(volume).getByRole("button", { name: "Desktop" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(volume).getByRole("button", { name: "Loud" }));
    expect(soundSettings()).toMatchObject({ volume: "loud", castVolume: "tv" });
    unmount();

    render(<SystemMenu volumeOf="castVolume" />);
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    volume = within(screen.getByRole("dialog", { name: "System menu" })).getByRole("group", { name: "Volume" });
    expect(within(volume).getByRole("button", { name: "TV" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(volume).getByRole("button", { name: "Quiet" }));
    expect(soundSettings()).toMatchObject({ volume: "loud", castVolume: "quiet" });
    setSound({ volume: "desktop", castVolume: "tv" });
  });
});
