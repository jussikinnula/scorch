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

/** How wide the dark edge around an emblem is: half of it outside the shape. Its corners are as sharp as those of the shape. */
export const EDGE = 1.4;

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
  /** How the stroke turns at a corner: round, unless it keeps the corner sharp as the shape has it. */
  join?: "round" | "miter";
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
 * The layers of the fine emblem of a team, from the back to the front: its shadow, a dark edge around it so that
 * it is seen against anything, each of its shapes in metal, and the details of the team.
 */
export function metalLayers(team: Team): Layer[] {
  const outline = team.emblem[0].d;
  const shadow = "rgba(0, 0, 0, 0.35)";
  const layers: Layer[] = [
    { d: outline, dx: SHADOW, dy: SHADOW, paint: shadow },
    { d: outline, dx: SHADOW, dy: SHADOW, paint: shadow, width: EDGE, join: "miter" },
    { d: outline, paint: "rgba(0, 0, 0, 0.7)", width: EDGE, join: "miter" }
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
