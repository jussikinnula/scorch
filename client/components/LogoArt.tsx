import React, { useId } from "react";

/**
 * The trial of a fiercer logo (issue 217): the name of the game drawn as SVG in a few ways, to choose from on the
 * hidden page #/logo. The letters are real text in Black Ops One, the font of the name, and everything else is
 * gradients, filters, masks and a few hand-placed shapes: there is no picture file behind any of it.
 *
 * Everything is drawn in the units of one layout: the letters are 220 units high as a font, their caps reach from
 * y 62 to the baseline at y 200, and the word runs from x 84 to x 1102. The places of the drips, the rivets and
 * the holes below are read off that layout.
 */

/** What is drawn: the whole name, or the mark of the icons, its first letter on a plate. */
export type LogoKind = "word" | "mark";

export interface LogoVariant {
  id: string;
  name: string;
  description: string;
  /** What of it SVG does not reach, and what would be needed for that. */
  limits?: string;
}

export const LOGO_VARIANTS: LogoVariant[] = [
  {
    id: "A",
    name: "The logo of today",
    description: "White stencil letters with an orange glow, and orange in the header. Here for comparison."
  },
  {
    id: "B",
    name: "Polished steel",
    description:
      "Shining bevelled steel: the grey sky in its upper half, the fire of the picture in its lower half and along its lower edges."
  },
  {
    id: "C",
    name: "Battle-scarred steel",
    description:
      "Dull gunmetal that has been through it: shrapnel holes one sees through, bitten edges, gouges and soot.",
    limits:
      "Real dents, where the plate is pushed in and the reflection bends, need a painted or rendered picture: here the damage is holes, cuts and stains on a flat face."
  },
  {
    id: "D",
    name: "Half molten",
    description:
      "Letters that are melting: a dark cooling crust above, orange to white-hot below, with soft edges and drips."
  },
  {
    id: "E",
    name: "Heavy plate",
    description: "Thick riveted plate seen from below, its underside lit by the fire."
  },
  {
    id: "F",
    name: "Forged in fire",
    description:
      "The others together: bevelled steel with depth and the marks of battle, its lower edge still glowing and dripping."
  }
];

interface ArtProps {
  kind: LogoKind;
  /** Drawn small, as in the header or an icon: what would turn to mud at that size is left out. */
  small: boolean;
  /** The name of a part in the address space of the page: each drawing has ids of its own. */
  id: (name: string) => string;
  /** The same as a reference to it, e.g. for fill or filter. */
  url: (name: string) => string;
}

const FONT = '"Black Ops One", "IBM VGA", sans-serif';

/** The letters themselves: the name, or its first letter for the mark. */
function Glyph({ kind, ...rest }: { kind: LogoKind } & React.SVGProps<SVGTextElement>) {
  return (
    <text
      x={kind === "word" ? 607 : 128}
      y={200}
      fontSize={220}
      letterSpacing={kind === "word" ? 14 : 0}
      textAnchor="middle"
      fontFamily={FONT}
      {...rest}
    >
      {kind === "word" ? "SCORCH" : "S"}
    </text>
  );
}

/** The area the filters and masks work in: the letters with room for a glow and the drips. */
const AREA = { x: -40, y: -60, width: 1280, height: 480 };

function mix(from: string, to: string, t: number): string {
  const a = parseInt(from.slice(1), 16);
  const b = parseInt(to.slice(1), 16);
  const channel = (shift: number) => {
    const x = (a >> shift) & 255;
    const y = (b >> shift) & 255;
    return Math.round(x + (y - x) * t);
  };
  return `rgb(${channel(16)} ${channel(8)} ${channel(0)})`;
}

/**
 * A bevel made of light: the edge of what is drawn is rounded off as a height, and lit by a white light from the
 * upper left, as the sky, and by an orange one from below, as the fire of the front page picture.
 */
