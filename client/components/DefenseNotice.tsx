import React from "react";

interface Props {
  /** Whether the player owns Auto Defense and is not done yet: it is told to raise its shields now. */
  mine: boolean;
  /** Who the others wait for, as a sentence: "Ann is raising shields." */
  waiting: string;
  /** The seconds that are left of the turn, when they are known. */
  time: number | null;
  /** Where it is: on the phone of a hotseat game, over the field of an online game, or in the inventory. */
  place: "phone" | "field" | "inventory";
  /** What the owner raises its shields with, under the prompt: the accessories on the phone of a hotseat game. */
  children?: React.ReactNode;
}

/**
 * The prompt of the Auto Defense turn at the start of a round, which nobody should miss: to its owner, that the
 * shields are raised now and the time for it; to the others, who they wait for. It is there only while the turn is.
 */
export default function DefenseNotice({ mine, waiting, time, place, children }: Props) {
  const clock = time !== null && time > 0 ? <span className="defense__time">{time}</span> : null;
  return (
    <div
      className={`defense defense--${place}${mine ? " defense--mine" : ""}`}
      role="status"
      aria-label={mine ? "Your Auto Defense" : "Auto Defense of the others"}
    >
      <p className="defense__title">
        Auto Defense
        {clock}
      </p>
      {mine ? (
        <p className="defense__text">
          <strong>Raise your shields now.</strong>{" "}
          {place === "inventory" ? "Close this, then press Done." : "Then press Done."}
        </p>
      ) : (
        <p className="defense__text">
          <strong>{waiting}</strong> Wait: the shooting starts after.
        </p>
      )}
      {children}
    </div>
  );
}
