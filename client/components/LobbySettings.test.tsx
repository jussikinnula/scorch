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
