/**
 * A trial of shot paths that the field shows through (issue 438): how much of a trace is seen, and whether the newest
 * one is solid. The look is chosen on the trial page (#/traces) and kept on the device, so that it can be tried in a
 * game on the preview too. Until a look is chosen for the game, the traces are solid as before.
 */
export interface TraceStyle {
  /** How much of a trace is seen: 1 is solid. */
  alpha: number;
  /** Whether the trace of the newest shot is solid, over the older ones that are seen through. */
  newest: boolean;
}

/** The levels to compare, the first of which is how the traces are drawn now. */
export const TRACE_LEVELS = [1, 0.8, 0.65, 0.5, 0.35] as const;

export const SOLID: TraceStyle = { alpha: 1, newest: false };

const KEY = "scorch.traceTrial";

function stored(): TraceStyle {
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Partial<TraceStyle> | null;
    if (value && (TRACE_LEVELS as readonly number[]).includes(value.alpha ?? NaN)) {
      return { alpha: value.alpha!, newest: value.newest === true };
    }
  } catch {
    // Nothing kept, or what is kept is not a look: the traces are solid
  }
  return SOLID;
}

let chosen: TraceStyle | undefined;

/** The look of the traces in a game on this device. */
export function traceStyle(): TraceStyle {
  chosen ??= typeof window === "undefined" ? SOLID : stored();
  return chosen;
}

/** Chooses the look of the traces in a game on this device. */
export function setTraceStyle(style: TraceStyle) {
  chosen = style;
  try {
    if (style.alpha === 1 && !style.newest) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(style));
  } catch {
    // A browser that keeps nothing has the look until the page is left
  }
}
