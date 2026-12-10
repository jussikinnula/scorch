import type { EmblemPart, Team } from "../shared/teams";

/**
 * The fine emblems of the teams (issue 146), as if made of metal: each shape has its edges turned off at 45
 * degrees, lit from the top left, and a polished face between them. Aegis has a domed shield plate with scratches
 * in it, and Vanguard rivets along its V and cogs in its track. They are described here once, as layers, and the
 * canvas of the field (`drawFineEmblem`) and the pictures of the pages (`FineEmblem`) both draw these layers, so
 * that an emblem is still one definition. In the units of the shapes of an emblem (`EMBLEM_SIZE`).
 */

/** How wide the edges turned off at 45 degrees are. */
export const CHAMFER = 0.55;

/** How far the shadow of an emblem falls, down and to the right. */
export const SHADOW = 0.6;

/** A gradient: along a line, or out from a centre (with its light at a focus of its own). */
export type Paint =
  | string
  | { linear: [x1: number, y1: number, x2: number, y2: number]; stops: [number, string][] }
  | { radial: [cx: number, cy: number, r: number, fx: number, fy: number]; stops: [number, string][] };

/** A shape moved by an offset. */
export interface Moved {
  d: string;
  dx?: number;
  dy?: number;
}

/** One layer of an emblem, from the back to the front: a shape filled or stroked, moved, and seen only inside the clips. */
export interface Layer extends Moved {
  paint: Paint;
  /** A stroke of this width; a fill when not given. */
  width?: number;
  /** Only what is inside all of these is drawn. */
  clips?: Moved[];
}

/** A colour of the form #rrggbb mixed towards white (`amount` above 0) or black (below 0), as rgb(). */
export function shade(hex: string, amount: number) {
  const target = amount > 0 ? 255 : 0;
  const channels = [1, 3, 5].map((at) => {
    const value = parseInt(hex.slice(at, at + 2), 16);
    return Math.round(value + (target - value) * Math.abs(amount));
  });
  return `rgb(${channels.join(", ")})`;
}

/** The polished face of a shape: lit from the top left, with a band of sheen across it. */
export const faceStops = (colour: string): [number, string][] => [
  [0, shade(colour, 0.3)],
  [0.35, colour],
  [0.5, shade(colour, 0.15)],
  [0.62, colour],
  [1, shade(colour, -0.22)]
];

/**
 * Whether a shape stands out of the emblem, so that its edges towards the top left catch the light. What is in
 * the dark colour of the team is a hollow in it: its light is on its edges towards the bottom right.
 */
export const isRaised = (part: EmblemPart) => part.fill !== "dark";

/** A number with no more decimals than a drawing needs. */
const round = (value: number) => Math.round(value * 100) / 100;

const circle = (x: number, y: number, r: number) =>
  `M${round(x - r)} ${y}a${r} ${r} 0 1 0 ${round(2 * r)} 0a${r} ${r} 0 1 0 ${round(-2 * r)} 0Z`;

/** A cog: teeth around a wheel, each narrower at its tip. */
export function cog(x: number, y: number, outer: number, inner: number, teeth: number) {
  const points: string[] = [];
  const step = (2 * Math.PI) / teeth;
  const at = (angle: number, r: number) => `${round(x + r * Math.cos(angle))} ${round(y + r * Math.sin(angle))}`;
  for (let tooth = 0; tooth < teeth; tooth++) {
    const angle = tooth * step;
    points.push(at(angle - step * 0.3, inner), at(angle - step * 0.15, outer), at(angle + step * 0.15, outer));
    points.push(at(angle + step * 0.3, inner));
  }
  return `M${points.join("L")}Z`;
}

/** A rivet or a hub: a small dome lit from the top left, with a dark rim. */
function dome(d: string, x: number, y: number, r: number, colour: string): Layer[] {
  return [
    {
      d,
      paint: {
        radial: [x, y, r, x - r * 0.4, y - r * 0.4],
        stops: [
          [0, shade(colour, 0.7)],
          [0.6, colour],
          [1, shade(colour, -0.5)]
        ]
      }
    },
    { d, paint: "rgba(0, 0, 0, 0.55)", width: 0.18 }
  ];
}

