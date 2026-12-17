/*
 * What each weapon is in flight (issue 374): solid shapes in pixels of the field, pointing to the right, each a list of
 * parts. A part tells for a point what is there: which way the surface faces, its colour and how it gleams. They are
 * painted, turned and kept by components/projectiles.ts. A missile has its nose at 0, 0 and its body to the left of
 * it, as its nose is what hits. What is round has its middle there.
 */

export type Rgb = readonly [number, number, number];

/** What is at a point of a shape: the way it faces (along, across, towards the viewer), its colour and its gleam. */
export interface Surface {
  nx: number;
  ny: number;
  nz: number;
  color: Rgb;
  /** How bright the gleam of the light on it is, and how much it shines by itself. */
  gloss: number;
  glow: number;
}

/** A part of a shape: what is at a point of it, or null outside of it. `phase` from 0 to 1 turns what turns. */
export type Part = (x: number, y: number, phase: number) => Surface | null;

export interface Shape {
  /** How far it reaches: behind its point, ahead of it, and to each side. */
  back: number;
  ahead: number;
  half: number;
  parts: Part[];
  /** It is a ball or a lump: it turns over as it flies, and does not point anywhere. */
  tumbles?: boolean;
  /** Its picture changes as it goes: the drill of a digger. How many pictures a turn is. */
  phases?: number;
  /** Where its flame leaves it, and how wide it is there. Nothing for what has no engine. */
  flame?: { x: number; width: number; length: number };
  /** The light it throws around itself: its colour, its reach in pixels of the field and how strong it is. */
  light?: { x: number; color: Rgb; reach: number; strength: number };
}

/** How much humour: plain machines, a wink where it helps to know the weapon, or all of it. */
export type Humour = "none" | "wink" | "full";

const rgb = (hex: string): Rgb => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16)
];
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t
];
const dim = (color: Rgb, by: number): Rgb => [color[0] * by, color[1] * by, color[2] * by];

const STEEL = rgb("#aab2b8");
const WHITE = rgb("#e6e6e0");
const IRON = rgb("#565c62");
const COAL = rgb("#34383c");
const BLACK = rgb("#16181a");
const RED = rgb("#d0281c");
const YELLOW = rgb("#f2c21a");
const OLIVE = rgb("#6d7448");
const GREEN = rgb("#4c9a34");
const BABY = rgb("#8fc4e8");
const PINK = rgb("#f08fa8");
const BONE = rgb("#e9e0c6");
const RIOT = rgb("#a23c3c");
const DIRT = rgb("#8d5c3a");
const ORANGE = rgb("#e0791c");
const EMBER = rgb("#ff7a1a");

/** A number from 0 to 1 that only depends on two whole numbers. */
const chance = (a: number, b: number) => {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return value - Math.floor(value);
};
/** Smooth noise from 0 to 1. */
function noise(x: number, y: number) {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - ix, y - iy];
  const [sx, sy] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  const top = chance(ix, iy) * (1 - sx) + chance(ix + 1, iy) * sx;
  const bottom = chance(ix, iy + 1) * (1 - sx) + chance(ix + 1, iy + 1) * sx;
  return top * (1 - sy) + bottom * sy;
}

/** How thick a body is along its length: pairs of how far behind the nose, and the radius there. */
type Profile = readonly (readonly [number, number])[];
type Paint = (at: { back: number; x: number; y: number; around: number; phase: number }) => Rgb | Paintwork;
interface Paintwork {
  color: Rgb;
  gloss?: number;
  glow?: number;
}

const painted = (nx: number, ny: number, nz: number, paint: Rgb | Paintwork, gloss: number): Surface =>
  "color" in paint
    ? { nx, ny, nz, color: paint.color, gloss: paint.gloss ?? gloss, glow: paint.glow ?? 0 }
    : { nx, ny, nz, color: paint, gloss, glow: 0 };

/** A round body, turned around its length: its radius goes evenly between the places of the profile. */
function body(profile: Profile, paint: Paint, gloss = 0.5): Part {
  const last = profile[profile.length - 1][0];
  return (x, y, phase) => {
    const back = -x;
    if (back < profile[0][0] || back > last) return null;
    let i = 1;
    while (profile[i][0] < back) i++;
    const [[b0, r0], [b1, r1]] = [profile[i - 1], profile[i]];
    const r = r0 + ((r1 - r0) * (back - b0)) / (b1 - b0 || 1);
    if (Math.abs(y) > r || r === 0) return null;
    const across = y / r;
    const out = Math.sqrt(1 - across * across);
    const slope = (r1 - r0) / (b1 - b0 || 1);
    const size = Math.hypot(1, slope);
    const around = Math.asin(across);
    return painted(slope / size, across / size, out / size, paint({ back, x, y, around, phase }), gloss);
  };
}

/** The nose of a missile as a profile: rounded from its tip to its full radius. */
const ogive = (length: number, radius: number, blunt = 0.5): [number, number][] =>
  Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return [length * t, radius * Math.pow(1 - (1 - t) * (1 - t), blunt)];
  });

