import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { defaultSettings } from "../../shared/protocol";
import LobbySettings from "./LobbySettings";
import { describeSettings } from "./SettingsSummary";

/** Opens a group of the settings: one group is shown at a time, under its tab. */
const openGroup = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));

describe("the size of the explosions in the settings", () => {
  afterEach(cleanup);

  it("is chosen among Normal, Medium and Large, as the Scale of the original", () => {
    const settings = defaultSettings();
    const change = vi.fn();
    render(<LobbySettings settings={settings} players={1} current={() => settings} change={change} />);
    openGroup("Weapons");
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

describe("a page of the settings", () => {
  afterEach(cleanup);

  it("opens at its top, and stays where it is when a setting on it is changed (#365)", () => {
    const settings = defaultSettings();
    const page = (slope: number) => {
      const now = { ...settings, slope };
      return <LobbySettings settings={now} players={1} current={() => now} change={vi.fn()} />;
    };
    const { rerender } = render(page(20));
    openGroup("Landscape");
    screen.getByRole("tabpanel").scrollTop = 180;
    rerender(page(30));
    expect(screen.getByRole("tabpanel").scrollTop).toBe(180);
    openGroup("Game");
    expect(screen.getByRole("tabpanel").scrollTop).toBe(0);
  });
});

describe("the land in the settings", () => {
  afterEach(cleanup);

  it("has Bumpiness and Slope at 20 and Flatten Peaks and Random Land off at first, as the original", () => {
    const settings = defaultSettings();
    const change = vi.fn();
    render(<LobbySettings settings={settings} players={1} current={() => settings} change={change} />);
    openGroup("Landscape");
    expect(screen.getByLabelText("Bumpiness", { selector: "output" })).toHaveTextContent("20");
    expect(screen.getByLabelText("Slope", { selector: "output" })).toHaveTextContent("20");
    fireEvent.click(screen.getByRole("button", { name: "More bumpy" }));
    expect(change).toHaveBeenCalledWith({ bumpiness: 30 });
    fireEvent.click(screen.getByRole("button", { name: "Less slope" }));
    expect(change).toHaveBeenCalledWith({ slope: 10 });
    const flatten = screen.getByRole("group", { name: "Flatten peaks" });
    expect(within(flatten).getByRole("button", { name: "Off" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(flatten).getByRole("button", { name: "On" }));
    expect(change).toHaveBeenCalledWith({ flattenPeaks: true });
    fireEvent.click(within(screen.getByRole("group", { name: "Random land" })).getByRole("button", { name: "On" }));
    expect(change).toHaveBeenCalledWith({ randomLand: true });
  });

  it("goes from 0 to 100", () => {
    const settings = { ...defaultSettings(), bumpiness: 0, slope: 100 };
    render(<LobbySettings settings={settings} players={1} current={() => settings} change={vi.fn()} />);
    openGroup("Landscape");
    expect(screen.getByRole("button", { name: "Less bumpy" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "More slope" })).toBeDisabled();
  });

  it("is drawn for each round with Random Land, and the other three cannot be changed then", () => {
    const settings = { ...defaultSettings(), randomLand: true };
    render(<LobbySettings settings={settings} players={1} current={() => settings} change={vi.fn()} />);
    openGroup("Landscape");
    expect(screen.getByLabelText("Bumpiness", { selector: "output" })).toHaveTextContent("Random");
    for (const name of ["Less bumpy", "More bumpy", "Less slope", "More slope"])
      expect(screen.getByRole("button", { name })).toBeDisabled();
    const flatten = screen.getByRole("group", { name: "Flatten peaks" });
    expect(within(flatten).getByRole("button", { name: "On" })).toBeDisabled();
  });

  it("is told among the settings of a game only when it is not as at first", () => {
    expect(describeSettings(defaultSettings()).join()).not.toMatch(/bumpiness|slope|peaks|land/);
    expect(describeSettings({ ...defaultSettings(), bumpiness: 50, slope: 0, flattenPeaks: true })).toEqual(
      expect.arrayContaining(["bumpiness 50", "slope 0", "flattened peaks"])
    );
    const random = describeSettings({ ...defaultSettings(), randomLand: true, bumpiness: 50 });
    expect(random).toContain("random land");
    expect(random.join()).not.toContain("bumpiness");
  });
});

describe("the scanned mountains in the settings", () => {
  afterEach(cleanup);

  it("are there 20 % of the time at first, as in the original, from 0 to 100 %, and told when not so", () => {
    const settings = defaultSettings();
    const change = vi.fn();
    render(<LobbySettings settings={settings} players={1} current={() => settings} change={change} />);
    openGroup("Landscape");
    expect(screen.getByLabelText("Scanned mountains", { selector: "output" })).toHaveTextContent("20 %");
    fireEvent.click(screen.getByRole("button", { name: "More scanned mountains" }));
    expect(change).toHaveBeenCalledWith({ scannedMountains: 30 });
    fireEvent.click(screen.getByRole("button", { name: "Fewer scanned mountains" }));
    expect(change).toHaveBeenCalledWith({ scannedMountains: 10 });
    expect(describeSettings(settings).join()).not.toContain("mountains");
    expect(describeSettings({ ...settings, scannedMountains: 0 })).toContain("scanned mountains 0 % of the time");
  });
});

describe("the walls in the settings", () => {
  afterEach(cleanup);

  it("are chosen among all the walls of the original", () => {
    const settings = defaultSettings();
    const change = vi.fn();
    render(<LobbySettings settings={settings} players={1} current={() => settings} change={change} />);
    openGroup("Physics");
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
    openGroup("Physics");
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

describe("the gravity in the settings", () => {
  afterEach(cleanup);

  it("goes from 0.05 to 10 as in the original, 0.2 at first, and is told only when it is not that", () => {
    const settings = defaultSettings();
    const change = vi.fn();
    const { rerender } = render(
      <LobbySettings settings={settings} players={1} current={() => settings} change={change} />
    );
    openGroup("Physics");
    expect(screen.getByLabelText("Gravity")).toHaveTextContent("0.2");
    fireEvent.click(screen.getByRole("button", { name: "More gravity" }));
    expect(change).toHaveBeenLastCalledWith({ gravity: 0.3 });
    fireEvent.click(screen.getByRole("button", { name: "Less gravity" }));
    expect(change).toHaveBeenLastCalledWith({ gravity: 0.1 });
    const least = { ...settings, gravity: 0.05 };
    rerender(<LobbySettings settings={least} players={1} current={() => least} change={change} />);
    expect(screen.getByRole("button", { name: "Less gravity" })).toBeDisabled();
    const most = { ...settings, gravity: 10 };
    rerender(<LobbySettings settings={most} players={1} current={() => most} change={change} />);
    expect(screen.getByRole("button", { name: "More gravity" })).toBeDisabled();
    expect(describeSettings(settings).join()).not.toContain("gravity");
    expect(describeSettings(most)).toContain("gravity 10");
  });
});

describe("tunneling in the settings", () => {
  afterEach(cleanup);

  it("is turned off without changing anything else", () => {
    const settings = { ...defaultSettings(), viscosity: 5 };
    const change = vi.fn();
    render(<LobbySettings settings={settings} players={1} current={() => settings} change={change} />);
    openGroup("Weapons");
    fireEvent.click(within(screen.getByRole("group", { name: "Tunneling" })).getByRole("button", { name: "Off" }));
    expect(change).toHaveBeenCalledWith({ tunnelling: false });
  });
});

describe("how far the borders extend in the settings", () => {
  afterEach(cleanup);

  it("goes from 0 to 10000 as in the original, 75 at first, and is told only when it is not that", () => {
    const settings = defaultSettings();
    const change = vi.fn();
    const { rerender } = render(
      <LobbySettings settings={settings} players={1} current={() => settings} change={change} />
    );
    openGroup("Physics");
    expect(screen.getByLabelText("Borders extend")).toHaveTextContent("75");
    fireEvent.click(screen.getByRole("button", { name: "Borders extend more" }));
    expect(change).toHaveBeenLastCalledWith({ borders: 150 });
    fireEvent.click(screen.getByRole("button", { name: "Borders extend less" }));
    expect(change).toHaveBeenLastCalledWith({ borders: 25 });
    const none = { ...settings, borders: 0 };
    rerender(<LobbySettings settings={none} players={1} current={() => none} change={change} />);
    expect(screen.getByRole("button", { name: "Borders extend less" })).toBeDisabled();
    const most = { ...settings, borders: 10000 };
    rerender(<LobbySettings settings={most} players={1} current={() => most} change={change} />);
    expect(screen.getByRole("button", { name: "Borders extend more" })).toBeDisabled();
    expect(describeSettings(settings).join()).not.toContain("borders");
    expect(describeSettings(none)).toContain("borders extend 0");
  });
});

describe("the play order in the settings", () => {
  afterEach(cleanup);

  it("is chosen among those of the original in the classic mode, and is not there in the live mode", () => {
    const settings = defaultSettings();
    const change = vi.fn();
    const { rerender } = render(
      <LobbySettings settings={settings} players={1} current={() => settings} change={change} />
    );
    openGroup("Play options");
    const group = screen.getByRole("group", { name: "Play order" });
    expect(
      within(group)
        .getAllByRole("button")
        .map((button) => button.textContent)
    ).toEqual(["Random", "Losers first", "Winners first", "Round robin"]);
    expect(within(group).getByRole("button", { name: "Random" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(group).getByRole("button", { name: "Losers first" }));
    expect(change).toHaveBeenCalledWith({ playOrder: "losers-first" });
    const live = { ...settings, turns: "live" as const, playOrder: "round-robin" as const };
    rerender(<LobbySettings settings={live} players={1} current={() => live} change={change} />);
    expect(screen.queryByRole("group", { name: "Play order" })).toBeNull();
    expect(describeSettings(settings).join()).not.toContain("play order");
    expect(describeSettings({ ...settings, playOrder: "round-robin" })).toContain("play order: round-robin");
    expect(describeSettings(live).join()).not.toContain("play order");
  });

  it("offers the synchronous mode beside the classic and the live mode, and tells what it is", () => {
    const settings = defaultSettings();
    const change = vi.fn();
    const { rerender } = render(
      <LobbySettings settings={settings} players={1} current={() => settings} change={change} />
    );
    openGroup("Play options");
    const group = screen.getByRole("group", { name: "Turns" });
    expect(
      within(group)
        .getAllByRole("button")
        .map((button) => button.textContent)
    ).toEqual(["Classic", "Live", "Synchronous"]);
    fireEvent.click(within(group).getByRole("button", { name: "Synchronous" }));
    expect(change).toHaveBeenCalledWith({ turns: "synchronous" });

    const synchronous = { ...settings, turns: "synchronous" as const };
    rerender(<LobbySettings settings={synchronous} players={1} current={() => synchronous} change={change} />);
    expect(within(group).getByRole("button", { name: "Synchronous" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/^Synchronous: everyone sets a shot/)).toBeInTheDocument();
    // The order of the turns is of the classic mode only
    expect(screen.queryByRole("group", { name: "Play order" })).toBeNull();
    expect(describeSettings(synchronous)[0]).toBe("Synchronous");
  });
});

describe("the sky, the bomb icon and the useless items in the settings", () => {
  afterEach(cleanup);

  it("chooses the sky among those of the original, Random at first, and Black among them", () => {
    const settings = defaultSettings();
    const change = vi.fn();
    render(<LobbySettings settings={settings} players={1} current={() => settings} change={change} />);
    openGroup("Landscape");
    const group = screen.getByRole("group", { name: "Sky" });
    expect(
      within(group)
        .getAllByRole("button")
        .map((button) => button.textContent)
    ).toEqual(["Random", "Plain", "Stormy", "Stars", "Shaded", "Sunset", "Cavern", "Black"]);
    expect(within(group).getByRole("button", { name: "Random" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(group).getByRole("button", { name: "Black" }));
    expect(change).toHaveBeenCalledWith({ sky: "black" });
  });

  it("has Hostile Environment on, the Bomb Icon Big and the Useless Items hidden at first, as the original", () => {
    const settings = defaultSettings();
    const change = vi.fn();
    render(<LobbySettings settings={settings} players={1} current={() => settings} change={change} />);
    openGroup("Landscape");
    const hostile = screen.getByRole("group", { name: "Hostile environment" });
    expect(within(hostile).getByRole("button", { name: "On" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(hostile).getByRole("button", { name: "Off" }));
    expect(change).toHaveBeenCalledWith({ hostile: false });
    openGroup("Weapons");
    const icon = screen.getByRole("group", { name: "Bomb icon" });
    expect(within(icon).getByRole("button", { name: "Big" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(icon).getByRole("button", { name: "Invisible" }));
    expect(change).toHaveBeenCalledWith({ bombIcon: "invisible" });
    const useless = screen.getByRole("group", { name: "Useless items" });
    expect(within(useless).getByRole("button", { name: "Hidden" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(useless).getByRole("button", { name: "Sold" }));
    expect(change).toHaveBeenCalledWith({ uselessItems: true });
  });

  it("has Free Market, which is off at first as in the original", () => {
    const settings = defaultSettings();
    const change = vi.fn();
    render(<LobbySettings settings={settings} players={1} current={() => settings} change={change} />);
    openGroup("Economics");
    const market = screen.getByRole("group", { name: "Free market" });
    expect(within(market).getByRole("button", { name: "Off" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(market).getByRole("button", { name: "On" }));
    expect(change).toHaveBeenCalledWith({ freeMarket: true });
    expect(describeSettings(settings).join()).not.toContain("market");
    expect(describeSettings({ ...settings, freeMarket: true })).toContain("free market");
  });

  it("has the size of the field, which is large at first and told among the settings only when it is not", () => {
    const settings = defaultSettings();
    const change = vi.fn();
    render(<LobbySettings settings={settings} players={1} current={() => settings} change={change} />);
    openGroup("Landscape");
    const field = screen.getByRole("group", { name: "Field" });
    expect(within(field).getByRole("button", { name: "Large" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(field).getByRole("button", { name: "Small" }));
    expect(change).toHaveBeenCalledWith({ fieldSize: "small" });
    expect(describeSettings(settings).join()).not.toContain("field");
    expect(describeSettings({ ...settings, fieldSize: "huge" })).toContain("huge field");
  });

  it("tells them among the settings of a game only when they are not as at first", () => {
    const told = describeSettings(defaultSettings()).join();
    for (const word of ["sky", "skies", "shots", "useless"]) expect(told).not.toContain(word);
    expect(describeSettings({ ...defaultSettings(), sky: "black" })).toContain("black sky");
    expect(describeSettings({ ...defaultSettings(), hostile: false })).toContain("harmless skies");
    expect(describeSettings({ ...defaultSettings(), bombIcon: "invisible" })).toContain("invisible shots");
    expect(describeSettings({ ...defaultSettings(), uselessItems: true })).toContain("useless items sold");
  });
});

describe("Extra Dirt in the settings", () => {
  afterEach(cleanup);

  it("is off at first, as in the original, and is turned on", () => {
    const settings = defaultSettings();
    const change = vi.fn();
    render(<LobbySettings settings={settings} players={1} current={() => settings} change={change} />);
    openGroup("Weapons");
    const group = screen.getByRole("group", { name: "Extra dirt" });
    expect(within(group).getByRole("button", { name: "Off" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(group).getByRole("button", { name: "On" }));
    expect(change).toHaveBeenCalledWith({ extraDirt: true });
  });

  it("is told among the settings of a game only when it is on", () => {
    expect(describeSettings(defaultSettings()).join()).not.toContain("dirt");
    expect(describeSettings({ ...defaultSettings(), extraDirt: true })).toContain("extra dirt");
  });
});

describe("the Talking Tanks in the settings", () => {
  afterEach(cleanup);

  const names = () =>
    within(screen.getByRole("group", { name: "Talking tanks" }))
      .getAllByRole("button")
      .map((button) => button.textContent);

  it("are not among the settings where there are no computer players, not even once set", () => {
    const settings = { ...defaultSettings(), talkingTanks: "all" as const };
    render(<LobbySettings settings={settings} players={1} current={() => settings} change={vi.fn()} />);
    openGroup("Play options");
    expect(screen.queryByRole("group", { name: "Talking tanks" })).toBeNull();
    expect(screen.queryByText("Talk probability")).toBeNull();
  });

  it("are Off, Computers or All in single player, as in the original, and off at first there too", () => {
    const settings = defaultSettings();
    const change = vi.fn();
    render(<LobbySettings settings={settings} players={1} current={() => settings} change={change} solo />);
    openGroup("Play options");
    const group = screen.getByRole("group", { name: "Talking tanks" });
    expect(names()).toEqual(["Off", "Computers", "All"]);
    expect(within(group).getByRole("button", { name: "Off" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(group).getByRole("button", { name: "Computers" }));
    expect(change).toHaveBeenCalledWith({ talkingTanks: "computers" });
  });

  it("have a Talk Probability from 0 to 100 once they talk, 100 at first", () => {
    const settings = defaultSettings();
    const change = vi.fn();
    const { rerender } = render(
      <LobbySettings settings={settings} players={1} current={() => settings} change={change} solo />
    );
    openGroup("Play options");
    // Nothing to set while no tank talks
    expect(screen.queryByRole("button", { name: "Tanks talk less often" })).not.toBeInTheDocument();
    const talking = { ...settings, talkingTanks: "all" as const };
    rerender(<LobbySettings settings={talking} players={1} current={() => talking} change={change} solo />);
    expect(screen.getByText("100 %")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tanks talk more often" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Tanks talk less often" }));
    expect(change).toHaveBeenCalledWith({ talkProbability: 90 });
    const silent = { ...talking, talkProbability: 0 };
    rerender(<LobbySettings settings={silent} players={1} current={() => silent} change={change} solo />);
    expect(screen.getByRole("button", { name: "Tanks talk less often" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Tanks talk more often" }));
    expect(change).toHaveBeenCalledWith({ talkProbability: 10 });
  });

  it("are never told among the settings of a game that people join, where they do nothing", () => {
    for (const talkingTanks of ["off", "computers", "all"] as const)
      expect(describeSettings({ ...defaultSettings(), talkingTanks }).join()).not.toContain("talking");
  });
});

describe("the teams in the settings", () => {
  afterEach(cleanup);

  it("are chosen among the modes of the original, None first, and each is told in a line", () => {
    const settings = defaultSettings();
    const change = vi.fn();
    const { rerender } = render(
      <LobbySettings settings={settings} players={1} current={() => settings} change={change} />
    );
    openGroup("Play options");
    const group = screen.getByRole("group", { name: "Teams" });
    expect(
      within(group)
        .getAllByRole("button")
        .map((button) => button.textContent)
    ).toEqual(["None", "Standard", "Corporate", "Vicious"]);
    expect(within(group).getByRole("button", { name: "None" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText(/a team has one bank account/)).toBeNull();
    fireEvent.click(within(group).getByRole("button", { name: "Corporate" }));
    expect(change).toHaveBeenCalledWith({ teams: "corporate" });
    const corporate = { ...settings, teams: "corporate" as const };
    rerender(<LobbySettings settings={corporate} players={1} current={() => corporate} change={change} />);
    expect(screen.getByText(/a team has one bank account/)).toBeInTheDocument();
  });

  it("are told among the settings of a game only when there are teams", () => {
    expect(describeSettings(defaultSettings()).join()).not.toContain("teams");
    expect(describeSettings({ ...defaultSettings(), teams: "vicious" })).toContain("vicious teams");
  });
});

describe("the groups of the settings", () => {
  afterEach(cleanup);

  const shown = () =>
    [...screen.getByRole("tabpanel").querySelectorAll(":scope > .stepper > span:first-child")].map(
      (label) => label.textContent
    );

  it("are the menus of the original, in its order, with the settings in the order of each menu", () => {
    const settings = { ...defaultSettings(), talkingTanks: "all" as const };
    render(<LobbySettings settings={settings} players={1} current={() => settings} change={vi.fn()} />);
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Game",
      "Economics",
      "Physics",
      "Landscape",
      "Play options",
      "Weapons"
    ]);
    // The main menu of the original is first
    expect(screen.getByRole("tab", { name: "Game" })).toHaveAttribute("aria-selected", "true");
    expect(shown()).toEqual(["Players at most", "Rounds"]);
    openGroup("Economics");
    expect(screen.getByRole("tab", { name: "Economics" })).toHaveAttribute("aria-selected", "true");
    expect(shown()).toEqual(["Interest", "Cash at start", "Free market", "Scoring"]);
    openGroup("Physics");
    expect(shown()).toEqual(["Air viscosity", "Gravity", "Suspend dirt", "Borders extend", "Walls"]);
    // The size of the field is our own, first of the land
    openGroup("Landscape");
    expect(shown()).toEqual([
      "Field",
      "Sky",
      "Wind at most",
      "Changing wind",
      "Hostile environment",
      "Bumpiness",
      "Slope",
      "Flatten peaks",
      "Random land",
      "Scanned mountains"
    ]);
    openGroup("Play options");
    // Talking Tanks is of single player only
    expect(shown()).toEqual(["Turns", "Teams", "Play order"]);
    openGroup("Weapons");
    expect(shown()).toEqual([
      "Arms level",
      "Bomb icon",
      "Tunneling",
      "Explosions",
      "Trace paths",
      "Extra dirt",
      "Useless items"
    ]);
  });

  it("have the settings of the page where the original has their kind", () => {
    const settings = defaultSettings();
    render(
      <LobbySettings
        settings={settings}
        players={1}
        current={() => settings}
        change={vi.fn()}
        solo
        game={
          <div className="stepper">
            <span>Computer players</span>
          </div>
        }
        economics={
          <div className="stepper">
            <span>Computers buy</span>
          </div>
        }
        playOptions={
          <div className="stepper">
            <span>Fast computers</span>
          </div>
        }
      />
    );
    expect(shown()).toEqual(["Computer opponents", "Computer players", "Rounds"]);
    openGroup("Economics");
    expect(shown()).toEqual(["Interest", "Cash at start", "Computers buy", "Free market", "Scoring"]);
    openGroup("Play options");
    expect(shown()).toEqual(["Turns", "Teams", "Play order", "Fast computers", "Talking tanks"]);
  });
});
