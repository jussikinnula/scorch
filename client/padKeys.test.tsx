// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import React, { useRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { PadPress } from "./gamepad";
import { useGamepad } from "./hooks/useGamepad";
import { useMenuKeys } from "./hooks/useMenuKeys";
import { nextBox, pressKey } from "./padKeys";

/** A control that presses a key in a menu, and nothing in a round. */
const key = (name: string, shiftKey = false): PadPress => ({
  round: null,
  menu: { key: name, shiftKey },
  repeat: false
});
const press = (name: string, shiftKey = false) => act(() => pressKey(key(name, shiftKey)));

describe("the next control the way of an arrow", () => {
  const box = (left: number, top: number) => ({ left, top, width: 100, height: 40 });
  // Two columns of two rows
  const grid = [box(0, 0), box(200, 0), box(0, 100), box(200, 100)];

  it("goes down a column and along a row, and nowhere past the edge", () => {
    expect(nextBox(grid[0], grid, { x: 0, y: 1 })).toBe(2);
    expect(nextBox(grid[0], grid, { x: 1, y: 0 })).toBe(1);
    expect(nextBox(grid[3], grid, { x: -1, y: 0 })).toBe(2);
    expect(nextBox(grid[3], grid, { x: 0, y: -1 })).toBe(1);
    expect(nextBox(grid[0], grid, { x: 0, y: -1 })).toBe(-1);
    expect(nextBox(grid[0], grid, { x: -1, y: 0 })).toBe(-1);
  });

  it("goes from a button to a row as wide as the page under it, and from such a row to nothing beside it", () => {
    const logo = box(0, 0);
    const row = { left: 0, top: 100, width: 1000, height: 40 };
    const small = box(450, 200);
    const boxes = [logo, row, small];
    expect(nextBox(logo, boxes, { x: 0, y: 1 })).toBe(1);
    expect(nextBox(row, boxes, { x: 1, y: 0 })).toBe(-1);
    expect(nextBox(row, boxes, { x: 0, y: 1 })).toBe(2);
    expect(nextBox(small, boxes, { x: 0, y: -1 })).toBe(1);
  });

  it("goes down from a wide row to the first of the row of buttons under it, and not from a row up to its side", () => {
    const wide = { left: 0, top: 0, width: 1000, height: 40 };
    const row = [box(0, 100), box(150, 100), box(300, 100), box(450, 100)];
    const corner = box(900, -400);
    const boxes = [wide, ...row, corner];
    expect(nextBox(wide, boxes, { x: 0, y: 1 })).toBe(1);
    expect(nextBox(row[3], boxes, { x: 1, y: 0 })).toBe(-1);
    expect(nextBox(row[3], boxes, { x: 0, y: -1 })).toBe(0);
  });

  it("goes to the next row that way, and in it to what is nearest the line, as the remote of a TV", () => {
    // A tab, the row of a setting a little to its right under it, and the button at the end of the page
    const tab = box(0, 0);
    const minus = box(150, 60);
    const start = { left: 0, top: 400, width: 300, height: 60 };
    const boxes = [tab, minus, start];
    expect(nextBox(tab, boxes, { x: 0, y: 1 })).toBe(1);
    expect(nextBox(minus, boxes, { x: 0, y: 1 })).toBe(2);
    expect(nextBox(start, boxes, { x: 0, y: -1 })).toBe(1);
  });
});

