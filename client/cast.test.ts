import { afterEach, describe, expect, it, vi } from "vitest";

import { castProblem, castScreen, isCasting, isCastReceiver, receiveHostKey } from "./cast";

/** A connection of a presentation, as the page on the TV sees it. */
const connection = () => Object.assign(new EventTarget(), { state: "connected", send: () => {} });

const message = (data: unknown) => Object.assign(new Event("message"), { data: JSON.stringify(data) });

describe("casting the screen", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "presentation");
  });

  it("tells a cancelled choice from a browser that cannot cast", () => {
    expect(castProblem(new DOMException("", "NotAllowedError"))).toBeNull();
    expect(castProblem(new DOMException("", "NotFoundError"))).toBe("No display was found that can show this page.");
    expect(castProblem(new Error("?"))).toBe("This browser cannot show the game on a TV.");
  });

  it("takes the host key of its own room on the TV, from a connection that is there or comes later", async () => {
    const first = connection();
    const list = Object.assign(new EventTarget(), { connections: [first] });
    Object.defineProperty(navigator, "presentation", {
      configurable: true,
      value: { receiver: { connectionList: Promise.resolve(list) } }
    });
    expect(isCastReceiver()).toBe(true);

    const key = receiveHostKey("abc");
    await new Promise((resolve) => setTimeout(resolve));
    first.dispatchEvent(message({ type: "scorch-host", room: "other", hostKey: "wrong" }));
    first.dispatchEvent(Object.assign(new Event("message"), { data: "not json" }));
    const later = connection();
    list.dispatchEvent(Object.assign(new Event("connectionavailable"), { connection: later }));
    later.dispatchEvent(message({ type: "scorch-host", room: "abc", hostKey: "right" }));
    await expect(key).resolves.toBe("right");
  });

  it("tells when the cast is ended on the TV or from the cast menu of the browser", async () => {
    const started = connection();
    vi.stubGlobal(
      "PresentationRequest",
      class {
        start = () => Promise.resolve(started);
      }
    );
    const onEnd = vi.fn();
    await castScreen("https://example.com/#/screen/abc", "abc", "key", onEnd);
    expect(isCasting()).toBe(true);
    Object.assign(started, { state: "terminated" });
    started.dispatchEvent(new Event("terminate"));
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(isCasting()).toBe(false);
  });

  it("is not a receiver in an ordinary page", () => {
    expect(isCastReceiver()).toBe(false);
  });
});
