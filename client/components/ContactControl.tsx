import React from "react";

interface Props {
  /** How many Contact Triggers the player has. */
  count: number;
  /** Whether one is armed for the next shot. */
  armed: boolean;
  onArm: (armed: boolean) => void;
}

/**
 * The Contact Trigger of the next shot, turned on and off as with the minus key of the original: armed, the
 * projectiles of the shot explode where they land instead of burrowing into the dirt. Shown only to a player
 * who has one, in a game with Tunneling.
 */
export default function ContactControl({ count, armed, onArm }: Props) {
  if (count <= 0) return null;
  return (
    <button
      type="button"
      className={`button button--small${armed ? " button--chosen" : ""}`}
      aria-pressed={armed}
      onClick={() => onArm(!armed)}
    >
      Contact × {count}
    </button>
  );
}
