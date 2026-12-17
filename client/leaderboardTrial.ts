import { createContext } from "react";

import { PlayerInfo } from "../shared/protocol";

/**
 * The trial of the leaderboard (issues 317 and 335, the page #/leaderboard): what is chosen on its page. It goes when a
 * look is chosen: nothing of the game sets it, so without the page the standings are as they were.
 *
 * Each choice is a number of one letter in the address, so that a link shows the same to someone else.
 */
export interface TrialChoice {
  look: number;
  mark: number;
  halo: number;
  around: number;
  motion: number;
  tells: number;
  winner: number;
  ending: number;
  where: number;
  size: number;
  players: number;
  happens: number;
  names: number;
  theme: number;
  speed: number;
  still: number;
  sky: number;
  pause: number;
}

export interface Option {
  text: string;
  /** What it is, for the list under the choices. */
  about?: string;
}

/** What can be chosen, in the order of the address. */
export const CHOICES: { key: keyof TrialChoice; label: string; options: Option[] }[] = [
  {
    key: "look",
    label: "List",
    options: [
      {
        text: "0 · Now",
        about: "A square of the colour, the name, the sum and the rounds won, with a line between the rows."
      },
      { text: "A · Lines", about: "The list of now, tidied: the place, the numbers in columns, the leader in bold." },
      {
        text: "B · Plates",
        about: "Each player is a plate of its own, raised as the keys are. The one of the leader is gilded."
      },
      {
        text: "C · Lit board",
        about: "A dark window in the plate with lit numbers, as a scoreboard. Dark by day too."
      },
      { text: "D · Colours", about: "Each row is in the colour of the player, which fades to the right." }
    ]
  },
  {
    key: "mark",
    label: "Player",
    options: [{ text: "0 · Colour" }, { text: "1 · The tank of the player" }]
  },
  {
    key: "halo",
    label: "Halo",
    options: [
      { text: "0 · None" },
      { text: "A · Rays", about: "Uneven rays of light, which turn slowly through each other." },
      { text: "B · Ring", about: "A still ring of light, as the halo of a saint." },
      { text: "C · Corona", about: "A ring with fine rays out of it, as the sun in an eclipse." },
      { text: "D · Struck gold", about: "Rays of metal, as on a medal, with a gleam that goes round." }
    ]
  },
  {
    key: "around",
    label: "Halo goes around",
    options: [{ text: "The tank or the colour" }, { text: "The whole row" }]
  },
  {
    key: "motion",
    label: "Places change",
    options: [
      { text: "0 · At once" },
      { text: "A · Glide", about: "All rows glide at the same time. The one that rises is lifted over the others." },
      { text: "B · One by one", about: "One player at a time goes to its place, the best first." },
      { text: "C · Turn over", about: "The rows that change turn over where they are, as the boards of an airport." }
    ]
  },
  {
    key: "tells",
    label: "Row tells",
    options: [{ text: "0 · Nothing" }, { text: "1 · ▲2" }, { text: "2 · +$3,500" }, { text: "3 · Both" }]
  },
  {
    key: "winner",
    label: "Winner of the game",
    options: [
      { text: "0 · Only the halo of the list" },
      { text: "A · A larger first row" },
      {
        text: "B · A portrait",
        about: "The tank of the winner, or the emblem of the team, large in the halo beside how it ended."
      }
    ]
  },
  {
    key: "ending",
    label: "End of a game (#335)",
    options: [{ text: "0 · Now" }, { text: "1 · Keys in a row, text by the number of players" }]
  },
  {
    key: "where",
    label: "Where",
    options: [
      { text: "Round: own screen" },
      { text: "Round: big screen" },
      { text: "Round: hotseat phone" },
      { text: "Shop: big screen" },
      { text: "End: single player" },
      { text: "End: online" },
      { text: "End: big screen" },
      { text: "End: hotseat phone" },
      { text: "End: cast remote" }
    ]
  },
  {
    key: "size",
    label: "Screen",
    options: [
      { text: "390×844" },
      { text: "320×568" },
      { text: "844×390" },
      { text: "568×320" },
      { text: "667×375" },
      { text: "740×360" },
      { text: "932×430" },
      { text: "956×376" },
      { text: "1440×900" },
      { text: "1920×1080 TV" }
    ]
  },
  { key: "players", label: "Players", options: [{ text: "2" }, { text: "4" }, { text: "10" }] },
  {
    key: "happens",
    label: "What happens",
    options: [
      { text: "New leader" },
      { text: "The last climbs" },
      { text: "No change, you lead" },
      { text: "Shared lead" },
      { text: "First round" },
      { text: "Sums below zero, nobody has won" },
      { text: "Greedy" },
      { text: "Teams" }
    ]
  },
  { key: "names", label: "Names", options: [{ text: "Usual" }, { text: "16 letters, large sums" }] },
  { key: "theme", label: "Look of the game", options: [{ text: "Day" }, { text: "Night" }] },
  { key: "speed", label: "Speed", options: [{ text: "True" }, { text: "4 times slower" }] },
  { key: "still", label: "Motion", options: [{ text: "Usual" }, { text: "Reduced" }] },
  { key: "sky", label: "Sky", options: [{ text: "Plain" }, { text: "Sunset" }, { text: "Storm" }, { text: "Night" }] },
  {
    key: "pause",
    label: "The plate appears",
    options: [{ text: "1.5 s after the last hit, as now" }, { text: "After 0.8 s" }]
  }
];

/** The width and the height of each of the screens. */
export const SIZES = [
  [390, 844],
  [320, 568],
  [844, 390],
  [568, 320],
  [667, 375],
  [740, 360],
  [932, 430],
  [956, 376],
  [1440, 900],
  [1920, 1080]
] as const;

/** What is proposed. */
export const PROPOSED: TrialChoice = {
  look: 2,
  mark: 1,
  halo: 3,
  around: 0,
  motion: 1,
  tells: 3,
  winner: 2,
  ending: 1,
  where: 0,
  size: 8,
  players: 1,
  happens: 0,
  names: 0,
  theme: 0,
  speed: 0,
  still: 0,
  sky: 1,
  pause: 0
};

export const formatChoice = (choice: TrialChoice) => CHOICES.map(({ key }) => choice[key]).join("");

/** The choice of an address. What is missing or is not a choice is as proposed. */
export function parseChoice(text = ""): TrialChoice {
  const choice = { ...PROPOSED };
  CHOICES.forEach(({ key, options }, index) => {
    const number = text[index] === undefined ? NaN : Number(text[index]);
    if (Number.isInteger(number) && number < options.length) choice[key] = number;
  });
  return choice;
}

/** What the standings are told by the trial. */
export interface Trial {
  choice: TrialChoice;
  /** The players before the round, when the list moves from them to those of now. */
  before: PlayerInfo[] | null;
  /** Whether the places before the round were earned: before the first round they are only the order of joining. */
  first: boolean;
}

export const LeaderboardTrial = createContext<Trial | null>(null);
