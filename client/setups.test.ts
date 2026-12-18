import { afterEach, describe, expect, it, vi } from "vitest";

import { defaultSettings, RoomSettings } from "../shared/protocol";
import {
  deletePreset,
  loadLastSetup,
  loadPresets,
  MAX_PRESET_NAME,
  MAX_PRESETS,
  renamePreset,
  restoreSettings,
  sameSetup,
  saveLastSetup,
  savePreset,
  STORAGE_VERSION
} from "./setups";

const defaults = defaultSettings();
const changed: RoomSettings = { ...defaults, rounds: 3, walls: "rubber", cash: 50000, freeMarket: true };

describe("the settings that are restored", () => {
  it("are the defaults for what is not an object", () => {
    for (const stored of [null, undefined, 3, "rounds", []])
      expect(restoreSettings(stored, defaults)).toEqual(defaults);
  });

  it("take each valid setting, and the default for one that is missing or not valid", () => {
    const stored = { ...changed, maxPlayers: 99, walls: "glass", interest: "5", gravity: undefined };
    Reflect.deleteProperty(stored, "scale");
    expect(restoreSettings(stored, defaults)).toEqual({ ...changed, maxPlayers: defaults.maxPlayers, walls: "none" });
  });

  it("leave out what is no longer a setting", () => {
    const restored = restoreSettings({ ...changed, playerKey: "secret", oldSetting: true }, defaults);
    expect(restored).toEqual(changed);
    expect(Object.keys(restored)).toEqual(Object.keys(defaults));
  });

  it("are compared by their settings alone", () => {
    expect(sameSetup({ settings: changed }, { settings: { ...changed } })).toBe(true);
    expect(sameSetup({ settings: changed }, { settings: defaults })).toBe(false);
    // What single player adds counts only when both have it
    expect(sameSetup({ settings: changed, solo: { a: 1 } }, { settings: changed })).toBe(true);
    expect(sameSetup({ settings: changed, solo: { a: 1 } }, { settings: changed, solo: { a: 2 } })).toBe(false);
  });
});

describe("the last setup", () => {
  afterEach(() => vi.restoreAllMocks());

  it("is none at first", () => {
    expect(loadLastSetup("hotseat", defaults)).toBeNull();
  });

  it("is kept for each way to play by itself", () => {
    saveLastSetup("hotseat", { settings: changed, preset: "p1" });
    expect(loadLastSetup("hotseat", defaults)).toEqual({ settings: changed, preset: "p1" });
    expect(loadLastSetup("online", defaults)).toBeNull();
    expect(loadLastSetup("solo", defaults)).toBeNull();
    saveLastSetup("solo", { settings: defaults, preset: null, solo: { kinds: ["moron"] } });
    expect(loadLastSetup("solo", defaults)).toEqual({ settings: defaults, preset: null, solo: { kinds: ["moron"] } });
    expect(loadLastSetup("hotseat", defaults)?.settings).toEqual(changed);
  });

  it("is stored with its version and its settings alone", () => {
    saveLastSetup("online", { settings: { ...changed, extra: "x" } as RoomSettings, preset: null });
    const stored = JSON.parse(window.localStorage.getItem("scorch.setup.online")!);
    expect(stored).toEqual({ version: STORAGE_VERSION, settings: changed, preset: null });
  });

  it("is not used when it is broken or of another version", () => {
    for (const text of ["{", "null", "[]", '"x"', JSON.stringify({ settings: changed })]) {
      window.localStorage.setItem("scorch.setup.online", text);
      expect(loadLastSetup("online", defaults)).toBeNull();
    }
    window.localStorage.setItem(
      "scorch.setup.online",
      JSON.stringify({ version: STORAGE_VERSION + 1, settings: changed, preset: null })
    );
    expect(loadLastSetup("online", defaults)).toBeNull();
  });

  it("from an older game takes the defaults for the settings it did not have", () => {
    const older: Record<string, unknown> = { ...changed };
    delete older.freeMarket;
    delete older.talkProbability;
    window.localStorage.setItem("scorch.setup.online", JSON.stringify({ version: 1, settings: older, preset: 7 }));
    expect(loadLastSetup("online", defaults)).toEqual({
      settings: { ...changed, freeMarket: false, talkProbability: defaults.talkProbability },
      preset: null
    });
  });

  it("is not remembered without a storage, and the game goes on", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    expect(() => saveLastSetup("solo", { settings: changed, preset: null })).not.toThrow();
    expect(loadLastSetup("solo", defaults)).toBeNull();
    expect(loadPresets(defaults)).toEqual([]);
    expect(savePreset("Mine", { settings: changed }, defaults).saved?.name).toBe("Mine");
  });
});

