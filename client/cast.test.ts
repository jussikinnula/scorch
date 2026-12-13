import { afterEach, describe, expect, it, vi } from "vitest";

import { castProblem, castScreen, isCasting, isCastReceiver, listenToCaster, sendToCaster, sendToTv } from "./cast";
import type { RoomState } from "../shared/protocol";

/** A connection of a presentation, which keeps what is sent over it. */
const connection = () => {
  const sent: unknown[] = [];
  return Object.assign(new EventTarget(), {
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

  it("is not a receiver in an ordinary page", () => {
    expect(isCastReceiver()).toBe(false);
  });
});