/** A flat plate with corners, as a fin: it faces the viewer, leaning a little up or down. */
function plate(points: readonly (readonly [number, number])[], color: Rgb, lean = 0, gloss = 0.35): Part {
  const size = Math.hypot(lean, 1);
  return (x, y) => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [[ax, ay], [bx, by]] = [points[i], points[j]];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    return inside ? { nx: 0, ny: lean / size, nz: 1 / size, color, gloss, glow: 0 } : null;
  };
}

/** The two fins at the sides of a tail: from the body outwards, swept back. */
function fins(from: number, to: number, body: number, out: number, color: Rgb, swept = 1.2): Part[] {
  const fin = (side: 1 | -1) =>
    plate(
      [
        [-from, side * body * 0.7],
        [-from - (to - from) * 0.55, side * out],
        [-to - swept, side * out],
        [-to, side * body * 0.7]
      ],
      color,
      side * 0.5
    );
  // The fin towards the viewer is seen from its edge
  const edge = plate(
    [
      [-from - 0.4, -0.32],
      [-from - 0.4, 0.32],
      [-to - swept * 0.6, 0.42],
      [-to - swept * 0.6, -0.42]
    ],
    dim(color, 0.8),
    -0.4
  );
  return [fin(-1), fin(1), edge];
}

/** A ball. What is painted on it turns with it, as it is told where on the ball a point is. */
function ball(
  r: number,
  paint: (at: { x: number; y: number; z: number; d: number }) => Rgb | Paintwork,
  gloss = 0.5,
  cx = 0,
  cy = 0
): Part {
  return (px, py) => {
    const [x, y] = [(px - cx) / r, (py - cy) / r];
    const d = x * x + y * y;
    if (d > 1) return null;
    const z = Math.sqrt(1 - d);
    return painted(x, y, z, paint({ x, y, z, d: Math.sqrt(d) }), gloss);
  };
}

/** A lump of dirt: a ball with a rough edge and stones in it. */
function lump(r: number, seed: number, color = DIRT): Part {
  return (x, y) => {
    const angle = Math.atan2(y, x);
    const d = Math.hypot(x, y);
    const [cx, cy] = [Math.cos(angle) * 1.7 + seed, Math.sin(angle) * 1.7 + seed * 3];
    const edge = r * (0.8 + 0.28 * noise(cx + 9, cy + 9) + 0.08 * noise(cx * 3, cy * 3));
    if (d > edge) return null;
    const z = Math.sqrt(1 - Math.min(1, d / edge) ** 2);
    const grain = 5 / Math.max(3, r);
    const bump = (dx: number, dy: number) => noise((x + dx) * grain * 1.4 + seed * 7 + 50, (y + dy) * grain * 1.4 + 50);
    const nx = (Math.cos(angle) * d) / edge + (bump(-0.4, 0) - bump(0.4, 0)) * 1.1;
    const ny = (Math.sin(angle) * d) / edge + (bump(0, -0.4) - bump(0, 0.4)) * 1.1;
    const size = Math.hypot(nx, ny, z + 0.15);
    const shade = 0.72 + 0.5 * bump(0, 0);
    const stone = noise(x * 1.3 + seed * 5 + 80, y * 1.3 + 90) > 0.78;
    return {
      nx: nx / size,
      ny: ny / size,
      nz: (z + 0.15) / size,
      color: stone ? mix(color, rgb("#b9ab98"), 0.6) : dim(color, shade),
      gloss: stone ? 0.25 : 0.03,
      glow: 0
    };
  };
}

/** A flat patch on a side, e.g. an eye or a sign: round, over what is under it. */
function patch(
  cx: number,
  cy: number,
  r: number,
  paint: (x: number, y: number) => Rgb | Paintwork | null,
  gloss = 0.4
) {
  return (px: number, py: number): Surface | null => {
    const [x, y] = [(px - cx) / r, (py - cy) / r];
    if (x * x + y * y > 1) return null;
    const what = paint(x, y);
    return what && painted(x * 0.3, y * 0.3, 0.95, what, gloss);
  };
}

/** An eye: white, with a black pupil that looks the way it flies. */
const eye = (cx: number, cy: number, r: number, white: Rgb = [255, 255, 250]): Part =>
  ball(
    r,
    ({ x, y }) => ((x - 0.3) ** 2 + y * y < 0.3 ? { color: BLACK, gloss: 1 } : { color: white, glow: 0.25 }),
    0.6,
    cx,
    cy
  );

/** The yellow and black sign of radiation. */
const radiation = (cx: number, cy: number, r: number): Part =>
  patch(cx, cy, r, (x, y) => {
    const d = Math.hypot(x, y);
    const angle = (((Math.atan2(y, x) * 180) / Math.PI + 450) % 120) - 60;
    const blade = d > 0.3 && d < 0.86 && Math.abs(angle) < 30;
    return { color: blade || d < 0.18 ? BLACK : YELLOW, glow: 0.12 };
  });