function Bevel({
  id,
  round,
  height,
  sky,
  fire,
  shine = 40
}: {
  id: string;
  round: number;
  height: number;
  sky: number;
  fire: number;
  shine?: number;
}) {
  return (
    <filter id={id} filterUnits="userSpaceOnUse" {...AREA} colorInterpolationFilters="sRGB">
      <feGaussianBlur in="SourceAlpha" stdDeviation={round} result="height" />
      <feSpecularLighting
        in="height"
        surfaceScale={height}
        specularConstant={sky}
        specularExponent={shine}
        lightingColor="#ffffff"
        result="sky"
      >
        <feDistantLight azimuth={235} elevation={48} />
      </feSpecularLighting>
      <feSpecularLighting
        in="height"
        surfaceScale={height}
        specularConstant={fire}
        specularExponent={22}
        lightingColor="#ff8a2a"
        result="fire"
      >
        <feDistantLight azimuth={85} elevation={32} />
      </feSpecularLighting>
      {/* The side away from the lights is in shade: the shape pushed up and to the left, taken out of itself */}
      <feOffset in="SourceAlpha" dx={-round * 0.9} dy={-round * 1.1} result="moved" />
      <feComposite in="SourceAlpha" in2="moved" operator="out" result="rim" />
      <feGaussianBlur in="rim" stdDeviation={round * 0.5} result="soft" />
      <feComposite in="soft" in2="SourceAlpha" operator="in" result="shade" />
      <feColorMatrix in="shade" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.55 0" result="dark" />
      <feComposite in="sky" in2="SourceAlpha" operator="in" result="skyIn" />
      <feComposite in="fire" in2="SourceAlpha" operator="in" result="fireIn" />
      <feMerge>
        <feMergeNode in="SourceGraphic" />
        <feMergeNode in="dark" />
        <feMergeNode in="fireIn" />
        <feMergeNode in="skyIn" />
      </feMerge>
    </filter>
  );
}

/** A soft copy of the letters behind them: the heat that glows around the name, and the shadow under it. */
function Halo({ kind, url, id, glow = 0.7 }: ArtProps & { glow?: number }) {
  return (
    <>
      <filter id={id("halo")} filterUnits="userSpaceOnUse" {...AREA}>
        <feGaussianBlur stdDeviation={22} />
      </filter>
      <filter id={id("drop")} filterUnits="userSpaceOnUse" {...AREA}>
        <feGaussianBlur stdDeviation={5} />
      </filter>
      <Glyph kind={kind} fill="#ff781e" opacity={glow} filter={url("halo")} aria-hidden />
      <Glyph kind={kind} fill="#000" opacity={0.85} transform="translate(0 9)" filter={url("drop")} aria-hidden />
    </>
  );
}

/** Steel that mirrors what is around it: the grey sky down to the horizon, and under that the fire. */
function SteelGradient({ id, dull = false }: { id: string; dull?: boolean }) {
  const stops = dull
    ? [
        [0, "#a4a9b1"],
        [0.3, "#747a84"],
        [0.6, "#444951"],
        [0.85, "#4a3d36"],
        [1, "#6d482e"]
      ]
    : [
        [0, "#ffffff"],
        [0.22, "#c4cbd6"],
        [0.47, "#69717e"],
        [0.5, "#23262d"],
        [0.56, "#54433b"],
        [0.8, "#c9772f"],
        [1, "#ffc477"]
      ];
  return (
    <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={0} y1={62} x2={0} y2={200}>
      {stops.map(([offset, color]) => (
        <stop key={offset} offset={offset} stopColor={color as string} />
      ))}
    </linearGradient>
  );
}

/** B: polished steel with a bevel. */
function Polished(props: ArtProps) {
  const { kind, small, id, url } = props;
  return (
    <>
      <defs>
        <SteelGradient id={id("steel")} />
        <Bevel id={id("bevel")} round={small ? 5 : 3.2} height={small ? 5 : 7} sky={1.25} fire={0.9} />
      </defs>
      <Halo {...props} glow={0.6} />
      <Glyph kind={kind} fill="none" stroke="#0c0d10" strokeWidth={small ? 12 : 7} strokeLinejoin="round" aria-hidden />
      <Glyph kind={kind} fill={url("steel")} filter={url("bevel")} />
    </>
  );
}

