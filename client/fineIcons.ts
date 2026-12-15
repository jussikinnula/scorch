/**
 * The icons of the weapons and the accessories drawn without pixels (issue 145): the same pictures as those of the
 * original (`ICONS` in `icons.ts`), in the same cell of ICON_WIDTH by ICON_HEIGHT and in the same colours, but as
 * shapes, so that they are sharp at any size. Each is drawn over the pixels of its icon, so that as large as in the
 * original it looks the same. The game shows these; the page "Symbols" shows them beside the pixels.
 */
export interface FineShape {
  /** The outline of the shape, in pixels of the original. A filled shape has its holes by the even-odd rule. */
  d: string;
  fill?: string;
  /** A line instead of a filled shape, as thick as `width`. */
  stroke?: string;
  width?: number;
  /** The line in dashes and gaps of these lengths, and how far along it the first one starts. */
  dash?: string;
  offset?: number;
  /**
   * Cut out of the shapes before it, so that what is behind the icon shows through: the tunnels of the diggers and
   * the sandhogs, as the pixels of the original leave them. A line as thick as `width`.
   */
  cut?: boolean;
}

/** A small plus: two short lines across each other around a centre. */
const plus = (x: number, y: number, r: number) => `M${x} ${y - r}V${y + r}M${x - r} ${y}H${x + r}`;

/** A circle, as a path. */
const circle = (x: number, y: number, r: number) =>
  `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`;

/** Several circles in one path, e.g. the holes of a shape. */
const circles = (r: number, ...centres: [number, number][]) => centres.map(([x, y]) => circle(x, y, r)).join("");

const round = (value: number) => Math.round(value * 100) / 100;

/** A ring between two radii, from one angle to another (in degrees, clockwise from the right): a blade of the Plasma Blast. */
function sector(x: number, y: number, inner: number, outer: number, from: number, to: number) {
  const at = (r: number, angle: number) => {
    const a = (angle * Math.PI) / 180;
    return `${round(x + r * Math.cos(a))} ${round(y + r * Math.sin(a))}`;
  };
  return `M${at(inner, from)}L${at(outer, from)}A${outer} ${outer} 0 0 1 ${at(outer, to)}L${at(inner, to)}A${inner} ${inner} 0 0 0 ${at(inner, from)}Z`;
}

const BLACK = "#000000";
const RED = "#ff0000";
const YELLOW = "#ffff00";
const WHITE = "#ffffff";
const SOOT = "#200400";
const RIOT = "#a23c3c";
const DIRT = "#9a6545";
const MAGENTA = "#ff5dff";
const GREY_LIGHT = "#f3f3f3";
const GREY = "#797979";
const GREY_DARK = "#3c3c3c";

/**
 * A spiral, as the pixels of the rollers draw one: from the middle outwards, a little taller than wide, as a line of
 * many short steps.
 */
function spiral(x: number, y: number, rx: number, ry: number, turns: number) {
  const steps = Math.round(turns * 32);
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const angle = t * turns * 2 * Math.PI;
    return `${round(x + rx * t * Math.cos(angle))} ${round(y + ry * t * Math.sin(angle))}`;
  });
  return `M${points.join("L")}`;
}

/**
 * A rolling ball of the rollers: a spiral speckled in black and greys, as the pixels of the original are, in dashes of
 * the four colours one after another along it.
 */
const roller = (x: number, y: number, rx: number, ry: number, turns: number): FineShape[] =>
  [BLACK, GREY_DARK, GREY, GREY_LIGHT].map((color, i) => ({
    d: spiral(x, y, rx, ry, turns),
    stroke: color,
    width: 1,
    dash: "1 3",
    offset: -i
  }));

/** A number from 0 to 1 that only depends on the seed: the same drawing every time, but no two grains alike. */
const chance = (seed: number) => {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return value - Math.floor(value);
};