describe("the presets", () => {
  it("are saved by a name, and a taken name saves over its preset", () => {
    const first = savePreset("  Big  bangs ", { settings: changed }, defaults);
    expect(first.saved?.name).toBe("Big  bangs");
    expect(loadPresets(defaults)).toEqual([first.saved]);
    const other = savePreset("Quick", { settings: defaults }, defaults).saved!;
    const again = savePreset("big  BANGS", { settings: { ...changed, rounds: 9 } }, defaults);
    expect(again.saved?.id).toBe(first.saved?.id);
    expect(loadPresets(defaults).map((preset) => [preset.name, preset.settings.rounds])).toEqual([
      ["big  BANGS", 9],
      [other.name, defaults.rounds]
    ]);
  });

  it("need a name, which is cut to its longest", () => {
    expect(savePreset("   ", { settings: changed }, defaults).saved).toBeNull();
    expect(savePreset("\u0007", { settings: changed }, defaults).saved).toBeNull();
    expect(savePreset("x".repeat(50), { settings: changed }, defaults).saved?.name).toBe("x".repeat(MAX_PRESET_NAME));
  });

  it("are at most so many", () => {
    for (let at = 0; at < MAX_PRESETS; at++) savePreset(`Preset ${at}`, { settings: defaults }, defaults);
    expect(savePreset("One more", { settings: changed }, defaults).saved).toBeNull();
    // One that is there can still be saved over
    expect(savePreset("Preset 3", { settings: changed }, defaults).saved?.settings).toEqual(changed);
    expect(loadPresets(defaults)).toHaveLength(MAX_PRESETS);
  });

  it("are renamed, to a name no other has", () => {
    const one = savePreset("One", { settings: changed }, defaults).saved!;
    savePreset("Two", { settings: defaults }, defaults);
    expect(renamePreset(one.id, " First ", defaults).map((preset) => preset.name)).toEqual(["First", "Two"]);
    expect(renamePreset(one.id, "two", defaults).map((preset) => preset.name)).toEqual(["First", "Two"]);
    expect(renamePreset(one.id, "", defaults).map((preset) => preset.name)).toEqual(["First", "Two"]);
    expect(loadPresets(defaults)[0]).toEqual({ ...one, name: "First" });
  });

  it("are deleted", () => {
    const one = savePreset("One", { settings: changed }, defaults).saved!;
    const two = savePreset("Two", { settings: defaults }, defaults).saved!;
    expect(deletePreset(one.id, defaults)).toEqual([two]);
    expect(loadPresets(defaults)).toEqual([two]);
  });

  it("keep the opponents of single player when they are saved over from another way to play", () => {
    savePreset("Mine", { settings: defaults, solo: { kinds: ["cyborg"] } }, defaults);
    savePreset("Mine", { settings: changed }, defaults);
    expect(loadPresets(defaults)[0]).toMatchObject({ settings: changed, solo: { kinds: ["cyborg"] } });
  });

  it("that are broken are left out, and the others are used", () => {
    window.localStorage.setItem(
      "scorch.presets",
      JSON.stringify({
        version: STORAGE_VERSION,
        presets: [
          null,
          { id: "a", name: "Good", settings: { rounds: 4, walls: "glass" } },
          { id: "b", name: "  ", settings: changed },
          { id: "c", name: "No settings" },
          { id: "a", name: "Same id", settings: changed },
          { id: 5, name: "Number", settings: changed }
        ]
      })
    );
    expect(loadPresets(defaults)).toEqual([{ id: "a", name: "Good", settings: { ...defaults, rounds: 4 } }]);
    window.localStorage.setItem("scorch.presets", JSON.stringify({ version: STORAGE_VERSION, presets: {} }));
    expect(loadPresets(defaults)).toEqual([]);
    window.localStorage.setItem("scorch.presets", "not json");
    expect(loadPresets(defaults)).toEqual([]);
  });
});