/** Shrapnel holes, as x, y and radius, the large ones first. */
const HOLES: Record<LogoKind, [number, number, number][]> = {
  word: [
    [556, 132, 13],
    [352, 84, 10],
    [968, 104, 11],
    [148, 126, 8],
    [636, 166, 9],
    [842, 176, 8],
    [1076, 168, 6],
    [372, 178, 4],
    [530, 86, 4],
    [990, 128, 3.5],
    [700, 82, 4],
    [206, 96, 3.5]
  ],
  mark: [
    [150, 128, 11],
    [96, 92, 7],
    [176, 172, 4],
    [120, 176, 3.5]
  ]
};

/** Pieces bitten out of the edges of the letters. */
const BITES: Record<LogoKind, string[]> = {
  word: [
    "M250 60 l22 0 l-8 12 l-16 6 z",
    "M420 204 l30 0 l-10 -14 l-12 -2 z",
    "M586 100 l-10 12 l4 16 l10 -6 z",
    "M764 58 l26 0 l-14 14 z",
    "M1106 136 l-12 8 l2 16 l12 4 z",
    "M690 204 l22 0 l-12 -12 z",
    "M80 150 l12 6 l-2 14 l-12 0 z"
  ],
  mark: ["M44 150 l14 6 l-2 16 l-14 0 z", "M150 58 l26 0 l-14 13 z"]
};

/** Gouges across the face, as lines: from, to and how wide. */
const GOUGES: Record<LogoKind, [number, number, number, number, number][]> = {
  word: [
    [96, 92, 236, 70, 2.4],
    [270, 150, 404, 118, 1.6],
    [300, 190, 380, 172, 1.2],
    [436, 96, 520, 74, 1.4],
    [470, 186, 600, 150, 2.6],
    [610, 78, 760, 110, 1.6],
    [780, 140, 930, 96, 2.2],
    [800, 196, 900, 178, 1.2],
    [946, 150, 1100, 124, 1.6],
    [1010, 80, 1098, 66, 1.2],
    [130, 180, 240, 160, 1.4]
  ],
  mark: [
    [56, 100, 204, 72, 2.4],
    [60, 190, 200, 150, 1.8]
  ]
};

/** The mask of the holes and the bites, with their edges torn. */
function DamageMask({ kind, small, id, url, above = 999 }: ArtProps & { above?: number }) {
  const holes = HOLES[kind].filter(([, y, r]) => y < above && (!small || r >= 8));
  return (
    <>
      <filter id={id("torn")} filterUnits="userSpaceOnUse" {...AREA}>
        <feTurbulence type="fractalNoise" baseFrequency={0.09} numOctaves={2} seed={4} result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale={9} xChannelSelector="R" yChannelSelector="G" />
      </filter>
      <mask id={id("damage")} maskUnits="userSpaceOnUse" {...AREA}>
        <rect {...AREA} fill="#fff" />
        <g filter={small ? undefined : url("torn")} fill="#000">
          {holes.map(([x, y, r]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={small ? r * 1.2 : r} />
          ))}
          {BITES[kind].map((d) => (
            <path key={d} d={d} transform={small ? undefined : "translate(3 3)"} />
          ))}
        </g>
      </mask>
    </>
  );
}

