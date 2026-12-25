import { useEffect, useSyncExternalStore } from "react";

import { isDesktop } from "./desktop";

/**
 * The whole game on the whole screen: the root of the page goes into full screen, so that it stays so when the
 * view changes between the front page, the lobby, the shop and the field. The views are in the hash of the
 * address, and a change of the hash does not load the page again, so the browser does not leave full screen.
 *
 * A browser goes into full screen only from a click or a key of the user, never when the page opens. So the
 * choice is remembered on the device, and while it is on and the page is not on the whole screen, the first
 * click or key anywhere asks for it again: after a reload, or after the device was put away for a while.
 */

/** Safari on an iPad and older Safaris have the API under the names of WebKit. */
type WebKitDocument = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type WebKitElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

export const FULL_SCREEN_KEY = "scorch.fullScreen";

const page = () => document as WebKitDocument;

/** Whether the page is on the whole screen now. */
export const isFullScreen = () => Boolean(page().fullscreenElement ?? page().webkitFullscreenElement);

/**
 * Whether the game was opened from the home screen of a phone, where it has the whole screen already without
 * the API (the web app manifest asks for it).
 */
export function isInstalled() {
  if (typeof window === "undefined") return false;
  if ((navigator as Navigator & { standalone?: boolean }).standalone) return true;
  // A page in the full screen of the API matches "fullscreen" too: that is not an installed one
  const match = (mode: string) => window.matchMedia?.(`(display-mode: ${mode})`).matches ?? false;
  return match("standalone") || (match("fullscreen") && !isFullScreen());
}

/**
 * Whether the browser can show the page on the whole screen. Safari on an iPhone cannot: there the game gets the
 * whole screen when it is added to the home screen and opened from there.
 */
export function canGoFullScreen() {
  return typeof document !== "undefined" && Boolean(page().fullscreenEnabled ?? page().webkitFullscreenEnabled);
}

function wanted() {
  try {
    return window.localStorage.getItem(FULL_SCREEN_KEY) === "on";
  } catch {
    return false;
  }
}

function remember(on: boolean) {
  try {
    if (on) window.localStorage.setItem(FULL_SCREEN_KEY, "on");
    else window.localStorage.removeItem(FULL_SCREEN_KEY);
  } catch {
    // A browser that keeps nothing (a private window, a setting) asks again on the next visit
  }
}

/** A request that has not been answered yet: a second click meanwhile does not ask again. */
let asking = false;

function request() {
  if (asking || isFullScreen()) return;
  const root = document.documentElement as WebKitElement;
  asking = true;
  // A browser that refuses (no gesture, a setting) leaves the page as it was
  void Promise.resolve(root.requestFullscreen ? root.requestFullscreen() : root.webkitRequestFullscreen?.())
    .catch(() => undefined)
    .finally(() => {
      asking = false;
    });
}

/** Puts the game on the whole screen, and remembers it. Call it from a click or a key of the user. */
export function enterFullScreen() {
  remember(true);
  request();
}

/** Leaves the whole screen, and forgets the choice. */
export function leaveFullScreen() {
  remember(false);
  if (!isFullScreen()) return;
  void Promise.resolve(document.exitFullscreen ? document.exitFullscreen() : page().webkitExitFullscreen?.()).catch(
    () => undefined
  );
}

/** The Keyboard API of Chromium, which gives the page a key that is otherwise the browser's own. */
type LockingNavigator = Navigator & { keyboard?: { lock?: (keys: string[]) => Promise<void> } };

/**
 * In the application for Windows and Mac the page gets Esc also on the whole screen, where it otherwise only leaves
 * the whole screen and the page is told nothing: an open menu stayed open. What Esc then does is told in
 * useFullScreenChoice. In a browser Esc stays the way out, as its players know it.
 */
function takeEscape() {
  if (!isDesktop() || !isFullScreen()) return;
  // Without it Esc leaves the whole screen, as in a browser
  void (navigator as LockingNavigator).keyboard?.lock?.(["Escape"]).catch(() => undefined);
}

/** Whether Esc closes something of its own at this element: a list that is open, or what is written in a search. */
const takesEscape = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (!!target.closest("select") || (target instanceof HTMLInputElement && target.type === "search" && !!target.value));

function subscribe(changed: () => void) {
  document.addEventListener("fullscreenchange", changed);
  document.addEventListener("webkitfullscreenchange", changed);
  return () => {
    document.removeEventListener("fullscreenchange", changed);
    document.removeEventListener("webkitfullscreenchange", changed);
  };
}

/** Whether the page is on the whole screen, kept up to date. */
export function useFullScreen() {
  return useSyncExternalStore(subscribe, isFullScreen, () => false);
}

/**
 * Keeps the choice of the whole screen for the whole game: asks for it again on the first click or key while it
 * is on, and forgets it when the user leaves the whole screen in the way of the browser (Esc, or the back
 * gesture of a phone), which is as much a choice as the switch. A page that is being left, or that is not seen
 * (a phone put away), leaves the whole screen too: that does not change the choice.
 *
 * In the application Esc comes to the page (takeEscape): it leaves the whole screen when nothing on the page took it.
 */
export function useFullScreenChoice() {
  useEffect(() => {
    if (!canGoFullScreen()) return;
    let leaving = false;
    const left = () => {
      leaving = true;
    };
    const changed = () => {
      takeEscape();
      if (!isFullScreen() && !leaving && document.visibilityState !== "hidden") remember(false);
    };
    const gesture = (event: Event) => {
      // Esc is the way out of the whole screen, not into it
      if (event instanceof KeyboardEvent && event.key === "Escape") return;
      if (wanted() && !isFullScreen() && !isInstalled()) request();
    };
    // What is open takes Esc by stopping the event or by preventing what it does. The Esc that the B of a game
    // controller presses (client/padKeys.ts) has no code: it never leaves the whole screen
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !event.code || event.repeat || !isDesktop() || !isFullScreen()) return;
      if (takesEscape(event.target)) return;
      // After everyone who listens has had it
      setTimeout(() => {
        if (!event.defaultPrevented) leaveFullScreen();
      });
    };
    takeEscape();
    window.addEventListener("pagehide", left);
    window.addEventListener("beforeunload", left);
    window.addEventListener("keydown", escape);
    // In the capture, so that a switch that stops the event still counts as the gesture
    document.addEventListener("click", gesture, true);
    document.addEventListener("keydown", gesture, true);
    const unsubscribe = subscribe(changed);
    return () => {
      window.removeEventListener("pagehide", left);
      window.removeEventListener("beforeunload", left);
      window.removeEventListener("keydown", escape);
      document.removeEventListener("click", gesture, true);
      document.removeEventListener("keydown", gesture, true);
      unsubscribe();
    };
  }, []);
}
