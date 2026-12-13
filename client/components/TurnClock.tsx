import React from "react";

/** From how many seconds left the clock of one's own turn warns, so that the turn is not lost by surprise. */
export const WARNING_TIME = 10;

/** Whether the seconds left of one's own turn are so few that the player is warned. */
export const isHurried = (seconds: number | null) => seconds !== null && seconds > 0 && seconds <= WARNING_TIME;

interface Props {
  /** The seconds that are left of the player's own turn, or null when it is not the player's turn. */
  seconds: number | null;
}

/**
 * The time left of the player's own turn, at the top of a list that covers the bar where it is told otherwise: the
 * weapons and the inventory on a phone. It is only shown, the turn goes on as before: holding a list open is not
 * a way to stop the game.
 */
export default function TurnClock({ seconds }: Props) {
  if (seconds === null || seconds <= 0) return null;
  const hurried = isHurried(seconds);
  return (
    <p className={`clock${hurried ? " clock--hurry" : ""}`} role="timer" aria-label="Time left">
      {hurried ? `Hurry! ${seconds} s left` : `Your turn · ${seconds} s`}
    </p>
  );
}
