import React from "react";

import { PlayerInfo, ScoringMode } from "../../shared/protocol";
import { playerColor } from "../colors";
import { formatMoney } from "../money";

interface Props {
  players: PlayerInfo[];
  /** How the game is scored, which decides the order of the players. */
  scoring: ScoringMode;
  /** The id of the player of this device, if it is one. */
  self?: number;
  /** Whether the money each player has is shown instead of its score: in the shop, where it is what can be spent. */
  money?: boolean;
}

/**
 * What the players are ranked by: the rounds they have won, as the original does with Basic and
 * Standard scoring (measured: one with a win and less points was above one with none), or their net
 * worth with Greedy scoring.
 */
export const rankOf = (player: PlayerInfo, scoring: ScoringMode) => (scoring === "greedy" ? player.score : player.wins);

/** The players in the order of the ranking, the best first. Those who are as good are in the order they joined. */
export const ranked = (players: PlayerInfo[], scoring: ScoringMode) =>
  [...players].sort((a, b) => rankOf(b, scoring) - rankOf(a, scoring) || a.id - b.id);

/** The winner of a game: the first of the ranking, if no one is as good. One who won no round has not won the game. */
export function overallWinner(players: PlayerInfo[], scoring: ScoringMode) {
  const [winner, second] = ranked(players, scoring);
  if (!winner) return null;
  const bar = second ? rankOf(second, scoring) : scoring === "greedy" ? -Infinity : 0;
  return rankOf(winner, scoring) > bar ? winner : null;
}

/**
 * The standings of a game, as the rankings of the original: the players, their points (with Greedy
 * scoring their net worth) and the rounds each has won.
 */
export default function Standings({ players, scoring, self, money = false }: Props) {
  const label = money ? "Money" : scoring === "greedy" ? "Net worth" : "Score";
  return (
    <ol className="standings">
      {ranked(players, scoring).map((player) => (
        <li key={player.id}>
          <span className="players__color" style={{ background: playerColor(player.id) }} />
          <span className="standings__name">
            {player.name}
            {player.id === self && " (you)"}
          </span>
          <span className="standings__money" aria-label={`${label} of ${player.name}`}>
            {formatMoney(money ? player.money : player.score)}
          </span>
          <span className="standings__wins" aria-label={`Rounds won by ${player.name}`}>
            {player.wins}
          </span>
        </li>
      ))}
    </ol>
  );
}
