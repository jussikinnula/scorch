import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { RoomState } from "../shared/protocol";
import { gameEvents, pagePath, startAnalytics, stopAnalytics, track, trackPage, trackShop } from "./analytics";
import { analyticsWebsiteId } from "./analyticsConfig.mjs";
import { useGameAnalytics } from "./hooks/useGameAnalytics";

describe("the website id of a build", () => {
  it("is there only in a production build at the root of the site", () => {
    expect(analyticsWebsiteId({ websiteId: "abc", mode: "production", base: "/" })).toBe("abc");
    // Development, and the previews of pull requests, which are at /pr-N/ of previews.scorch.mobile
    expect(analyticsWebsiteId({ websiteId: "abc", mode: "development", base: "/" })).toBe("");
    expect(analyticsWebsiteId({ websiteId: "abc", mode: "production", base: "/pr-12/" })).toBe("");
    // Without a website id nothing is counted
    expect(analyticsWebsiteId({ websiteId: undefined, mode: "production", base: "/" })).toBe("");
    expect(analyticsWebsiteId({ websiteId: " ", mode: "production", base: "/" })).toBe("");
  });
});

describe("the path of a view", () => {
  it("leaves out the code of a room", () => {
    expect(pagePath({ view: "home" })).toBe("/");
    expect(pagePath({ view: "solo" })).toBe("/solo");
    expect(pagePath({ view: "new" })).toBe("/online/new");
    expect(pagePath({ view: "screen", room: "abc123" })).toBe("/screen");
    expect(pagePath({ view: "join", token: "XYZ789" })).toBe("/join");
  });
});

describe("the events of a game", () => {
  it("tell a game started, the rounds played and the game finished", () => {
    expect(gameEvents({ phase: "lobby", round: 0 }, { phase: "playing", round: 1 }, "hotseat")).toEqual([
      { name: "game-started", data: { mode: "hotseat" } }
    ]);
    // A state of the same round, e.g. a change of the wind, is nothing
    expect(gameEvents({ phase: "playing", round: 1 }, { phase: "playing", round: 1 }, "solo")).toEqual([]);
    expect(gameEvents({ phase: "playing", round: 1 }, { phase: "shop", round: 1 }, "solo")).toEqual([
      { name: "round-played", data: { mode: "solo" } }
    ]);
    // Without the shop the next round follows at once
    expect(gameEvents({ phase: "playing", round: 1 }, { phase: "playing", round: 2 }, "solo")).toEqual([
      { name: "round-played", data: { mode: "solo" } }
    ]);
    expect(gameEvents({ phase: "shop", round: 1 }, { phase: "playing", round: 2 }, "solo")).toEqual([]);
    expect(gameEvents({ phase: "playing", round: 3 }, { phase: "finished", round: 3 }, "online")).toEqual([
      { name: "round-played", data: { mode: "online" } },
      { name: "game-finished", data: { mode: "online", rounds: 3 } }
    ]);
    expect(gameEvents({ phase: "finished", round: 3 }, { phase: "lobby", round: 0 }, "online")).toEqual([]);
  });
});

describe("counting", () => {
  const umami = { track: vi.fn() };
  /** What was sent to Umami: the payloads that its own properties were given to. */
  const sent = () =>
    umami.track.mock.calls.map(([payload]) =>
      payload({ website: "abc", url: "/#/screen/abc123", hostname: "scorch.mobile" })
    );

  beforeEach(() => {
    window.location.hash = "#/screen/abc123";
  });

  afterEach(() => {
    stopAnalytics();
    delete window.umami;
    umami.track.mockReset();
    document.head.querySelectorAll("script").forEach((script) => script.remove());
    window.location.hash = "";
  });

  it("sends nothing without a website id", () => {
    startAnalytics("");
    window.umami = umami;
    trackPage({ view: "home" });
    track({ name: "phone-joined" });
    expect(umami.track).not.toHaveBeenCalled();
    expect(document.head.querySelector("script")).toBeNull();
  });

  it("loads Umami without its own tracking, and sends what waited when it has loaded", () => {
    startAnalytics("abc");
    const script = document.head.querySelector<HTMLScriptElement>("script")!;
    expect(script.src).toBe("https://cloud.umami.is/script.js");
    expect(script.dataset.websiteId).toBe("abc");
    expect(script.dataset.autoTrack).toBe("false");

    trackPage({ view: "screen", room: "abc123" });
    track({ name: "game-started", data: { mode: "hotseat" } });
    expect(umami.track).not.toHaveBeenCalled();

    window.umami = umami;
    script.dispatchEvent(new Event("load"));
    // The address of the page, with the code of the room in its hash, is never sent
    expect(sent()).toEqual([
      { website: "abc", hostname: "scorch.mobile", url: "/screen", title: "SCORCH" },
      { website: "abc", hostname: "scorch.mobile", url: "/screen", name: "game-started", data: { mode: "hotseat" } }
    ]);
  });

  it("counts the shop once each time it opens", () => {
    startAnalytics("abc");
    window.umami = umami;
    trackShop("abc123", 1, "online");
    trackShop("abc123", 1, "online");
    trackShop("abc123", 2, "online");
    expect(sent().map((payload) => payload.name)).toEqual(["shop-used", "shop-used"]);
  });

  it("counts a game only on the device that runs it, and not from the first state it sees", () => {
    startAnalytics("abc");
    window.umami = umami;
    const room = (phase: RoomState["phase"], round: number) => ({ mode: "online", phase, round }) as RoomState;

    // A player who is not the host counts nothing
    const player = renderHook(({ state }) => useGameAnalytics(state, false), {
      initialProps: { state: room("lobby", 0) }
    });
    player.rerender({ state: room("playing", 1) });
    expect(umami.track).not.toHaveBeenCalled();

    // A page opened in the middle of a game does not count it as started
    const host = renderHook(({ state }) => useGameAnalytics(state, true), {
      initialProps: { state: room("playing", 2) }
    });
    expect(umami.track).not.toHaveBeenCalled();
    host.rerender({ state: room("finished", 2) });
    expect(sent().map((payload) => payload.name)).toEqual(["round-played", "game-finished"]);
  });
});