/** A grain of sand or a chip of stone: a rough shape of five to seven corners around a centre, turned any way. */
function grain(x: number, y: number, r: number, seed: number) {
  const corners = 5 + Math.floor(chance(seed) * 3);
  const turn = chance(seed + 1) * 2 * Math.PI;
  const points = Array.from({ length: corners }, (_, i) => {
    const angle = turn + (i * 2 * Math.PI) / corners;
    const reach = r * (0.65 + 0.55 * chance(seed + 2 + i));
    return `${round(x + reach * Math.cos(angle))} ${round(y + reach * Math.sin(angle))}`;
  });
  return `M${points.join("L")}Z`;
}

/**
 * Grit: a grain at each of the centres, of sizes from small sand to a chip of stone, a little off its place, so
 * that the particles are rough as the pixels of the original and not round beads in rows.
 */
const grit = (centres: [number, number][], r: number, seed: number) =>
  centres
    .map(([x, y], i) => {
      const s = seed + i * 17;
      return grain(
        x + (chance(s + 3) - 0.5) * 0.5,
        y + (chance(s + 4) - 0.5) * 0.5,
        r * (0.6 + 0.8 * chance(s + 5)),
        s
      );
    })
    .join("");

/**
 * A spray of particles: a funnel that opens to the right from where it is set off (the riot weapons), or upwards
 * (Dirt Charge), more particles the farther from it.
 */
function spray(x: number, y: number, length: number, half: number, rows: number, up = false) {
  const centres: [number, number][] = [];
  for (let row = 1; row <= rows; row++) {
    const across = (half * row) / rows;
    const count = row + 1;
    for (let i = 0; i < count; i++) {
      const along = (length * row) / rows;
      const side = -across + (2 * across * i) / (count - 1);
      centres.push(up ? [round(x + side), round(y - along)] : [round(x + along), round(y + side)]);
    }
  }
  return grit(centres, 0.72, x * 31 + y * 7 + rows);
}

/**
 * A ball of particles of the riot bombs: a particle in the middle and rings of them around it, more in each ring
 * outwards, every other ring turned a little so that they do not line up.
 */
function particleBall(x: number, y: number, rings: number, gap: number) {
  const centres: [number, number][] = [[x, y]];
  for (let ring = 1; ring <= rings; ring++) {
    const count = ring * 6;
    const turn = ring % 2 === 0 ? Math.PI / count : 0;
    for (let i = 0; i < count; i++) {
      const angle = turn + (i * 2 * Math.PI) / count;
      centres.push([round(x + ring * gap * Math.cos(angle)), round(y + ring * gap * Math.sin(angle))]);
    }
  }
  return grit(centres, 0.7, x * 13 + y * 3 + rings);
}

/** A tongue of flame, pointed at the top and as wide as twice `half` at its foot, with a little sway. */
const flame = (x: number, top: number, bottom: number, half: number) => {
  const middle = round((top + bottom) / 2);
  return `M${x - half} ${bottom}Q${x - half * 1.1} ${middle} ${x - 0.2} ${round(top + 0.6)}Q${x} ${top} ${x + 0.2} ${round(top + 0.6)}Q${x + half * 1.1} ${middle} ${x + half} ${bottom}Z`;
};

/** A block of dirt, of the diggers and the sandhogs: its tunnels are cut out of it. */
const block = (tunnels: string, width = 0.9): FineShape[] => [
  { d: "M2 0H13V11H2Z", fill: DIRT },
  { d: tunnels, cut: true, width }
];