/** Soot around each hole, and the gouges, on the face of the letters. */
function DamageMarks({ kind, small, url, soot = 0.9, above = 999 }: ArtProps & { soot?: number; above?: number }) {
  if (small) return null;
  return (
    <g clipPath={url("face")} aria-hidden>
      <rect {...AREA} filter={url("grime")} opacity={soot} />
      <rect {...AREA} filter={url("hairlines")} opacity={0.22} />
      {HOLES[kind]
        .filter(([, y]) => y < above)
        .map(([x, y, r]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={r * 2.6} fill={url("scorch")} />
        ))}
      {GOUGES[kind]
        .filter(([, y1, , y2]) => Math.max(y1, y2) < above)
        .map(([x1, y1, x2, y2, width]) => (
          <g key={`${x1}-${y1}`} strokeLinecap="round">
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#0d0e11" strokeOpacity={0.8} strokeWidth={width} />
            <line
              x1={x1}
              y1={y1 + width}
              x2={x2}
              y2={y2 + width}
              stroke="#fff"
              strokeOpacity={0.55}
              strokeWidth={width * 0.5}
            />
          </g>
        ))}
    </g>
  );
}

/** What the damage is drawn with: the clip of the face, the stains, the fine scratches and the soot of a hole. */
function DamageDefs({ kind, id }: ArtProps) {
  return (
    <>
      <clipPath id={id("face")}>
        <Glyph kind={kind} />
      </clipPath>
      {/* Stains: clouds of dark, thicker in places */}
      <filter id={id("grime")} filterUnits="userSpaceOnUse" {...AREA}>
        <feTurbulence type="fractalNoise" baseFrequency="0.011 0.02" numOctaves={4} seed={11} />
        <feColorMatrix type="matrix" values="0 0 0 0 0.04  0 0 0 0 0.035  0 0 0 0 0.03  2.6 0 0 0 -1.05" />
      </filter>
      {/* Fine scratches along the plate */}
      <filter id={id("hairlines")} filterUnits="userSpaceOnUse" {...AREA}>
        <feTurbulence type="fractalNoise" baseFrequency="0.004 0.42" numOctaves={2} seed={5} />
        <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  7 0 0 0 -4.1" />
      </filter>
      <radialGradient id={id("scorch")}>
        <stop offset={0.3} stopColor="#050505" stopOpacity={0.9} />
        <stop offset={0.6} stopColor="#1a0f08" stopOpacity={0.45} />
        <stop offset={1} stopColor="#1a0f08" stopOpacity={0} />
      </radialGradient>
    </>
  );
}

/** C: steel with the marks of battle. */
function Scarred(props: ArtProps) {
  const { kind, small, id, url } = props;
  return (
    <>
      <defs>
        <SteelGradient id={id("steel")} dull />
        <Bevel id={id("bevel")} round={small ? 4 : 2.4} height={small ? 4 : 5} sky={1.1} fire={0.9} shine={60} />
        <DamageDefs {...props} />
        <DamageMask {...props} />
        {/* Burnt from below: the lower edge is black with soot */}
        <linearGradient id={id("burnt")} gradientUnits="userSpaceOnUse" x1={0} y1={62} x2={0} y2={200}>
          <stop offset={0.55} stopColor="#0a0706" stopOpacity={0} />
          <stop offset={1} stopColor="#0a0706" stopOpacity={0.7} />
        </linearGradient>
      </defs>
      <Halo {...props} glow={0.45} />
      <g mask={url("damage")} aria-hidden>
        <Glyph kind={kind} fill="none" stroke="#0a0b0d" strokeWidth={small ? 12 : 7} strokeLinejoin="round" />
      </g>
      <g filter={url("bevel")}>
        <g mask={url("damage")}>
          <Glyph kind={kind} fill={url("steel")} />
          {!small && <Glyph kind={kind} fill={url("burnt")} aria-hidden />}
          <DamageMarks {...props} />
        </g>
      </g>
    </>
  );
}

/** Drips under the letters, as x, width and length, the long ones first. */
const DRIPS: Record<LogoKind, [number, number, number][]> = {
  word: [
    [505, 17, 74],
    [1072, 15, 62],
    [370, 15, 56],
    [800, 15, 50],
    [130, 15, 44],
    [625, 13, 38],
    [965, 11, 30],
    [285, 11, 26],
    [880, 9, 22],
    [200, 9, 18],
    [728, 9, 16],
    [560, 9, 22]
  ],
  mark: [
    [96, 15, 40],
    [160, 11, 22]
  ]
};