describe("a game controller on a page", () => {
  beforeEach(() => {
    // The page has no layout here: each element is a row under the one before it, in the order of the page
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const at = Array.from(document.body.querySelectorAll("*")).indexOf(this);
      return {
        left: 0,
        top: at * 40,
        width: 100,
        height: 30,
        right: 100,
        bottom: at * 40 + 30,
        x: 0,
        y: at * 40
      } as DOMRect;
    });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    delete document.documentElement.dataset.pad;
  });

  it("goes from nothing to the first control, along them with the D-pad, and presses one with A", () => {
    const chosen = vi.fn();
    render(
      <div>
        <button onClick={() => chosen("one")}>One</button>
        <button disabled>Not now</button>
        <button onClick={() => chosen("two")}>Two</button>
      </div>
    );
    press(" ");
    expect(chosen).not.toHaveBeenCalled();
    press("ArrowDown");
    expect(document.activeElement).toBe(screen.getByText("One"));
    expect(document.documentElement.dataset.pad).toBe("");
    press("ArrowDown");
    expect(document.activeElement).toBe(screen.getByText("Two"));
    // At the end it stays
    press("ArrowDown");
    expect(document.activeElement).toBe(screen.getByText("Two"));
    press(" ");
    expect(chosen).toHaveBeenCalledWith("two");
  });

  it("leaves the arrows to a menu that takes them, so that a press is one step", () => {
    const Menu = () => {
      const menu = useRef<HTMLDivElement>(null);
      useMenuKeys(menu);
      return (
        <div ref={menu}>
          {["Single player", "Hotseat", "Online"].map((name) => (
            <button key={name} data-menu-entry>
              {name}
            </button>
          ))}
        </div>
      );
    };
    render(<Menu />);
    press("ArrowDown");
    press("ArrowDown");
    expect(document.activeElement).toBe(screen.getByText("Hotseat"));
  });

  it("goes only through what is open over the page", () => {
    render(
      <div>
        <button>Under</button>
        <div role="dialog" aria-modal="true">
          <button>Stay</button>
          <button>Leave</button>
        </div>
      </div>
    );
    press("ArrowDown");
    expect(document.activeElement).toBe(screen.getByText("Stay"));
    press("ArrowUp");
    expect(document.activeElement).toBe(screen.getByText("Stay"));
  });

  it("goes back with B where the page has the way back, and not while something is open over it", () => {
    const back = vi.fn((event: React.MouseEvent) => event.preventDefault());
    const { rerender } = render(
      <a className="view__back" href="#/" onClick={back}>
        Back
      </a>
    );
    press("Escape");
    expect(back).toHaveBeenCalledTimes(1);
    rerender(
      <>
        <a className="view__back" href="#/" onClick={back}>
          Back
        </a>
        <div aria-modal="true" />
      </>
    );
    press("Escape");
    expect(back).toHaveBeenCalledTimes(1);
  });

  it("goes through the tabs with the bumpers", () => {
    const Tabs = () => {
      const [at, setAt] = useState(0);
      return (
        <div role="tablist">
          {["Weapons", "Accessories", "Sell"].map((name, index) => (
            <button key={name} role="tab" aria-selected={at === index} onClick={() => setAt(index)}>
              {name}
            </button>
          ))}
        </div>
      );
    };
    render(<Tabs />);
    press("Tab");
    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent("Accessories");
    press("Tab");
    press("Tab");
    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent("Sell");
    press("Tab", true);
    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent("Accessories");
  });

  it("changes a slider and a choice from a list with the D-pad, as React hears a change", () => {
    const Rows = () => {
      const [volume, setVolume] = useState(5);
      const [look, setLook] = useState("plain");
      return (
        <div>
          <input
            type="range"
            aria-label="Volume"
            min={0}
            max={10}
            value={volume}
            onChange={(e) => setVolume(+e.target.value)}
          />
          <output aria-label="Volume value">{volume}</output>
          <select aria-label="Look" value={look} onChange={(e) => setLook(e.target.value)}>
            <option value="plain">Plain</option>
            <option value="sunset">Sunset</option>
          </select>
          <output aria-label="Look value">{look}</output>
        </div>
      );
    };
    render(<Rows />);
    press("ArrowDown");
    press("ArrowRight");
    press("ArrowRight");
    press("ArrowLeft");
    expect(screen.getByLabelText("Volume value")).toHaveTextContent("6");
    press("ArrowDown");
    expect(document.activeElement).toBe(screen.getByLabelText("Look"));
    press("ArrowRight");
    expect(screen.getByLabelText("Look value")).toHaveTextContent("sunset");
    // A goes round the choices
    press(" ");
    expect(screen.getByLabelText("Look value")).toHaveTextContent("plain");
  });
});