/** A skull seen from the front, its top up (towards y below 0). */
const skull = (cx: number, cy: number, r: number, eyes: Paintwork = { color: BLACK }): Part =>
  patch(cx, cy, r, (x, y) => {
    const head = x * x + ((y + 0.22) * 1.25) ** 2 < 0.72;
    const jaw = Math.abs(x) < 0.5 && y > 0.1 && y < 0.92;
    if (!head && !jaw) return null;
    if ((Math.abs(x) - 0.36) ** 2 + (y + 0.08) ** 2 < 0.065) return eyes;
    if (Math.abs(x) < 0.11 && y > 0.16 && y < 0.36) return BLACK;
    if (y > 0.54 && (Math.abs(Math.abs(x) - 0.17) < 0.06 || y < 0.6)) return BLACK;
    return { color: BONE, glow: 0.15 };
  });

/** A drill: a cone with a thread that runs around it as it turns. */
const drill = (length: number, radius: number): Part =>
  body(
    [
      [0, 0.05],
      [length, radius]
    ],
    ({ back, around, phase }) => {
      const turn = (((back / 1.7 + around / (2 * Math.PI) + phase) % 1) + 1) % 1;
      return turn < 0.42 ? { color: dim(IRON, 0.55), gloss: 0.2 } : { color: STEEL, gloss: 1.1 };
    }
  );

/** A pacifier at the nose of what is a baby: its ring and its shield, ahead of which the point that hits is. */
const pacifier = (r: number): Part[] => [
  (x, y) => {
    const d = Math.hypot(x + r, y);
    return d > r || d < r * 0.55 ? null : painted((x + r) / r, y / r, 0.7, { color: PINK, glow: 0.2 }, 0.6);
  },
  plate(
    [
      [-2 * r + 0.1, -r * 1.35],
      [-2 * r + 0.1, r * 1.35],
      [-2 * r - 0.9, r * 1.35],
      [-2 * r - 0.9, -r * 1.35]
    ],
    rgb("#fff2f4"),
    -0.3
  )
];

/** Moves the parts of a shape back, e.g. behind a pacifier. */
const behind = (parts: Part[], by: number): Part[] => parts.map((part) => (x, y, phase) => part(x + by, y, phase));

function missile(length: number, r: number, colors: { body: Rgb; nose: Rgb; fins: Rgb; band: Rgb }, out = 2.1): Part[] {
  const nose = length * 0.3;
  return [
    ...fins(length * 0.7, length, r, r * out, colors.fins, length * 0.06),
    body(
      [...ogive(nose, r), [length * 0.86, r], [length, r * 0.72]],
      ({ back }) =>
        back < nose * 0.95
          ? colors.nose
          : Math.abs(back - length * 0.62) < length * 0.035
            ? colors.band
            : back > length * 0.93
              ? IRON
              : colors.body,
      0.7
    )
  ];
}

/** The mouth of a shark with its teeth, painted on the nose of a missile. */
const sharkMouth = (length: number, r: number): Part[] => [
  (x, y) => {
    const back = -x;
    const [from, to] = [length * 0.07, length * 0.36];
    if (back < from || back > to) return null;
    const t = (back - from) / (to - from);
    const top = r * (0.02 + 0.1 * t);
    const high = r * (0.75 - 0.35 * t);
    if (y < top || y > top + high || y > r * 0.97) return null;
    const saw = Math.abs(((t * 4) % 1) - 0.5) * 2;
    const tooth = y - top < high * 0.4 * saw || top + high - y < high * 0.4 * (1 - saw);
    return painted(0, 0.4, 0.9, { color: tooth ? [255, 255, 255] : rgb("#8c1010"), glow: 0.2 }, 0.2);
  },
  eye(-length * 0.27, -r * 0.42, r * 0.34)
];

function nuke(length: number, r: number, sign: boolean, face: boolean): Part[] {
  const collar = length * 0.36;
  const tail = length * 0.72;
  const box = r * 1.02;
  return [
    // The tail of a fat bomb: a ring of plates, as wide as it
    plate(
      [
        [-tail - 0.4, -box * 0.5],
        [-length * 0.86, -box],
        [-length, -box],
        [-length, box],
        [-length * 0.86, box],
        [-tail - 0.4, box * 0.5]
      ],
      COAL,
      -0.3
    ),
    ...[-1, -0.04, 0.9].map((side) =>
      plate(
        [
          [-length * 0.84, box * side],
          [-length - 0.2, box * side],
          [-length - 0.2, box * side + box * 0.12],
          [-length * 0.84, box * side + box * 0.12]
        ],
        STEEL,
        -0.6
      )
    ),
    body(
      [...ogive(collar, r, 0.5), [length * 0.56, r * 0.98], [tail, r * 0.72], [length * 0.86, r * 0.36]],
      ({ back }) =>
        back < collar * 0.86
          ? { color: RED, gloss: 0.9 }
          : back < collar * 1.06
            ? { color: STEEL, gloss: 1 }
            : { color: COAL, gloss: 0.7 },
      0.7
    ),
    ...(sign ? [radiation(-length * 0.56, 0, r * 0.62)] : []),
    ...(face
      ? [
          eye(-length * 0.19, -r * 0.34, r * 0.3),
          (x: number, y: number) => {
            // A wide grin under the eye
            const [dx, dy] = [(x + length * 0.2) / (length * 0.14), (y - r * 0.12) / (r * 0.6)];
            if (dy < 0 || dx * dx + dy * dy > 1) return null;
            const gap = Math.abs(((dx * 2.5 + 10) % 1) - 0.5) > 0.4 || dy > 0.55;
            return painted(0, 0.3, 0.95, { color: gap ? BLACK : [255, 255, 255], glow: 0.2 }, 0.2);
          }
        ]
      : [])
  ];
}

