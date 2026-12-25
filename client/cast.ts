import { useEffect, useState } from "react";

import type { RoomState } from "../shared/protocol";
import { isDesktop } from "./desktop";
import type { SoundSettings } from "./sound/sound";
import type { Theme } from "./theme";

/**
 * Casting the big screen of a hotseat game to a TV with the Presentation API (issue 248).
 *
 * Chrome on a computer can present any page: it draws the page itself and sends it to the Cast device as a video, so
 * nothing has to be registered with Google and the TV needs nothing of ours. A computer that is the screen asks the browser for a Cast device (a Chromecast, for example) and has its own
 * screen page opened there. The page on the TV has a storage of its own, so it does not know the host key: the
 * computer sends it over the connection of the presentation, never in the address. With the key the page on the
 * TV takes the room over as its screen (`host`), and the computer is told `replaced`.
 *
 * Nobody can press anything on the TV, so the computer stays the remote control of the game: the TV tells it the
 * state of the room, and it tells the TV what to do (start, kick, Mass kill, the sound…). The TV does it, as the
 * host of the room. The server does not know any of this.
 *
 * The types of the Presentation API are not in the DOM types of TypeScript, so the little that is used is here.
 */

interface Connection extends EventTarget {
  /** The id of the presentation, with which a page reloaded on the computer finds it again. */
  readonly id: string;
  readonly state: "connecting" | "connected" | "closed" | "terminated";
  send(message: string): void;
  terminate(): void;
}

interface Request {
  start(): Promise<Connection>;
  reconnect(id: string): Promise<Connection>;
}

interface ConnectionList extends EventTarget {
  readonly connections: readonly Connection[];
}

interface Receiver {
  readonly connectionList: Promise<ConnectionList>;
}

interface Presentation {
  receiver?: Receiver | null;
}

/** What the computer asks the TV to do. The TV does it as the screen of the room. */
export type CastCommand =
  | { type: "start" }
  | { type: "kick"; id: number }
  | { type: "lobby" }
  | { type: "massKill" }
  /** Clear the traces off the field, which is drawn on the TV. */
  | { type: "clear" }
  /** The sound of the computer is played on the TV. */
  | { type: "sound"; settings: SoundSettings }
  /** The TV is in the look of the computer, day or night. */
  | { type: "theme"; theme: Theme }
  /** Tell the room again: the computer found the cast again after its page was reloaded, and knows nothing. */
  | { type: "sync" };

/** What the computer tells the TV. */
type ToTv = { type: "scorch-host"; room: string; hostKey: string } | { type: "scorch-command"; command: CastCommand };

/** What the TV tells the computer: the room as it shows it, for the remote control. */
export interface CastState {
  /** Null before the TV has the room. */
  state: RoomState | null;
  token: string | null;
  /** Whether the TV is connected to the server. */
  connected: boolean;
  /** Why the TV cannot be the screen of the room, in the words it shows, e.g. when the game has ended. */
  problem: string | null;
}

type ToComputer = { type: "scorch-state" } & CastState;

const presentation = () => (navigator as Navigator & { presentation?: Presentation }).presentation;

const parse = <T extends { type: string }>(event: Event): Partial<T> | null => {
  try {
    const message = JSON.parse(String((event as MessageEvent).data)) as unknown;
    return typeof message === "object" && message !== null ? (message as Partial<T>) : null;
  } catch {
    return null;
  }
};

/**
 * Whether this browser can cast the page. Only a secure page can (HTTPS or localhost). Chrome on Android has the
 * Presentation API too, but casts only apps registered with Google there, never a page (see issue 248): it would
 * only say that no Cast device was found, so it has no Cast button. The application (client/desktop.ts) has the API
 * of Chromium without the part of Chrome that casts.
 */
export function canCast() {
  return (
    typeof window !== "undefined" &&
    !isDesktop() &&
    window.isSecureContext &&
    "PresentationRequest" in window &&
    !/Android/i.test(navigator.userAgent)
  );
}

/** Whether this page is the one cast to the TV. */
export function isCastReceiver() {
  return Boolean(presentation()?.receiver);
}

// The cast this page started. It is kept, so that it is not collected while the page shows the remote control
let current: Connection | null = null;

/** Why a cast did not start, in words for the player. Null when the player chose not to cast. */
export function castProblem(error: unknown) {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "AbortError") return null;
  if (name === "NotFoundError") return "No Cast device was found that can show this page.";
  return "This browser cannot cast the game.";
}

/** How long a note of the Cast button stays, in milliseconds, unless it is waited on. */
export const CAST_NOTE_TIME = 8000;

/**
 * The note beside the Cast button. A note that waits for something (the Cast dialog, the TV) stays; one that tells
 * how it went, e.g. that no Cast device was found, goes after a while: on the bar of a round it would take the room
 * of a row of the field for as long as the game lasts.
 */
export function useCastNote() {
  const [note, setNote] = useState<{ text: string; stays: boolean } | null>(null);
  useEffect(() => {
    if (!note || note.stays) return;
    const timer = setTimeout(() => setNote(null), CAST_NOTE_TIME);
    return () => clearTimeout(timer);
  }, [note]);
  return {
    note: note?.text ?? null,
    /** A note that stays until the next one. */
    wait: (text: string) => setNote({ text, stays: true }),
    /** A note that goes after a while. Null clears the note. */
    tell: (text: string | null) => setNote(text === null ? null : { text, stays: false })
  };
}

