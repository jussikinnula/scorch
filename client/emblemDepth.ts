import type { EmblemPart, Team } from "../shared/teams";

/**
 * How the fine emblems of the teams are given depth (issue 146), the same on the canvas of the field and in the
 * pictures of the pages, so that an emblem is still one definition (`TEAM_LIST`): each of its shapes is filled
 * with its colour lit from the top left, has a bevel along its edges, and the whole casts a shadow down and to the
 * right. In the units of the shapes of an emblem (`EMBLEM_SIZE`).
 */
export const EMBLEM_DEPTH = {
  /** The shadow of the whole emblem: its outline, moved down and to the right. */
  shadow: { x: 0.9, y: 1.3, colour: "rgba(0, 0, 0, 0.45)" },
  /** The dark edge around the outline, so that the emblem is seen against anything. */
  edge: { width: 2, colour: "rgba(0, 0, 0, 0.7)" },
  /** The bevel: light along the edges that face the light, dark along the others. */
  bevel: { offset: 0.7, width: 1.4, light: "rgba(255, 255, 255, 0.55)", dark: "rgba(0, 0, 0, 0.45)" }
} as const;

/** A colour of the form #rrggbb mixed towards white (`amount` above 0) or black (below 0), as rgb(). */
export function shade(hex: string, amount: number) {
  const target = amount > 0 ? 255 : 0;
  const channels = [1, 3, 5].map((at) => {
    const value = parseInt(hex.slice(at, at + 2), 16);
    return Math.round(value + (target - value) * Math.abs(amount));
  });
  return `rgb(${channels.join(", ")})`;
}

/** The stops of the gradient a shape is filled with: lighter at its top left, darker at its bottom right. */
export const depthStops = (colour: string): [number, string][] => [
  [0, shade(colour, 0.4)],
  [0.55, colour],
  [1, shade(colour, -0.35)]
];

/**
 * Whether a shape stands out of the emblem, so that its top left edge catches the light. What is in the dark
 * colour of the team is a hollow in it: its light is at the bottom right.
 */
export const isRaised = (part: EmblemPart) => part.fill !== "dark";

/** The colours of a team that its emblem uses, each once. */
export const emblemColours = (team: Team) => [...new Set(team.emblem.map((part) => part.fill))];
