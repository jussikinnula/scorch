import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { defaultSettings } from "../../shared/protocol";
import LobbySettings from "./LobbySettings";
import { describeSettings } from "./SettingsSummary";

describe("the size of the explosions in the settings", () => {
  afterEach(cleanup);

  it("is chosen among Normal, Medium and Large, as the Scale of the original", () => {
    const settings = defaultSettings();
    const change = vi.fn();
    render(<LobbySettings settings={settings} players={1} current={() => settings} change={change} />);
    const group = screen.getByRole("group", { name: "Explosions" });
    expect(within(group).getByRole("button", { name: "Normal" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(group).getByRole("button", { name: "Large" }));
    expect(change).toHaveBeenCalledWith({ scale: "large" });
  });

  it("is told among the settings of a game only when it is not Normal", () => {
    expect(describeSettings(defaultSettings()).join()).not.toContain("explosions");
    expect(describeSettings({ ...defaultSettings(), scale: "medium" })).toContain("medium explosions");
  });
});

describe("the walls in the settings", () => {
  afterEach(cleanup);

  it("are chosen among all the walls of the original", () => {
    const settings = defaultSettings();
    const change = vi.fn();
    render(<LobbySettings settings={settings} players={1} current={() => settings} change={change} />);
    const group = screen.getByRole("group", { name: "Walls" });
    expect(
      within(group)
        .getAllByRole("button")
        .map((button) => button.textContent)
    ).toEqual(["None", "Concrete", "Padded", "Rubber", "Spring", "Wraparound", "Random", "Erratic"]);
    fireEvent.click(within(group).getByRole("button", { name: "Erratic" }));
    expect(change).toHaveBeenCalledWith({ walls: "erratic" });
  });
});

describe("the air viscosity in the settings", () => {
  afterEach(cleanup);

  it("goes from 0 to 20 a step at a time, as in the original, and is told only when the air is viscous", () => {
    const settings = defaultSettings();
    const change = vi.fn();
    const { rerender } = render(
      <LobbySettings settings={settings} players={1} current={() => settings} change={change} />
    );
    expect(screen.getByRole("button", { name: "Thinner air" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Thicker air" }));
    expect(change).toHaveBeenCalledWith({ viscosity: 1 });
    const thick = { ...settings, viscosity: 20 };
    rerender(<LobbySettings settings={thick} players={1} current={() => thick} change={change} />);
    expect(screen.getByRole("button", { name: "Thicker air" })).toBeDisabled();
    expect(describeSettings(settings).join()).not.toContain("viscosity");
    expect(describeSettings(thick)).toContain("air viscosity 20");
  });
});