function frog(length: number, r: number, humour: Humour): Part[] {
  const belly = rgb("#cfe08a");
  const leg = (side: 1 | -1): Part[] => [
    // A leg stretched out behind it, with a webbed foot
    plate(
      [
        [-length * 0.78, side * r * 0.5],
        [-length * 0.98, side * r * 1.5],
        [-length * 1.32, side * r * 0.95],
        [-length * 1.3, side * r * 0.55],
        [-length * 1.0, side * r * 0.9]
      ],
      dim(GREEN, 0.85),
      side * 0.5
    ),
    plate(
      [
        [-length * 1.24, side * r * 0.75],
        [-length * 1.52, side * r * 1.35],
        [-length * 1.46, side * r * 0.85],
        [-length * 1.58, side * r * 0.5]
      ],
      mix(GREEN, belly, 0.25),
      side * 0.3
    )
  ];
  return [
    ...(humour === "full" ? [...leg(-1), ...leg(1)] : fins(length * 0.7, length, r, r * 1.9, dim(GREEN, 0.75), 0.9)),
    body(
      [...ogive(length * 0.42, r, 0.45), [length * 0.75, r * 0.95], [length, r * 0.6]],
      ({ y, back }) =>
        y > r * 0.35
          ? belly
          : humour === "none" && back < length * 0.2
            ? YELLOW
            : noise(back * 0.9, y * 0.9 + 4) > 0.68
              ? dim(GREEN, 0.65)
              : GREEN,
      0.8
    ),
    ...(humour === "none"
      ? []
      : [
          eye(-length * 0.27, -r * 0.82, r * 0.52, rgb("#fff7b0")),
          plate(
            [
              [-length * 0.04, r * 0.22],
              [-length * 0.36, r * 0.3],
              [-length * 0.36, r * 0.46],
              [-length * 0.05, r * 0.4]
            ],
            rgb("#2c5c1c")
          )
        ])
  ];
}

const FUNKY = ["#ff3030", "#ff8a1f", "#ff2fd0", "#ffd23f", "#c040ff", "#ff5a9a"].map(rgb);

/** A ball of small mirrors in the colours of the Funky Bomb. */
const mirrorBall = (r: number): Part =>
  ball(r, ({ x, y, z }) => {
    const [row, column] = [
      Math.floor((Math.asin(y) / Math.PI) * 7 + 20),
      Math.floor((Math.atan2(x, z) / Math.PI) * 7 + 20)
    ];
    const pick = chance(row, column);
    const color = FUNKY[(row * 2 + column + Math.floor(pick * 2)) % FUNKY.length];
    const glint = chance(column, row + 7) > 0.8;
    return { color: glint ? mix(color, [255, 255, 255], 0.7) : color, gloss: 1.2, glow: glint ? 0.5 : 0.22 };
  });

const funkyPlain = (r: number): Part =>
  ball(r, ({ x, y }) => {
    const slice = Math.floor(((Math.atan2(y, x) / Math.PI + 1) * 4) % 8);
    return { color: FUNKY[slice % 4], gloss: 1, glow: 0.15 };
  });

const roller = (r: number, eight: boolean): Part =>
  eight
    ? ball(
        r,
        ({ x, y, d }) => {
          if (d > 0.52) return { color: BLACK, gloss: 1.6 };
          const ring = (cy: number, size: number) => Math.abs(Math.hypot(x, y - cy) - size) < 0.07;
          return { color: ring(-0.16, 0.13) || ring(0.17, 0.17) ? BLACK : [250, 250, 245], gloss: 0.8, glow: 0.2 };
        },
        1.4
      )
    : ball(
        r,
        ({ x, y, d }) => {
          // The spiral of the icon of the shop, cut into steel
          const turn = (Math.atan2(y, x) / (2 * Math.PI) + 1 - d * 2.1 + 4) % 1;
          if (d > 0.93) return { color: IRON, gloss: 0.6 };
          return turn < 0.4 ? { color: BLACK, gloss: 0.3 } : { color: STEEL, gloss: 1 };
        },
        0.9
      );

const lerpHeat = (heat: number, t: number): Paintwork => {
  // From dark metal through red to yellow, the hotter the brighter
  const at = Math.min(1, Math.max(0, t * heat));
  const color =
    at < 0.35
      ? mix(rgb("#5a1a10"), rgb("#e0301a"), at / 0.35)
      : at < 0.7
        ? mix(rgb("#e0301a"), EMBER, (at - 0.35) / 0.35)
        : mix(EMBER, rgb("#fff0a0"), (at - 0.7) / 0.3);
  return { color, gloss: 0.3, glow: 0.35 + 0.65 * at };
};

