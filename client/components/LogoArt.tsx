import React, { useId } from "react";

/**
 * The logo of the game (issue 217): its name as forged steel that is still hot. The upper half is bevelled steel
 * with the marks of battle, the lower edge glows from orange to white-hot and drips, and the letters have a
 * thickness that the fire lights from below, as in the picture of the front page.
 *
 * It is drawn as SVG in the page: gradients, filters, masks and a few hand-placed shapes, with no picture file
 * behind it, so it is sharp at every size. The letters are those of Black Ops One (client/assets/fonts), turned
 * into paths, so that the logo looks the same before the fonts of the page have loaded and in a file of its own
 * (client/public/favicon.svg has the same "S").
 *
 * Everything is in the units of one layout: the letters are set 220 units high, their caps reach from y 57.5 to
 * the baseline at y 200, and the word runs from x 84 to x 1102. The places of the drips, the holes and the gouges
 * below are read off that layout.
 */

/** What is drawn: the whole name, or the mark of the icons, its first letter on a plate. */
export type LogoKind = "word" | "mark";

interface ArtProps {
  kind: LogoKind;
  small: boolean;
  /** Without the marks of battle and the wavy melting: for a large icon, where they would hide the letter. */
  plain: boolean;
  /** The name of a part in the address space of the page: each drawing has ids of its own. */
  id: (name: string) => string;
  /** The same as a reference to it, e.g. for fill or filter. */
  url: (name: string) => string;
}

/**
 * The outlines of the letters: "SCORCH" with 14 units between the letters, set around x 607, and "S" alone around
 * x 128. They are the glyphs of Black Ops One as the font file has them, scaled to 220 units.
 */
const OUTLINE: Record<LogoKind, string> = {
  word: "M191.6 200L191.6 146.6L129.9 146.6L101.4 118L101.4 85.9L129.9 57.5L146.1 57.5L146.1 108L211.6 108L239.2 136.6L239.2 171.5L210.7 200ZM191.6 97.4L191.6 83.1L153.6 83.1L153.6 57.5L210.6 57.5L235.3 82.3L235.3 97.4ZM125.3 200L101.4 171.5L101.4 157.2L148.8 157.2L148.8 174.2L184.1 174.2L184.1 200ZM302.1 200L273.5 171.5L273.5 85.9L302.1 57.5L321 57.5L321 200ZM360.1 114.6L360.1 85.9L328.5 85.9L328.5 57.5L379.1 57.5L407.6 85.9L407.6 114.6ZM328.5 200L328.5 171.5L360.1 171.5L360.1 150.7L407.6 150.7L407.6 171.5L379.1 200ZM515.1 200L515.1 171L533.3 171L533.3 86.3L515.1 86.3L515.1 57.5L552 57.5L580.8 85.9L580.8 171.5L552 200ZM471.1 200L442.2 171.5L442.2 85.9L471.1 57.5L507.6 57.5L507.6 86.3L489.8 86.3L489.8 171L507.6 171L507.6 200ZM671.7 157.2L671.7 129.6L707.3 129.6L707.3 85.9L671.7 85.9L671.7 57.5L725.9 57.5L754.5 85.9L754.5 128.7L732.4 150.8L759.3 200L708.6 200L688.4 157.2ZM616.7 200L616.7 57.5L664.1 57.5L664.1 200ZM817.2 200L788.6 171.5L788.6 85.9L817.2 57.5L836.1 57.5L836.1 200ZM875.2 114.6L875.2 85.9L843.6 85.9L843.6 57.5L894.2 57.5L922.6 85.9L922.6 114.6ZM843.6 200L843.6 171.5L875.2 171.5L875.2 150.7L922.6 150.7L922.6 171.5L894.2 200ZM1049 200L1049 142.1L1013.8 142.1L1013.8 113.5L1048.7 113.5L1048.7 57.5L1096.6 57.5L1096.6 200ZM958.8 200L958.8 57.5L1006.3 57.5L1006.3 200Z",
  mark: "M149.3 200L149.3 146.6L87.7 146.6L59.1 118L59.1 85.9L87.7 57.5L103.8 57.5L103.8 108L169.3 108L196.9 136.6L196.9 171.5L168.4 200ZM149.3 97.4L149.3 83.1L111.3 83.1L111.3 57.5L168.3 57.5L193 82.3L193 97.4ZM83 200L59.1 171.5L59.1 157.2L106.6 157.2L106.6 174.2L141.8 174.2L141.8 200Z"
};

