import React, { useLayoutEffect, useRef } from "react";

import { PlayerInfo, RoomSettings, RoomState, ScoringMode, TeamMode } from "../../shared/protocol";
import { teamsInPlay } from "../../shared/teams";
import { playerColor } from "../colors";
import { RoundStart } from "../hooks/useRoundChange";
import { formatMoney } from "../money";
import Halo from "./Halo";
import { playChange } from "./standingsMotion";
import TankPicture from "./TankPicture";
import TeamMark from "./TeamMark";

interface Props {
  players: PlayerInfo[];
  /** How the game is scored, which decides the order of the players. */
  scoring: ScoringMode;
  /** The id of the player of this device, if it is one. */
  self?: number;
  /** Whether the money each player has is shown instead of its score: in the shop, where it is what can be spent. */
  money?: boolean;
  /** How the game is played in teams (`teamsInPlay`): in teams, the team of each player is marked. */
  teams?: TeamMode;
  /**
   * How the players were when the round that just ended began, in the result of the round: the list then tells what
   * the round changed, and moves from the old order to the new.
   */
  before?: RoundStart | null;
  /** How long after the list appeared that starts, in milliseconds. */
  delay?: number;
  /** How many times its usual pace that is played at (`paceOf`). */
  pace?: number;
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
 * Those who lead, who have the halo: everyone who is as good as the first, and nobody before someone has won a round
 * (with Greedy scoring, before someone is worth more than another). In a game of teams against each other, the players
 * of the team that leads.
 */
export function leadersOf(players: PlayerInfo[], scoring: ScoringMode, teams: TeamMode): Set<number> {
  if (teams === "standard" || teams === "corporate") {
    const team = winningTeam(players);
    return new Set(team === null ? [] : players.filter((player) => player.team === team).map(({ id }) => id));
  }
  const values = players.map((player) => rankOf(player, scoring));
  const best = Math.max(...values);
  const led = scoring === "greedy" ? best > Math.min(...values) : best > 0;
  return new Set(led ? players.filter((player) => rankOf(player, scoring) === best).map(({ id }) => id) : []);
}

/** A change of a sum: with its sign, in the form of the sums. */
const formatGain = (gain: number) => `${gain > 0 ? "+" : ""}${formatMoney(gain)}`;

/** About how many digits wide a sum is: a comma is narrower than a digit. */
const widthOf = (text: string) => text.replace(/,/g, "").length + (text.match(/,/g)?.length ?? 0) * 0.45;

/**
 * The standings of a game, as the rankings of the original: the players, their points (with Greedy
 * scoring their net worth) and the rounds each has won.
 *
 * After a round (`before`) the sums count up, and the rows go from their old places to the new ones (standingsMotion.ts).
 * The page has the new order and the new numbers from the start: what moves is only seen, and never read out.
 */
export default function Standings({
  players,
  scoring,
  self,
  money = false,
  teams = "none",
  before = null,
  delay = 0,
  pace = 1
}: Props) {
  const list = useRef<HTMLOListElement>(null);
  const order = ranked(players, scoring);
  const ids = order.map(({ id }) => id);
  const earlier = before ? ranked(before.players, scoring).map(({ id }) => id) : ids;
  const was = new Map((before?.players ?? []).map((player) => [player.id, player]));
  const leads = leadersOf(players, scoring, teams);
  const led = before ? leadersOf(before.players, scoring, teams) : leads;
  const sum = (player: PlayerInfo) => (money ? player.money : player.score);
  const gainOf = (player: PlayerInfo) => sum(player) - sum(was.get(player.id) ?? player);

  // The result is told before the state of the room that has its wins and points, and the room can be told again while
  // the result is shown. The change is played once, from when the list appeared: what comes later only corrects it
  const appeared = useRef<{ before: RoundStart; at: number } | null>(null);
  const told = order.map((player) => `${player.id}:${sum(player)}:${player.wins}:${leads.has(player.id)}`).join();
  useLayoutEffect(() => {
    if (!before || !list.current) return;
    if (appeared.current?.before !== before) appeared.current = { before, at: performance.now() };
    return playChange(list.current, { earlier, ids, led, leads, since: appeared.current.at + delay, pace });
  }, [before, told]);

  // In single player the name of the player is "You" already
  const isMarked = (player: PlayerInfo) => player.id === self && player.name !== "You";
  const label = money ? "Money" : scoring === "greedy" ? "Net worth" : "Score";
  /** The widest of some texts, in digits: the numbers are in columns, also while they count from the old to the new. */
  const widest = (texts: string[]) => `${Math.max(0, ...texts.map(widthOf))}ch`;

  /** A number of a row: what it is, and for one that changed the copy that is seen to count up to it. */
  const number = (kind: "money" | "wins", value: number, old: number | undefined) => {
    const text = kind === "money" ? formatMoney(value) : String(value);
    if (old === undefined || old === value) return text;
    return (
      <>
        <span className="visually-hidden">{text}</span>
        <span aria-hidden="true" data-count={kind} data-from={old} data-to={value}>
          {text}
        </span>
      </>
    );
  };

  return (
    <ol
      ref={list}
      className={`standings${before ? " standings--gains" : ""}`}
      style={
        {
          // How many rows there are, for a list whose rows share the height there is (index.css)
          "--players": players.length,
          // And how long the longest name is, with what is after it
          "--letters":
            Math.max(0, ...players.map((player) => player.name.length + (isMarked(player) ? 6 : 0))) +
            (teams === "none" ? 0 : 3),
          "--sum": widest([...players, ...was.values()].map((player) => formatMoney(sum(player)))),
          "--gain": widest(players.map((player) => formatGain(gainOf(player)))),
          "--won": widest(players.map(({ wins }) => String(wins)))
        } as React.CSSProperties
      }
    >
      {order.map((player, index) => {
        const old = was.get(player.id);
        const gain = gainOf(player);
        // Before the first round the places are only the order of joining: there is nothing to rise from
        const moved = before && before.round > 1 ? earlier.indexOf(player.id) - index : 0;
        // The light of one who no longer leads is there to go out
        const lit = leads.has(player.id) || led.has(player.id);
        const light = leads.has(player.id) ? undefined : { opacity: 0 };
        return (
          <li
            key={player.id}
            data-player={player.id}
            className={leads.has(player.id) ? "standings__leads" : undefined}
            style={{ "--player": playerColor(player.id) } as React.CSSProperties}
          >
            <span className="standings__plate" aria-hidden="true" />
            <span className="standings__lift" aria-hidden="true" />
            {lit && <span className="standings__gilt" style={light} aria-hidden="true" />}
            <span className="standings__place" data-place={index + 1} aria-hidden="true">
              {index + 1}
            </span>
            <span className="standings__tank" aria-hidden="true">
              {lit && (
                <span className="standings__halo" style={light}>
                  <Halo gilt />
                </span>
              )}
              <TankPicture type={player.tank} color={playerColor(player.id)} />
            </span>
            <span className="standings__name">
              {player.name}
              {isMarked(player) && " (you)"}
              {teams !== "none" && <TeamMark team={player.team} />}
            </span>
            {before && (
              <span className={`standings__move${moved < 0 ? " standings__move--down" : ""}`}>
                {moved !== 0 && (
                  <>
                    <svg viewBox="0 0 10 9" aria-hidden="true">
                      <path d={moved > 0 ? "M5 0 10 9H0Z" : "M5 9 0 0H10Z"} fill="currentColor" />
                    </svg>
                    <span aria-hidden="true">{Math.abs(moved)}</span>
                    <span className="visually-hidden">{`${moved > 0 ? "up" : "down"} ${Math.abs(moved)}`}</span>
                  </>
                )}
              </span>
            )}
            {before && (
              <span className={`standings__gain${gain < 0 ? " standings__gain--loss" : ""}`}>
                {gain !== 0 && formatGain(gain)}
              </span>
            )}
            <span className="standings__money" aria-label={`${label} of ${player.name}`}>
              {number("money", sum(player), old && sum(old))}
            </span>
            <span className="standings__wins" aria-label={`Rounds won by ${player.name}`}>
              {number("wins", player.wins, old?.wins)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
