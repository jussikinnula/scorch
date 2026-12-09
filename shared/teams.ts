import type { TeamMode } from "./protocol";

/**
 * The teams of a game (docs/ORIGINAL.md, "Teams"). The manual of the original tells what each team mode is
 * in a line; how the players are put in teams and what exactly each mode pays are our own choices.
 */

/** The names of the team modes, as in the original. */
export const TEAM_MODE_NAMES: Record<TeamMode, string> = {
  none: "None",
  standard: "Standard",
  corporate: "Corporate",
  vicious: "Vicious"
};

/** The mark of a team, which stands for it where there is little room: a letter, A for the first. */
export const teamMark = (team: number) => String.fromCharCode(65 + team);

/** The name of a team. */
export const teamName = (team: number) => `Team ${teamMark(team)}`;

/**
 * The team mode a game is played in: that of its settings, when its players are of at least two teams. With
 * everyone in one team there is nobody to play against as a team, and the game is played as with no teams.
 */
export const teamsInPlay = (mode: TeamMode, players: readonly { team: number }[]): TeamMode =>
  new Set(players.map((player) => player.team)).size > 1 ? mode : "none";

/**
 * The team a new player is put in when it does not choose: the smaller of the first two teams, the first when
 * they are as large. The other teams are for those who choose them.
 */
export const smallerTeam = (players: readonly { team: number }[]) =>
  players.filter((player) => player.team === 1).length < players.filter((player) => player.team === 0).length ? 1 : 0;

/**
 * Whether two tanks are on the same side right now, so that the one loses points for hitting the other and a
 * computer player does not aim at it. In a Vicious game only while tanks of more than one team are left: after
 * that everyone is against everyone.
 *
 * @param teams The team of each player, by its id.
 * @param alive The ids of the players whose tanks are left in the round.
 */
export function areAllies(
  mode: TeamMode,
  teams: Readonly<Record<number, number>>,
  alive: readonly number[],
  a: number,
  b: number
) {
  if (mode === "none" || a === b || teams[a] === undefined || teams[a] !== teams[b]) return false;
  return mode !== "vicious" || new Set(alive.map((id) => teams[id])).size > 1;
}

/**
 * Whether a round is over with these tanks left: when at most one is, or, with Standard and Corporate teams,
 * when those that are left are all of one team. A Vicious round goes on until one tank is left.
 */
export function isRoundOver(mode: TeamMode, teams: Readonly<Record<number, number>>, alive: readonly number[]) {
  if (alive.length <= 1) return true;
  if (mode !== "standard" && mode !== "corporate") return false;
  return new Set(alive.map((id) => teams[id])).size <= 1;
}
