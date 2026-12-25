import { useSyncExternalStore } from "react";

/** A window of a computer: wider and higher than a phone, also one held sideways. The same as in index.css. */
const WIDE = "(min-width: 900px) and (min-height: 501px)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia?.(WIDE);
  query?.addEventListener("change", onChange);
  return () => query?.removeEventListener("change", onChange);
}

/** Whether the window has room for a page over another. */
export function useWideWindow(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia?.(WIDE)?.matches ?? false);
}
