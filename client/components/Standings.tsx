import React, { useContext } from "react";

import { PlayerInfo, RoomSettings, RoomState, ScoringMode } from "../../shared/protocol";
import { teamsInPlay } from "../../shared/teams";
import { playerColor } from "../colors";
import { LeaderboardTrial } from "../leaderboardTrial";
import { formatMoney } from "../money";
import Leaderboard from "./Leaderboard";
import TeamMark from "./TeamMark";

interface Props {
  players: PlayerInfo[];
  /** How the game is scored, which decides the order of the players. */
  scoring: ScoringMode;
  /** The id of the player of this device, if it is one. */
  self?: number;
  /** Whether the money each player has is shown instead of its score: in the shop, where it is what can be spent. */
  money?: boolean;
  /** Whether the game is played in teams: the team of each player is marked. */
  teams?: boolean;
}

/**
 * The players of the game that the room has played: not those who joined the next one while its players chose to
 * play again (issue 264), who have no result in it.
 */
export const resultPlayers = (state: RoomState) => {
  const joined = state.again?.joined ?? [];
  return joined.length > 0 ? state.players.filter((player) => !joined.includes(player.id)) : state.players;
};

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
 * The team that won a game of teams against each other: the one that won more rounds than any other, whatever
 * the scoring. Every player of a team has the rounds its team won. Null when no team won more than the others.
 */
export function winningTeam(players: PlayerInfo[]) {
  const wins = new Map<number, number>();
  for (const player of players) wins.set(player.team, Math.max(wins.get(player.team) ?? 0, player.wins));
  const [first, second] = [...wins].sort((a, b) => b[1] - a[1]);
  return first && first[1] > (second?.[1] ?? 0) ? first[0] : null;
}

/**
 * How a game ended. With Standard and Corporate teams a team wins it, or none does; otherwise, and in a
 * Vicious game, where only the last tank wins a round, a player does, or none.
 */
export function gameOutcome(players: PlayerInfo[], settings: Pick<RoomSettings, "scoring" | "teams">) {
  const mode = teamsInPlay(settings.teams, players);
  if (mode === "standard" || mode === "corporate") {
    return { byTeam: true, team: winningTeam(players), winner: null };
  }
  return { byTeam: false, team: null, winner: overallWinner(players, settings.scoring) };
}

/**
 * The standings of a game, as the rankings of the original: the players, their points (with Greedy
 * scoring their net worth) and the rounds each has won.
 */
export default function Standings({ players, scoring, self, money = false, teams = false }: Props) {
  // Only the page of the trial sets it (issue 317)
  const trial = useContext(LeaderboardTrial);
  if (trial) return <Leaderboard {...{ players, scoring, self, money, teams, trial }} />;
  const label = money ? "Money" : scoring === "greedy" ? "Net worth" : "Score";
  return (
    // How many rows there are, for a list whose rows share the height there is (index.css)
    <ol className="standings" style={{ "--players": players.length } as React.CSSProperties}>
      {ranked(players, scoring).map((player) => (
        <li key={player.id}>
          <span className="players__color" style={{ background: playerColor(player.id) }} />
          <span className="standings__name">
            {player.name}
            {player.id === self && " (you)"}
            {teams && <TeamMark team={player.team} />}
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