/** A shape with its edges turned off at 45 degrees: the edges that face the light, those that do not, and the face between them. */
function chamfered(part: EmblemPart, colour: string): Layer[] {
  const raised = isRaised(part);
  const [lit, unlit] = raised ? [shade(colour, 0.35), shade(colour, -0.3)] : [shade(colour, -0.4), shade(colour, 0.2)];
  const c = CHAMFER;
  return [
    // All of it in the colour of the edges away from the light; then where the shape goes on towards the bottom
    // right, the colour of the edges towards it; what is left of the first is the edges away from it
    { d: part.d, paint: unlit },
    { d: part.d, dx: -c, dy: -c, paint: lit, clips: [{ d: part.d }] },
    // The face: what is inside the shape both a step up and to the left and a step down and to the right
    {
      d: part.d,
      paint: { linear: [0, 0, 24, 24], stops: faceStops(colour) },
      clips: [
        { d: part.d, dx: c, dy: c },
        { d: part.d, dx: -c, dy: -c }
      ]
    }
  ];
}

/** The rivets along the two arms of the V of Vanguard. */
const RIVETS: [number, number][] = [
  [4.35, 4.5],
  [6.27, 8],
  [8.2, 11.5],
  [19.65, 4.5],
  [17.73, 8],
  [15.8, 11.5]
];

/** The wheels of the track of Vanguard, where its cogs are. */
const COGS: [number, number][] = [
  [6, 21.5],
  [12, 21.5],
  [18, 21.5]
];

/** The lugs of the tread of Vanguard: notches along the foot of its track. */
const TREAD = Array.from(
  { length: 11 },
  (_, index) => `M${round(4.6 + index * 1.5)} 23H${round(5.3 + index * 1.5)}V23.6H${round(4.6 + index * 1.5)}Z`
).join("");

/** The scratches in the shield plate of Aegis. */
const SCRATCHES =
  "M7.4 10.4L10.2 8.7M13.4 16.2L16.2 12.6M8.7 16.6L10.1 14.6M14.3 7.9L16.9 9.5M10.9 18.7L13.1 17.6M7.5 13L8.4 11.8";

/**
 * The dark edge around each emblem: its outline grown by 1, with every corner rounded, also those where its
 * shapes meet (a stroke of the outline leaves those sharp). Made once from the outline in `TEAM_LIST` by closing
 * it (grown by 1.8 and shrunk back by 0.8) on a fine grid, and kept as these lines: to be made again if an outline
 * changes.
 */