/** A canister of napalm: the fire in it glows through it, the most in the middle. */
function napalm(length: number, r: number, heat: number): Part[] {
  return [
    ...fins(length * 0.74, length, r, r * 1.8, IRON, 0.8),
    body(
      [...ogive(length * 0.3, r, 0.5), [length * 0.84, r], [length, r * 0.65]],
      ({ back, y, around }) => {
        const band = [0.3, 0.56, 0.82].some((at) => Math.abs(back / length - at) < 0.035);
        if (band) return { color: IRON, gloss: 0.8 };
        const t = 1 - Math.abs(around) / 2.2 + (noise(back * 0.8 + 3, y * 0.9 + 8) - 0.5) * 0.5;
        return lerpHeat(heat, t);
      },
      0.4
    )
  ];
}

/** A chilli pepper, with its stem behind. */
function chilli(length: number, r: number): Part[] {
  const bend = (x: number) => Math.sin((-x / length) * Math.PI) * r * 0.55;
  const bent =
    (part: Part): Part =>
    (x, y, phase) =>
      part(x, y + bend(x), phase);
  return [
    bent(
      body(
        [
          [length * 0.92, r * 0.3],
          [length * 1.12, r * 0.22],
          [length * 1.16, r * 0.3]
        ],
        () => rgb("#4f8a2a")
      )
    ),
    bent(
      body(
        [
          [0, 0.1],
          [length * 0.2, r * 0.45],
          [length * 0.5, r * 0.82],
          [length * 0.8, r],
          [length * 0.92, r * 0.8],
          [length, r * 0.3]
        ],
        ({ back, y }) =>
          back > length * 0.88
            ? rgb("#5f9c34")
            : {
                color: mix(rgb("#ff2a12"), EMBER, Math.max(0, 0.5 - back / length)),
                gloss: 1.6,
                glow: 0.45 + y * 0.02
              },
        1.5
      )
    )
  ];
}

function grenade(length: number, r: number, angry: boolean): Part[] {
  return [
    ...fins(length * 0.76, length, r * 0.75, r * 1.05, IRON, 0.2),
    body(
      [...ogive(length * 0.28, r, 0.38), [length * 0.64, r], [length * 0.72, r * 0.62], [length, r * 0.5]],
      ({ back }) => {
        const at = back / length;
        if (at > 0.68) return IRON;
        if (Math.abs(at - 0.36) < 0.045 || Math.abs(at - 0.58) < 0.03) return YELLOW;
        return RIOT;
      },
      0.45
    ),
    ...(angry
      ? [
          eye(-length * 0.2, -r * 0.15, r * 0.36),
          plate(
            [
              [-length * 0.06, -r * 0.2],
              [-length * 0.34, -r * 0.72],
              [-length * 0.36, -r * 0.5],
              [-length * 0.08, 0]
            ],
            BLACK
          )
        ]
      : [])
  ];
}

function digger(length: number, r: number, mole: boolean): Part[] {
  const nose = length * 0.42;
  return [
    ...fins(length * 0.78, length, r, r * 1.5, dim(ORANGE, 0.6), 0.4),
    body(
      [
        [nose, r * 1.05],
        [nose + 1, r * 1.05],
        [nose + 1.01, r * 0.9],
        [length * 0.9, r * 0.9],
        [length, r * 0.6]
      ],
      ({ back, y }) => {
        if (back < nose + 1) return IRON;
        // Black and yellow across, as on a machine that digs
        const stripe = (((back + y) / r + 8) % 1.15) / 1.15;
        return back > nose + 1.4 && back < length * 0.7 && stripe < 0.42 ? BLACK : back > length * 0.92 ? IRON : YELLOW;
      },
      0.5
    ),
    drill(nose, r),
    ...(mole
      ? [
          // The eyes of a mole
          eye(-nose - length * 0.2, -r * 0.8, r * 0.46),
          eye(-nose - length * 0.08, -r * 0.8, r * 0.46)
        ]
      : [])
  ];
}

function sandhog(length: number, r: number, humour: Humour): Part[] {
  const pig = humour === "none" ? rgb("#b3935a") : PINK;
  const nose = length * 0.36;
  return [
    ...(humour === "full"
      ? [
          // A curly tail
          (x: number, y: number): Surface | null => {
            const d = Math.abs(Math.hypot(x + length * 1.1, y) - r * 0.5);
            return d < r * 0.17 ? painted(0, -0.4, 0.9, dim(pig, 0.85), 0.3) : null;
          }
        ]
      : fins(length * 0.78, length, r, r * 1.4, dim(pig, 0.6), 0.3)),
    body(
      [
        [nose, r * 0.72],
        [nose + length * 0.1, r * 0.78],
        [nose + length * 0.18, r],
        [length * 0.8, r],
        [length, r * 0.5]
      ],
      ({ back }) => (back < nose + length * 0.07 ? dim(pig, 0.75) : pig),
      0.45
    ),
    drill(nose, r * 0.7),
    ...(humour === "none"
      ? []
      : [
          // An ear, and an eye before it
          plate(
            [
              [-nose - length * 0.2, -r * 0.6],
              [-nose - length * 0.34, -r * 1.75],
              [-nose - length * 0.46, -r * 0.6]
            ],
            dim(pig, 0.8),
            -0.4
          ),
          eye(-nose - length * 0.17, -r * 0.36, r * 0.26)
        ])
  ];
}