export const FINE_ICONS: Record<string, FineShape[]> = {
  // A slim missile with two fins at its tail
  "baby-missile": [
    { d: "M5 4.85H10.2Q11.4 4.9 11.7 5.5Q11.4 6.1 10.2 6.15H5Z", fill: BLACK },
    { d: "M4 3.9H5.5L7.2 4.85H5Z", fill: BLACK },
    { d: "M4 7.1H5.5L7.2 6.15H5Z", fill: BLACK }
  ],
  // A larger missile, the same way
  missile: [
    { d: "M3 4H10.5Q12 4.3 12.4 5.5Q12 6.7 10.5 7H3Z", fill: BLACK },
    { d: "M2 3H4.5L6.8 4H3Z", fill: BLACK },
    { d: "M2 8H4.5L6.8 7H3Z", fill: BLACK }
  ],
  // A smaller Nuke: shorter and thinner, with a smaller red warhead
  "baby-nuke": [
    { d: "M4 4.4H9.2V6.6H4Z", fill: BLACK },
    { d: "M7.7 3.7H9.2V7.3H7.7Z", fill: BLACK },
    { d: "M9.2 3.8H10Q11.4 4.1 11.4 5.5Q11.4 6.9 10 7.2H9.2Z", fill: RED },
    { d: "M3.2 3.6H5.1L5.7 4.4H4Z", fill: BLACK },
    { d: "M3.2 7.4H5.1L5.7 6.6H4Z", fill: BLACK }
  ],
  // A thick body, a collar, and a red warhead in front
  nuke: [
    { d: "M3 4H9V7H3Z", fill: BLACK },
    { d: "M7.2 3.1H9V7.9H7.2Z", fill: BLACK },
    { d: "M9 3.1H10.2Q12.1 3.5 12.1 5.5Q12.1 7.5 10.2 7.9H9Z", fill: RED },
    { d: "M2 3H4.6L5.4 4H3Z", fill: BLACK },
    { d: "M2 8H4.6L5.4 7H3Z", fill: BLACK }
  ],
  // Two arcs: the shot comes down, and leaps up again in a smaller one
  "leap-frog": [{ d: "M2 2.4Q5.9 2.4 7.5 9.8M7.5 7.8Q9.9 2.4 12.6 5.8", stroke: BLACK, width: 1 }],
  // A red bomb in the middle, and a plus of another colour in each corner
  "funky-bomb": [
    { d: "M7.5 2.7L10.3 5.5L7.5 8.3L4.7 5.5Z", fill: RED },
    { d: plus(3.5, 1.5, 1), stroke: "#ff0079", width: 1 },
    { d: plus(11.5, 1.5, 1), stroke: "#ff8228", width: 1 },
    { d: plus(3.5, 9.5, 1), stroke: "#ff00ff", width: 1 },
    { d: plus(11.5, 9.5, 1), stroke: "#ff3030", width: 1 }
  ],
  // Three paths that part from the top, and a red plus where each comes down
  mirv: [
    { d: "M7.5 0.6Q4.5 1.5 3.5 6.6M7.5 0.6V6.6M7.5 0.6Q10.5 1.5 11.5 6.6", stroke: BLACK, width: 1 },
    { d: plus(3.5, 9.5, 1) + plus(7.5, 9.5, 1) + plus(11.5, 9.5, 1), stroke: RED, width: 1 }
  ],
  // A skull with its eyes and teeth, and a bone under it
  "deaths-head": [
    {
      d: "M7.5 1Q11 1 11 4Q11 5.6 9.8 6H5.2Q4 5.6 4 4Q4 1 7.5 1Z" + "M5.9 3H7V4.9H5.9ZM8 3H9.1V4.9H8Z",
      fill: SOOT
    },
    { d: "M6 6H9V8H6ZM7.2 6H7.8V7.1H7.2Z", fill: SOOT },
    { d: "M6 9H9V10H6Z", fill: SOOT }
  ],
  // A flame: yellow at the top, red below, with soot in it
  napalm: [
    // Two long, thin flames behind: one curving high, one lower on the left
    { d: "M8 6.8Q8 4.4 8.2 3.6Q8 2.7 7.2 2.2Q8.6 2.6 8.9 3.6Q9.1 4.6 9 6.8Z", fill: YELLOW },
    { d: flame(6.5, 4, 6.8, 0.5), fill: YELLOW },
    // The red fire
    {
      d: "M5 6.6Q5.2 6 6 6.2Q7 5.6 8 5.8Q8.4 5 9 5.3Q10.4 5.6 11 6.4V8.3Q10.8 9 9.6 9Q9.4 10 8 10H6.6Q5.8 10 5.8 9Q5 8.8 5 8.2Z",
      fill: RED
    },
    // A very thin flame in front
    { d: flame(9.5, 5, 7.8, 0.4), fill: YELLOW },
    { d: circles(0.42, [6.5, 7.5], [7.5, 8.5], [8.5, 8.5]), fill: SOOT }
  ],
  "hot-napalm": [
    // Thin flames behind: on the left, at the top, on the right, and low at both edges
    { d: "M4 7.4Q3.9 5 5.6 3.2Q5 4.8 5.1 7.4Z", fill: YELLOW },
    { d: "M6.8 6.6Q6.8 3.6 6.8 2.6Q6.6 1.6 6.2 1Q7.8 1.8 7.8 3.4V6.6Z", fill: YELLOW },
    { d: "M10.3 7.4Q10.2 5 11.7 3.2Q11.4 5.2 11.4 7.4Z", fill: YELLOW },
    { d: flame(3.6, 6.8, 9.4, 0.5) + flame(12.4, 6.8, 9.4, 0.5), fill: YELLOW },
    // The red fire: wide at the foot, with a red tongue up the middle
    {
      d: "M3 11Q2.9 9.6 3.8 8.8Q4 7.4 4.8 6.4Q5.6 5.8 6.2 6.4Q7 6.8 7.8 6.2Q9 6.6 9.8 5.6Q10.8 6.2 11.4 7.2Q12.4 8.2 12.4 8.8Q13.1 9.8 12.9 11Z",
      fill: RED
    },
    { d: "M8 7Q8 4 8.1 3Q8 2.4 7.4 2Q8.9 2.4 9 3.4V7Z", fill: RED },
    {
      d: circles(
        0.42,
        [8.5, 2.6],
        [8.5, 4.5],
        [4.5, 6.6],
        [5.5, 7.5],
        [6.5, 7.6],
        [9.5, 7.5],
        [10.5, 7.6],
        [5.5, 8.5],
        [8.5, 8.5],
        [4.5, 9.5],
        [6.5, 9.5],
        [11.5, 9.5],
        [7.5, 10.4],
        [10.5, 10.4]
      ),
      fill: SOOT
    }
  ],
  // A dot
  tracer: [{ d: circle(7.5, 5.5, 0.7), fill: BLACK }],
  // A little puff: a plus
  "smoke-tracer": [{ d: plus(7.5, 5.5, 1), stroke: BLACK, width: 1 }],
  // Spirals, larger and larger, as the pixels of the original make them
  "baby-roller": roller(7, 6, 2.7, 2.9, 1.5),
  roller: roller(8, 5, 3.7, 3.9, 2),
  "heavy-roller": roller(7.5, 6, 4.5, 5, 2.5),
  // A spray of particles that opens to the right from where it is set off, as a funnel
  "riot-charge": [{ d: grain(5.4, 5.5, 0.9, 1) + spray(5.4, 5.5, 4.2, 4.1, 4), fill: RIOT }],
  // A larger spray
  "riot-blast": [{ d: grain(4.4, 5.5, 1, 2) + spray(4.4, 5.5, 6.1, 5, 5), fill: RIOT }],
  // Balls of particles
  "riot-bomb": [{ d: particleBall(8.5, 6.5, 2, 1.45), fill: RIOT }],
  "heavy-riot-bomb": [{ d: particleBall(8.5, 6.5, 3, 1.35), fill: RIOT }],
  // Blocks of dirt with tunnels dug down into them, more and more
  "baby-digger": block("M4.5 -0.5V2.5L3.4 5M6.6 1.2L7 4.6"),
  digger: block("M4.5 -0.5V2.5L3 5.6L4.6 7.8M6.6 1.2L5.6 4.6L7.6 7.6M9.3 -0.5L8.2 3.4L9.2 6.6"),
  "heavy-digger": block(
    "M4.5 -0.5V2.5L3 5.6L4.6 7.8M6.6 1.2L5.6 4.6L7.6 7.6M9.3 -0.5L8.2 3.4L9.2 6.6" +
      "M12.4 1L10.6 4L12.6 6.2L10.2 9.4L12.6 11.5M2.4 8.4L4.6 10.6M6.4 8.8L8.2 11.5"
  ),
  // Blocks of dirt with tunnels dug in from the side, more and more
  "baby-sandhog": block("M1.8 0.8L5.3 4.5H13.5M5.3 4.5L1.8 10M5.8 5.5L10.6 11.5"),
  sandhog: block("M1.8 0.8L5.3 4.5L5.5 5.4H13.5M5.3 4.5L1.8 10M5.8 5.5L10.6 11.5M5.6 -0.5L3.6 3M12.6 0.6L8.6 5.2"),
  "heavy-sandhog": block(
    "M1.8 0.8L5.3 4.5L5.5 5.4H13.5M5.3 4.5L1.8 10M5.8 5.5L10.6 11.5M5.6 -0.5L3.6 3M12.6 0.6L8.6 5.2" +
      "M3.5 1.5H13.5M1.8 4.4L4.2 7.2M7.2 6.6L12.4 10.6M2.4 11.5L4.2 8.2M12.6 7.6L10.6 9.6"
  ),
  // Clods of dirt, larger and larger
  "dirt-clod": [{ d: circle(7, 5, 2), fill: DIRT }],
  "dirt-ball": [{ d: circle(7.5, 5.5, 2.5), fill: DIRT }],
  "ton-of-dirt": [{ d: circle(7.5, 6.5, 3.5), fill: DIRT }],
  // A drop of dirt
  "liquid-dirt": [{ d: "M7.3 3Q8.8 4.6 9.6 5.8Q10.3 8 8 8Q5.7 8 6.4 5.8Q6.8 4.6 7.3 3Z", fill: DIRT }],
  // Dirt thrown up from a point: a funnel of particles
  "dirt-charge": [{ d: grain(7.5, 9.2, 0.9, 3) + spray(7.5, 9.2, 7.6, 5.2, 5, true), fill: DIRT }],
  // A black disc with the yellow blades of the sign of radiation
  "plasma-blast": [
    { d: circle(7.5, 5, 5), fill: BLACK },
    {
      d: sector(7.5, 5, 1.2, 4.4, 175, 245) + sector(7.5, 5, 1.2, 4.4, 295, 365) + sector(7.5, 5, 1.2, 4.4, 55, 125),
      fill: YELLOW
    },
    { d: circle(7.5, 5, 0.7), fill: YELLOW }
  ],
  // A beam from a black emitter, through two red marks
  laser: [
    { d: "M10 3H12V8H10Z", fill: BLACK },
    { d: "M5 5.5H9", stroke: GREY, width: 1 },
    { d: "M9 5.5H10", stroke: GREY_LIGHT, width: 1 },
    { d: "M5.5 5.5H6.5", stroke: GREY_DARK, width: 1 },
    { d: "M4.5 4V7M7.5 3V8", stroke: RED, width: 1 }
  ],
  // An arrow that turns toward a heap: the heat it is drawn to
  "heat-guidance": [
    { d: "M2.3 1.3L7 6", stroke: BLACK, width: 1 },
    { d: "M8.6 7.6L5.4 7.2L8.2 4.4Z", fill: BLACK },
    { d: "M7.8 11H13V8Q10 8.4 7.8 11Z", fill: BLACK }
  ],
  // The arc of a shot, with an arrow where it comes down
  "ballistic-guidance": [
    { d: "M2.5 11Q3 1 6.5 1.2Q9.8 1.4 10.5 8", stroke: BLACK, width: 1 },
    { d: "M10.5 9.8L8.4 7L12.6 7Z", fill: BLACK }
  ],
  // An arrow both ways across
  "horz-guidance": [{ d: "M2.4 5.5H12.6M4.6 3.3L2.4 5.5L4.6 7.7M10.4 3.3L12.6 5.5L10.4 7.7", stroke: BLACK, width: 1 }],
  // An arrow both ways up and down
  "vert-guidance": [{ d: "M7.5 0.4V10.6M5.3 2.6L7.5 0.4L9.7 2.6M5.3 8.4L7.5 10.6L9.7 8.4", stroke: BLACK, width: 1 }],
  // The path of a shot that is bent on its way down
  "lazy-boy": [
    { d: "M2 9.6Q4.3 9.4 4.6 7.2Q5 6 7.5 5.5Q9 5.6 10 6.3Q11.3 5.5 11.6 3.5L12.6 2", stroke: BLACK, width: 1 }
  ],
  // The parachute that a falling tank comes down under on the field (components/parachute.ts), in the
  // proportions it has there, and as the original draws it: a dome whose lower edge rises in the middle, and three
  // lines from its tips and its middle to the top of the tank. The lines are black, as in the icon of the original, to be seen on the grey
  parachute: [
    { d: "M2 4.8C2 1.4 13 1.4 13 4.8Q7.5 3.05 2 4.8Z", fill: WHITE },
    { d: "M2.5 4.8L7.5 9M7.5 4.1V9M12.5 4.8L7.5 9", stroke: BLACK, width: 0.5 }
  ],
  // A battery: its two poles, and a red plus and a black minus on it
  battery: [
    { d: "M2.5 3.5H12.5V9.5H2.5Z", stroke: BLACK, width: 1 },
    { d: "M3 2H5V3H3ZM10 2H12V3H10Z", fill: BLACK },
    { d: plus(5.5, 6.5, 1.2), stroke: RED, width: 1 },
    { d: "M8.3 6.5H10.7", stroke: BLACK, width: 1 }
  ],
  // Three arrows up: what comes down is pushed away
  "mag-deflector": [
    { d: "M7.5 3L10 6H5Z", fill: BLACK },
    { d: "M7.5 5.5V9", stroke: BLACK, width: 1 },
    { d: "M3.5 7L5 9H2ZM11.5 7L13 9H10Z", fill: BLACK }
  ],
  // A ring
  shield: [{ d: circle(7.5, 5.5, 5), stroke: WHITE, width: 1 }],
  // A magenta ring with a black arrow up in it
  "force-shield": [
    { d: circle(7.5, 5.5, 5), stroke: MAGENTA, width: 1 },
    { d: "M7.5 2L10.2 5H4.8Z", fill: BLACK },
    { d: "M7.5 4.5V8", stroke: BLACK, width: 1 }
  ],
  // A thick ring
  "heavy-shield": [{ d: circle(7.5, 5.5, 4.5), stroke: WHITE, width: 2 }],
  // A magenta ring around a black one, with a white S in it
  "super-mag": [
    { d: circle(7.5, 5.5, 5), stroke: MAGENTA, width: 1 },
    { d: circle(7.5, 5.5, 3.75), stroke: BLACK, width: 1.5 },
    { d: "M8.5 3.5H6.5V5.5H8.5V7.5H6.5", stroke: WHITE, width: 1 }
  ],
  // A screen over a keyboard: the computer that raises the shield
  "auto-defense": [
    { d: "M4 1H11V6H4ZM5 2V5H10V2Z", fill: BLACK },
    { d: "M5 2H10V5H5Z", fill: "#282879" },
    { d: "M3 6H12L13 8V10H2V8Z", fill: BLACK },
    // The keys of the keyboard: two rows and the space bar, clear of its edges
    {
      d: "M4.55 6.5h1.1v0.7h-1.1ZM6.15 6.5h1.1v0.7h-1.1ZM7.75 6.5h1.1v0.7h-1.1ZM9.35 6.5h1.1v0.7h-1.1ZM3.9 7.75h1v0.7h-1ZM5.45 7.75h1v0.7h-1ZM7.0 7.75h1v0.7h-1ZM8.55 7.75h1v0.7h-1ZM10.1 7.75h1v0.7h-1ZM5.5 9h4v0.55h-4Z",
      fill: WHITE
    }
  ],
  // A can of fuel with its handle and a cross on it
  fuel: [
    { d: "M5.5 3V1.5H9.5V3", stroke: BLACK, width: 1 },
    { d: "M4 3H11V10H4Z", fill: BLACK },
    { d: "M5 4H10V9H5Z", fill: GREY_DARK },
    { d: "M6.3 5.3L8.7 7.7M8.7 5.3L6.3 7.7", stroke: BLACK, width: 0.9 }
  ],
  // A button on its base
  "contact-trigger": [
    { d: "M4 6H11V7H4Z", fill: BLACK },
    { d: "M5 6.2Q5.2 4 7.5 4Q9.8 4 10 6.2Z", fill: BLACK },
    { d: "M6 6Q6.2 5 7.5 5Q8.8 5 9 6Z", fill: GREY_DARK }
  ]
};