/** The letters themselves: the name, or its first letter for the mark. */
function Glyph({ kind, ...rest }: { kind: LogoKind } & React.SVGProps<SVGPathElement>) {
  return <path d={OUTLINE[kind]} {...rest} />;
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
    [150, 128, 7.5],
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
function DamageMask({ kind, small, plain, id, url, above = 999 }: ArtProps & { above?: number }) {
  const holes = plain ? [] : HOLES[kind].filter(([, y, r]) => y < above && (!small || r >= 8));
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
          {(plain ? [] : BITES[kind]).map((d) => (
            <path key={d} d={d} transform={small ? undefined : "translate(3 3)"} />
          ))}
        </g>
      </mask>
    </>
  );
}

/** Soot around each hole, and the gouges, on the face of the letters. */
function DamageMarks({
  kind,
  small,
  plain,
  url,
  soot = 0.9,
  above = 999
}: ArtProps & { soot?: number; above?: number }) {
  if (small || plain) return null;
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
function MeltMask({
  kind,
  small,
  plain,
  id,
  url,
  from = 120,
  few = false
}: ArtProps & { from?: number; few?: boolean }) {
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
              <Glyph kind={kind} filter={small || plain ? undefined : url("wobble")} transform="translate(3 4)" />
            </g>
            <Drips kind={kind} small={small} few={few} />
          </g>
        </g>
      </mask>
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

/** The whole drawing, from the back to the front. */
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
    </>
  );
}

/**
 * The logo, drawn. The word is as wide as it needs and as high as its capital letters: its glow, depth and drips
 * reach outside that box, so that it sits on a line of text as letters would. The mark is a square plate with the
 * first letter, for the icons; with bleed it fills the square to its corners, for an icon that the device cuts to
 * its own shape.
 */
export default function LogoArt({
  kind = "word",
  small = false,
  plain = false,
  bleed = false,
  className
}: {
  kind?: LogoKind;
  /** Drawn small, as in the header or a small icon: what would turn to mud at that size is left out. */
  small?: boolean;
  plain?: boolean;
  bleed?: boolean;
  className?: string;
}) {
  const prefix = `logo${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const id = (name: string) => `${prefix}-${name}`;
  const url = (name: string) => `url(#${id(name)})`;
  if (kind === "mark") {
    const corner = bleed ? 0 : 44;
    return (
      <svg className={className} viewBox="0 0 256 256" role="img" aria-label="Scorch">
        <defs>
          <linearGradient id={id("ground")} x1={0} y1={0} x2={0} y2={1}>
            <stop offset={0} stopColor="#2b2e36" />
            <stop offset={1} stopColor="#0c0d11" />
          </linearGradient>
          <clipPath id={id("square")}>
            <rect width={256} height={256} rx={corner} />
          </clipPath>
        </defs>
        <rect width={256} height={256} rx={corner} fill={url("ground")} />
        <g clipPath={url("square")}>
          {/* The letter is in the middle of the plate, and as large as fits with its depth and its glow */}
          <g transform="translate(128 122) scale(1.2) translate(-128 -129)">
            <Forged kind={kind} small={small} plain={plain} id={id} url={url} />
          </g>
        </g>
        {!bleed && <rect x={3} y={3} width={250} height={250} rx={41} fill="none" stroke="#5b606a" strokeWidth={6} />}
      </svg>
    );
  }
  return (
    <svg className={className} viewBox="76 56 1034 146" overflow="visible" role="img" aria-label="Scorch">
      <Forged kind={kind} small={small} plain={plain} id={id} url={url} />
    </svg>
  );
}