/** A worm that looks out of a lump of dirt. */
const worm = (r: number): Part[] => {
  const thick = Math.max(0.75, r * 0.15);
  return Array.from({ length: 10 }, (_, i) => {
    const t = i / 9;
    const color = rgb(i % 2 ? "#ffa4b4" : "#e8798c");
    const [x, y] = [r * (0.5 + t * 0.95), -r * 0.35 - Math.sin(t * 6) * r * 0.26];
    return ball(thick, () => ({ color, glow: 0.12 }), 0.6, x, y);
  });
};

/** A daisy that grows on a lump of dirt. */
const daisy = (r: number): Part[] => {
  const [x, y] = [-r * 0.35, -r * 1.12];
  return [
    plate(
      [
        [x - 0.35, y],
        [x + 0.35, y],
        [x + 0.7, -r * 0.6],
        [x, -r * 0.6]
      ],
      rgb("#4f8a2a")
    ),
    patch(x, y, r * 0.36, (px, py) => {
      const d = Math.hypot(px, py);
      if (d < 0.36) return { color: YELLOW, glow: 0.3 };
      return Math.cos(Math.atan2(py, px) * 7) > -0.45 ? { color: [255, 255, 255] as Rgb, glow: 0.3 } : null;
    })
  ];
};

/** A brown missile that carries dirt: rough, with dirt on its nose. */
const dirtMissile = (length: number, r: number, wet: boolean): Part[] => [
  ...fins(length * 0.72, length, r, r * 1.7, dim(DIRT, 0.6), 0.7),
  body(
    [...ogive(length * 0.34, r, 0.4), [length * 0.86, r], [length, r * 0.7]],
    ({ back, y }) => {
      const band = Math.abs(back / length - 0.46) < 0.04;
      if (band) return { color: rgb("#d8c39a"), gloss: 0.3 };
      const shade = 0.75 + 0.5 * noise(back * 1.1 + 5, y * 1.1 + 9);
      return { color: dim(back < length * 0.42 ? dim(DIRT, 0.85) : DIRT, shade), gloss: wet ? 1.3 : 0.15 };
    },
    0.2
  )
];

/** A drop of wet mud, its tip behind. */
const drop = (length: number, r: number): Part =>
  body(
    [...ogive(r * 1.2, r, 0.5), [length * 0.5, r * 0.86], [length * 0.75, r * 0.42], [length, 0.1]],
    ({ back, y }) => dim(rgb("#7a4c2c"), 0.8 + 0.4 * noise(back * 0.7, y * 0.7 + 3)),
    1.5
  );

/** A warhead of a MIRV: a small dark cone. */
const warhead = (length: number, r: number, color: Rgb, tip: Rgb): Part[] => [
  ...fins(length * 0.72, length, r * 0.9, r * 1.35, dim(color, 0.7), 0.1),
  body(
    [
      [0, 0.15],
      [length * 0.25, r * 0.5],
      [length * 0.8, r],
      [length, r * 0.9]
    ],
    ({ back }) => (back < length * 0.4 ? tip : color),
    0.8
  )
];

function carrier(length: number, r: number, color: Rgb): Part[] {
  const nose = length * 0.4;
  return [
    ...fins(length * 0.74, length, r * 0.8, r * 1.6, dim(color, 0.65), 0.6),
    body(
      [
        ...ogive(nose, r, 0.5),
        [length * 0.66, r],
        [length * 0.72, r * 0.78],
        [length * 0.94, r * 0.78],
        [length, r * 0.6]
      ],
      ({ back, y }) => {
        // The nose is of petals, which open; the seams between them are seen
        const seam =
          back < length * 0.6 &&
          [-0.5, 0, 0.5].some((at) => Math.abs(y - r * at * Math.min(1, back / nose + 0.15)) < r * 0.07);
        if (seam) return dim(color, 0.35);
        if (back < nose * 0.35) return RED;
        if (Math.abs(back - length * 0.64) < length * 0.03) return YELLOW;
        return color;
      },
      0.6
    )
  ];
}

/** Half of the case of a MIRV, which falls away when it opens. */
export const CASE: Shape = {
  back: 5,
  ahead: 5,
  half: 3,
  parts: [
    (x, y) => {
      const r = 2.4 * Math.sqrt(Math.max(0, 1 - (x / 4.6) ** 2));
      if (Math.abs(x) > 4.6 || y < -r || y > 0.5) return null;
      return painted(x * 0.1, y > -0.4 ? 0.9 : -0.6, 0.6, y > -0.4 ? BLACK : OLIVE, 0.5);
    }
  ],
  tumbles: true
};

const flameAt = (length: number, r: number, by = 1) => ({ x: -length * 0.97, width: r * 1.5, length: r * 4.2 * by });

