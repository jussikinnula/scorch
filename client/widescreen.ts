import { useSyncExternalStore } from "react";

/** Whether this device extends the playing field to the available width (issue 569). */
const WIDESCREEN_KEY = "scorch.widescreen";
const listeners = new Set<() => void>();
let sessionChoice = false;

function widescreenOn(): boolean {
  try {
    return window.localStorage.getItem(WIDESCREEN_KEY) === "on";
  } catch {
    return sessionChoice;
  }
}

export function setWidescreen(on: boolean) {
  sessionChoice = on;
  try {
    if (on) window.localStorage.setItem(WIDESCREEN_KEY, "on");
    else window.localStorage.removeItem(WIDESCREEN_KEY);
  } catch {
    // When storage is unavailable, the choice still applies while this page is open.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const storage = (event: StorageEvent) => {
    if (event.key === WIDESCREEN_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", storage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", storage);
  };
}

export function useWidescreen(): boolean {
  return useSyncExternalStore(subscribe, widescreenOn, () => false);
}