/** The shapes of the drips: a neck that widens into the letter, and a bead at its end. */
function Drips({ kind, small, few = false }: { kind: LogoKind; small: boolean; few?: boolean }) {
  const drips = DRIPS[kind].filter((_, index) => (small || few ? index < 5 : true));
  return (
    <>
      {drips.map(([x, width, long]) => {
        const length = small ? long * 0.45 : few ? long * 0.75 : long;
        const w = small ? width * 1.5 : width;
        return (
          <g key={x}>
            <path
              d={`M${x - w * 1.6} 192 L${x + w * 1.6} 192 L${x + w * 0.5} ${200 + w} L${x - w * 0.5} ${200 + w} z`}
            />
            <rect x={x - w / 2} y={192} width={w} height={length + 8} />
            <circle cx={x} cy={200 + length} r={w * 0.74} />
          </g>
        );
      })}
    </>
  );
}

/**
 * The outline of melting letters, as a mask: the letters with their lower half gone soft and wavy, and the drips,
 * all run together as drops of a liquid do.
 */
function MeltMask({ kind, small, id, url, from = 120, few = false }: ArtProps & { from?: number; few?: boolean }) {
  return (
    <>
      <filter id={id("wobble")} filterUnits="userSpaceOnUse" {...AREA}>
        <feTurbulence type="fractalNoise" baseFrequency="0.02 0.012" numOctaves={2} seed={9} result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale={12} xChannelSelector="R" yChannelSelector="G" />
      </filter>
      {/* Blurred, and then cut where the blur is half: corners become round and near shapes join */}
      <filter id={id("goo")} filterUnits="userSpaceOnUse" {...AREA} colorInterpolationFilters="sRGB">
        <feGaussianBlur stdDeviation={small ? 1.2 : 2.6} />
        <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9" />
      </filter>
      <clipPath id={id("upper")}>
        <rect x={AREA.x} y={AREA.y} width={AREA.width} height={from - AREA.y} />
      </clipPath>
      <clipPath id={id("lower")}>
        <rect x={AREA.x} y={from - 6} width={AREA.width} height={AREA.height} />
      </clipPath>
      <mask id={id("melt")} maskUnits="userSpaceOnUse" {...AREA}>
        <g fill="#fff">
          <g clipPath={url("upper")}>
            <Glyph kind={kind} />
          </g>
          <g filter={url("goo")}>
            <g clipPath={url("lower")}>
              <Glyph kind={kind} filter={small ? undefined : url("wobble")} transform="translate(3 4)" />
            </g>
            <Drips kind={kind} small={small} few={few} />
          </g>
        </g>
      </mask>
    </>
  );
}

