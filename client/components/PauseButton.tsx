import React, { useEffect, useRef } from "react";

import { PauseIcon } from "./Icons";

/** The pause of a single player game: whether it is on, and what turns it on and off. */
export interface Pause {
  paused: boolean;
  onPause: (paused: boolean) => void;
}

/**
 * The button that pauses a single player game, and the plate that is over the page during the pause. The Pause key does
 * the same. During the pause the keys of the game do nothing, as while the System Menu is open.
 */
export default function PauseButton({ paused, onPause }: Pause) {
  const goOn = useRef<HTMLButtonElement>(null);
  const pause = useRef(onPause);
  pause.current = onPause;

  useEffect(() => {
    if (paused) goOn.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (paused) event.stopPropagation();
      if (event.repeat) return;
      if (event.key === "Pause") {
        event.preventDefault();
        pause.current(!paused);
      } else if (paused && event.key === "Escape") pause.current(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [paused]);

  return (
    <>
      <button
        type="button"
        className="button button--icon pause"
        aria-label="Pause the game"
        data-tip="Pause the game (Pause)"
        onClick={() => onPause(true)}
      >
        <PauseIcon />
      </button>
      {paused && (
        <div className="ask">
          <div className="ask__plate" role="dialog" aria-modal="true" aria-labelledby="pause-title">
            <h2 id="pause-title">Paused</h2>
            <p>The shots, the clocks and the computers wait for you.</p>
            <div className="ask__answers">
              <button type="button" className="button button--primary" ref={goOn} onClick={() => onPause(false)}>
                Continue
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
