import React, { useEffect, useRef } from "react";

import { ContinueIcon, PauseIcon } from "./Icons";

/** The pause of a single player game: whether it is on, and what turns it on and off. */
export interface Pause {
  paused: boolean;
  onPause: (paused: boolean) => void;
}

/**
 * The button that pauses a single player game, and the plate that is over the page during the pause. The Pause key does
 * the same. During the pause the keys of the game do nothing, as while the System Menu is open.
 *
 * @param onResult Whether the result of a round is shown, with a ResultPause on it: the pause is told there, and no
 * plate comes over the standings.
 */
export default function PauseButton({ paused, onPause, onResult = false }: Pause & { onResult?: boolean }) {
  const goOn = useRef<HTMLButtonElement>(null);
  const pause = useRef(onPause);
  pause.current = onPause;

  useEffect(() => {
    if (onResult) return;
    if (paused) goOn.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof Element && event.target.closest("dialog[open]")) return;
      if (paused) event.stopPropagation();
      if (event.repeat) return;
      if (event.key === "Pause") {
        event.preventDefault();
        pause.current(!paused);
      } else if (paused && event.key === "Escape") pause.current(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [paused, onResult]);

  return (
    <>
      <button
        type="button"
        className="button button--icon pause"
        aria-label={paused && onResult ? "Continue the game" : "Pause the game"}
        data-tip={paused && onResult ? "Continue the game (Pause)" : "Pause the game (Pause)"}
        onClick={() => onPause(!paused)}
      >
        {paused && onResult ? <ContinueIcon /> : <PauseIcon />}
      </button>
      {paused && !onResult && (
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

/**
 * The key on the result of a round that pauses the game between the rounds, and lets it go on. The result is there only
 * for a few seconds, and on a phone it covers the controls or they are on another page. The standings stay in view
 * during the pause, to be read in peace.
 */
export function ResultPause({ paused, onPause }: Pause) {
  const key = useRef<HTMLButtonElement>(null);

  // Paused before the result came: the plate of that pause, which had the focus, is gone
  useEffect(() => {
    if (paused) key.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Pause" || event.repeat) return;
      event.preventDefault();
      onPause(!paused);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paused, onPause]);

  return (
    <button
      ref={key}
      type="button"
      className={`button online__pause${paused ? " button--primary" : ""}`}
      onClick={() => onPause(!paused)}
    >
      {paused ? <ContinueIcon /> : <PauseIcon />}
      <span>{paused ? "Continue" : "Pause"}</span>
    </button>
  );
}
