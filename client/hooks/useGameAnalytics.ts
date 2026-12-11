import { useEffect, useRef } from "react";

import type { RoomState } from "../../shared/protocol";
import { gameEvents, GameMoment, gameMode, track } from "../analytics";

/**
 * Counts the game of a room as it goes on (see gameEvents). Only one device of a game counts it, the one
 * that runs it: the big screen of a hotseat game, the host of an online game and the page of single player.
 * Otherwise a game of four online players would be four games.
 */
export function useGameAnalytics(state: RoomState | null, counting: boolean) {
  const last = useRef<GameMoment | null>(null);

  useEffect(() => {
    if (!state) return;
    const before = last.current;
    last.current = { phase: state.phase, round: state.round };
    // The first state seen tells nothing: the page may have been opened in the middle of a game
    if (!before || !counting) return;
    for (const event of gameEvents(before, last.current, gameMode(state.mode))) track(event);
  }, [state, counting]);
}