describe("a controller in a round", () => {
  beforeEach(() => {
    // The page has no layout here: each element is a row under the one before it, in the order of the page
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const at = Array.from(document.body.querySelectorAll("*")).indexOf(this);
      return {
        left: 0,
        top: at * 40,
        width: 100,
        height: 30,
        right: 100,
        bottom: at * 40 + 30,
        x: 0,
        y: at * 40
      } as DOMRect;
    });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    delete document.documentElement.dataset.round;
    delete document.documentElement.dataset.pad;
  });

  // The left stick: A and D in a round, the arrows in a menu
  const stickLeft: PadPress = {
    round: { key: "a", shiftKey: false },
    menu: { key: "ArrowLeft", shiftKey: false },
    repeat: false
  };
  const heard = () => {
    const keys: string[] = [];
    const listen = (event: KeyboardEvent) => keys.push(event.key);
    window.addEventListener("keydown", listen);
    onTestFinished(() => window.removeEventListener("keydown", listen));
    return keys;
  };

  it("presses the key of the round while a round is played, and nothing of the page", () => {
    render(
      <div>
        <button>One</button>
        <button>Two</button>
      </div>
    );
    act(() => screen.getByText("Two").focus());
    const keys = heard();
    document.documentElement.dataset.round = "";
    act(() => pressKey(stickLeft));
    expect(keys).toEqual(["a"]);
    expect(document.activeElement).toBe(screen.getByText("Two"));
    // Up and down of the left stick do nothing in a round
    act(() => pressKey({ round: null, menu: { key: "ArrowUp", shiftKey: false }, repeat: false }));
    expect(keys).toEqual(["a"]);
    expect(document.activeElement).toBe(screen.getByText("Two"));
  });

  it("presses the key of the menus in what is open over the round, and on a page", () => {
    render(
      <div role="dialog" aria-modal="true">
        <button>One</button>
        <button>Two</button>
      </div>
    );
    act(() => screen.getByText("Two").focus());
    const keys = heard();
    document.documentElement.dataset.round = "";
    act(() => pressKey(stickLeft));
    expect(keys).toEqual(["ArrowLeft"]);
    // Up of the left stick, which does nothing in a round, goes up in the dialog
    act(() => pressKey({ round: null, menu: { key: "ArrowUp", shiftKey: false }, repeat: false }));
    expect(document.activeElement).toBe(screen.getByText("One"));
  });

  it("scrolls the page with the right stick in a menu", () => {
    const scrollBy = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    render(<button>One</button>);
    act(() => pressKey({ round: { key: "ArrowDown", shiftKey: false }, menu: { scroll: 40 }, repeat: false }));
    expect(scrollBy).toHaveBeenCalledWith({ top: 40 });
  });

  it("scrolls the main part of the page, which scrolls under the top bar, when nothing has the focus", () => {
    const pageScroll = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    render(
      <main style={{ overflowY: "auto" }}>
        <p>A long list</p>
      </main>
    );
    const main = document.querySelector("main")!;
    Object.defineProperty(main, "scrollHeight", { configurable: true, value: 2000 });
    Object.defineProperty(main, "clientHeight", { configurable: true, value: 500 });
    const scrollBy = vi.fn();
    main.scrollBy = scrollBy;
    act(() => pressKey({ round: null, menu: { scroll: -40 }, repeat: false }));
    expect(scrollBy).toHaveBeenCalledWith({ top: -40 });
    expect(pageScroll).not.toHaveBeenCalled();
  });
});

describe("the controllers that are read", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("reads a connected controller at each picture, and stops when none is left", () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
    let pads: (Partial<Gamepad> | null)[] = [];
    Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => pads });
    const presses: PadPress[] = [];
    const Page = () => {
      useGamepad((each) => presses.push(each));
      return null;
    };
    render(<Page />);
    const frame = () => frames.shift()?.(0);
    // Nothing is connected: the first look finds nothing and asks for no more pictures
    frame();
    expect(frames).toHaveLength(0);

    pads = [{ index: 0, id: "Xbox Wireless Controller", mapping: "standard", buttons, axes: [0, 0, 0, 0] }];
    window.dispatchEvent(new Event("gamepadconnected"));
    buttons[0] = { pressed: true, touched: true, value: 1 };
    frame();
    frame();
    expect(presses).toEqual([
      { round: { key: "i", shiftKey: false }, menu: { key: " ", shiftKey: false }, repeat: false }
    ]);
    expect(frames).toHaveLength(1);
    pads = [null];
    frame();
    expect(frames).toHaveLength(0);
  });
});
