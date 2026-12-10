/**
 * A trial of the icons of the weapons and the accessories drawn without pixels (issue 145): the same pictures as
 * those of the original (`ICONS` in `icons.ts`), in the same cell of ICON_WIDTH by ICON_HEIGHT and in the same
 * colours, but as shapes, so that they are sharp at any size. Only a few are drawn, to see whether the look is
 * wanted before all of them are; the page "Symbols" shows them beside the pixels.
 */
export interface FineShape {
  /** The outline of the shape, in pixels of the original. */
  d: string;
  fill?: string;
  /** A line instead of a filled shape, as thick as `width`. */
  stroke?: string;
  width?: number;
}

/** A small plus, of the Funky Bomb: two short lines across each other around a centre. */
const plus = (x: number, y: number, r: number) => `M${x} ${y - r}V${y + r}M${x - r} ${y}H${x + r}`;

export const FINE_ICONS: Record<string, FineShape[]> = {
  // A slim missile with two fins at its tail
  "baby-missile": [
    { d: "M5 4.85H10.2Q11.4 4.9 11.7 5.5Q11.4 6.1 10.2 6.15H5Z", fill: "#000000" },
    { d: "M4 3.9H5.5L7.2 4.85H5Z", fill: "#000000" },
    { d: "M4 7.1H5.5L7.2 6.15H5Z", fill: "#000000" }
  ],
  // A thick body, a collar, and a red warhead in front
  nuke: [
    { d: "M3 4H9V7H3Z", fill: "#000000" },
    { d: "M7.2 3.1H9V7.9H7.2Z", fill: "#000000" },
    { d: "M9 3.1H10.2Q12.1 3.5 12.1 5.5Q12.1 7.5 10.2 7.9H9Z", fill: "#ff0000" },
    { d: "M2 3H4.6L5.4 4H3Z", fill: "#000000" },
    { d: "M2 8H4.6L5.4 7H3Z", fill: "#000000" }
  ],
  // A red bomb in the middle, and a plus of another colour in each corner
  "funky-bomb": [
    { d: "M7.5 2.7L10.3 5.5L7.5 8.3L4.7 5.5Z", fill: "#ff0000" },
    { d: plus(3.5, 1.5, 1), stroke: "#ff0079", width: 1 },
    { d: plus(11.5, 1.5, 1), stroke: "#ff8228", width: 1 },
    { d: plus(3.5, 9.5, 1), stroke: "#ff00ff", width: 1 },
    { d: plus(11.5, 9.5, 1), stroke: "#ff3030", width: 1 }
  ],
  // A ring
  shield: [{ d: "M2.5 5.5A5 5 0 1 0 12.5 5.5A5 5 0 1 0 2.5 5.5Z", stroke: "#ffffff", width: 1 }],
  // The parachute that a falling tank comes down under on the field (drawParachute in Field.tsx), in the
  // proportions it has there: a dome whose lower edge rises in the middle, and three lines from its tips and its
  // middle to the top of the tank. The lines are black, as in the icon of the original, to be seen on the grey
  parachute: [
    { d: "M2 4.8C2 1.4 13 1.4 13 4.8Q7.5 3.05 2 4.8Z", fill: "#ffffff" },
    { d: "M2.5 4.8L7.5 9M7.5 4.1V9M12.5 4.8L7.5 9", stroke: "#000000", width: 0.5 }
  ]
};
