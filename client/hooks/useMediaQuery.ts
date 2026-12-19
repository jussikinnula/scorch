import { useEffect, useState } from "react";

/** Whether the window matches a media query, kept up to date as the window changes, e.g. when the phone is turned. */
export function useMediaQuery(query: string) {
  const matches = () => typeof window !== "undefined" && !!window.matchMedia?.(query).matches;
  const [matched, setMatched] = useState(matches);
  useEffect(() => {
    const list = window.matchMedia?.(query);
    const onChange = () => setMatched(!!list?.matches);
    onChange();
    list?.addEventListener?.("change", onChange);
    return () => list?.removeEventListener?.("change", onChange);
  }, [query]);
  return matched;
}
