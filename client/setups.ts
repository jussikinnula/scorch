import { defaultSettings, isRoomSettings, RoomSettings } from "../shared/protocol";
import { read, write } from "./session";

/**
 * The settings of new games that the device remembers (#412): the last setup of each way to play, and the presets
 * the player has saved by name. They are kept in the storage of the browser with the rest of what the device
 * remembers (session.ts), and hold only settings: no names of players, keys or codes of rooms.
 *
 * What is stored is read with care: the storage may be missing, hold something broken, or have been written by
 * another version of the game. A setting that is missing or not valid now takes its default, and one that is no
 * longer known is left out, so a version that adds or changes a setting needs no migration. STORAGE_VERSION is
 * raised only when a value keeps its name but changes its meaning; what has another version is then not used.
 */
export const STORAGE_VERSION = 1;

/** The ways to play that set up a game, each with a last setup of its own. */
export type SetupMode = "hotseat" | "online" | "solo";

/** The most presets a device keeps, and the longest name of one. */
export const MAX_PRESETS = 20;
export const MAX_PRESET_NAME = 30;

/**
 * The setup of a game: the settings of the room, and in single player what is not a setting of a room (the computer
 * opponents). Those are kept as they were stored and read by single player itself (client/solo/setup.ts), so that
 * the other setups do not load the code of the computer players.
 */
export interface Setup {
  settings: RoomSettings;
  solo?: unknown;
}

/** The last setup of a way to play, and the preset it was taken from, if any. */
export interface LastSetup extends Setup {
  preset: string | null;
}

/** A setup saved by a name. A preset saved in one way to play can be chosen in the others too. */
export interface Preset extends Setup {
  id: string;
  name: string;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** Reads a stored value of this version, or null if there is none, it is broken or it is of another version. */
function readStored(key: string): Record<string, unknown> | null {
  const text = read(key);
  if (text === null) return null;
  try {
    const value: unknown = JSON.parse(text);
    return isObject(value) && value.version === STORAGE_VERSION ? value : null;
  } catch {
    return null;
  }
}

const writeStored = (key: string, value: object) => write(key, JSON.stringify({ version: STORAGE_VERSION, ...value }));

/**
 * The settings of a room from what was stored: each setting that is valid by itself is taken, every other one is
 * the default. The settings are checked as the server checks them (isRoomSettings), one at a time.
 */
export function restoreSettings(stored: unknown, defaults: RoomSettings): RoomSettings {
  if (!isObject(stored)) return defaults;
  let settings = defaults;
  for (const key of Object.keys(defaults) as (keyof RoomSettings)[]) {
    if (!(key in stored)) continue;
    const tried = { ...settings, [key]: stored[key] };
    if (isRoomSettings(tried)) settings = tried;
  }
  return settings;
}

/** Only the settings of a room that are known, in the order of the defaults, so that two can be compared as text. */
const known = (settings: RoomSettings): RoomSettings => restoreSettings(settings, defaultSettings());

/** Whether two setups are the same: the settings of the room, and what single player adds when both have it. */
export function sameSetup(one: Setup, other: Setup) {
  return (
    JSON.stringify(known(one.settings)) === JSON.stringify(known(other.settings)) &&
    (one.solo === undefined || other.solo === undefined || JSON.stringify(one.solo) === JSON.stringify(other.solo))
  );
}

/** The last setup of a way to play, or null if there is none that can be used. */
export function loadLastSetup(mode: SetupMode, defaults: RoomSettings): LastSetup | null {
  const stored = readStored(`setup.${mode}`);
  if (stored === null || !isObject(stored.settings)) return null;
  return {
    settings: restoreSettings(stored.settings, defaults),
    preset: typeof stored.preset === "string" ? stored.preset : null,
    ...(stored.solo === undefined ? {} : { solo: stored.solo })
  };
}

/** Remembers the setup of a game that was created, as the last setup of its way to play. */
export function saveLastSetup(mode: SetupMode, setup: LastSetup) {
  writeStored(`setup.${mode}`, {
    settings: known(setup.settings),
    preset: setup.preset,
    ...(setup.solo === undefined ? {} : { solo: setup.solo })
  });
}

/** A name of a preset as it is kept: without spaces at its ends and control characters, and not too long. */
export function presetName(name: string) {
  // eslint-disable-next-line no-control-regex
  return [...name.replace(/[\u0000-\u001f\u007f]/g, "").trim()].slice(0, MAX_PRESET_NAME).join("");
}

/**
 * The presets of the device, those that can be used. Their settings are as restoreSettings makes them, from the
 * defaults of the way to play they are chosen in.
 */
export function loadPresets(defaults: RoomSettings): Preset[] {
  const stored = readStored("presets");
  if (stored === null || !Array.isArray(stored.presets)) return [];
  const presets: Preset[] = [];
  for (const preset of stored.presets as unknown[]) {
    if (!isObject(preset) || typeof preset.id !== "string" || typeof preset.name !== "string") continue;
    const name = presetName(preset.name);
    if (name === "" || !isObject(preset.settings) || presets.some((other) => other.id === preset.id)) continue;
    presets.push({
      id: preset.id,
      name,
      settings: restoreSettings(preset.settings, defaults),
      ...(preset.solo === undefined ? {} : { solo: preset.solo })
    });
    if (presets.length === MAX_PRESETS) break;
  }
  return presets;
}

function savePresets(presets: Preset[]) {
  writeStored("presets", {
    presets: presets.map(({ id, name, settings, solo }) => ({
      id,
      name,
      settings: known(settings),
      ...(solo === undefined ? {} : { solo })
    }))
  });
}

const newId = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 36 ** 6).toString(36)}`;

/**
 * Saves a setup by a name. A preset of the same name (in any case) is saved over; otherwise a new one is added, if
 * there is room for it. Returns the presets as they are now and the preset that was saved, or null if it was not.
 */
export function savePreset(
  name: string,
  setup: Setup,
  defaults: RoomSettings
): { presets: Preset[]; saved: Preset | null } {
  const presets = loadPresets(defaults);
  const kept = presetName(name);
  if (kept === "") return { presets, saved: null };
  const old = presets.find((preset) => preset.name.toLowerCase() === kept.toLowerCase());
  if (!old && presets.length >= MAX_PRESETS) return { presets, saved: null };
  const saved: Preset = {
    id: old?.id ?? newId(),
    name: kept,
    settings: setup.settings,
    // A preset of single player saved over from another way to play keeps its opponents
    ...(setup.solo === undefined ? (old?.solo === undefined ? {} : { solo: old.solo }) : { solo: setup.solo })
  };
  const now = old ? presets.map((preset) => (preset.id === old.id ? saved : preset)) : [...presets, saved];
  savePresets(now);
  return { presets: now, saved };
}

/** Gives a preset another name. A name that another preset already has, or an empty one, is not taken. */
export function renamePreset(id: string, name: string, defaults: RoomSettings): Preset[] {
  const presets = loadPresets(defaults);
  const kept = presetName(name);
  const taken = presets.some((preset) => preset.id !== id && preset.name.toLowerCase() === kept.toLowerCase());
  if (kept === "" || taken) return presets;
  const now = presets.map((preset) => (preset.id === id ? { ...preset, name: kept } : preset));
  savePresets(now);
  return now;
}

export function deletePreset(id: string, defaults: RoomSettings): Preset[] {
  const now = loadPresets(defaults).filter((preset) => preset.id !== id);
  savePresets(now);
  return now;
}
