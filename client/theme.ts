import { useLayoutEffect, useSyncExternalStore } from "react";

/**
 * Whether the panels of the game are in their day look or their night look (issue 220). The device tells which it
 * is in (the light or the dark mode of the system), and the player can choose one of the two by hand: the choice
 * is remembered on the device, as the full screen and the sound are.
 */

/** What the player has chosen: to follow the device, or always the day or the night. */
export type ThemeChoice = "auto" | "day" | "night";

/** The look that is shown. */
export type Theme = "day" | "night";

export const THEME_KEY = "scorch.theme";

/** The choices in the order the switch steps through them. */
export const THEME_CHOICES: readonly ThemeChoice[] = ["auto", "day", "night"];

const DARK = "(prefers-color-scheme: dark)";

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

function stored(): ThemeChoice {
  try {
    const value = window.localStorage.getItem(THEME_KEY);
    return value === "day" || value === "night" ? value : "auto";
  } catch {
    return "auto";
  }
}

/** Whether the device is in its dark mode. A browser that does not tell is in the day. */
const deviceDark = () => typeof window !== "undefined" && (window.matchMedia?.(DARK)?.matches ?? false);

/** The look a choice shows on this device now. */
export const themeOf = (choice: ThemeChoice, dark = deviceDark()): Theme =>
  choice === "auto" ? (dark ? "night" : "day") : choice;

/** Chooses the look, and remembers it on the device. "auto" forgets the choice, so that the device decides again. */
export function setThemeChoice(choice: ThemeChoice) {
  try {
    if (choice === "auto") window.localStorage.removeItem(THEME_KEY);
    else window.localStorage.setItem(THEME_KEY, choice);
  } catch {
    // A browser that keeps nothing (a private window, a setting) follows the device again on the next visit
  }
  changed();
}

/** The choice after this one, for a switch that steps through them. */
export const nextThemeChoice = (choice: ThemeChoice): ThemeChoice =>
  THEME_CHOICES[(THEME_CHOICES.indexOf(choice) + 1) % THEME_CHOICES.length];

function subscribe(listener: () => void) {
  listeners.add(listener);
  const media = window.matchMedia?.(DARK);
  // The device changes its mode, e.g. at sunset, or the choice is changed in another tab of the game
  const storage = (event: StorageEvent) => event.key === THEME_KEY && listener();
  media?.addEventListener?.("change", listener);
  window.addEventListener("storage", storage);
  return () => {
    listeners.delete(listener);
    media?.removeEventListener?.("change", listener);
    window.removeEventListener("storage", storage);
  };
}

/** The choice of the player and the look it shows now; both change when the device or the choice does. */
export function useTheme(): { choice: ThemeChoice; theme: Theme } {
  const choice = useSyncExternalStore(subscribe, stored, () => "auto" as ThemeChoice);
  const dark = useSyncExternalStore(subscribe, deviceDark, () => false);
  return { choice, theme: themeOf(choice, dark) };
}

/**
 * Tells the page which look it is in: the styles read it from the root of the document (index.css). Without it the
 * page is in the day look. It is set before the page is painted, so that a page opened at night is never seen in
 * the look of the day first.
 */
export function useThemeOnPage() {
  const { theme } = useTheme();
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
}
