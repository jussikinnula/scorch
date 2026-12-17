/**
 * The films of the explosions of fire (issue 301): a billowing ball of fire that cools, soots over and comes apart into
 * smoke, worked out from noise a picture at a time. It only counts pixels and needs no page, so that a worker can make
 * the pictures before they are needed (film.worker.ts); fire.ts draws them.
 *
 * A film is in units of the ball: its body is solid out to 1, which is the edge of the crater. Only its billows and its
 * soft edge are outside that. The noise has no chance in it, so every screen makes the same pictures.
 */
export type Rgb = [number, number, number];

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const smooth = (t: number) => t * t * (3 - 2 * t);
/** 0 below `from`, 1 above `to`, and smooth between them. */
export const rise = (value: number, from: number, to: number) => smooth(clamp((value - from) / (to - from)));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// The billows: a block of noise that repeats, of round lumps on round lumps, as smoke and fire have

const BLOCK = 48;
let block: Float32Array | null = null;

/** A number from 0 up to 1 for whole numbers, always the same for the same ones. */
export function chance(a: number, b: number, c: number, d: number) {
  let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ Math.imul(c, 0x9e3779b1) ^ Math.imul(d, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Adds round lumps to the block: the nearer a place is to a point strewn in it, the higher. */
function addLumps(block: Float32Array, cells: number, weight: number, salt: number) {
  const size = BLOCK / cells;
  const points = new Float32Array(cells ** 3 * 3);
  for (let k = 0, at = 0; k < cells; k++)
    for (let j = 0; j < cells; j++)
      for (let i = 0; i < cells; i++) for (let axis = 0; axis < 3; axis++) points[at++] = chance(i, j, k, salt + axis);
  const turn = (n: number) => (n + cells) % cells;
  for (let z = 0; z < BLOCK; z++)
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
}

/** The block of the billows, made when it is first needed: a slow phone takes a third of a second for it. */
export function billows() {
  if (block) return block;
  block = new Float32Array(BLOCK ** 3);
  addLumps(block, 4, 0.58, 1);
  addLumps(block, 8, 0.28, 11);
  addLumps(block, 16, 0.14, 21);
  return block;
}

/** Takes a block that a worker made, so that the page does not make one of its own. */
export function adoptBillows(made: Float32Array) {
  block ??= made;
}

/** The billows at a place, blended between the points of the block. The block is 1 wide and repeats. */
export function billow(noise: Float32Array, x: number, y: number, z: number) {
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
interface Burn {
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

interface Shape {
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

/** The colour of fire that is as hot as told, from 0 to 1. */
export function fireColor(heat: number): Rgb {
  const place = clamp(heat) * (FIRE.length - 1);
  const low = Math.min(FIRE.length - 2, Math.floor(place));
  const t = place - low;
  const [a, b] = [FIRE[low], FIRE[low + 1]];
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
}

/** The four hues of a Funky Bomb, as measured from the original (docs/ORIGINAL.md, "The Funky Bomb"). */
export const FUNKY_HUES: Rgb[] = [
  [255, 130, 40],
  [255, 0, 255],
  [255, 48, 48],
  [255, 0, 121]
];

/** How strongly the smoke of a Funky Bomb is dyed in the hue of its bomb, from 0 to 1. */
const DYED = 0.85;

/** How the hues of a Funky Bomb are brought out: the looks of the trial page #/funky (issue 383). */
export interface Dye {
  hues: Rgb[];
  /** How bright each hue is in the smoke: a dim orange is brown, and a bright magenta is paint. */
  bright: number[];
  /** How strongly the smoke is dyed, from 0 to 1. */
  dyed: number;
  /** How much more of the ball is smoke than now: it soots over a little sooner. */
  more: number;
  /** How far what glows behind the soot has the hue, from 0 (fire) to 1. */
  glow: number;
  /** How far the light around the ball has the hue, from 0 (that of fire) to 1. */
  light: number;
  /** How far the fire has the hue at the edge of the ball and where it cools, from 0 to 1. */
  fire: number;
  /** How much of a second hue wanders through the smoke, from 0 to 1, and which one it is for each hue. */
  waves: number;
  second: number[];
}

const STRONGER: Dye = {
  hues: FUNKY_HUES,
  bright: [0.98, 0.66, 0.8, 0.76],
  dyed: 0.94,
  more: 0.07,
  glow: 0,
  light: 0,
  fire: 0,
  waves: 0,
  second: [3, 2, 1, 0]
};
const GLOWING: Dye = { ...STRONGER, glow: 0.9, light: 1 };
export const DYES = {
  stronger: STRONGER,
  glowing: GLOWING,
  tinted: { ...GLOWING, fire: 1 },
  waves: { ...GLOWING, waves: 0.6 },
  // Further from each other than the measured ones: gold, violet, red and rose
  spread: {
    ...GLOWING,
    hues: [
      [255, 168, 36],
      [150, 60, 255],
      [255, 36, 24],
      [255, 70, 175]
    ],
    bright: [1.02, 0.8, 0.8, 0.82]
  }
} satisfies Record<string, Dye>;
export type DyeId = keyof typeof DYES;

/** The colour that the fire ends in: that of the smoke under this sky, or for a bomb of a Funky Bomb its dyed smoke. */
export function smokeOf({ kind, hue, smoke, dye }: Pick<Picture, "kind" | "hue" | "smoke" | "dye">): Rgb {
  if (kind !== "funky") return smoke;
  if (dye)
    return smoke.map((part, i) => mix(part, DYES[dye].hues[hue][i] * DYES[dye].bright[hue], DYES[dye].dyed)) as Rgb;
  return smoke.map((part, i) => mix(part, FUNKY_HUES[hue][i] * 0.6, DYED)) as Rgb;
}

// The ways to burn

/** The fires: of the plain explosions, of the balls of a Funky Bomb, and of the nukes and its last ball. */
export type FireKind = "plain" | "funky" | "nuke";

/** Black smoke with fire between its billows, as a shell that hits. */
const PLAIN: Burn = {
  hot: 0.8,
  cools: 0.42,
  soot: 0.3,
  sootEnd: 0.84,
  dark: 0.5,
  fine: 1,
  lumps: 0.22,
  lump: 0.27,
  uneven: 0.6,
  rough: 0.16,
  parts: 0.68
};
export const BURNS: Record<FireKind, Burn> = {
  plain: PLAIN,
  // A little less soot at first, so that its fire is seen before its coloured smoke
  funky: { ...PLAIN, soot: 0.24 },
  // Finer and slower, as what is large looks, and it burns longer
  nuke: {
    hot: 0.84,
    cools: 0.42,
    soot: 0.08,
    sootEnd: 0.66,
    dark: 0.85,
    fine: 1.5,
    lumps: 0.16,
    lump: 0.21,
    uneven: 0.42,
    rough: 0.16,
    parts: 0.76
  }
};

/** A picture of a film: which fire, which of its films and pictures, how large, and what it ends in. */
export interface Picture {
  kind: FireKind;
  /** Which of the four hues its smoke has, of a Funky Bomb; 0 of the others. */
  hue: number;
  film: number;
  frame: number;
  /** How many pixels wide and high it is. */
  size: number;
  /** The colour of the smoke that explosions leave under this sky. */
  smoke: Rgb;
  /** How the hue is brought out, on the trial page (issue 383). Without it, as the game has it. */
  dye?: DyeId;
}

const TABLE = 64;
let table: Rgb[] | null = null;
let shaped: { key: string; shape: Shape } | null = null;

/** The pixels of a picture, as an ImageData has them. */
export function filmPixels(picture: Picture): Uint8ClampedArray<ArrayBuffer> {
  if (picture.dye && picture.kind === "funky") return dyedPixels(picture, DYES[picture.dye]);
  table ??= Array.from({ length: TABLE }, (_, i) => fireColor(i / (TABLE - 1)));
  const { kind, film, frame, size } = picture;
  const burn = BURNS[kind];
  const t = frame / (FRAMES - 1);
  // The same shape in another hue is not worked out again
  const key = `${kind}|${film}|${frame}|${size}`;
  if (shaped?.key !== key) shaped = { key, shape: shapeOf(burn, film, t, size) };
  const { heat, soot, light, alpha } = shaped.shape;
  const own = smokeOf(picture);
  // The soot of a fire is darker than the smoke it ends in
  const dark = mix(burn.dark, 1, t * t);
  const glows = 0.65 * (1 - rise(t, 0.7, 1));
  const data = new Uint8ClampedArray(size * size * 4);
  for (let at = 0; at < alpha.length; at++) {
    if (alpha[at] <= 0.004) continue;
    const step = clamp(heat[at]) * (TABLE - 1);
    const color = table[step | 0];
    // What glows behind the soot shines through it redder than it is
    const behind = table[(step * 0.62) | 0];
    const glow = clamp(heat[at] - 0.12) * glows;
    const lit = light[at];
    const pixel = at * 4;
    for (let i = 0; i < 3; i++)
      data[pixel + i] = mix(
        color[i] * (0.8 + 0.2 * lit),
        own[i] * dark * (0.5 + 0.62 * lit) + behind[i] * glow,
        soot[at]
      );
    data[pixel + 3] = 255 * alpha[at];
  }
  return data;
}

// The trial of the hues of a Funky Bomb (issue 383)

/** How light a colour looks, as the eye weighs it, from 0 to 255. */
const lightness = ([red, green, blue]: Rgb) => 0.299 * red + 0.587 * green + 0.114 * blue;

/** Fire in a hue, as hot as told: as dark and as light as plain fire is there, so that it is no brighter flash. */
export function hueFire(heat: number, hue: Rgb): Rgb {
  const fire = fireColor(heat);
  const least = Math.max(1, lightness(hue));
  const level = lightness(fire) / least;
  // Where the hue alone cannot be as light as the fire, it pales into the colour of the fire
  const own = hue.map((part) => part * Math.min(1, level)) as Rgb;
  const pale = 0.8 * clamp((level - 1) / 1.5);
  return own.map((part, i) => mix(part, fire[i], pale)) as Rgb;
}

/** The pixels of a picture of a bomb of a Funky Bomb, with its hue brought out in one of the looks of the trial. */
function dyedPixels(picture: Picture, dye: Dye): Uint8ClampedArray<ArrayBuffer> {
  const { kind, film, frame, size, hue } = picture;
  const burn = { ...BURNS[kind], soot: BURNS[kind].soot + dye.more, sootEnd: BURNS[kind].sootEnd + dye.more };
  const t = frame / (FRAMES - 1);
  const key = `${kind}|${film}|${frame}|${size}|${dye.more}`;
  if (shaped?.key !== key) shaped = { key, shape: shapeOf(burn, film, t, size) };
  const { heat, soot, light, alpha } = shaped.shape;
  const noise = billows();
  const own = smokeOf(picture);
  const other = smokeOf({ ...picture, hue: dye.second[hue] });
  const fires = Array.from({ length: TABLE }, (_, i) => fireColor(i / (TABLE - 1)));
  // As the smoke, what burns in a hue is dimmed where the hue would be neon
  const calm = Math.min(1, dye.bright[hue] + 0.08);
  const hued = Array.from({ length: TABLE }, (_, i) =>
    hueFire(i / (TABLE - 1), dye.hues[hue].map((part) => part * calm) as Rgb)
  );
  const dark = mix(burn.dark, 1, t * t);
  // A hue is darker than fire, so it may glow more and still be no lighter
  const glows = (0.65 + 0.3 * dye.glow) * (1 - rise(t, 0.7, 1));
  const data = new Uint8ClampedArray(size * size * 4);
  const unit = (2 * REACH) / size;
  for (let j = 0, at = 0; j < size; j++)
    for (let i = 0; i < size; i++, at++) {
      if (alpha[at] <= 0.004) continue;
      const x = (i + 0.5) * unit - REACH;
      const y = (j + 0.5) * unit - REACH;
      const far = Math.hypot(x, y);
      const step = clamp(heat[at]) * (TABLE - 1);
      const [fire, fireHued] = [fires[step | 0], hued[step | 0]];
      const [behind, behindHued] = [fires[(step * 0.62) | 0], hued[(step * 0.62) | 0]];
      // The hue is at the edge and where the fire cools; the middle stays hot and pale
      const edge = dye.fire * clamp(0.3 + rise(far, 0.2, 0.85) - rise(heat[at], 0.65, 1) * 0.3);
      const glow = clamp(heat[at] - 0.12) * glows;
      const lit = light[at];
      // The second hue lies in a band bent by the noise, which runs outwards once through the life of the ball
      const bent = dye.waves && billow(noise, x * 0.42 + 0.2 + film * 0.3, y * 0.42 + 0.6, 0.35 + 0.12 * t) - 0.5;
      const wave = dye.waves && dye.waves * rise(Math.cos((far * 0.6 + bent * 1.1 - t * 0.8) * 2 * Math.PI), -0.9, 0.9);
      // Where the light falls on it smoke is paler, as it is in the sun: one colour all over looks like paint
      const pale = 0.2 * rise(lit, 0.55, 1.15);
      const pixel = at * 4;
      for (let c = 0; c < 3; c++) {
        const dyed = mix(own[c], other[c], wave);
        const smoke = mix(dyed, 190, pale) * dark * (0.3 + 0.84 * lit);
        const burning = mix(fire[c], fireHued[c], edge) * (0.8 + 0.2 * lit);
        data[pixel + c] = mix(burning, smoke + mix(behind[c], behindHued[c], dye.glow) * glow, soot[at]);
      }
      data[pixel + 3] = 255 * alpha[at];
    }
  return data;
}
