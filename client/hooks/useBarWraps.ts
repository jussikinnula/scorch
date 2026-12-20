import { RefObject, useEffect, useLayoutEffect, useRef } from "react";

/** How far apart the middles of two parts of the bar may be on one row: they are of different heights. */
const SAME_ROW = 8;

/** The parts of the bar as they are laid out: the controls of the aim are parts of the bar itself (index.css). */
function parts(bar: HTMLElement) {
  return [...bar.querySelectorAll<HTMLElement>(":scope > *, :scope > .bar__aim > *")].filter((part) => {
    const box = part.getBoundingClientRect();
    return box.width > 0 && box.height > 0;
  });
}

/** Whether the parts of the bar are on more than one row. */
export function wraps(bar: HTMLElement) {
  const middles = parts(bar).map((part) => {
    const box = part.getBoundingClientRect();
    return box.top + box.height / 2;
  });
  return middles.some((middle) => Math.abs(middle - middles[0]) > SAME_ROW);
}

/**
 * Marks the bar of a round with `data-wraps` when it takes a second row even with the name and the weapon cut short.
 * On a wide window they give way so that the bar stays one row (#471); where that is not enough, as for one who owns
 * much, the second row has room for them, and they are whole again (index.css). The bar is measured without the mark
 * each time, before it is drawn, so that it is cut short again as soon as one row is enough.
 */
export function useBarWraps(ref: RefObject<HTMLElement | null>) {
  // The bar is there only in a round, so it is looked for after each render, and watched while it is the same one
  const watched = useRef<{ bar: HTMLElement; stop: () => void } | null>(null);
  useLayoutEffect(() => {
    const bar = ref.current;
    if (watched.current?.bar === bar) return;
    watched.current?.stop();
    watched.current = null;
    if (!bar || typeof ResizeObserver === "undefined" || typeof MutationObserver === "undefined") return;
    const check = () => {
      bar.removeAttribute("data-wraps");
      if (wraps(bar)) bar.setAttribute("data-wraps", "");
    };
    check();
    // A wider or narrower window, and what is on the bar, which changes with the turn and what the player owns
    const resize = new ResizeObserver(check);
    resize.observe(bar);
    const change = new MutationObserver(check);
    change.observe(bar, { childList: true, subtree: true, characterData: true });
    watched.current = {
      bar,
      stop: () => {
        resize.disconnect();
        change.disconnect();
      }
    };
  });
  useEffect(() => () => watched.current?.stop(), []);
}
