import { useEffect } from "react";

import { isDesktop } from "../desktop";

/** The buttons at the side of a mouse, which go back and forward in the history. */
const SIDE_BUTTONS = [3, 4];

/**
 * In the application for Windows and Mac the back button of a mouse does nothing during a game. A browser shows its
 * history and has a button for it; the application shows none, and a press by accident ended a single player game
 * without asking.
 */
export function useStayInGame() {
  useEffect(() => {
    if (!isDesktop()) return;
    // The browser goes back when the button is let go
    const onUp = (event: MouseEvent) => {
      if (SIDE_BUTTONS.includes(event.button)) event.preventDefault();
    };
    window.addEventListener("mouseup", onUp, true);
    return () => window.removeEventListener("mouseup", onUp, true);
  }, []);
}
