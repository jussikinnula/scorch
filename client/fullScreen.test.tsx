import { act, cleanup, render } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DesktopBridge } from "./desktop";
import { enterFullScreen, FULL_SCREEN_KEY, leaveFullScreen, useFullScreenChoice } from "./fullScreen";

/** A browser with the Fullscreen API, in which the page is on the whole screen or not as the test says. */
function browser() {
  let element: Element | null = null;
  Object.defineProperty(document, "fullscreenEnabled", { configurable: true, value: true });
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => element });
  const set = (on: boolean) => {
    element = on ? document.documentElement : null;
    document.dispatchEvent(new Event("fullscreenchange"));
  };
  const request = vi.fn(() => Promise.resolve());
  const exit = vi.fn(() => Promise.resolve());
  document.documentElement.requestFullscreen = request;
  document.exitFullscreen = exit;
  return { set, request, exit };
}

function Choice() {
  useFullScreenChoice();
  return null;
}

describe("the whole game on the whole screen", () => {
  beforeEach(() => window.localStorage.clear());

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    Reflect.deleteProperty(document, "fullscreenEnabled");
    Reflect.deleteProperty(document, "fullscreenElement");
    window.localStorage.clear();
  });

  it("asks for the whole page and remembers the choice", () => {
    const { request } = browser();
    enterFullScreen();
    expect(request).toHaveBeenCalledOnce();
    expect(request.mock.contexts[0]).toBe(document.documentElement);
    expect(window.localStorage.getItem(FULL_SCREEN_KEY)).toBe("on");
  });

  it("forgets the choice when the switch leaves the whole screen", () => {
    const { set, exit } = browser();
    enterFullScreen();
    set(true);
    leaveFullScreen();
    expect(exit).toHaveBeenCalledOnce();
    expect(window.localStorage.getItem(FULL_SCREEN_KEY)).toBeNull();
  });

  it("asks again on the first click when the choice is on, as after a reload", async () => {
    const { request, set } = browser();
    window.localStorage.setItem(FULL_SCREEN_KEY, "on");
    render(<Choice />);
    document.body.click();
    expect(request).toHaveBeenCalledOnce();
    await act(async () => set(true));
    // On the whole screen already: a click is only a click
    document.body.click();
    expect(request).toHaveBeenCalledOnce();
  });

  it("does not ask on a click when the choice is off", () => {
    const { request } = browser();
    render(<Choice />);
    document.body.click();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    expect(request).not.toHaveBeenCalled();
  });

  it("does not take Esc as the gesture to go back in", () => {
    const { request } = browser();
    window.localStorage.setItem(FULL_SCREEN_KEY, "on");
    render(<Choice />);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(request).not.toHaveBeenCalled();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(request).toHaveBeenCalledOnce();
  });

  it("forgets the choice when the user leaves with Esc", async () => {
    const { set } = browser();
    render(<Choice />);
    enterFullScreen();
    await act(async () => set(true));
    await act(async () => set(false));
    expect(window.localStorage.getItem(FULL_SCREEN_KEY)).toBeNull();
  });

  describe("in the application for Windows and Mac", () => {
    const lock = vi.fn(() => Promise.resolve());
    const esc = (target: EventTarget = document.body, code = "Escape") =>
      target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code, bubbles: true, cancelable: true }));
    beforeEach(() => {
      vi.useFakeTimers();
      lock.mockClear();
      Object.defineProperty(navigator, "keyboard", { configurable: true, value: { lock } });
      window.scorchDesktop = {} as DesktopBridge;
    });
    afterEach(() => {
      vi.useRealTimers();
      Reflect.deleteProperty(navigator, "keyboard");
      delete window.scorchDesktop;
    });

    it("has Esc come to the page on the whole screen, which a browser does not", () => {
      const { set } = browser();
      render(<Choice />);
      expect(lock).not.toHaveBeenCalled();
      act(() => set(true));
      expect(lock).toHaveBeenCalledExactlyOnceWith(["Escape"]);
      act(() => set(false));
      delete window.scorchDesktop;
      act(() => set(true));
      expect(lock).toHaveBeenCalledOnce();
    });

    it("keeps the game on the whole screen when Esc is pressed for Settings", () => {
      const { set, exit } = browser();
      render(<Choice />);
      act(() => set(true));
      esc();
      vi.runAllTimers();
      expect(exit).not.toHaveBeenCalled();
    });

    it("stays on the whole screen when Esc closed something", () => {
      const { set, exit } = browser();
      render(<Choice />);
      act(() => set(true));
      // One that listens after the switch does, as a page opened later
      const prevent = (event: Event) => event.preventDefault();
      window.addEventListener("keydown", prevent);
      esc();
      vi.runAllTimers();
      window.removeEventListener("keydown", prevent);
      // And one that stops the event, as the menus of a round do
      const stop = (event: Event) => event.stopPropagation();
      window.addEventListener("keydown", stop, true);
      esc();
      vi.runAllTimers();
      window.removeEventListener("keydown", stop, true);
      expect(exit).not.toHaveBeenCalled();
    });

    it("leaves Esc to a list, to what is written in a search, and to the B of a game controller", () => {
      const { set, exit } = browser();
      render(
        <>
          <Choice />
          <select />
          <input type="search" defaultValue="dirt" />
        </>
      );
      act(() => set(true));
      esc(document.querySelector("select")!);
      esc(document.querySelector("input")!);
      esc(document.body, "");
      vi.runAllTimers();
      expect(exit).not.toHaveBeenCalled();
    });
  });

  it("keeps the choice when the page is left, as on a reload", async () => {
    const { set } = browser();
    render(<Choice />);
    enterFullScreen();
    await act(async () => set(true));
    window.dispatchEvent(new Event("pagehide"));
    await act(async () => set(false));
    expect(window.localStorage.getItem(FULL_SCREEN_KEY)).toBe("on");
  });

  it("keeps the choice when the page goes out of sight, as a phone put away", async () => {
    const { set } = browser();
    render(<Choice />);
    enterFullScreen();
    await act(async () => set(true));
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    await act(async () => set(false));
    expect(window.localStorage.getItem(FULL_SCREEN_KEY)).toBe("on");
  });
});
