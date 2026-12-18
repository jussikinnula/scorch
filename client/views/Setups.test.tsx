import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { ClientMessage, defaultSettings, ServerMessage } from "../../shared/protocol";
import { Api } from "../hooks/useApiConnection";
import { loadLastSetup, loadPresets, saveLastSetup, savePreset } from "../setups";
import HotseatSetup from "./HotseatSetup";
import NewGame from "./NewGame";
import Solo from "./Solo";

/** An API that keeps what is sent, and lets the test answer as the server. */
function fakeApi() {
  const listeners = new Set<(message: ServerMessage) => void>();
  const sent: ClientMessage[] = [];
  const api: Api = {
    connected: true,
    mismatch: null,
    send: (message) => {
      sent.push(message);
      return true;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
  const answer = (message: ServerMessage) => act(() => listeners.forEach((listener) => listener(message)));
  return { api, sent, answer };
}

const rounds = () => screen.getByLabelText("Rounds").textContent;
const presetMenu = () => screen.getByRole<HTMLSelectElement>("combobox", { name: "Preset" });

describe("the settings of a new game that are remembered (#412)", () => {
  afterEach(() => {
    cleanup();
    window.location.hash = "";
  });

  it("are those of the last online game created, and stay out of the other setups", () => {
    const { api, sent, answer } = fakeApi();
    render(<NewGame api={api} />);
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Dee" } });
    fireEvent.click(screen.getByRole("button", { name: "More rounds" }));
    // Nothing is remembered before the game is created
    expect(loadLastSetup("online", defaultSettings())).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Start an online game" }));
    expect(sent).toMatchObject([{ type: "create", settings: { rounds: defaultSettings().rounds + 1 } }]);
    answer({ type: "joined", room: "abc", playerKey: "key", id: 0 });
    cleanup();

    const stored = window.localStorage.getItem("scorch.setup.online")!;
    expect(stored).not.toContain("key");
    expect(stored).not.toContain("Dee");
    expect(stored).not.toContain("abc");

    render(<NewGame api={fakeApi().api} />);
    expect(rounds()).toBe(String(defaultSettings().rounds + 1));
    cleanup();
    render(<HotseatSetup api={fakeApi().api} />);
    expect(rounds()).toBe(String(defaultSettings().rounds));
    cleanup();
    render(<Solo />);
    expect(rounds()).toBe("3");
  });

  it("are given to a new hotseat room, where they differ from those of a new room", () => {
    saveLastSetup("hotseat", { settings: { ...defaultSettings(), rounds: 2, walls: "rubber" }, preset: null });
    const { api, sent, answer } = fakeApi();
    render(<HotseatSetup api={api} />);
    expect(rounds()).toBe("2");
    fireEvent.click(screen.getByRole("button", { name: "Open the game" }));
    answer({ type: "created", room: "abc", hostKey: "host" } as ServerMessage);
    // The room is made with the settings of the server, and the screen changes them before anyone can join
    const made = { ...defaultSettings(), maxWind: 123 };
    answer({ type: "room", state: { room: "abc", settings: made } } as ServerMessage);
    expect(sent.at(-1)).toEqual({ type: "settings", settings: { ...made, rounds: 2, walls: "rubber" } });
    expect(loadLastSetup("hotseat", defaultSettings())?.settings).toMatchObject({ rounds: 2, walls: "rubber" });
  });

  it("are those of the last single player game, its opponents and all", () => {
    render(<Solo />);
    fireEvent.click(screen.getByRole("button", { name: "More rounds" }));
    fireEvent.change(screen.getByLabelText("Computer 2"), { target: { value: "cyborg" } });
    fireEvent.click(screen.getByRole("tab", { name: "Economics" }));
    fireEvent.click(within(screen.getByRole("group", { name: "Computers buy" })).getByRole("button", { name: "Off" }));
    fireEvent.click(screen.getByRole("button", { name: "Start single player" }));
    cleanup();

    render(<Solo />);
    expect(rounds()).toBe("4");
    expect(screen.getByLabelText("Computer 1")).toHaveValue("moron");
    expect(screen.getByLabelText("Computer 2")).toHaveValue("cyborg");
    fireEvent.click(screen.getByRole("tab", { name: "Economics" }));
    expect(
      within(screen.getByRole("group", { name: "Computers buy" })).getByRole("button", { name: "Off" })
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("are the defaults when what was stored is broken", () => {
    window.localStorage.setItem("scorch.setup.solo", JSON.stringify({ version: 1, settings: { rounds: "many" } }));
    window.localStorage.setItem("scorch.presets", "{");
    render(<Solo />);
    expect(rounds()).toBe("3");
    expect(screen.getByLabelText("Computer 1")).toHaveValue("moron");
    expect([...presetMenu().options].map((option) => option.textContent)).toEqual(["None"]);
  });
});

describe("the presets of a setup page (#412)", () => {
  afterEach(cleanup);

  it("are saved, chosen, renamed, deleted, and the defaults come back", () => {
    render(<Solo />);
    fireEvent.click(screen.getByRole("button", { name: "More rounds" }));
    fireEvent.change(screen.getByLabelText("Computer 1"), { target: { value: "spoiler" } });
    fireEvent.click(screen.getByRole("button", { name: "Save as preset" }));
    fireEvent.change(screen.getByLabelText("Name of the preset"), { target: { value: "Long war" } });
    // Enter saves the name, and does not start the game
    fireEvent.keyDown(screen.getByLabelText("Name of the preset"), { key: "Enter" });
    expect(screen.getByRole("button", { name: "Start single player" })).toBeInTheDocument();
    expect(presetMenu().selectedOptions[0].textContent).toBe("Long war");

    // A change shows that the page is no longer as the preset, and the preset stays as it was
    fireEvent.click(screen.getByRole("button", { name: "More rounds" }));
    expect(presetMenu().selectedOptions[0].textContent).toBe("Long war (changed)");
    expect(loadPresets(defaultSettings())[0].settings.rounds).toBe(4);

    // Defaults bring back the defaults of single player, with no preset chosen
    fireEvent.click(screen.getByRole("button", { name: "Defaults" }));
    expect(rounds()).toBe("3");
    expect(screen.getByLabelText("Computer 1")).toHaveValue("moron");
    expect(presetMenu()).toHaveValue("");

    // Choosing the preset puts it on the page, opponents and all
    fireEvent.change(presetMenu(), { target: { value: presetMenu().options[1].value } });
    expect(rounds()).toBe("4");
    expect(screen.getByLabelText("Computer 1")).toHaveValue("spoiler");

    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    fireEvent.change(screen.getByLabelText("New name of the preset"), { target: { value: "Longer war" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Rename" })[1]);
    expect(presetMenu().selectedOptions[0].textContent).toBe("Longer war");
    expect(loadPresets(defaultSettings()).map((preset) => preset.name)).toEqual(["Longer war"]);

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(screen.getByText("Delete the preset Longer war?")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Delete" })[1]);
    expect(loadPresets(defaultSettings())).toEqual([]);
    expect(presetMenu()).toHaveValue("");
    // The page keeps the settings it had
    expect(rounds()).toBe("4");
  });

  it("saved in another way to play leave the opponents of single player as they are", () => {
    savePreset("Hotseat night", { settings: { ...defaultSettings(), rounds: 7 } }, defaultSettings());
    render(<Solo />);
    fireEvent.change(screen.getByLabelText("Computer 1"), { target: { value: "cyborg" } });
    fireEvent.change(presetMenu(), { target: { value: presetMenu().options[1].value } });
    expect(rounds()).toBe("7");
    expect(screen.getByLabelText("Computer 1")).toHaveValue("cyborg");
  });

  it("are the same on the page of an online game, and are sent only when the game is created", () => {
    savePreset("Bouncy", { settings: { ...defaultSettings(), walls: "rubber", rounds: 2 } }, defaultSettings());
    const { api, sent } = fakeApi();
    render(<NewGame api={api} />);
    fireEvent.change(presetMenu(), { target: { value: presetMenu().options[1].value } });
    expect(rounds()).toBe("2");
    // The preset can still be changed before the game is created
    fireEvent.click(screen.getByRole("button", { name: "More rounds" }));
    expect(sent).toEqual([]);
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Dee" } });
    fireEvent.click(screen.getByRole("button", { name: "Start an online game" }));
    expect(sent).toMatchObject([{ type: "create", settings: { walls: "rubber", rounds: 3 } }]);
  });

  it("tell when a name is missing or taken", () => {
    savePreset("Taken", { settings: defaultSettings() }, defaultSettings());
    savePreset("Mine", { settings: defaultSettings() }, defaultSettings());
    render(<HotseatSetup api={fakeApi().api} />);
    fireEvent.click(screen.getByRole("button", { name: "Save as preset" }));
    fireEvent.click(within(screen.getByRole("group", { name: "Presets" })).getAllByRole("button", { name: "Save" })[0]);
    expect(screen.getByRole("alert")).toHaveTextContent("A preset needs a name.");
    fireEvent.change(presetMenu(), { target: { value: presetMenu().options[2].value } });
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    fireEvent.change(screen.getByLabelText("New name of the preset"), { target: { value: "taken" } });
    fireEvent.keyDown(screen.getByLabelText("New name of the preset"), { key: "Enter" });
    expect(screen.getByRole("alert")).toHaveTextContent("Another preset has that name already.");
  });
});
