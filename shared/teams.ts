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

/** How wide and how high the emblem of a team is drawn, in the units of its shapes. */
export const EMBLEM_SIZE = 24;

/** A shape of an emblem: its outline as the path of an SVG, and which of the colours of the team fills it. */
export interface EmblemPart {
  d: string;
  fill: "main" | "light" | "dark";
}

/** A team: its name, its colours, and its emblem as shapes from the back to the front, the first its outline. */
export interface Team {
  name: string;
  colours: Record<EmblemPart["fill"], string>;
  emblem: readonly EmblemPart[];
}

/**
 * The two teams of a game. The emblem of a team stands for it beside the name of a player and of the team.
 * Vanguard, those who go first: a V with the head of a spear in it, over the track of a tank. Aegis, the
 * shield: an armoured shield with spikes, and an A on it. The names and the emblems are our own.
 */
export const TEAM_LIST: readonly Team[] = [
  {
    name: "Vanguard",
    colours: { main: "#ff8a1f", light: "#fff0cf", dark: "#2a1608" },
    emblem: [
      // The V, and under it the track
      { d: "M3 2.5H8L12 10L16 2.5H21L13.8 15.5H10.2ZM5 17H19A3 3 0 0 1 19 23H5A3 3 0 0 1 5 17Z", fill: "main" },
      // The wheels of the track
      {
        d: "M4.6 20a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0ZM10.6 20a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0ZM16.6 20a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0Z",
        fill: "dark"
      },
      // The head of the spear, in the notch of the V
      { d: "M12 0.5L13.4 5.5L12 8.4L10.6 5.5Z", fill: "light" }
    ]
  },
  {
    name: "Aegis",
    colours: { main: "#6fc3ff", light: "#eef8ff", dark: "#0d2a40" },
    emblem: [
      // The shield, and its five spikes
      {
        d: "M12 23C6.5 20 4 15.5 4 6.5L12 3.5L20 6.5C20 15.5 17.5 20 12 23ZM12 0L14 4.5H10ZM0.8 3.5L6 5L4.2 9ZM23.2 3.5L19.8 9L18 5ZM1.5 15L5.6 12.5L6.4 16.6ZM22.5 15L17.6 16.6L18.4 12.5Z",
        fill: "main"
      },
      // The plate of the armour, inside the rim
      { d: "M12 20.6C8 18.3 6.2 14.8 6.2 8L12 5.9L17.8 8C17.8 14.8 16 18.3 12 20.6Z", fill: "dark" },
      // The A
      { d: "M11 8.2H13L15.4 16.6H13.6L13.2 15H10.8L10.4 16.6H8.6Z", fill: "light" },
      { d: "M12 10.4L12.7 13.3H11.3Z", fill: "dark" }
    ]
  }
];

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
 * those of the larger team who joined last, as many as it takes.
 *
 * @param players The players, each with the turn in which it joined (`joined`): in the order they are given,
 *   when it is not told.
 */
export function movedToEven<Player extends { team: number; joined?: number }>(players: readonly Player[]): Player[] {
  const sizes = teamSizes(players);
  const larger = sizes[0] > sizes[1] ? 0 : 1;
  const moves = Math.floor(Math.abs(sizes[0] - sizes[1]) / 2);
  if (moves === 0) return [];
  return players
    .map((player, index) => ({ player, joined: player.joined ?? index }))
    .filter(({ player }) => player.team === larger)
    .sort((a, b) => a.joined - b.joined)
    .slice(-moves)
    .map(({ player }) => player);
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