/** D: half molten letters. */
function Molten(props: ArtProps) {
  const { small, id, url } = props;
  return (
    <>
      <defs>
        <MeltMask {...props} from={104} />
        <linearGradient id={id("heat")} gradientUnits="userSpaceOnUse" x1={0} y1={62} x2={0} y2={200}>
          <stop offset={0} stopColor="#8a1d04" />
          <stop offset={0.3} stopColor="#d23c05" />
          <stop offset={0.55} stopColor="#ff7d12" />
          <stop offset={0.8} stopColor="#ffc543" />
          <stop offset={1} stopColor="#fff3c4" />
        </linearGradient>
        {/* The crust: islands of dark slag, with the glow in the cracks between them */}
        <filter id={id("crust")} filterUnits="userSpaceOnUse" {...AREA} colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.04 0.05" numOctaves={3} seed={21} />
          <feColorMatrix type="matrix" values="0 0 0 0 0.11  0 0 0 0 0.06  0 0 0 0 0.05  11 0 0 0 -4.6" />
        </filter>
        <linearGradient id={id("cooling")} gradientUnits="userSpaceOnUse" x1={0} y1={62} x2={0} y2={200}>
          <stop offset={0} stopColor="#fff" />
          <stop offset={0.35} stopColor="#fff" stopOpacity={0.9} />
          <stop offset={0.72} stopColor="#fff" stopOpacity={0} />
        </linearGradient>
        <mask id={id("cool")} maskUnits="userSpaceOnUse" {...AREA}>
          <rect {...AREA} fill={url("cooling")} />
        </mask>
        <linearGradient id={id("dusk")} gradientUnits="userSpaceOnUse" x1={0} y1={62} x2={0} y2={200}>
          <stop offset={0} stopColor="#160b08" stopOpacity={0.75} />
          <stop offset={0.6} stopColor="#160b08" stopOpacity={0} />
        </linearGradient>
        <Bevel id={id("gloss")} round={small ? 4 : 3.4} height={small ? 4 : 6} sky={0.75} fire={0.05} shine={30} />
        <filter id={id("halo")} filterUnits="userSpaceOnUse" {...AREA}>
          <feGaussianBlur stdDeviation={20} />
        </filter>
        <filter id={id("near")} filterUnits="userSpaceOnUse" {...AREA}>
          <feGaussianBlur stdDeviation={5} />
        </filter>
      </defs>
      <g mask={url("melt")} aria-hidden>
        <rect {...AREA} fill="#000" />
      </g>
      <g filter={url("halo")} opacity={0.85} aria-hidden>
        <rect {...AREA} fill="#ff5a0a" mask={url("melt")} />
      </g>
      <g filter={url("near")} opacity={0.9} aria-hidden>
        <rect {...AREA} fill="#ff9a2a" mask={url("melt")} />
      </g>
      <g filter={url("gloss")}>
        <g mask={url("melt")}>
          <rect {...AREA} fill={url("heat")} />
          {small ? (
            <rect {...AREA} fill={url("dusk")} />
          ) : (
            <g mask={url("cool")}>
              <rect {...AREA} filter={url("crust")} />
            </g>
          )}
        </g>
      </g>
      {/* The name itself, for a reader of the screen: the picture above is made of masks */}
      <Glyph kind={props.kind} fill="none" />
    </>
  );
}

/** The thickness of the letters: copies of them one behind another, from the back to the front. */
function Depth({
  kind,
  small,
  depth,
  dx,
  dy,
  near,
  far,
  mask
}: {
  kind: LogoKind;
  small: boolean;
  depth: number;
  dx: number;
  dy: number;
  near: string;
  far: string;
  mask?: string;
}) {
  const step = small ? 3 : 1;
  const layers = [];
  for (let i = depth; i >= 1; i -= step) layers.push(i);
  return (
    <g aria-hidden mask={mask}>
      <Glyph
        kind={kind}
        transform={`translate(${dx * depth} ${dy * depth})`}
        fill="none"
        stroke="#090606"
        strokeWidth={small ? 10 : 6}
        strokeLinejoin="round"
      />
      {layers.map((i) => (
        <Glyph
          key={i}
          kind={kind}
          transform={`translate(${dx * i} ${dy * i})`}
          fill={mix(near, far, Math.sqrt(i / depth))}
        />
      ))}
    </g>
  );
}

/** Rivets on the stems of the letters. */
const RIVETS: Record<LogoKind, [number, number][]> = {
  word: [
    [112, 88],
    [216, 174],
    [283, 88],
    [283, 174],
    [453, 88],
    [453, 174],
    [556, 88],
    [556, 174],
    [624, 88],
    [624, 174],
    [730, 174],
    [798, 88],
    [798, 174],
    [966, 88],
    [966, 174],
    [1075, 88],
    [1075, 174]
  ],
  mark: [
    [78, 88],
    [178, 174]
  ]
};

