/**
 * A trial of the close-up of a tall phone held upright (issues 368, 379 and 380): where the window is, what it shows
 * while a shot flies, and how a finger chooses the target of a guidance system. The choice is made on the trial page
 * (#/close-up) and kept on the device, so that it can be tried in a game on the preview. Until something else is
 * chosen, the game has the look that is recommended.
 */
export interface CloseUpStyle {
  /** Where the window is: between the field and the controls, under the controls, or nowhere (as before). */
  place: "between" | "under" | "off";
  /** What it shows while a shot flies: the own tank still, the shot, or nothing. */
  flight: "stay" | "follow" | "away";
  /** Whether a finger lifted from the field chooses the target of a guidance system there, or only a tap does. */
  lift: boolean;
  /** Whether a thin line goes on from the barrel the way it points. */
  line: boolean;
}

export const CLOSE_UP_PLACES = ["between", "under", "off"] as const;
export const CLOSE_UP_FLIGHTS = ["stay", "follow", "away"] as const;

/** The look that is recommended, which the game has until another is chosen. */
export const RECOMMENDED: CloseUpStyle = { place: "between", flight: "follow", lift: true, line: false };

const KEY = "scorch.closeUpTrial";

/** A style from what was kept, with the recommended look for what is missing or not known. */
export function readStyle(value: unknown): CloseUpStyle {
  const kept = (typeof value === "object" && value !== null ? value : {}) as Partial<
    Record<keyof CloseUpStyle, unknown>
  >;
  const of = <T extends string>(choices: readonly T[], at: unknown, otherwise: T) =>
    choices.includes(at as T) ? (at as T) : otherwise;
  return {
    place: of(CLOSE_UP_PLACES, kept.place, RECOMMENDED.place),
    flight: of(CLOSE_UP_FLIGHTS, kept.flight, RECOMMENDED.flight),
    lift: typeof kept.lift === "boolean" ? kept.lift : RECOMMENDED.lift,
    line: typeof kept.line === "boolean" ? kept.line : RECOMMENDED.line
  };
}

let chosen: CloseUpStyle | undefined;

/** The close-up in a game on this device. */
export function closeUpStyle(): CloseUpStyle {
  if (chosen) return chosen;
  try {
    chosen = readStyle(JSON.parse(window.localStorage.getItem(KEY) ?? "null"));
  } catch {
    chosen = RECOMMENDED;
  }
  return chosen;
}

/** Chooses the close-up in a game on this device. */
export function setCloseUpStyle(style: CloseUpStyle) {
  chosen = style;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(style));
  } catch {
    // A browser that keeps nothing has the choice until the page is left
  }
}
