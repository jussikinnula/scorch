import React from "react";

import { canGoFullScreen, enterFullScreen, isInstalled, leaveFullScreen, useFullScreen } from "../fullScreen";
import { FullScreenIcon } from "./Icons";

/**
 * A switch, as a picture, that shows the whole game on the whole screen without the bars of the browser, and
 * back. It is the same switch at the top of the pages and in the bar of a round: the whole page goes into full
 * screen, so it stays so from the front page to the field and back. It is not there where the browser cannot do
 * it (Safari on an iPhone) or where the game has the whole screen already, opened from the home screen.
 *
 * With labelled it has its word beside the picture, as the switches of the sound beside it at the top of the
 * pages. Where the top of the page has no room for it, only the picture is shown (index.css).
 */
export default function FullScreenButton({ className, labelled = false }: { className?: string; labelled?: boolean }) {
  const full = useFullScreen();

  if (!canGoFullScreen() || (!full && isInstalled())) return null;

  return (
    <button
      type="button"
      className={`button button--small ${labelled ? "button--pictured" : "button--icon"}${className ? ` ${className}` : ""}`}
      aria-pressed={full}
      aria-label="Full screen"
      data-tip={full ? "Leave the full screen" : "Full screen"}
      onClick={() => (full ? leaveFullScreen() : enterFullScreen())}
    >
      <FullScreenIcon full={full} />
      {labelled && <span className="full-screen__word">Full screen</span>}
    </button>
  );
}