function Rivets({ kind, small, url }: ArtProps) {
  if (small) return null;
  return (
    <g aria-hidden>
      {RIVETS[kind].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x + 1.2} cy={y + 1.8} r={7.4} fill="#000" opacity={0.55} />
          <circle cx={x} cy={y} r={6.4} fill={url("rivet")} />
        </g>
      ))}
    </g>
  );
}

/** E: thick riveted plate, seen from below. */
function Plate(props: ArtProps) {
  const { kind, small, id, url } = props;
  return (
    <>
      <defs>
        <linearGradient id={id("plate")} gradientUnits="userSpaceOnUse" x1={0} y1={62} x2={0} y2={200}>
          <stop offset={0} stopColor="#b9bfc8" />
          <stop offset={0.4} stopColor="#737984" />
          <stop offset={0.85} stopColor="#454a53" />
          <stop offset={1} stopColor="#5f4a3c" />
        </linearGradient>
        {/* Brushed along the plate, as the plates of the pages are */}
        <pattern id={id("brushed")} patternUnits="userSpaceOnUse" width={8} height={3}>
          <rect width={8} height={0.8} fill="#fff" opacity={0.1} />
          <rect y={1.5} width={8} height={0.8} fill="#000" opacity={0.1} />
        </pattern>
        <radialGradient id={id("rivet")} cx={0.36} cy={0.3} r={0.8}>
          <stop offset={0} stopColor="#ffffff" />
          <stop offset={0.35} stopColor="#b9bec6" />
          <stop offset={0.8} stopColor="#4a4e57" />
          <stop offset={1} stopColor="#22242a" />
        </radialGradient>
        <Bevel id={id("bevel")} round={small ? 4 : 2.2} height={small ? 4 : 5} sky={1.3} fire={0.7} shine={55} />
        <filter id={id("drop")} filterUnits="userSpaceOnUse" {...AREA}>
          <feGaussianBlur stdDeviation={9} />
        </filter>
        <filter id={id("halo")} filterUnits="userSpaceOnUse" {...AREA}>
          <feGaussianBlur stdDeviation={24} />
        </filter>
      </defs>
      <Glyph kind={kind} fill="#ff6a14" opacity={0.5} transform="translate(-8 30)" filter={url("halo")} aria-hidden />
      <Glyph kind={kind} fill="#000" opacity={0.8} transform="translate(-10 44)" filter={url("drop")} aria-hidden />
      {/* Small, less of the depth is shown: all of it would fill the gaps between the letters */}
      <Depth kind={kind} small={small} depth={small ? 18 : 30} dx={-0.3} dy={1.1} near="#ffb24e" far="#3d0f03" />
      <Glyph
        kind={kind}
        fill="none"
        stroke="#1b1410"
        strokeWidth={small ? 5 : 2.5}
        strokeLinejoin="round"
        aria-hidden
      />
      <g filter={url("bevel")}>
        <Glyph kind={kind} fill={url("plate")} />
        {!small && <Glyph kind={kind} fill={url("brushed")} aria-hidden />}
      </g>
      <Rivets {...props} />
    </>
  );
}

