import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BESIDE, SETTLE, startScreen } from "./screen";

const MISSILE = "The left tank fires it at the right one.";

/** The page as the site makes it, with items 300 pixels high from the top of the window. */
function page() {
  document.body.innerHTML = `
    <nav class="groups"></nav>
    <div class="arsenal"><div>${["missile", "nuke", "shield"]
      .map(
        (id) =>
          `<article class="item" id="${id}" data-scene="${MISSILE} ${id}"><h3>The ${id}</h3><p class="item__summary"></p></article>`
      )
      .join("")}</div>
      <aside class="screen-place"><figure class="screen" hidden>
        <p class="screen__name"></p><div class="screen__field"></div>
        <figcaption><span class="screen__tells"></span><button class="screen__stop">Stop</button></figcaption>
      </figure></aside></div>`;
  return document.querySelector<HTMLElement>(".arsenal")!;
}

const at = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const watchOf = (id: string) => at(`#${id} .item__watch`) as HTMLButtonElement;

describe("the screen on the page of the weapons", () => {
  let scrolled = 0;
  let wide = true;
  let still = false;
  let see: (ratio: number) => void;
  let turn: () => void;
  const shows: [string, string][] = [];
  const show = vi.fn((id: string, mode: string) => void shows.push([id, mode]));
  const load = vi.fn(async () => ({ openScreen: () => show }));

  /** Starts the page, and waits until what draws the screen would have been loaded. */
  const start = async () => {
    startScreen(page(), load);
    await vi.advanceTimersByTimeAsync(1);
    see(1);
    await vi.advanceTimersByTimeAsync(1);
  };
  const scrollTo = (y: number) => {
    scrolled = y;
    window.dispatchEvent(new Event("scroll"));
  };

  beforeEach(() => {
    vi.useFakeTimers();
    [scrolled, wide, still] = [0, true, false];
    shows.length = 0;
    vi.clearAllMocks();
    vi.stubGlobal("scrollBy", vi.fn());
    vi.stubGlobal("matchMedia", (query: string) => ({
      get matches() {
        return query === BESIDE ? wide : still;
      },
      addEventListener: (_: string, listener: () => void) => query === BESIDE && (turn = listener)
    }));
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(told: (entries: { intersectionRatio: number }[]) => void) {
          see = (ratio) => told([{ intersectionRatio: ratio }]);
        }
        observe() {}
      }
    );
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const index = ["missile", "nuke", "shield"].indexOf(this.id);
      // The middle of the screen is at 150
      if (index < 0) return new DOMRect(0, 100, 100, 100);
      return new DOMRect(0, index * 300 - scrolled, 100, 300);
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("shows the item level with it, by its name and with what is seen", async () => {
    await start();
    expect(shows.at(-1)).toEqual(["missile", "moving"]);
    expect(at(".screen__name").textContent).toBe("The missile");
    scrollTo(300);
    await vi.advanceTimersByTimeAsync(SETTLE + 1);
    expect(shows.at(-1)).toEqual(["nuke", "moving"]);
    expect(at(".screen__name").textContent).toBe("The nuke");
    expect(at(".screen__tells").textContent).toBe(`${MISSILE} nuke`);
  });

  it("does not start the scenes that are scrolled past", async () => {
    await start();
    scrollTo(300);
    await vi.advanceTimersByTimeAsync(SETTLE / 2);
    scrollTo(600);
    await vi.advanceTimersByTimeAsync(SETTLE + 1);
    expect(shows.map(([id]) => id)).not.toContain("nuke");
    expect(shows.at(-1)).toEqual(["shield", "moving"]);
  });

  it("loads nothing before it is seen, and rests when it is out of sight or the tab is hidden", async () => {
    startScreen(page(), load);
    await vi.advanceTimersByTimeAsync(1000);
    expect(load).not.toHaveBeenCalled();
    see(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(load).toHaveBeenCalledTimes(1);
    see(0);
    expect(shows.at(-1)).toEqual(["missile", "off"]);
    see(1);
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(shows.at(-1)).toEqual(["missile", "off"]);
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(shows.at(-1)).toEqual(["missile", "moving"]);
  });

  it("can be stopped, and shows stills until it is played again", async () => {
    await start();
    at(".screen__stop").click();
    expect(at(".screen__stop").textContent).toBe("Play");
    expect(shows.at(-1)).toEqual(["missile", "still"]);
    scrollTo(300);
    await vi.advanceTimersByTimeAsync(SETTLE + 1);
    expect(shows.at(-1)).toEqual(["nuke", "still"]);
    at(".screen__stop").click();
    expect(shows.at(-1)).toEqual(["nuke", "moving"]);
  });

  it("shows stills from the start to one who wants less motion", async () => {
    still = true;
    await start();
    expect(shows.at(-1)).toEqual(["missile", "still"]);
    expect(at(".screen__stop").textContent).toBe("Play");
  });

  it("is opened in the item by its button in a narrow window, one at a time", async () => {
    wide = false;
    await start();
    expect(at(".screen").hidden).toBe(true);
    expect(load).not.toHaveBeenCalled();
    watchOf("nuke").click();
    await vi.advanceTimersByTimeAsync(1);
    expect(at("#nuke .screen").hidden).toBe(false);
    expect(shows.at(-1)).toEqual(["nuke", "moving"]);
    expect(watchOf("nuke").getAttribute("aria-expanded")).toBe("true");
    watchOf("shield").click();
    expect(at("#nuke .screen")).toBeNull();
    expect(shows.at(-1)).toEqual(["shield", "moving"]);
    expect(watchOf("nuke").getAttribute("aria-expanded")).toBe("false");
    watchOf("shield").click();
    expect(at(".screen").hidden).toBe(true);
    expect(shows.at(-1)).toEqual(["shield", "off"]);
  });

  it("goes between the text and its side when the window is turned", async () => {
    wide = false;
    await start();
    watchOf("nuke").click();
    await vi.advanceTimersByTimeAsync(1);
    wide = true;
    turn();
    await vi.advanceTimersByTimeAsync(SETTLE + 1);
    expect(at(".screen-place .screen").hidden).toBe(false);
    expect(shows.at(-1)).toEqual(["missile", "moving"]);
    wide = false;
    turn();
    expect(at(".screen").hidden).toBe(true);
    expect(shows.at(-1)).toEqual(["missile", "off"]);
  });

  it("leaves the page as it is without scripts when what draws it does not load", async () => {
    load.mockRejectedValueOnce(new Error("offline"));
    await start();
    expect(at(".screen").hidden).toBe(true);
    expect(document.querySelectorAll(".item__watch")).toHaveLength(0);
  });
});
