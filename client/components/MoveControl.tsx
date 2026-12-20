import React, { useEffect, useRef } from "react";

import { MOVE_INTERVAL } from "../../shared/sim/move";
import WeaponIcon from "./WeaponIcon";

interface Props {
  /** The units of fuel the tank has. */
  fuel: number;
  disabled?: boolean;
  /** Whether the arrow keys move the tank now (F, as the Moving Control Panel of the original). */
  active?: boolean;
  /** Takes a step to the left (-1) or to the right (1). */
  onMove: (direction: -1 | 1) => void;
}

/**
 * The buttons that move the tank with its fuel, as the Moving Control Panel of the original: a button
 * held down keeps the tank going a step at a time, as fast as the server lets it, until it is let go.
 */
export default function MoveControl({ fuel, disabled = false, active = false, onMove }: Props) {
  const timer = useRef<number | null>(null);
  const move = useRef(onMove);
  move.current = onMove;

  const stop = () => {
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
  };
  const start = (direction: -1 | 1) => {
    stop();
    move.current(direction);
    timer.current = window.setInterval(() => move.current(direction), MOVE_INTERVAL);
  };
  useEffect(() => stop, []);
  useEffect(() => {
    if (disabled) stop();
  }, [disabled]);

  const button = (direction: -1 | 1, label: string, arrow: string) => (
    <button
      type="button"
      className="button bar__step move__button"
      aria-label={label}
      disabled={disabled}
      onPointerDown={(event) => {
        event.preventDefault();
        start(direction);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      // A key press of a focused button takes a single step
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          // Not also the keys of the game: the space bar would fire
          event.preventDefault();
          event.stopPropagation();
          move.current(direction);
        }
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {arrow}
    </button>
  );

  return (
    // As the angle and the power beside it: the value in a window between its two buttons
    <div className={`bar__group move${active ? " move--active" : ""}`} role="group" aria-label="Move">
      {button(-1, "Move left", "◀")}
      {/* The word, or on a wide window the fuel can of the status bar of the original, which leaves the bar its
          one row (index.css, #471) */}
      <span className="bar__value move__fuel">
        <small className="bar__word">Fuel</small>
        <WeaponIcon id="fuel" />
        <output aria-label="Fuel" className="bar__digits bar__digits--4">
          {fuel}
        </output>
      </span>
      {button(1, "Move right", "▶")}
    </div>
  );
}