const of = (length: number, half: number, parts: Part[], more: Partial<Shape> = {}): Shape => ({
  back: length,
  ahead: 0.5,
  half,
  parts,
  ...more
});
const round = (r: number, parts: Part[], more: Partial<Shape> = {}): Shape => ({
  back: r,
  ahead: r,
  half: r,
  parts,
  tumbles: true,
  ...more
});

const LAMP: Rgb = [255, 120, 30];

/** What a shape is made for: which of a weapon's projectiles it is, and the choices of the trial. */
export interface ShapeOptions {
  humour: Humour;
  /** What throws dirt is a lump of it, or a brown missile. */
  dirt: "lump" | "missile";
}

const missileOf = (id: string, humour: Humour): Shape => {
  if (id === "baby-missile") {
    const [length, r] = [10.5, 1.55];
    const parts = missile(length, r, {
      body: WHITE,
      nose: humour === "full" ? BABY : RED,
      fins: humour === "full" ? BABY : RED,
      band: COAL
    });
    return humour === "full"
      ? of(length + 5, 4.4, [...behind(parts, 3), ...pacifier(1.9)], {
          flame: { ...flameAt(length, r), x: -length - 2.7 }
        })
      : of(length + 1.5, 4, parts, { flame: flameAt(length, r) });
  }
  const [length, r] = [16, 2.3];
  return of(
    length + 1.5,
    5.6,
    [
      ...missile(length, r, { body: STEEL, nose: humour === "full" ? STEEL : RED, fins: IRON, band: YELLOW }),
      ...(humour === "full" ? sharkMouth(length, r * 1.0) : [])
    ],
    { flame: flameAt(length, r) }
  );
};

const nukeOf = (length: number, r: number, baby: boolean, humour: Humour): Shape => {
  const parts = nuke(length, r, humour !== "none", humour === "full" && !baby);
  return baby && humour === "full"
    ? of(length + 5, r + 1, [...behind(parts, 4), ...pacifier(2.3)])
    : of(length + 1, r + 1, parts);
};

const skullHead = (length: number, r: number, humour: Humour): Shape =>
  humour === "none"
    ? of(length + 2, r * 1.8, [...carrier(length, r, BLACK), skull(-length * 0.5, 0, r * 0.7)], {
        flame: flameAt(length, r * 0.7)
      })
    : of(
        length + 2,
        r * 1.8,
        [
          ...fins(length * 0.74, length, r * 0.7, r * 1.5, RED, 0.6),
          body(
            [
              [r, r * 0.5],
              [r * 1.6, r * 0.8],
              [length * 0.9, r * 0.66],
              [length, r * 0.5]
            ],
            ({ back }) => (Math.abs(back - length * 0.66) < 0.7 ? RED : COAL),
            0.7
          ),
          // A skull at its nose, looking where it flies
          ball(
            r * 1.05,
            ({ x, y }) => {
              const socket = (x - 0.28) ** 2 + (y + 0.1) ** 2 < 0.075;
              if (socket) return humour === "full" ? { color: [255, 60, 20] as Rgb, glow: 1 } : BLACK;
              if ((x - 0.78) ** 2 + (y - 0.22) ** 2 < 0.02) return BLACK;
              return { color: BONE, glow: 0.12 };
            },
            0.4,
            -r * 1.05,
            -r * 0.1
          ),
          (x, y) => {
            // The jaw with its teeth
            const [jx, jy] = [(x + r * 0.95) / r, (y - r * 0.72) / r];
            if (jx < -0.35 || jx > 0.62 || jy < -0.08 || jy > 0.46) return null;
            const teeth = jy < 0.2 && (Math.abs(jy - 0.06) < 0.05 || Math.abs(((((jx * 5) % 1) + 1) % 1) - 0.5) < 0.16);
            return painted(0.2, 0.3, 0.9, teeth ? BLACK : { color: dim(BONE, 0.92), glow: 0.1 }, 0.3);
          }
        ],
        {
          flame: flameAt(length, r * 0.7),
          ...(humour === "full" ? { light: { x: -r, color: [255, 60, 20] as Rgb, reach: r * 3, strength: 0.35 } } : {})
        }
      );

const DRILLS = 4;

/**
 * The shape of a weapon in flight, or null for one that stays a point of light (the tracers) or does not fly.
 *
 * @param kind A warhead of a weapon that has split, a bomb that a Funky Bomb threw (of which colour), or the weapon.
 */
