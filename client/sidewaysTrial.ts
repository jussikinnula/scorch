import { useEffect, useSyncExternalStore } from "react";

import { ACCESSORIES } from "../shared/accessories";
import { TurnMode } from "../shared/protocol";
import { Api } from "./hooks/useApiConnection";

/**
 * The trial of how a round is laid out on a phone held sideways (issue 325, the page #/sideways): which layout this
 * device shows. It goes once one is chosen.
 */

export const LAYOUTS = [
  { name: "Now", text: "The panel as it is in the game today." },
  {
    name: "Two pages",
    text: "The panel beside the field has two pages: Aim for the shot, and More for the fuel, the guidance and the items."
  },
  {
    name: "Both sides",
    text: "The field is in the middle. The angle, the fuel and the items are at the left thumb, the power, the weapon and FIRE at the right."
  },
  {
    name: "Corner",
    text: "The shot is one row under the field, and everything else is a column at the right."
  }
] as const;

const KEY = "scorch.trial.sideways";
const SIDEWAYS = "(orientation: landscape) and (max-height: 500px) and (min-width: 520px)";

const listeners = new Set<() => void>();
let chosen: number | null = null;

function load() {
  if (chosen !== null) return chosen;
  try {
    chosen = Number(window.localStorage.getItem(KEY)) || 0;
  } catch {
    chosen = 0;
  }
  if (!LAYOUTS[chosen]) chosen = 0;
  return chosen;
}

export function chooseLayout(layout: number) {
  chosen = layout;
  try {
    window.localStorage.setItem(KEY, String(layout));
  } catch {
    // It is chosen until the page is loaded again
  }
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  const query = window.matchMedia?.(SIDEWAYS);
  query?.addEventListener?.("change", listener);
  return () => {
    listeners.delete(listener);
    query?.removeEventListener?.("change", listener);
  };
};

/** The layout that was chosen, whichever way the phone is held. */
export const useChosenLayout = () => useSyncExternalStore(subscribe, load);

/** The layout to show now: 0, as in the game, unless the phone is held sideways. */
export const useSidewaysLayout = () =>
  useSyncExternalStore(subscribe, () => (window.matchMedia?.(SIDEWAYS)?.matches ? load() : 0));

/** Whether the switch of the layouts is shown in a round: on a device that has opened the page of the trial. */
export function isTrying() {
  try {
    return window.localStorage.getItem(KEY) !== null;
  } catch {
    return chosen !== null && chosen > 0;
  }
}
/** The page of the trial is open: from now on the rounds of this device have the switch. */
export const useTrying = () => useEffect(() => chooseLayout(load()), []);

let round: TurnMode | null = null;
/** The next single player round is one of the trial, with everything there is to own. */
export const startTrialRound = (turns: TurnMode) => {
  round = turns;
};
/** The turns of the round that was asked for, if one was: it is told once. */
export function takeTrialRound() {
  const asked = round;
  round = null;
  return asked;
}

/** Buys one of each accessory in the first shop and is ready. Not Auto Defense, which would start with a turn of its own. */
export function equip(api: Api) {
  let done = false;
  api.subscribe((message) => {
    if (done || message.type !== "room" || message.state.phase !== "shop") return;
    done = true;
    window.setTimeout(() => {
      for (const item of ACCESSORIES) if (item.kind !== "auto") api.send({ type: "buy", weapon: item.id });
      api.send({ type: "ready" });
    }, 50);
  });
}