/** F: the others together. */
function Forged(props: ArtProps) {
  const { kind, small, id, url } = props;
  return (
    <>
      <defs>
        <linearGradient id={id("steel")} gradientUnits="userSpaceOnUse" x1={0} y1={62} x2={0} y2={200}>
          <stop offset={0} stopColor="#f4f6f9" />
          <stop offset={0.25} stopColor="#a9b0bb" />
          <stop offset={0.5} stopColor="#59606b" />
          <stop offset={0.64} stopColor="#2a2421" />
        </linearGradient>
        <MeltMask {...props} from={168} few />
        <DamageDefs {...props} />
        <DamageMask {...props} above={140} />
        {/* The heat that is left in the lower edge, over the steel */}
        <linearGradient id={id("ember")} gradientUnits="userSpaceOnUse" x1={0} y1={62} x2={0} y2={200}>
          <stop offset={0.5} stopColor="#8a1d04" stopOpacity={0} />
          <stop offset={0.66} stopColor="#c93806" stopOpacity={0.9} />
          <stop offset={0.8} stopColor="#ff8a16" />
          <stop offset={0.93} stopColor="#ffd35a" />
          <stop offset={1} stopColor="#fff6d0" />
        </linearGradient>
        <Bevel id={id("bevel")} round={small ? 4.5 : 3} height={small ? 5 : 6.5} sky={1.15} fire={0.7} />
        <filter id={id("halo")} filterUnits="userSpaceOnUse" {...AREA}>
          <feGaussianBlur stdDeviation={22} />
        </filter>
        <filter id={id("near")} filterUnits="userSpaceOnUse" {...AREA}>
          <feGaussianBlur stdDeviation={6} />
        </filter>
        <clipPath id={id("hot")}>
          <rect x={AREA.x} y={172} width={AREA.width} height={AREA.height} />
        </clipPath>
      </defs>
      <g filter={url("halo")} opacity={0.8} aria-hidden>
        <rect {...AREA} fill="#ff5a0a" mask={url("melt")} transform="translate(-4 16)" />
      </g>
      <Depth
        kind={kind}
        small={small}
        depth={18}
        dx={-0.3}
        dy={1.1}
        near="#e0660f"
        far="#4d1505"
        mask={url("damage")}
      />
      {/* The glow of the molten edge and of its drips on what is around them */}
      <g filter={url("near")} opacity={0.9} clipPath={url("hot")} aria-hidden>
        <rect {...AREA} fill="#ff9a2a" mask={url("melt")} />
      </g>
      <g filter={url("bevel")}>
        <g mask={url("damage")}>
          <g mask={url("melt")}>
            <rect {...AREA} fill={url("steel")} />
            <DamageMarks {...props} soot={0.5} above={140} />
            <rect {...AREA} fill={url("ember")} />
          </g>
        </g>
      </g>
      <Glyph kind={kind} fill="none" />
    </>
  );
}

const ART: Record<string, (props: ArtProps) => React.ReactElement> = {
  B: Polished,
  C: Scarred,
  D: Molten,
  E: Plate,
  F: Forged
};

/**
 * A variant of the logo, drawn. The word is as wide as it needs and as high as its capital letters: its glow, depth
 * and drips reach outside that box, so that it sits on a line of text as the letters themselves would. The mark is
 * a square.
 */
export default function LogoArt({
  variant,
  kind = "word",
  small = false,
  className
}: {
  variant: string;
  kind?: LogoKind;
  small?: boolean;
  className?: string;
}) {
  const prefix = `logo${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const id = (name: string) => `${prefix}-${name}`;
  const url = (name: string) => `url(#${id(name)})`;
  const Art = ART[variant];
  if (!Art) return null;
  if (kind === "mark") {
    return (
      <svg className={className} viewBox="0 0 256 256" role="img" aria-label="Scorch">
        <defs>
          <linearGradient id={id("ground")} x1={0} y1={0} x2={0} y2={1}>
            <stop offset={0} stopColor="#2b2e36" />
            <stop offset={1} stopColor="#0c0d11" />
          </linearGradient>
          <clipPath id={id("square")}>
            <rect width={256} height={256} rx={44} />
          </clipPath>
        </defs>
        <rect width={256} height={256} rx={44} fill={url("ground")} />
        <g clipPath={url("square")}>
          {/* The letter is in the middle of the plate, and as large as fits with its depth and its glow */}
          <g transform="translate(128 124) scale(1.22) translate(-128 -131)">
            <Art kind={kind} small={small} id={id} url={url} />
          </g>
        </g>
        <rect x={3} y={3} width={250} height={250} rx={41} fill="none" stroke="#5b606a" strokeWidth={6} />
      </svg>
    );
  }
  return (
    <svg className={className} viewBox="76 58 1034 146" overflow="visible" role="img" aria-label="Scorch">
      <Art kind={kind} small={small} id={id} url={url} />
    </svg>
  );
}