export function shapeOf(
  weapon: string,
  options: ShapeOptions,
  kind: "whole" | "warhead" | { part: number } = "whole"
): Shape | null {
  const { humour, dirt } = options;
  if (typeof kind === "object") {
    const color = FUNKY[kind.part % FUNKY.length];
    return round(
      3.4,
      [
        ball(3.4, ({ x, y }) => ({
          color: Math.abs(y) < 0.22 ? mix(color, [255, 255, 255], 0.65) : x * y > 0 ? color : dim(color, 0.85),
          gloss: 1.2,
          glow: 0.4
        }))
      ],
      { light: { x: 0, color, reach: 9, strength: 0.4 } }
    );
  }
  const lumpy = (r: number, seed: number, length: number, thick: number): Shape =>
    dirt === "missile"
      ? of(length + 1.5, thick * 2, dirtMissile(length, thick, false), { flame: flameAt(length, thick * 0.8) })
      : round(r * 1.65, [
          ...(humour === "full" && r > 7 ? daisy(r) : []),
          ...(humour !== "none" ? worm(r) : []),
          lump(r, seed)
        ]);
  switch (weapon) {
    case "baby-missile":
    case "missile":
      return missileOf(weapon, humour);
    case "baby-nuke":
      return nukeOf(13, 3.7, true, humour);
    case "nuke":
      return nukeOf(20, 5.8, false, humour);
    case "mirv":
      return kind === "warhead"
        ? of(8.5, 3, warhead(7.5, 1.75, rgb("#949da4"), RED))
        : of(19, 6, carrier(17.5, 3.6, OLIVE), { flame: flameAt(17.5, 2.6) });
    case "deaths-head":
      return kind === "warhead" ? of(8.5, 3.4, [...warhead(8, 2, rgb("#777d84"), BONE)]) : skullHead(19, 4.2, humour);
    case "leap-frog":
      return of(humour === "full" ? 22 : 15.5, 5.4, frog(14, 2.9, humour), { flame: flameAt(14, 2) });
    case "funky-bomb":
      return round(
        6.4,
        [
          humour === "none" ? funkyPlain(5) : mirrorBall(5),
          ...(humour === "full"
            ? [
                // Sunglasses
                (x: number, y: number): Surface | null => {
                  const [gx, gy] = [Math.abs(x) - 2.1, y + 0.6];
                  const glass = gx * gx + gy * gy * 1.5 < 2.7;
                  const bridge = Math.abs(gy + 0.6) < 0.4 && Math.abs(x) < 4.9;
                  return glass || bridge ? painted(gx * 0.2, gy * 0.3 - 0.2, 0.9, BLACK, 2) : null;
                }
              ]
            : [])
        ],
        { light: { x: 0, color: [255, 90, 190], reach: 13, strength: 0.35 } }
      );
    case "napalm":
      return of(17, 5, napalm(15, 2.5, 0.75), {
        flame: flameAt(15, 2.4, 1.2),
        light: { x: -7, color: LAMP, reach: 14, strength: 0.5 }
      });
    case "hot-napalm":
      return of(20, 6, humour === "full" ? chilli(17, 3.4) : napalm(17, 2.9, 1.25), {
        flame: humour === "full" ? { x: -18.5, width: 4, length: 12 } : flameAt(17, 2.9, 1.5),
        light: { x: -8, color: [255, 150, 40], reach: 21, strength: 0.75 }
      });
    case "dirt-clod":
      return lumpy(4, 1, 11, 2.1);
    case "dirt-ball":
      return lumpy(5.6, 2, 14.5, 2.9);
    case "ton-of-dirt":
      return lumpy(8, 3, 18, 4.2);
    case "liquid-dirt":
      return dirt === "missile"
        ? of(16, 6, dirtMissile(14, 2.9, true), { flame: flameAt(14, 2) })
        : of(14, 4, [drop(13, 3.8)]);
    case "riot-bomb":
      return of(12, 3.6, grenade(11.5, 2.9, humour === "full"));
    case "heavy-riot-bomb":
      return of(15, 4.8, grenade(14.5, 4, humour === "full"));
    case "baby-roller":
      return round(3.4, [roller(3.3, humour === "full")]);
    case "roller":
      return round(4.6, [roller(4.5, humour === "full")]);
    case "heavy-roller":
      return round(6.3, [roller(6.2, humour === "full")]);
    case "baby-digger":
    case "digger":
    case "heavy-digger": {
      const size = { "baby-digger": 0.78, digger: 1, "heavy-digger": 1.28 }[weapon];
      return of(16 * size, 5 * size, digger(15 * size, 2.6 * size, humour === "full"), {
        phases: DRILLS,
        flame: flameAt(15 * size, 2 * size)
      });
    }
    case "baby-sandhog":
    case "sandhog":
    case "heavy-sandhog": {
      const size = { "baby-sandhog": 0.78, sandhog: 1, "heavy-sandhog": 1.28 }[weapon];
      return of(17.5 * size, 5.6 * size, sandhog(14.5 * size, 3 * size, humour), {
        phases: DRILLS,
        ...(humour === "full" ? {} : { flame: flameAt(14.5 * size, 2 * size) })
      });
    }
    case "earth-disrupter":
      return of(15, 4.5, [
        ...fins(10, 13, 2.4, 4, IRON, 0.4),
        body(
          [...ogive(2.5, 3.2, 0.35), [6, 3.2], [6.2, 2.3], [7.4, 2.3], [7.6, 3.2], [9.4, 3.2], [9.6, 2.3], [13, 2.1]],
          ({ back, y }) => (back < 6 ? (((((back + y) / 1.5) % 2) + 2) % 2 < 1 ? YELLOW : BLACK) : rgb("#5c7f94")),
          0.7
        )
      ]);
    default:
      return null;
  }
}
