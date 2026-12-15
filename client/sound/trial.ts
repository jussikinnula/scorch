import type { ExplosionTrial } from "./effects";

/**
 * The explosions chosen on the trial page #/sounds (issue 290), kept for the tab: a round started from the page, or
 * the page loaded again, hears them. It goes with the page once they are chosen.
 */

const KEY = "scorch.explosion-trial";
export const EXPLOSION_TRIALS: readonly ExplosionTrial[] = ["now", "crackle", "blast", "mixed"];

export function loadTrial(): ExplosionTrial {
  try {
    const saved = window.sessionStorage.getItem(KEY);
    return EXPLOSION_TRIALS.find((trial) => trial === saved) ?? "now";
  } catch {
    return "now";
  }
}

export function saveTrial(trial: ExplosionTrial) {
  try {
    window.sessionStorage.setItem(KEY, trial);
  } catch {
    // Not kept, then: the page still uses it
  }
}
