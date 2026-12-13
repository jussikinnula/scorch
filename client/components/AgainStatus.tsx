import React from "react";

import { RoomState } from "../../shared/protocol";
import { useCountdown } from "../hooks/useCountdown";

interface Props {
  state: RoomState;
}

/**
 * On the results of a hotseat game, the big screen (and the remote control of a TV it is cast to) tells how long the
 * players have to choose Play again on their phones, and who has. The time is the server's, so all of them agree.
 */
export default function AgainStatus({ state }: Props) {
  const seconds = useCountdown(state.again ? state.again.time : null, state);
  if (!state.again) return null;
  const names = state.again.chosen.map((id) => state.players.find((player) => player.id === id)?.name ?? "?");
  return (
    <p className="again" role="status" aria-label="Play again">
      <span className="again__time">
        The next game starts {seconds ? `in ${seconds} s` : "now"} with those who choose Play again on their phones.
      </span>{" "}
      <span>{names.length > 0 ? `In it: ${names.join(", ")}.` : "Nobody has chosen yet."}</span>
    </p>
  );
}
