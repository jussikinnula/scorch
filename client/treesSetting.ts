import { useSyncExternalStore } from "react";

/**
 * Whether this device draws the trees of the field (issue 386). They are our own and only a look, so they can be
 * turned off; they are on unless turned off. Remembered on the device, as the quality of the graphics is.
 */
export const TREES_KEY = "scorch.trees.shown";

const listeners = new Set<() => void>();

export function treesShown(): boolean {
  try {
    return window.localStorage.getItem(TREES_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setTreesShown(shown: boolean) {
  try {
    if (shown) window.localStorage.removeItem(TREES_KEY);
    else window.localStorage.setItem(TREES_KEY, "off");
  } catch {
    // A browser that keeps nothing has them on again on the next visit
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Turned on or off in another tab of the game
  const storage = (event: StorageEvent) => event.key === TREES_KEY && listener();
  window.addEventListener("storage", storage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", storage);
  };
}

/** Whether this device draws the trees. */
export function useTreesShown(): boolean {
  return useSyncExternalStore(subscribe, treesShown, () => true);
}
