import { defaultSettings, RoomSettings } from "../../shared/protocol";
import { TEAM_LIST } from "../../shared/teams";
import { COMPUTER_KINDS, ComputerChoice } from "./aim";
import { ComputerOptions, DEFAULT_KINDS, defaultComputerOptions } from "./match";

/** The settings of a new single player game: those of a room, with fewer opponents and rounds. */
export const soloDefaults = (): RoomSettings => ({ ...defaultSettings(), maxPlayers: 4, rounds: 3 });

/**
 * What single player sets up that is not a setting of a room: the kind of each opponent there can be, the options of
 * the computer players and the team of each tank (the human first). It is remembered with the last setup and the
 * presets (client/setups.ts), and read back here.
 */
export interface SoloSetup {
  kinds: ComputerChoice[];
  computers: ComputerOptions;
  teams: number[];
}

const CHOICES: readonly string[] = [...COMPUTER_KINDS, "unknown"];

/** By turns the one team and the other, from the human. */
export const defaultTeams = () => [0, ...DEFAULT_KINDS.map((_, index) => (index + 1) % 2)];

export const defaultSoloSetup = (): SoloSetup => ({
  kinds: [...DEFAULT_KINDS],
  computers: defaultComputerOptions(),
  teams: defaultTeams()
});

/**
 * What single player adds to a setup, from what was stored: each part that is valid by itself is taken, every other
 * one is the default. A list of another length (if the game takes more opponents some day) keeps what it has, and
 * the default for the rest.
 */
export function restoreSoloSetup(stored: unknown): SoloSetup {
  const setup = defaultSoloSetup();
  if (typeof stored !== "object" || stored === null) return setup;
  const { kinds, computers, teams } = stored as Record<string, unknown>;
  if (Array.isArray(kinds))
    setup.kinds = setup.kinds.map((kind, at) =>
      CHOICES.includes(kinds[at] as string) ? (kinds[at] as ComputerChoice) : kind
    );
  if (typeof computers === "object" && computers !== null)
    for (const option of Object.keys(setup.computers) as (keyof ComputerOptions)[]) {
      const value = (computers as Record<string, unknown>)[option];
      if (typeof value === "boolean") setup.computers[option] = value;
    }
  if (Array.isArray(teams))
    setup.teams = setup.teams.map((team, at) => {
      const value = teams[at] as unknown;
      return Number.isInteger(value) && (value as number) >= 0 && (value as number) < TEAM_LIST.length
        ? (value as number)
        : team;
    });
  return setup;
}