export interface CastHandlers {
  /** The cast ended: here, on the TV or from the cast menu of the browser. */
  onEnd: () => void;
  /** The TV told how the room is. */
  onState: (state: CastState) => void;
}

// The id of the cast of a room is remembered on the computer, so that a reload of the page, or the page opened again,
// finds the cast again instead of taking the room back from the TV
const castKey = (room: string) => `scorch.cast.${room}`;

function rememberCast(room: string, id: string | null) {
  try {
    if (id === null) window.localStorage.removeItem(castKey(room));
    else window.localStorage.setItem(castKey(room), id);
  } catch {
    // Not remembered: a reload takes the room back from the TV, and the TV says so
  }
}

/** Whether this computer has cast the screen of a room, and may find the cast again. */
export function hasCast(room: string) {
  try {
    return canCast() && window.localStorage.getItem(castKey(room)) !== null;
  } catch {
    return false;
  }
}

const request = (screenUrl: string) =>
  new (window as unknown as { PresentationRequest: new (urls: string[]) => Request }).PresentationRequest([screenUrl]);

/** Listens to a cast this page has: what the TV tells, and its end. */
function follow(connection: Connection, room: string, handlers: CastHandlers) {
  current = connection;
  rememberCast(room, connection.id);
  connection.addEventListener("terminate", () => {
    if (current !== connection) return;
    current = null;
    rememberCast(room, null);
    handlers.onEnd();
  });
  connection.addEventListener("message", (event) => {
    const message = parse<ToComputer>(event);
    if (message?.type === "scorch-state")
      handlers.onState({
        state: message.state ?? null,
        token: message.token ?? null,
        connected: message.connected !== false,
        problem: message.problem ?? null
      });
  });
}

/** Resolves when a connection is open, or rejects when it closes first. */
function opened(connection: Connection) {
  if (connection.state === "connected") return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    connection.addEventListener("connect", () => resolve());
    connection.addEventListener("close", () => reject(new DOMException("closed", "AbortError")));
  });
}

/**
 * Casts the screen of a room to a Cast device the player chooses, and gives it the host key. Resolves when the TV
 * has the key, and rejects as PresentationRequest.start does, e.g. when the player cancels.
 */
export async function castScreen(screenUrl: string, room: string, hostKey: string, handlers: CastHandlers) {
  const connection = await request(screenUrl).start();
  follow(connection, room, handlers);
  await opened(connection);
  connection.send(JSON.stringify({ type: "scorch-host", room, hostKey } satisfies ToTv));
}

/**
 * Finds again the cast of a room that this computer started, after its page was reloaded or opened again. Resolves
 * true when the TV is still there: it is asked to tell the room again. False when there is no such cast any more.
 */
export async function findCast(screenUrl: string, room: string, handlers: CastHandlers) {
  let id: string | null = null;
  try {
    id = window.localStorage.getItem(castKey(room));
  } catch {
    // Nothing remembered
  }
  if (id === null || !canCast()) return false;
  try {
    const connection = await request(screenUrl).reconnect(id);
    follow(connection, room, handlers);
    await opened(connection);
    sendToTv({ type: "sync" });
    return true;
  } catch {
    rememberCast(room, null);
    current = null;
    return false;
  }
}

/** Ends the cast that this page started: the page on the TV is closed. */
export function stopCasting(room: string) {
  const connection = current;
  current = null;
  rememberCast(room, null);
  if (connection && connection.state !== "terminated") connection.terminate();
}

/** Whether this page started a cast that is still going. */
export function isCasting() {
  return current !== null && current.state !== "closed" && current.state !== "terminated";
}

/** Asks the TV to do something, as the screen of the room. */
export function sendToTv(command: CastCommand) {
  if (current?.state === "connected") current.send(JSON.stringify({ type: "scorch-command", command } satisfies ToTv));
}

// On the TV: the connections to the computer that cast this page
const casters = new Set<Connection>();

export interface ReceiverHandlers {
  /** The host key of the room, from the computer that cast this page. */
  onKey: (hostKey: string) => void;
  onCommand: (command: CastCommand) => void;
}

/** On the TV: listens to the computer that cast this page. Returns what stops listening. */
export function listenToCaster(room: string, handlers: ReceiverHandlers) {
  const receiver = presentation()?.receiver;
  if (!receiver) return () => {};
  let listening = true;
  const listen = (connection: Connection) => {
    casters.add(connection);
    connection.addEventListener("message", (event) => {
      const message = parse<ToTv>(event);
      if (!listening || !message) return;
      if (message.type === "scorch-host" && message.room === room && typeof message.hostKey === "string")
        handlers.onKey(message.hostKey);
      else if (message.type === "scorch-command" && message.command) handlers.onCommand(message.command);
    });
  };
  void receiver.connectionList.then((list) => {
    list.connections.forEach(listen);
    list.addEventListener("connectionavailable", (event) =>
      listen((event as Event & { connection: Connection }).connection)
    );
  });
  return () => {
    listening = false;
  };
}

/** On the TV: tells the computer that cast this page how the room is. */
export function sendToCaster(state: CastState) {
  const message = JSON.stringify({ type: "scorch-state", ...state } satisfies ToComputer);
  casters.forEach((connection) => {
    if (connection.state === "connected") connection.send(message);
  });
}
