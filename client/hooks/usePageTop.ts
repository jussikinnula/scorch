import { RefObject, useLayoutEffect } from "react";

import { Route, toHash } from "../routes";

/**
 * Opens each page at its top. The pages share one box that scrolls (main), and it kept the place of the page before:
 * the lobby of a new online game opened where the settings of the game had been scrolled to (#349).
 *
 * A page that the browser goes back or forward to is left as it is: its entry in the history has been here before,
 * which a mark in the entry tells.
 */
export function usePageTop(route: Route, box: RefObject<HTMLElement | null>) {
  const address = toHash(route);
  useLayoutEffect(() => {
    if ((window.history.state as { seen?: boolean } | null)?.seen) return;
    window.history.replaceState({ seen: true }, "");
    if (box.current) box.current.scrollTop = 0;
  }, [address, box]);
}
