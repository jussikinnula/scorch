import { afterEach, describe, expect, it, vi } from "vitest";

import { act, renderHook } from "@testing-library/react";

import {
  CAST_NOTE_TIME,
  canCast,
  castProblem,
  castScreen,
  findCast,
  hasCast,
  isCasting,
  isCastReceiver,
  listenToCaster,
  sendToCaster,
  sendToTv,
  stopCasting,
  useCastNote
} from "./cast";
import type { RoomState } from "../shared/protocol";

/** A connection of a presentation, which keeps what is sent over it. */
const connection = (id = "presentation") => {
  const sent: unknown[] = [];
  return Object.assign(new EventTarget(), {
    id,
    state: "connected",
    sent,
    send: (message: string) => sent.push(JSON.parse(message)),
    terminate: () => {}
  });
};

const message = (data: unknown) => Object.assign(new Event("message"), { data: JSON.stringify(data) });
const tick = () => new Promise((resolve) => setTimeout(resolve));

describe("casting the screen", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "presentation");
  });

  it("tells a cancelled choice from a browser that cannot cast", () => {
    expect(castProblem(new DOMException("", "NotAllowedError"))).toBeNull();
    expect(castProblem(new DOMException("", "NotFoundError"))).toBe(
      "No Cast device was found that can show this page."
    );
    expect(castProblem(new Error("?"))).toBe("This browser cannot cast the game.");
  });

  it("on the computer: gives the TV the key, hears the room from it, sends it commands, and knows when it ends", async () => {
    const started = connection();
    vi.stubGlobal(
      "PresentationRequest",
      class {
        start = () => Promise.resolve(started);
      }
    );
    const onEnd = vi.fn();
    const onState = vi.fn();
    await castScreen("https://example.com/#/screen/abc", "abc", "key", { onEnd, onState });
    expect(started.sent).toEqual([{ type: "scorch-host", room: "abc", hostKey: "key" }]);
    expect(isCasting()).toBe(true);

    const state = { phase: "lobby" } as RoomState;
    started.dispatchEvent(message({ type: "scorch-state", state, token: "tok" }));
    started.dispatchEvent(Object.assign(new Event("message"), { data: "not json" }));
    expect(onState.mock.calls).toEqual([[{ state, token: "tok", connected: true, problem: null }]]);

    sendToTv({ type: "kick", id: 2 });
    expect(started.sent[1]).toEqual({ type: "scorch-command", command: { type: "kick", id: 2 } });

    // Casting can be stopped on the TV or from the cast menu of the browser
    Object.assign(started, { state: "terminated" });
    started.dispatchEvent(new Event("terminate"));
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(isCasting()).toBe(false);
  });

  it("on the TV: takes the key of its own room and the commands, from a connection that is there or comes later", async () => {
    const first = connection();
    const list = Object.assign(new EventTarget(), { connections: [first] });
    Object.defineProperty(navigator, "presentation", {
      configurable: true,
      value: { receiver: { connectionList: Promise.resolve(list) } }
    });
    expect(isCastReceiver()).toBe(true);

    const onKey = vi.fn();
    const onCommand = vi.fn();
    const stop = listenToCaster("abc", { onKey, onCommand });
    await tick();
    first.dispatchEvent(message({ type: "scorch-host", room: "other", hostKey: "wrong" }));
    const later = connection();
    list.dispatchEvent(Object.assign(new Event("connectionavailable"), { connection: later }));
    later.dispatchEvent(message({ type: "scorch-host", room: "abc", hostKey: "right" }));
    later.dispatchEvent(message({ type: "scorch-command", command: { type: "start" } }));
    expect(onKey.mock.calls).toEqual([["right"]]);
    expect(onCommand.mock.calls).toEqual([[{ type: "start" }]]);

    // The room is told to every computer that is connected
    const state = { phase: "playing" } as RoomState;
    const told = { state, token: null, connected: false, problem: "This game has ended." };
    sendToCaster(told);
    expect(first.sent).toEqual([{ type: "scorch-state", ...told }]);
    expect(later.sent).toEqual([{ type: "scorch-state", ...told }]);

    stop();
    later.dispatchEvent(message({ type: "scorch-command", command: { type: "lobby" } }));
    expect(onCommand).toHaveBeenCalledTimes(1);
  });

  it("finds the cast of a room again after a reload, and forgets it when it ends or cannot be found", async () => {
    vi.stubGlobal("isSecureContext", true);
    const started = connection("p1");
    const again = connection("p1");
    const reconnect = vi.fn((id: string) =>
      id === "p1" && again.state !== "terminated"
        ? Promise.resolve(again)
        : Promise.reject(new DOMException("", "NotFoundError"))
    );
    vi.stubGlobal(
      "PresentationRequest",
      class {
        start = () => Promise.resolve(started);
        reconnect = reconnect;
      }
    );
    const handlers = { onEnd: vi.fn(), onState: vi.fn() };
    expect(hasCast("room1")).toBe(false);
    await castScreen("https://example.com/#/screen/room1", "room1", "key", handlers);
    expect(hasCast("room1")).toBe(true);

    // The page is reloaded: the cast is found again by its id, and the TV is asked to tell the room again
    expect(await findCast("https://example.com/#/screen/room1", "room1", handlers)).toBe(true);
    expect(reconnect).toHaveBeenCalledWith("p1");
    expect(again.sent).toEqual([{ type: "scorch-command", command: { type: "sync" } }]);
    expect(isCasting()).toBe(true);

    // The cast ends on the TV: it is forgotten
    Object.assign(again, { state: "terminated" });
    again.dispatchEvent(new Event("terminate"));
    expect(handlers.onEnd).toHaveBeenCalledTimes(1);
    expect(hasCast("room1")).toBe(false);
    expect(await findCast("https://example.com/#/screen/room1", "room1", handlers)).toBe(false);

    // A cast that the browser no longer has is forgotten too
    window.localStorage.setItem("scorch.cast.room2", "gone");
    expect(await findCast("https://example.com/#/screen/room2", "room2", handlers)).toBe(false);
    expect(hasCast("room2")).toBe(false);

    // Stopping it here forgets it as well
    await castScreen("https://example.com/#/screen/room1", "room1", "key", handlers);
    stopCasting("room1");
    expect(hasCast("room1")).toBe(false);
  });

  it("has no Cast button on Android, where Chrome casts no pages, nor on a page that is not secure", () => {
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("PresentationRequest", class {});
    expect(canCast()).toBe(true);
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0");
    expect(canCast()).toBe(false);
    vi.restoreAllMocks();
    vi.stubGlobal("isSecureContext", false);
    expect(canCast()).toBe(false);
  });

  it("is not a receiver in an ordinary page", () => {
    expect(isCastReceiver()).toBe(false);
  });
});

describe("the note of the Cast button", () => {
  it("keeps a note that waits for something, and lets one that tells how it went go after a while", () => {
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => useCastNote());
      act(() => result.current.wait("Choose a Cast device…"));
      act(() => vi.advanceTimersByTime(CAST_NOTE_TIME * 2));
      expect(result.current.note).toBe("Choose a Cast device…");
      // E.g. no Cast device was found: on the bar of a round it would take a row of the field for the whole game
      act(() => result.current.tell("This browser cannot cast the game."));
      act(() => vi.advanceTimersByTime(CAST_NOTE_TIME - 1));
      expect(result.current.note).toBe("This browser cannot cast the game.");
      act(() => vi.advanceTimersByTime(1));
      expect(result.current.note).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