export const EDGES: Record<string, string> = {
  Vanguard:
    "M11.99 -0.98L12.24 -0.95L12.54 -0.83L12.88 -0.49L14.8 4.34L14.98 4.64L15.34 4.9L15.61 4.95L15.89 4.9L16.23 4.66L17.63 1.99L17.89 1.7L18.26 1.53L23.21 1.53L23.51 1.65L23.8 1.91L23.93 2.14L24 2.51L23.98 2.74L23.77 3.19L15.82 16.84L15.52 17.39L15.48 17.66L15.52 17.96L15.6 18.11L15.76 18.3L16.01 18.45L16.29 18.5L19.49 18.52L20.11 18.7L20.56 18.93L20.91 19.18L21.3 19.56L21.6 19.99L21.8 20.41L21.98 21.04L21.98 21.99L21.8 22.61L21.57 23.06L21.32 23.41L20.71 23.98L20.21 24.25L19.46 24.48L11.96 24.5L4.51 24.48L3.89 24.3L3.21 23.93L2.7 23.44L2.4 23.01L2.2 22.59L2.03 21.96L2.03 21.01L2.2 20.39L2.42 19.94L2.67 19.59L3.06 19.2L3.36 18.98L3.79 18.75L4.54 18.52L7.74 18.5L8.01 18.45L8.26 18.3L8.43 18.11L8.55 17.69L8.5 17.41L8.32 17.09L0.17 3.09L0.03 2.74L0 2.51L0.03 2.29L0.2 1.91L0.49 1.65L0.79 1.53L5.71 1.53L6.09 1.7L6.38 2.01L7.78 4.69L8.11 4.93L8.39 4.97L8.66 4.93L9 4.69L9.18 4.39L11.13 -0.49L11.46 -0.83L11.76 -0.95Z",
  Aegis:
    "M11.99 -1L12.21 -0.98L12.51 -0.85L12.88 -0.49L14.38 2.91L14.57 3.26L14.96 3.55L16.76 4.22L17.04 4.28L17.36 4.22L17.91 3.97L22.94 2.53L23.16 2.5L23.39 2.53L23.76 2.7L24.02 2.99L24.15 3.29L24.18 3.51L24.15 3.79L24 4.14L20.95 9.06L20.75 11.16L20.6 12.09L20.65 12.49L20.91 12.85L23.01 14.13L23.3 14.39L23.43 14.61L23.5 14.99L23.48 15.21L23.35 15.51L23.09 15.8L22.81 15.95L19.26 17.13L18.98 17.41L18.35 18.56L17.65 19.59L16.93 20.46L15.81 21.57L15.04 22.23L13.61 23.23L12.39 23.93L12.01 24L11.61 23.93L10.46 23.27L9.49 22.63L8.21 21.6L7.1 20.49L6.53 19.81L5.63 18.51L5.05 17.44L4.76 17.15L4.56 17.05L1.16 15.95L0.94 15.82L0.67 15.54L0.55 15.24L0.53 14.99L0.55 14.76L0.72 14.39L1.04 14.1L3.09 12.85L3.35 12.49L3.4 12.09L3.2 10.71L3.05 9.06L-0.02 4.09L-0.17 3.74L-0.2 3.51L-0.17 3.29L-0.05 2.99L0.21 2.7L0.59 2.53L0.86 2.5L1.09 2.53L6.11 3.97L6.66 4.22L6.96 4.28L7.39 4.18L8.99 3.58L9.19 3.47L9.4 3.29L9.65 2.84L11.13 -0.51L11.46 -0.85L11.76 -0.98Z"
};

/**
 * The layers of the fine emblem of a team, from the back to the front: its shadow, a dark edge around it so that
 * it is seen against anything, each of its shapes in metal, and the details of the team.
 */
export function metalLayers(team: Team): Layer[] {
  const edge = EDGES[team.name] ?? team.emblem[0].d;
  const layers: Layer[] = [
    { d: edge, dx: SHADOW, dy: SHADOW, paint: "rgba(0, 0, 0, 0.35)" },
    { d: edge, paint: "rgba(0, 0, 0, 0.7)" }
  ];
  team.emblem.forEach((part, index) => {
    const colour = team.colours[part.fill];
    if (team.name === "Aegis" && index === 1) {
      // The shield plate inside the rim is domed: its light is a spot towards the top left
      layers.push(
        {
          d: part.d,
          paint: {
            radial: [11, 11, 10, 9.5, 9],
            stops: [
              [0, shade(colour, 0.4)],
              [0.45, shade(colour, 0.12)],
              [1, shade(colour, -0.3)]
            ]
          }
        },
        { d: SCRATCHES, dx: 0.12, dy: 0.12, paint: "rgba(0, 0, 0, 0.4)", width: 0.16, clips: [{ d: part.d }] },
        { d: SCRATCHES, paint: "rgba(255, 255, 255, 0.45)", width: 0.16, clips: [{ d: part.d }] },
        // The seam where the plate meets the rim
        { d: part.d, paint: "rgba(0, 0, 0, 0.6)", width: 0.5, clips: [{ d: part.d }] }
      );
    } else {
      layers.push(...chamfered(part, colour));
    }
  });
  if (team.name === "Vanguard") {
    // The lugs of the tread along the foot of the track, and the cogs that drive it, of a paler metal
    const track = team.emblem[0].d.slice(team.emblem[0].d.lastIndexOf("M5 19.5"));
    layers.push({ d: TREAD, paint: "rgba(0, 0, 0, 0.5)", clips: [{ d: track }] });
    for (const [x, y] of COGS) {
      layers.push(...dome(cog(x, y, 1.75, 1.3, 9), x, y, 1.75, team.colours.light));
      layers.push(...dome(circle(x, y, 0.45), x, y, 0.45, team.colours.dark));
    }
    for (const [x, y] of RIVETS) layers.push(...dome(circle(x, y, 0.55), x, y, 0.55, team.colours.light));
  }
  return layers;
}
