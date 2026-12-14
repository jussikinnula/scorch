import { HIT_TRIAL_NOW, HitTrial } from "./effects";

/**
 * The variants of the sounds of hits chosen on the trial page #/sounds (issue 290), kept for the tab: a single player
 * round started from the page, or the page loaded again, hears them. It goes with the page once they are chosen.
 */

const KEY = "scorch.hit-trial";

export function loadHitTrial(): HitTrial {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(KEY) ?? "{}") as Partial<HitTrial>;
    return { ...HIT_TRIAL_NOW, ...saved };
  } catch {
    return HIT_TRIAL_NOW;
  }
}

export function saveHitTrial(trial: HitTrial) {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(trial));
  } catch {
    // Not kept, then: the page still uses it
  }
}
