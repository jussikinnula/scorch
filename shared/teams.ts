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

/**
 * The two teams of a game, after the two words of the name of the original: a name, and an emblem that stands
 * for the team beside the name of a player. An emblem is a small picture of dots, drawn in the colour of the
 * team: a flame and a mountain. The names and the emblems are our own.
 */
export const TEAM_LIST = [
  {
    name: "Scorch",
    colour: "#ff8a1f",
    emblem: ["...#...", "...##..", "..###..", ".####.#", ".######", "##.####", ".#####."]
  },
  {
    name: "Earth",
    colour: "#7ddc5a",
    emblem: [".......", "...#...", "..###..", "..###.#", ".#####.", ".######", "#######"]
  }
] as const;

/** The dots of the emblem of a team: where each is, from the top left corner of the emblem. */
export const emblemDots = (team: number) =>
  (TEAM_LIST[team]?.emblem ?? []).flatMap((row, y) => [...row].flatMap((dot, x) => (dot === "#" ? [{ x, y }] : [])));

/** The name of a team. */
export const teamName = (team: number) => `Team ${TEAM_LIST[team]?.name ?? team + 1}`;

/** How many players each of the two teams has. */
export const teamSizes = (players: readonly { team: number }[]) =>
  TEAM_LIST.map((_, team) => players.filter((player) => player.team === team).length);

/** Whether teams of these sizes are even: as many players in both, or one more in one of them. */
export const areEven = (sizes: readonly number[]) => Math.abs((sizes[0] ?? 0) - (sizes[1] ?? 0)) <= 1;

/**
 * Whether a player of a team may change to another: only when the teams stay even after it. So in teams that
 * are as large nobody can change, and in others only a player of the larger one.
 */
export function mayChangeTeam(players: readonly { team: number }[], from: number, to: number) {
  if (from === to) return true;
  const sizes = teamSizes(players);
  sizes[from]--;
  sizes[to]++;
  return areEven(sizes);
}

/**
 * The players that change their team so that the teams become even, when a player has left and they are not:
 * the last ones of the larger team, as many as it takes.
 */
export function movedToEven<Player extends { team: number }>(players: readonly Player[]): Player[] {
  const sizes = teamSizes(players);
  const larger = sizes[0] > sizes[1] ? 0 : 1;
  const moves = Math.floor(Math.abs(sizes[0] - sizes[1]) / 2);
  return moves === 0 ? [] : players.filter((player) => player.team === larger).slice(-moves);
}

/**
 * The team mode a game is played in: that of its settings, when its players are of at least two teams. With
 * everyone in one team there is nobody to play against as a team, and the game is played as with no teams.
 */
export const teamsInPlay = (mode: TeamMode, players: readonly { team: number }[]): TeamMode =>
  new Set(players.map((player) => player.team)).size > 1 ? mode : "none";

/**
 * The team a new player is put in when it does not choose: the smaller of the two, the first when they are as
 * large.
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
