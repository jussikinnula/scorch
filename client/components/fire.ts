/**
 * Balls of fire that look photographed (issue 301), for the trial page #/blasts: short films of a billowing fireball,
 * made once from noise and then only placed in each frame, so an explosion costs a picture or two to draw, however
 * much happens in it. Nothing in the game uses them until a look is chosen.
 *
 * A film is drawn in units of the ball: its body is solid out to 1, and the caller draws it so that 1 is the edge of
 * the crater. Only its lumps and its soft edge are outside that. Each film is the same on every screen: which one an
 * explosion gets, and which way round, comes from the explosion's seed.
 */
export type Rgb = [number, number, number];

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const smooth = (t: number) => t * t * (3 - 2 * t);
/** 0 below `from`, 1 above `to`, and smooth between them. */
const rise = (value: number, from: number, to: number) => smooth(clamp((value - from) / (to - from)));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// The billows: a block of noise that repeats, of round lumps on round lumps, as smoke and fire have

const BLOCK = 48;
const block = new Float32Array(BLOCK ** 3);
/** The layers of the block that are still to be made, a slice at a time, the next one last. */
let slices: (() => void)[] | null = null;

/** A number from 0 up to 1 for whole numbers, always the same for the same ones. */
function chance(a: number, b: number, c: number, d: number) {
  let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ Math.imul(c, 0x9e3779b1) ^ Math.imul(d, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** What adds round lumps to the block, slice by slice: the nearer a place is to a point strewn in it, the higher. */
function lumpSlices(cells: number, weight: number, salt: number) {
  const size = BLOCK / cells;
  const points = new Float32Array(cells ** 3 * 3);
  for (let k = 0, at = 0; k < cells; k++)
    for (let j = 0; j < cells; j++)
      for (let i = 0; i < cells; i++) for (let axis = 0; axis < 3; axis++) points[at++] = chance(i, j, k, salt + axis);
  const turn = (n: number) => (n + cells) % cells;
  const slice = (z: number) => {
    for (let y = 0, at = z * BLOCK * BLOCK; y < BLOCK; y++)
      for (let x = 0; x < BLOCK; x++, at++) {
        const [u, v, w] = [x / size, y / size, z / size];
        const [i, j, k] = [Math.floor(u), Math.floor(v), Math.floor(w)];
        let nearest = 9;
        for (let dk = -1; dk <= 1; dk++)
          for (let dj = -1; dj <= 1; dj++)
            for (let di = -1; di <= 1; di++) {
              const cell = ((turn(k + dk) * cells + turn(j + dj)) * cells + turn(i + di)) * 3;
              const dx = i + di + points[cell] - u;
              const dy = j + dj + points[cell + 1] - v;
              const dz = k + dk + points[cell + 2] - w;
              const distance = dx * dx + dy * dy + dz * dz;
              if (distance < nearest) nearest = distance;
            }
        block[at] += weight * (1 - Math.min(1, nearest));
      }
  };
  return Array.from({ length: BLOCK }, (_, z) => () => slice(z));
}

/** Makes a slice of the block, if any is left: whether there was one. */
function makeSlice() {
  slices ??= [...lumpSlices(4, 0.58, 1), ...lumpSlices(8, 0.28, 11), ...lumpSlices(16, 0.14, 21)];
  const next = slices.pop();
  next?.();
  return next !== undefined;
}

function billows() {
  while (makeSlice());
  return block;
}

/** The billows at a place, blended between the points of the block. The block is 1 wide and repeats. */
function billow(noise: Float32Array, x: number, y: number, z: number) {
  const u = (x - Math.floor(x)) * BLOCK;
  const v = (y - Math.floor(y)) * BLOCK;
  const w = (z - Math.floor(z)) * BLOCK;
  const i = u | 0;
  const j = v | 0;
  const k = w | 0;
  const fx = u - i;
  const fy = v - j;
  const fz = w - k;
  const i0 = i % BLOCK;
  const i1 = (i + 1) % BLOCK;
  const j0 = (j % BLOCK) * BLOCK;
  const j1 = ((j + 1) % BLOCK) * BLOCK;
  const k0 = (k % BLOCK) * BLOCK * BLOCK;
  const k1 = ((k + 1) % BLOCK) * BLOCK * BLOCK;
  const a = noise[k0 + j0 + i0] + (noise[k0 + j0 + i1] - noise[k0 + j0 + i0]) * fx;
  const b = noise[k0 + j1 + i0] + (noise[k0 + j1 + i1] - noise[k0 + j1 + i0]) * fx;
  const c = noise[k1 + j0 + i0] + (noise[k1 + j0 + i1] - noise[k1 + j0 + i0]) * fx;
  const d = noise[k1 + j1 + i0] + (noise[k1 + j1 + i1] - noise[k1 + j1 + i0]) * fx;
  const front = a + (b - a) * fy;
  return front + (c + (d - c) * fy - front) * fz;
}

// How a ball burns

/** How a ball of fire burns through its time, from 0 to 1. */
export interface Burn {
  /** How hot it is as it goes off and how much of that is gone at its end. */
  hot: number;
  cools: number;
  /** How much of it is wrapped in soot at first and at its end. */
  soot: number;
  sootEnd: number;
  /** How much darker its soot is than the smoke it ends in, from 0 (black) to 1. */
  dark: number;
  /** How large its billows are: how many of the block go into a radius. */
  fine: number;
  /** How far its billows stand out of the ball at most, how large one is, both in radii, and how unlike they burn. */
  lumps: number;
  lump: number;
  uneven: number;
  /** How rough the billows are. */
  rough: number;
  /** When it starts to come apart into smoke. */
  parts: number;
}

/** How many pictures a film has, and how far they reach, in radii of the ball. */
export const FRAMES = 22;
export const REACH = 1.42;
/** How many films of each way to burn there are: an explosion gets one of them, either way round. */
export const FILMS = 2;

export interface Shape {
  size: number;
  /** For each pixel: how hot, how much of it is soot, how the soot is lit, how solid, and how far along the waves. */
  heat: Float32Array;
  soot: Float32Array;
  light: Float32Array;
  alpha: Float32Array;
}

/** A billow of a ball: where it stands, how large it is, and how much hotter and later to cool than the others. */
interface Lump {
  x: number;
  y: number;
  z: number;
  size: number;
  hot: number;
  soot: number;
}

/** How many billows a ball is made of. */
const LUMPS = 110;

/** The billows of a ball at a time from 0 to 1: they roll outwards and up, and grow as they do. */
function lumpsOf(burn: Burn, film: number, t: number): Lump[] {
  const roll = 1 - (1 - t) * (1 - t);
  return Array.from({ length: LUMPS }, (_, i) => {
    const h = (salt: number) => chance(i, film, salt, 77);
    // A third of them round the edge, which they make uneven, and the rest over the side that is seen
    const rim = i % 3 === 0;
    const angle = (rim ? i / LUMPS + h(1) * 0.04 : h(1)) * 2 * Math.PI;
    const size = burn.lump * (0.65 + 0.8 * h(3) * h(3)) * (0.85 + 0.35 * roll);
    // How far from the middle: those of the edge reach out of the ball by at most the lumps of the way to burn
    const far = rim
      ? 1 + burn.lumps * h(2) * (0.45 + 0.55 * roll) * (1 - 0.75 * Math.sin(angle)) - size
      : Math.sqrt(h(2)) * (0.86 - size * 0.4) * (0.82 + 0.18 * roll);
    return {
      x: Math.cos(angle) * far,
      y: Math.sin(angle) * far - 0.05 * roll,
      z: rim ? (h(4) - 0.5) * 0.5 : Math.sqrt(Math.max(0, 1 - far * far)) * (0.5 + 0.2 * h(4)) + 0.06 * roll,
      size,
      hot: (h(5) - 0.5) * burn.uneven,
      soot: (h(6) - 0.5) * burn.uneven * 1.3
    };
  });
}

/**
 * One picture of a film before it is coloured: a heap of billows around a solid ball, with smaller lumps on them.
 * Where the billows meet, the fire inside shows; their tops are cooler, and more and more of them are soot.
 */
export function shapeOf(burn: Burn, film: number, t: number, size: number): Shape {
  const noise = billows();
  const count = size * size;
  const shape: Shape = {
    size,
    heat: new Float32Array(count),
    soot: new Float32Array(count),
    light: new Float32Array(count),
    alpha: new Float32Array(count)
  };
  // How high the surface stands towards the eye, and what its billows add to the heat and the soot there
  const height = new Float32Array(count).fill(-1);
  const hotter = new Float32Array(count);
  const sootier = new Float32Array(count);
  const cover = new Float32Array(count);
  const unit = (2 * REACH) / size;
  const place = (n: number) => (n + 0.5) * unit - REACH;
  const soft = 0.05 + 0.05 * t;
  for (let j = 0, at = 0; j < size; j++)
    for (let i = 0; i < size; i++, at++) {
      const r = Math.hypot(place(i), place(j));
      if (r >= 1 + soft) continue;
      height[at] = 0.42 * Math.sqrt(Math.max(0, 1 - r * r));
      cover[at] = 1 - rise(r, 1, 1 + soft);
    }
  // The billows melt into each other as they turn to smoke
  const blend = 0.18 + 0.16 * t;
  for (const lump of lumpsOf(burn, film, t)) {
    const reach = lump.size;
    const from = (n: number) => Math.max(0, Math.floor((n - reach + REACH) / unit));
    const to = (n: number) => Math.min(size - 1, Math.ceil((n + reach + REACH) / unit));
    for (let j = from(lump.y); j <= to(lump.y); j++)
      for (let i = from(lump.x); i <= to(lump.x); i++) {
        const dx = place(i) - lump.x;
        const dy = place(j) - lump.y;
        const d = (dx * dx + dy * dy) / (reach * reach);
        if (d >= 1) continue;
        const at = j * size + i;
        const round = Math.sqrt(1 - d);
        const top = lump.z + reach * round;
        // Joined softly to what is under it
        const k = clamp(0.5 + (top - height[at]) / (2 * blend));
        const over = k * Math.min(1, round * 1.6);
        height[at] = height[at] + (top - height[at]) * over + blend * over * (1 - over) * 0.5;
        hotter[at] = mix(hotter[at], lump.hot, over);
        sootier[at] = mix(sootier[at], lump.soot, over);
        cover[at] = Math.max(cover[at], rise(round, 0, 0.6 + 0.35 * t) * (1 - 0.35 * t));
      }
  }
  const deep = film * 0.37;
  const fine = burn.fine * (1.2 - 0.35 * Math.sqrt(t));
  const part = rise(t, burn.parts, 1);
  const hot = burn.hot - burn.cools * Math.pow(t, 0.8);
  // What comes apart has burnt out: only smoke hangs on after the ball
  const sooty = mix(burn.soot, burn.sootEnd, smooth(t)) + 0.5 * part;
  for (let j = 0, at = 0; j < size; j++) {
    const y = place(j);
    for (let i = 0; i < size; i++, at++) {
      if (cover[at] <= 0) continue;
      const x = place(i);
      const z = height[at];
      // Bent by slower noise first, so that the lumps curl instead of lying in rows
      const bend = billow(noise, x * 0.5 + deep + 0.5, y * 0.5 + 0.2 * t, z * 0.5) - 0.5;
      const bump = billow(
        noise,
        x * fine + bend * 0.3 + deep,
        y * fine + 0.2 * t + bend * 0.2,
        z * fine - 0.22 * t - deep
      );
      const small = billow(
        noise,
        x * fine * 2.3 + bend * 0.5,
        y * fine * 2.3 + 0.35 * t,
        z * fine * 2.3 + deep - 0.3 * t
      );
      const rough = bump * 0.7 + small * 0.3;
      const thick = clamp(z / 0.9);
      height[at] = z + rough * burn.rough * (1 - 0.45 * t);
      shape.heat[at] = hot + hotter[at] + (0.6 - rough) * 0.8 + (thick - 0.6) * 0.3;
      shape.soot[at] = rise((rough - 0.55) * 0.9 + sootier[at] + sooty + (0.6 - thick) * 0.2, 0.3, 0.68);
      // The edge is torn by the lumps on it, but the ball is whole out to its radius
      const far = Math.hypot(x, y);
      const whole = 1 - rise(far, 1, 1 + soft);
      const edge = Math.max(whole, clamp(cover[at] * 1.45 - (0.8 - rough) * (0.8 + 0.5 * t)));
      // It comes apart from its thin places and its edge
      const left = part <= 0 ? 1 : rise(rough * 0.8 + thick * 0.35, part * 0.88 - 0.35, part * 0.88 + 0.06);
      shape.alpha[at] = edge * left * (1 - part * 0.35);
    }
  }
  // The billows are lit from above, and dark where they meet
  for (let j = 2, at = 2 * size; j < size - 2; j++)
    for (let i = 0; i < size; i++, at++) {
      if (shape.alpha[at] <= 0 || i < 2 || i >= size - 2) continue;
      const clear = (n: number) => (shape.alpha[n] < 0.5 ? height[at] : height[n]);
      const slope = (clear(at + size) - clear(at - size)) / (2 * unit);
      const aside = (clear(at + 1) - clear(at - 1)) / (2 * unit);
      // The normal of the surface, towards a light above and a little in front
      const long = Math.sqrt(1 + slope * slope + aside * aside);
      const hollow = (clear(at + 2 * size) + clear(at - 2 * size) + clear(at + 2) + clear(at - 2)) / 4 - height[at];
      shape.light[at] = clamp(0.42 + (0.62 * slope + 0.2 * aside + 0.18) / long - hollow * 3, 0.06, 1.2);
    }
  return shape;
}

// The colours of the fire

/** The colours of fire by how hot it is, from 0 to 1: never white, so that a ball is no flash. */
const FIRE: Rgb[] = [
  [10, 4, 3],
  [58, 12, 5],
  [128, 26, 6],
  [196, 54, 9],
  [236, 100, 18],
  [252, 152, 40],
  [255, 198, 84],
  [255, 226, 142]
];
/** The colours of the measured reds of the original, as a fire: from black through red, barely orange where hottest. */
const RED_FIRE: Rgb[] = [
  [6, 0, 0],
  [52, 2, 1],
  [112, 5, 2],
  [174, 12, 4],
  [224, 24, 7],
  [250, 48, 14],
  [255, 92, 30],
  [255, 140, 62]
];

function rampColor(stops: Rgb[], at: number): Rgb {
  const place = clamp(at) * (stops.length - 1);
  const low = Math.min(stops.length - 2, Math.floor(place));
  const t = place - low;
  const [a, b] = [stops[low], stops[low + 1]];
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
}

/** The four hues of a Funky Bomb, as measured from the original (docs/ORIGINAL.md, "The Funky Bomb"). */
export const FUNKY_HUES: Rgb[] = [
  [255, 130, 40],
  [255, 0, 255],
  [255, 48, 48],
  [255, 0, 121]
];

/** The colours of a fire of one hue: from black through the hue to a light of it, as a coloured flare burns. */
const hueFire = ([red, green, blue]: Rgb): Rgb[] => {
  const of = (light: number, pale: number): Rgb => [
    mix(red * light, 255, pale),
    mix(green * light, 240, pale),
    mix(blue * light, 235, pale)
  ];
  return [of(0.03, 0), of(0.2, 0), of(0.42, 0), of(0.68, 0), of(0.92, 0), of(1, 0.12), of(1, 0.34), of(1, 0.58)];
};
const HUE_FIRES = FUNKY_HUES.map(hueFire);

/** How a film is coloured. */
export type Dye =
  | "fire"
  | "red"
  /** Waves of the four hues that run outwards through the fire, from the hue given. */
  | { waves: number }
  /** One hue all through. */
  | { hue: number }
  /** An ordinary fire whose soot is dyed in the hue, as much as told, from 0 to 1. */
  | { smoke: number; much: number };

const TABLE = 64;
const tableOf = (stops: Rgb[]) => Array.from({ length: TABLE }, (_, i) => rampColor(stops, i / (TABLE - 1)));
let tables: { fire: Rgb[]; red: Rgb[]; hues: Rgb[][] } | null = null;

/** How bright smoke is, in the light of the day: the soot of a fire is darker than the smoke it leaves. */
const SOOT: Rgb = [74, 66, 62];

function paint(shape: Shape, dye: Dye, t: number, smoke: Rgb, dark: number): HTMLCanvasElement | null {
  tables ??= { fire: tableOf(FIRE), red: tableOf(RED_FIRE), hues: HUE_FIRES.map(tableOf) };
  const { size, heat, soot, light, alpha } = shape;
  const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size });
  const context = canvas.getContext("2d");
  if (!context) return null;
  const image = context.createImageData(size, size);
  const { data } = image;
  const named = typeof dye === "string" ? null : dye;
  const hue = named && "hue" in named ? named.hue : named && "smoke" in named ? named.smoke : -1;
  const waves = named && "waves" in named ? named.waves : -1;
  const plain = dye === "red" ? tables.red : named && "hue" in named ? tables.hues[hue] : tables.fire;
  const dyed = named && "smoke" in named ? FUNKY_HUES[hue] : null;
  const much = named && "smoke" in named ? named.much : 0;
  for (let at = 0; at < alpha.length; at++) {
    if (alpha[at] <= 0.004) continue;
    const step = clamp(heat[at]) * (TABLE - 1);
    const low = step | 0;
    let color: Rgb;
    let own: Rgb = smoke;
    // What glows behind the soot shines through it redder than it is
    const dim = (step * 0.62) | 0;
    let behind: Rgb;
    if (waves >= 0) {
      // Each hue runs out through the billows as the waves of the original do, blended into the next
      const x = (at % size) / size - 0.5;
      const y = Math.floor(at / size) / size - 0.5;
      const place = (((Math.hypot(x, y) * 4 + heat[at] * 1.5 + soot[at] * 0.5 - t * 1.6 + waves) % 4) + 8) % 4;
      const first = place | 0;
      const blend = rise(place - first, 0.3, 0.7);
      const [a, b] = [tables.hues[first][low], tables.hues[(first + 1) % 4][low]];
      color = [mix(a[0], b[0], blend), mix(a[1], b[1], blend), mix(a[2], b[2], blend)];
      const [c, d] = [FUNKY_HUES[first], FUNKY_HUES[(first + 1) % 4]];
      own = [0, 1, 2].map((i) => mix(smoke[i], mix(c[i], d[i], blend) * 0.42, 0.6)) as Rgb;
      behind = [0, 1, 2].map((i) =>
        mix(tables!.hues[first][dim][i], tables!.hues[(first + 1) % 4][dim][i], blend)
      ) as Rgb;
    } else {
      color = plain[low];
      behind = plain[dim];
    }
    if (dyed) own = [0, 1, 2].map((i) => mix(smoke[i], dyed[i] * 0.6, much)) as Rgb;
    else if (hue >= 0) own = [0, 1, 2].map((i) => mix(smoke[i], FUNKY_HUES[hue][i] * 0.42, 0.6)) as Rgb;
    const sooty = soot[at];
    const lit = light[at];
    const glow = clamp(heat[at] - 0.12) * 0.65 * (1 - rise(t, 0.7, 1));
    const pixel = at * 4;
    for (let i = 0; i < 3; i++)
      data[pixel + i] = mix(color[i] * (0.8 + 0.2 * lit), own[i] * dark * (0.5 + 0.62 * lit) + behind[i] * glow, sooty);
    data[pixel + 3] = 255 * alpha[at];
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

// The films, made once

/** A way for an explosion to look, as tried on the page #/blasts. */
export interface FireLook {
  name: string;
  burn: Burn;
  /** How it is coloured; of a Funky Bomb, by which of its bombs it is. */
  dye: (part: number) => Dye;
  /** The colour of its light on what is around it, and how strong that is at most. */
  glow: (part: number) => Rgb;
  light: number;
}

const BILLOWS: Burn = {
  hot: 0.82,
  cools: 0.5,
  soot: 0.08,
  sootEnd: 0.62,
  dark: 0.85,
  fine: 1,
  lumps: 0.2,
  lump: 0.27,
  uneven: 0.42,
  rough: 0.16,
  parts: 0.68
};
const BLACK: Burn = {
  ...BILLOWS,
  hot: 0.8,
  cools: 0.42,
  soot: 0.3,
  sootEnd: 0.84,
  uneven: 0.6,
  lumps: 0.22,
  dark: 0.5
};
const ORANGE: Rgb = [255, 130, 40];
const hueOf = (part: number) => ((part % 4) + 4) % 4;

/** The fires to choose from for the plain explosions. */
export const PLAIN_FIRES = {
  fireball: { name: "fireball", burn: BILLOWS, dye: () => "fire", glow: () => ORANGE, light: 0.4 },
  smoky: { name: "smoky", burn: BLACK, dye: () => "fire", glow: () => ORANGE, light: 0.32 },
  red: {
    name: "red",
    burn: { ...BILLOWS, hot: 0.84, sootEnd: 0.6 },
    dye: () => "red",
    glow: () => [255, 50, 14],
    light: 0.38
  }
} satisfies Record<string, FireLook>;

/** The fires to choose from for the balls of a Funky Bomb, from all of its hues to nearly none of them. */
export const FUNKY_FIRES = {
  waves: {
    name: "waves",
    burn: { ...BILLOWS, hot: 0.86, soot: 0.02, sootEnd: 0.5 },
    dye: (part) => ({ waves: hueOf(part) }),
    glow: (part) => FUNKY_HUES[hueOf(part)],
    light: 0.38
  },
  flares: {
    name: "flares",
    burn: { ...BILLOWS, hot: 0.86, soot: 0.04, sootEnd: 0.6 },
    dye: (part) => ({ hue: hueOf(part) }),
    glow: (part) => FUNKY_HUES[hueOf(part)],
    light: 0.38
  },
  smoke: {
    name: "smoke",
    burn: { ...BLACK, soot: 0.24 },
    dye: (part) => ({ smoke: hueOf(part), much: 0.85 }),
    glow: () => ORANGE,
    light: 0.38
  },
  tint: {
    name: "tint",
    burn: BILLOWS,
    dye: (part) => ({ smoke: hueOf(part), much: 0.4 }),
    glow: (part) => FUNKY_HUES[hueOf(part)],
    light: 0.38
  }
} satisfies Record<string, FireLook>;

/** The fire to choose for the nukes and the last ball of a Funky Bomb, beside the plasma of now. */
export const NUKE_FIRES = {
  fire: {
    name: "nuke",
    burn: { ...BILLOWS, hot: 0.84, cools: 0.42, sootEnd: 0.66, lump: 0.21, lumps: 0.16, fine: 1.5, parts: 0.76 },
    dye: () => "fire",
    glow: () => [255, 96, 26],
    light: 0.6
  }
} satisfies Record<string, FireLook>;

export type Bits = "none" | "embers" | "dirt";

/** The looks that are tried together (the page #/blasts): without one of them, its explosions are drawn as now. */
export interface BlastLook {
  plain?: keyof typeof PLAIN_FIRES;
  funky?: keyof typeof FUNKY_FIRES;
  nuke?: keyof typeof NUKE_FIRES;
  bits?: Bits;
  /** The colour of the smoke that explosions leave under this sky, which the fire ends in. */
  smoke?: Rgb;
}

/** How large the pictures of the films are, in pixels: the smallest that is as fine as the ball needs is used. */
export const FILM_SIZES = [96, 176, 288];
/** How large a picture a ball is drawn from that is this large on the screen: up to 1.6 times as large as the picture, which does not show in fire. */
const filmSize = (pixels: number) =>
  FILM_SIZES.find((each) => each * 1.6 >= pixels) ?? FILM_SIZES[FILM_SIZES.length - 1];

const films = new Map<string, (HTMLCanvasElement | null | undefined)[]>();
let shaped: { key: string; shape: Shape } | null = null;

/** A picture of a film, made when it is first needed. */
function frameOf(look: FireLook, dye: Dye, film: number, frame: number, size: number, smoke: Rgb) {
  const key = `${look.name}|${JSON.stringify(dye)}|${film}|${size}|${smoke.join()}`;
  let pictures = films.get(key);
  if (!pictures) films.set(key, (pictures = []));
  if (pictures[frame] === undefined) {
    const t = frame / (FRAMES - 1);
    const of = `${look.name}|${film}|${frame}|${size}`;
    // The same shape in several colours, as the balls of a Funky Bomb are, is worked out once
    if (shaped?.key !== of) shaped = { key: of, shape: shapeOf(look.burn, film, t, size) };
    pictures[frame] = paint(shaped.shape, dye, t, smoke, mix(look.burn.dark, 1, t * t));
  }
  return pictures[frame];
}

/** How much of a film a ball shows at its age, from 0 to 1. With less motion asked for: less of it, and not its hottest. */
export const filmTime = (age: number, soft: boolean) => clamp(soft ? 0.25 + 0.75 * age : age);

/**
 * Draws a ball of fire. Its body is solid out to its radius and the margin, as the crater under it is, and its billows
 * stand out of that.
 *
 * @param seed The seed of the explosion, from 0 to 1: which film it is and which way round.
 * @param part Which of the bombs of a Funky Bomb it is of, or 0.
 * @param pixel A pixel of the screen, in pixels of the field.
 * @param wisp How far its last smoke has thinned after the ball is gone, from 0 to 1.
 */
export function drawFire(
  context: CanvasRenderingContext2D,
  look: FireLook,
  ball: { x: number; y: number; radius: number; full: number; margin: number; age: number; seed: number; part: number },
  pixel: number,
  soft: boolean,
  smoke: Rgb = SOOT,
  wisp = 0
) {
  const { x, y, radius, full, margin, age, seed, part } = ball;
  const half = REACH * (radius + margin) * (1 + 0.16 * wisp);
  const size = filmSize((2 * REACH * full) / pixel);
  const at = filmTime(age, soft) * (FRAMES - 1);
  const frame = Math.min(FRAMES - 1, Math.floor(at));
  const film = Math.floor(seed * 64) % FILMS;
  const dye = look.dye(part);
  const first = frameOf(look, dye, film, frame, size, smoke);
  const next = frame + 1 < FRAMES ? frameOf(look, dye, film, frame + 1, size, smoke) : null;
  if (!first) return;
  const fade = (soft ? 1 - 0.5 * rise(age, 0.75, 1) : 1) * (1 - wisp) ** 1.6;
  context.save();
  context.imageSmoothingEnabled = true;
  context.translate(x, y - (soft ? 0 : 0.3 * radius * wisp));
  // A little turned, and every other one the other way round: the light still comes from above
  context.rotate((((seed * 977) % 1) - 0.5) * 0.7);
  if (Math.floor(seed * 4096) % 2 === 1) context.scale(-1, 1);
  context.globalAlpha = fade;
  context.drawImage(first, -half, -half, 2 * half, 2 * half);
  // Melted into the next picture, so that it moves smoothly, also when it is slowed down
  if (next && at > frame) {
    context.globalAlpha = fade * (at - frame);
    context.drawImage(next, -half, -half, 2 * half, 2 * half);
  }
  context.restore();
}

/**
 * How long the last smoke of a ball hangs where it was, in milliseconds, while the smoke that the wind takes comes
 * out of it (smoke.ts); that of the bombs of a Funky Bomb is shorter, as they leave no such smoke.
 */
export const WISP_LINGER = 1100;
export const FUNKY_WISP_LINGER = 600;

/** How long after the ball is gone the bits it threw are still seen at most, in milliseconds. */
export const BITS_LINGER = 450;

/**
 * The bits an explosion throws: clods of dirt that tumble and fall, and a few embers that go out. Few and small, so
 * that they are seen as a part of the blast and not as a shower of points.
 *
 * @param time How long ago it went off, in milliseconds, and how long what it throws is seen.
 */
export function drawBits(
  context: CanvasRenderingContext2D,
  ball: { x: number; y: number; full: number; seed: number },
  time: number,
  lasts: number,
  bits: Bits,
  color: Rgb
) {
  if (bits === "none" || time >= lasts) return;
  const { x, y, full, seed } = ball;
  const seconds = time / 1000;
  const of = Math.round(seed * 1e6);
  const row = Math.sqrt(full / 40);
  const path = (i: number, salt: number, speed: number) => {
    const angle = -Math.PI * (0.12 + 0.76 * chance(of, i, salt, 5));
    const fast = speed * row * (0.6 + 0.7 * chance(of, i, salt, 6));
    // Slowed by the air, and pulled down
    const way = (fast * (1 - Math.exp(-2.6 * seconds))) / 2.6;
    const edge = full * 0.55 * (1 - Math.exp(-14 * seconds));
    return {
      x: x + Math.cos(angle) * (edge + way),
      y: y + Math.sin(angle) * (edge + way) + 170 * row * seconds * seconds,
      vx: Math.cos(angle) * fast * Math.exp(-2.6 * seconds),
      vy: Math.sin(angle) * fast * Math.exp(-2.6 * seconds) + 340 * row * seconds
    };
  };
  context.save();
  if (bits === "dirt") {
    const count = Math.round(6 + Math.min(10, full / 9));
    for (let i = 0; i < count; i++) {
      const life = lasts * (0.75 + 0.25 * chance(of, i, 1, 7));
      const left = clamp((life - time) / (life * 0.35));
      if (left <= 0) continue;
      const at = path(i, 1, 260);
      const size = (0.7 + 1.5 * chance(of, i, 1, 8) ** 2) * Math.sqrt(row);
      const turn = chance(of, i, 1, 9) * 6 + seconds * 9 * (chance(of, i, 1, 10) - 0.5);
      context.globalAlpha = left;
      context.fillStyle = `rgb(${color.map((part) => Math.round(part * (0.7 + 0.6 * chance(of, i, 1, 11)))).join()})`;
      context.beginPath();
      for (let corner = 0; corner < 5; corner++) {
        const angle = turn + (corner / 5) * 2 * Math.PI;
        const far = size * (0.65 + 0.6 * chance(of, i, corner, 12));
        context.lineTo(at.x + Math.cos(angle) * far, at.y + Math.sin(angle) * far);
      }
      context.fill();
    }
  }
  // Embers: short streaks along the way they fly, yellow at first and then dark red
  const embers = Math.round(4 + Math.min(6, full / 16));
  context.lineCap = "round";
  for (let i = 0; i < embers; i++) {
    const life = lasts * (0.5 + 0.45 * chance(of, i, 2, 7));
    const left = 1 - time / life;
    if (left <= 0) continue;
    const at = path(i, 2, 330);
    const [red, green, blue] = rampColor(FIRE, 0.25 + 0.65 * left);
    context.globalAlpha = Math.min(1, left * 1.8) * 0.9;
    context.strokeStyle = `rgb(${Math.round(red)}, ${Math.round(green)}, ${Math.round(blue)})`;
    context.lineWidth = (0.5 + 0.5 * chance(of, i, 2, 8)) * Math.sqrt(row);
    context.beginPath();
    context.moveTo(at.x, at.y);
    // The streak grows with the ball: a ball that has just gone off has no crown of rays
    const long = 0.016 * (1 - Math.exp(-9 * seconds));
    context.lineTo(at.x - at.vx * long, at.y - at.vy * long);
    context.stroke();
  }
  context.restore();
}

/**
 * Makes the films of the chosen looks ahead of time, a picture at a time while the browser has nothing else to do, so
 * that the first explosion does not wait for them. Returns what stops it.
 *
 * @param scale Pixels of the screen for a pixel of the field: how fine the pictures have to be.
 */
export function prepareFilms(look: BlastLook, scale: number) {
  if (typeof window.requestIdleCallback !== "function") return () => {};
  const smoke = look.smoke ?? SOOT;
  const wanted: (() => unknown)[] = [];
  const want = (fire: FireLook, parts: number, radii: number[]) => {
    const sizes = new Set(radii.map((radius) => filmSize(2 * REACH * radius * scale)));
    for (const size of sizes)
      for (let film = 0; film < FILMS; film++)
        for (let frame = 0; frame < FRAMES; frame++)
          for (let part = 0; part < parts; part++)
            wanted.push(() => frameOf(fire, fire.dye(part), film, frame, size, smoke));
  };
  if (look.plain) want(PLAIN_FIRES[look.plain], 1, [20, 40]);
  if (look.funky) want(FUNKY_FIRES[look.funky], 4, [24, 40]);
  if (look.nuke) want(NUKE_FIRES[look.nuke], 1, [80, 150]);
  let handle = 0;
  const work = (deadline: IdleDeadline) => {
    do if (!makeSlice()) wanted.shift()?.();
    while (wanted.length > 0 && deadline.timeRemaining() > 6);
    if (wanted.length > 0) handle = window.requestIdleCallback(work);
  };
  handle = window.requestIdleCallback(work);
  return () => window.cancelIdleCallback(handle);
}
