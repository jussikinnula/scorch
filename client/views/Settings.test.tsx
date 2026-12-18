// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import SystemMenu from "../components/SystemMenu";
import { setQualityChoice } from "../quality";
import { setSound, soundSettings } from "../sound/sound";
import Settings from "./Settings";

describe("the settings of the front page", () => {
  beforeEach(() => {
    setSound({ music: true, effects: true, volume: "desktop" });
    setQualityChoice("auto");
  });
  afterEach(() => {
    cleanup();
    setQualityChoice("auto");
  });

  it("are those of the System menu of a game, over the same stored values", () => {
    render(
      <>
        <Settings />
        <SystemMenu />
      </>
    );
    const page = screen.getByRole("region", { name: "Settings" });
    fireEvent.click(within(page).getByRole("button", { name: "Music on" }));
    fireEvent.click(within(page).getByRole("button", { name: "Quiet" }));
    fireEvent.click(within(page).getByRole("button", { name: /^Graphics: Auto/ }));
    expect(soundSettings()).toMatchObject({ music: false, volume: "quiet" });

    // The System menu of a game shows what was chosen on the page
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    const menu = screen.getByRole("dialog", { name: "System menu" });
    expect(within(menu).getByRole("button", { name: "Music off" })).toHaveAttribute("aria-pressed", "false");
    expect(within(menu).getByRole("button", { name: "Quiet" })).toHaveAttribute("aria-pressed", "true");
    expect(within(menu).getByRole("button", { name: "Graphics: Performance" })).toBeInTheDocument();

    // And the page what is chosen in the menu
    fireEvent.click(within(menu).getByRole("button", { name: "Effects on" }));
    expect(within(page).getByRole("button", { name: "Effects off" })).toHaveAttribute("aria-pressed", "false");
  });

  it("have the way back to the front page", () => {
    render(<Settings />);
    expect(screen.getByRole("link", { name: "Back to the front page" })).toHaveAttribute("href", "#/");
  });
});
