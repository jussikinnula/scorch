import { useRef, useState } from "react";

import { PlayerInfo } from "../../shared/protocol";
import { Api, useApiMessages } from "./useApiConnection";

/** The players as they were when a round began, for the standings to tell what the round changed. */
export interface RoundStart {
  round: number;
  players: PlayerInfo[];
}

/**
 * How the players were when the round that ended began, from the end of the round on. Null when that is not known: the
 * page was opened, or its connection lost, in the middle of the round, and what is told then has the points of the
 * round in it already.
 *
 * The messages are followed and not the state of the view: several can come before the view is drawn again.
 */
export function useRoundChange(api: Api, room: string): RoundStart | null {
  const start = useRef<RoundStart | null>(null);
  const playing = useRef(0);
  // Whether something may have been missed since the last state of the room
  const gap = useRef(true);
  if (!api.connected) gap.current = true;
  const [change, setChange] = useState<RoundStart | null>(null);

  useApiMessages(api, (message) => {
    if (message.type === "room" && message.state.room === room) {
      const { phase, round, players, settings } = message.state;
      if (phase !== "playing") playing.current = 0;
      else if (playing.current !== round) {
        // The first that is told of a round is how it began: what was bought before it is paid, and nothing is hit yet
        playing.current = round;
        if (!gap.current) start.current = { round, players };
        // Before the first round nobody has anything, whenever the page was opened. The net worth is not known so
        else if (round === 1 && settings.scoring !== "greedy")
          start.current = { round, players: players.map((player) => ({ ...player, wins: 0, score: 0 })) };
        else start.current = null;
      }
      gap.current = false;
    } else if (message.type === "roundOver") {
      setChange(start.current?.round === message.round ? start.current : null);
    }
  });

  return change;
}
