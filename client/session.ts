import { DEFAULT_TANK, FieldPoint, PLAYER_TANK_TYPES, TankType } from "../shared/protocol";

/**
 * What the device remembers between visits: the keys with which it returns to a room as its screen
 * or as a player (see docs/PROTOCOL.md), and the name the player used last.
 *
 * The storage of a browser can be missing or full, e.g. in private browsing. Then nothing is
 * remembered, and the game still works until the page is reloaded.
 */
const PREFIX = "scorch.";

/**
 * The name of the test phone this window is, or null if it is an ordinary one. A test phone is a
 * window opened from the screen in development, with ?device=... in its address. Each has a storage
 * of its own, so that many of them can be different players in the same browser.
 */
export function testDevice() {
  const device = new URLSearchParams(window.location.search).get("device");
  return device !== null && /^[A-Za-z0-9]{1,16}$/.test(device) ? device : null;
}

function prefix() {
  const device = testDevice();
  return device === null ? PREFIX : `${PREFIX}device.${device}.`;
}

/** Reads a value of this device (or test phone), or null when there is none or no storage. */
export function read(key: string) {
  try {
    return window.localStorage.getItem(prefix() + key);
  } catch {
    return null;
  }
}

/** Keeps a value of this device (or test phone), or forgets it with null. Without a storage nothing is kept. */
export function write(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(prefix() + key);
    else window.localStorage.setItem(prefix() + key, value);
  } catch {
    // Nothing is remembered
  }
}

/** A room this device has a key to, and the key. */
export interface Stored {
  room: string;
  key: string;
}

/** Keeps a key by room, and remembers which room was the latest. Null as the key forgets it. */
function saveKey(kind: "host" | "player", room: string, key: string | null) {
  write(`${kind}.${room}`, key);
  if (key !== null) write(`${kind}.last`, room);
  else if (read(`${kind}.last`) === room) write(`${kind}.last`, null);
}

/** The latest room this device has a key of a kind to, if any. */
function loadLast(kind: "host" | "player"): Stored | null {
  const room = read(`${kind}.last`);
  const key = room === null ? null : read(`${kind}.${room}`);
  return room !== null && key !== null ? { room, key } : null;
}

export const loadHostKey = (room: string) => read(`host.${room}`);
export const saveHostKey = (room: string, key: string | null) => saveKey("host", room, key);
/** The room this device was last the screen of. */
export const loadLastHost = () => loadLast("host");

export const loadPlayerKey = (room: string) => read(`player.${room}`);
export const savePlayerKey = (room: string, key: string | null) => saveKey("player", room, key);
/** The room this device was last a player of. The key is how the server knows the device. */
export const loadLastPlayer = () => loadLast("player");

/** The name the player used last. A test phone that has not been named yet has a name by its number. */
export function loadName() {
  const device = testDevice();
  return read("name") ?? (device === null ? "" : `Phone ${device}`);
}
export const saveName = (name: string) => write("name", name);

/** The tank the player chose last. */
export function loadTank(): TankType {
  const tank = read("tank");
  return PLAYER_TANK_TYPES.find((type) => type === tank) ?? DEFAULT_TANK;
}
export const saveTank = (tank: TankType) => write("tank", tank);

/** The number of the next test phone of this browser, from 1. */
export function nextTestDevice() {
  let next = 1;
  try {
    next = (Number(window.localStorage.getItem(`${PREFIX}testDevices`)) || 0) + 1;
    window.localStorage.setItem(`${PREFIX}testDevices`, String(next));
  } catch {
    // Without a storage every test phone is the first one
  }
  return next;
}

/**
 * What a player has chosen for the next shot and not fired yet (issue 371): the guidance system, its target and an
 * armed Contact Trigger. They are only on the page until the shot, and the server learns them with it, so a page that
 * is loaded again in the middle of a round keeps them here. The storage of the tab is enough: a phone that loads the
 * page again by itself keeps its tab.
 */
export interface ShotChoices {
  guidance: string | null;
  target: number | FieldPoint | null;
  contact: boolean;
}

/**
 * Whose choices they are: the key of the player, which is new in each game of single player and of an online room,
 * and the round they were chosen in. They come back only in the same round, never in the next or in another game.
 */
interface Kept extends ShotChoices {
  playerKey: string;
  round: number;
}

const choicesKey = (room: string) => `${prefix()}choices.${room}`;

/** The choices kept for the player in the round, or null when there are none for that round. */
export function loadShotChoices(room: string, playerKey: string, round: number): ShotChoices | null {
  try {
    const kept = JSON.parse(window.sessionStorage.getItem(choicesKey(room)) ?? "null") as Kept | null;
    if (!kept || kept.playerKey !== playerKey || kept.round !== round || round <= 0) return null;
    const target = kept.target;
    return {
      guidance: typeof kept.guidance === "string" ? kept.guidance : null,
      target:
        typeof target === "number" ||
        (target !== null && typeof target === "object" && typeof target.x === "number" && typeof target.y === "number")
          ? target
          : null,
      contact: kept.contact === true
    };
  } catch {
    return null;
  }
}

/**
 * Keeps the choices of the player in the round. Round 0 is outside one, between rounds and games, and nothing chosen
 * is nothing to keep: both forget what was kept.
 */
export function saveShotChoices(room: string, playerKey: string, round: number, choices: ShotChoices) {
  try {
    const nothing = choices.guidance === null && choices.target === null && !choices.contact;
    if (round <= 0 || nothing) window.sessionStorage.removeItem(choicesKey(room));
    else window.sessionStorage.setItem(choicesKey(room), JSON.stringify({ ...choices, playerKey, round } as Kept));
  } catch {
    // Nothing is kept
  }
}
