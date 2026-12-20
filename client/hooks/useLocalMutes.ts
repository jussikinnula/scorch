import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { mutedName, PlayerInfo, ServerMessage } from "../../shared/protocol";
import { Api } from "./useApiConnection";

/** The players this device has muted, and the way to mute or unmute one (issue 417). */
export interface LocalMutes {
  has: (id: number) => boolean;
  toggle: (player: PlayerInfo) => void;
}

/** By the id of a player, the name it had when it was muted: a new player who gets the same id is not muted. */
type Muted = Record<number, string>;

const storageKey = (room: string) => `scorch.muted.${room}`;

function load(room: string): Muted {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(storageKey(room)) ?? "{}");
    return typeof stored === "object" && stored !== null ? (stored as Muted) : {};
  } catch {
    return {};
  }
}

function save(room: string, muted: Muted) {
  try {
    sessionStorage.setItem(storageKey(room), JSON.stringify(muted));
  } catch {
    // Without the storage the mute lasts until the page is loaded again
  }
}

/** A message of the server as this device shows it: with the names of the muted players hidden and their bubbles dropped. */
export function hideMuted(message: ServerMessage, muted: Muted, room: string): ServerMessage | null {
  if (message.type === "say") return muted[message.id] === undefined ? message : null;
  if (message.type !== "room" || message.state.room !== room) return message;
  const players = message.state.players.map((player) =>
    muted[player.id] === player.name ? { ...player, name: mutedName(player.id) } : player
  );
  return { ...message, state: { ...message.state, players } };
}

/**
 * A local mute (issue 417): the player of this device hides the name and the speech bubbles of another player, on this
 * device only, and nobody is told. It lasts as long as the tab is open in the room. Returns the connection as the
 * views are to use it, with what is muted taken out of the messages, so that every part of the view hides it alike.
 */
export function useLocalMutes(api: Api, room: string): { api: Api; mutes: LocalMutes } {
  const [muted, setMuted] = useState<Muted>(() => load(room));
  const latest = useRef(muted);
  latest.current = muted;
  // The last state of the room as the server sent it, to show again at once when a mute changes
  const lastRoom = useRef<ServerMessage | null>(null);
  const listeners = useRef(new Set<(message: ServerMessage) => void>());

  useEffect(() => {
    const next = load(room);
    latest.current = next;
    setMuted(next);
    lastRoom.current = null;
  }, [room]);

  useEffect(
    () =>
      api.subscribe((message) => {
        if (message.type === "room" && message.state.room === room) lastRoom.current = message;
        const shown = hideMuted(message, latest.current, room);
        if (shown) listeners.current.forEach((listener) => listener(shown));
      }),
    [api.subscribe, room]
  );

  const subscribe = useCallback((listener: (message: ServerMessage) => void) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);

  const toggle = useCallback(
    (player: PlayerInfo) => {
      const last = lastRoom.current;
      // The name as the server has it: the one given may already be the stand-in
      const name =
        last?.type === "room" ? last.state.players.find((candidate) => candidate.id === player.id)?.name : undefined;
      if (name === undefined) return;
      const next = { ...latest.current };
      if (next[player.id] === undefined) next[player.id] = name;
      else delete next[player.id];
      latest.current = next;
      setMuted(next);
      save(room, next);
      // The views show the change at once, not only when the state of the room next changes
      const shown = hideMuted(last!, next, room);
      if (shown) listeners.current.forEach((listener) => listener(shown));
    },
    [room]
  );

  const has = useCallback(
    (id: number) => {
      const last = lastRoom.current;
      const name = last?.type === "room" ? last.state.players.find((player) => player.id === id)?.name : undefined;
      return name !== undefined && muted[id] === name;
    },
    [muted]
  );

  const muting = useMemo(() => ({ ...api, subscribe }), [api, subscribe]);
  const mutes = useMemo(() => ({ has, toggle }), [has, toggle]);
  return { api: muting, mutes };
}
