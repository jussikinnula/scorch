/**
 * The materials of the dirt: what the ground is made of, close up. The original paints dirt of the flat colours in one
 * colour (docs/ORIGINAL.md, "The dirt is of one flat colour"); SCORCH gives it a texture of its own in the colours of
 * the original (issue 275): the pale, the brown, the salmon and the light green are dirt with grains and small stones,
 * the dark green is grass in tufts and the green is moss. They are drawn at the pixels of the screen with soft edges,
 * as the sky and the tanks are, and calm, so that the ground is not the busiest part of the picture (issue 302). How strong the grains and the stones of each colour are was
 * chosen side by side on a trial page (dirtLookOf).
 *
 * Each material is a tile that goes on over its edges, so that it can be repeated over the field, and its mean is the
 * measured colour. How the tiles, the patches of light and dark and the stones become the ground is in
 * groundPicture.ts, and the light of the sky on it in skyLight.ts: neither knows the materials.
 *
 * Where everything is comes from its place on the field and the seed of the round, the same on every screen: a larger
 * screen draws the same grains and blades finer.
 */

/** How the dirt of a colour is textured: grains and stones, grass in tufts, or moss. */
export type DirtTexture = "grains" | "tufts" | "moss";

/**
 * The texture of each of the flat colours of the original (DIRT_COLORS in Scenery.ts), as chosen by comparing the
 * ways side by side: the dark green is grass in tufts, the green is moss, the others have grains and stones.
 */
export const DIRT_TEXTURES: Record<string, DirtTexture> = {
  "#d7d7be": "grains",
  "#9a6545": "grains",
  "#51fb51": "moss",
  "#248e24": "tufts",
  "#db9271": "grains",
  "#92db71": "grains"
};

export const dirtTextureOf = (color: string): DirtTexture => DIRT_TEXTURES[color] ?? "grains";

/**
 * The other dirt colour of the original that goes with each colour, for a few grains and stones of it: the greens
 * with each other, and the brown, the salmon and the pale with each other.
 */
export const DIRT_ACCENTS: Record<string, string> = {
  "#d7d7be": "#9a6545",
  "#9a6545": "#db9271",
  "#51fb51": "#92db71",
  "#248e24": "#51fb51",
  "#db9271": "#d7d7be",
  "#92db71": "#51fb51"
};

export type Rgb = [number, number, number];

export const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Rgb;

/**
 * The four colours of the texture of a colour (#rrggbb), as [red, green, blue]: the colour itself, the other dirt
 * colour that goes with it, and five and four sixths of the colour, the first two shades that Napalm darkens it to.
 */
export function dirtPalette(color: string): Rgb[] {
  const base = rgb(color);
  const sixths = (n: number) => base.map((value) => Math.round((value * n) / 6)) as Rgb;
  return [base, rgb(DIRT_ACCENTS[color] ?? color), sixths(5), sixths(4)];
}

/** A whole number that looks random, for a point and a seed. */
function hash32(x: number, y: number, seed: number) {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(seed, 0x61c88647);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** A number from 0 to 1 that looks random, for a point and a seed. */
export const hash = (x: number, y: number, seed: number) => hash32(x, y, seed) / 4294967296;

/** A place in a tile of a size, which goes on over its edges. */
const wrap = (at: number, size: number) => (at < 0 ? at + size : at >= size ? at - size : at);

/**
 * Smooth noise from 0 to 1 for every pixel of a tile, of `across` by `down` cells, that goes on over its edges: the
 * random values of the corners of the cells are drawn once, and each pixel is eased between the four around it.
 */
export function tileNoise(width: number, height: number, across: number, down: number, seed: number) {
  const corners = new Float32Array(across * down);
  for (let y = 0; y < down; y++) for (let x = 0; x < across; x++) corners[y * across + x] = hash(x, y, seed);
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [left, right, part] = [new Int32Array(width), new Int32Array(width), new Float32Array(width)];
  for (let x = 0; x < width; x++) {
    const at = (x * across) / width;
    left[x] = Math.floor(at);
    right[x] = (left[x] + 1) % across;
    part[x] = ease(at - left[x]);
  }
  const noise = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const at = (y * down) / height;
    const row = Math.floor(at);
    const v = ease(at - row);
    const [top, bottom] = [row * across, ((row + 1) % down) * across];
    for (let x = 0; x < width; x++) {
      const u = part[x];
      const a = corners[top + left[x]] + (corners[top + right[x]] - corners[top + left[x]]) * u;
      const b = corners[bottom + left[x]] + (corners[bottom + right[x]] - corners[bottom + left[x]]) * u;
      noise[y * width + x] = a + (b - a) * v;
    }
  }
  return noise;
}

/** A picture at the pixels of the screen: red, green, blue and alpha, row by row. */
export interface Pixels {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** A tile being painted: its size and that of the field in it, how large a pixel of the field is in it, and its colours. */
interface Tile {
  width: number;
  height: number;
  fieldWidth: number;
  fieldHeight: number;
  scale: number;
  r: Float32Array;
  g: Float32Array;
  b: Float32Array;
}

/** How many cells of about a size, in pixels of the field, go across or down a tile. */
const cells = (length: number, size: number) => Math.max(1, Math.round(length / size));

/** How bare dirt looks: how many grains and stones are in it and how clearly they are seen, our own values. */
export interface DirtLook {
  /** How many of a hundred pixels of the field have a grain on them, and how much of its own colour a grain has. */
  grains: number;
  grainCover: number;
  /** How often a square of STONE_CELL has a stone, and how much of its own colour a stone has. */
  stones: number;
  stoneCover: number;
  /** How much the colour wanders over small patches, and from a pixel of the screen to the next. */
  mottle: number;
  noise: number;
  /** How strong the patches of light and dark over the whole field are (groundPicture.ts). */
  patches: number;
}

/** As many grains and stones, and as clear, as before issue 302, but drawn finely. */
export const FINE: DirtLook = {
  grains: 8,
  grainCover: 0.95,
  stones: 0.28,
  stoneCover: 1,
  mottle: 0.028,
  noise: 0.05,
  patches: 0.05
};

/** Fewer grains and stones, which melt into the dirt, and calmer. */
export const SOFT: DirtLook = {
  grains: 4,
  grainCover: 0.42,
  stones: 0.16,
  stoneCover: 0.6,
  mottle: 0.035,
  noise: 0.025,
  patches: 0.08
};

/** The colours whose dirt is FINE: the pale and the brown. The others are SOFT, and so is all dirt in the Cavern. */
const FINE_COLORS = ["#d7d7be", "#9a6545"];

/** The look of the dirt of a colour, in the Cavern or under the open sky, as chosen for each on the trial page. */
export const dirtLookOf = (color: string, cavern: boolean) => (!cavern && FINE_COLORS.includes(color) ? FINE : SOFT);

/** Bare dirt: its colour wanders a little, and soft grains of the other colours of its palette lie in it. */
function paintGrains(tile: Tile, palette: Rgb[], seed: number, look: DirtLook) {
  const { width, height, scale, r, g, b } = tile;
  const [red, green, blue] = palette[0];
  const small = tileNoise(width, height, cells(tile.fieldWidth, 8), cells(tile.fieldHeight, 8), seed + 12);
  for (let y = 0, at = 0; y < height; y++) {
    for (let x = 0; x < width; x++, at++) {
      const tone = 1 + (small[at] - 0.5) * 2 * look.mottle + (hash(x, y, seed + 13) - 0.5) * 2 * look.noise;
      r[at] = red * tone;
      g[at] = green * tone;
      b[at] = blue * tone;
    }
  }
  // Of eight grains, five are of five sixths of the colour, two of the other colour and one of four sixths
  const count = (tile.fieldWidth * tile.fieldHeight * look.grains) / 100;
  for (let k = 0; k < count; k++) {
    const kind = hash(k, 3, seed + 30);
    // About as large as a pixel of the field, most of them smaller
    const radius = (0.3 + hash(k, 2, seed + 30) ** 2 * 0.55) * scale;
    const [x, y] = [hash(k, 0, seed + 30) * width, hash(k, 1, seed + 30) * height];
    paintDot(tile, x, y, radius, palette[kind < 0.625 ? 2 : kind < 0.875 ? 1 : 3], look.grainCover);
  }
}

/** A soft round dot at a place and of a radius in pixels of the screen. */
function paintDot({ width, height, r, g, b }: Tile, x: number, y: number, radius: number, color: Rgb, cover: number) {
  for (let py = Math.floor(y - radius); py <= y + radius; py++) {
    const row = wrap(py, height) * width;
    for (let px = Math.floor(x - radius); px <= x + radius; px++) {
      const [dx, dy] = [px + 0.5 - x, py + 0.5 - y];
      const inside = radius + 0.5 - Math.sqrt(dx * dx + dy * dy);
      if (inside <= 0) continue;
      const part = Math.min(1, inside) * cover;
      const at = row + wrap(px, width);
      r[at] += (color[0] - r[at]) * part;
      g[at] += (color[1] - g[at]) * part;
      b[at] += (color[2] - b[at]) * part;
    }
  }
}

/** A colour lighter or darker by a factor: towards black below one, towards white above it, so that a bright one can lighten. */
function toned(color: Rgb, by: number): Rgb {
  if (by <= 1) return color.map((value) => value * Math.max(0, by)) as Rgb;
  const towards = Math.min(1, (by - 1) * 0.8);
  return color.map((value) => value + (255 - value) * towards) as Rgb;
}

/** The ground under the blades and between the cushions: darker than the colour of the grass. */
function paintUnder(tile: Tile, base: Rgb, seed: number) {
  const { width, height, r, g, b } = tile;
  const small = tileNoise(width, height, cells(tile.fieldWidth, 6), cells(tile.fieldHeight, 6), seed + 12);
  for (let at = 0; at < small.length; at++) {
    const by = 0.58 + (small[at] - 0.5) * 0.15;
    r[at] = base[0] * by;
    g[at] = base[1] * by;
    b[at] = base[2] * by;
  }
}

/**
 * A blade of grass from its root up, row by row with soft edges: as wide as a pixel of the field at its root and
 * thinner towards its tip, bending as it goes, its colour from dark at the root to lit at the tip.
 */
function paintBlade(
  { width, height, scale, r, g, b }: Tile,
  [x, y]: [number, number],
  length: number,
  lean: number,
  bend: number,
  root: Rgb,
  tip: Rgb
) {
  const rows = Math.max(1, Math.round(length * scale));
  for (let row = 0; row <= rows; row++) {
    const part = row / rows;
    const slant = lean + 2 * bend * part;
    const middle = (x + (lean + bend * part) * part * length) * scale;
    // A slanting one is wider along its row
    const half = (0.52 - 0.34 * part) * scale * Math.sqrt(1 + slant * slant);
    const from = wrap(Math.round(y * scale - row), height) * width;
    const most = Math.min(1, half * 2) * (0.6 + part * 0.35);
    const red = root[0] + (tip[0] - root[0]) * part;
    const green = root[1] + (tip[1] - root[1]) * part;
    const blue = root[2] + (tip[2] - root[2]) * part;
    for (let px = Math.floor(middle - half - 0.5); px <= middle + half + 0.5; px++) {
      const inside = half + 0.5 - Math.abs(px + 0.5 - middle);
      if (inside <= 0) continue;
      const cover = Math.min(1, inside) * most;
      const at = from + wrap(px, width);
      r[at] += (red - r[at]) * cover;
      g[at] += (green - g[at]) * cover;
      b[at] += (blue - b[at]) * cover;
    }
  }
}

/** The dark green: a short lawn with tufts of longer, bent blades fanning out of one root, over a shadow where they grow. */
function paintTufts(tile: Tile, base: Rgb, seed: number) {
  paintUnder(tile, base, seed);
  const { fieldWidth, fieldHeight, scale } = tile;
  const random = (x: number, y: number, n: number) => hash(x, y, seed + 40 + n);
  const grow = (at: [number, number], length: number, lean: number, bend: number, tone: number, tint: number) => {
    const root = toned(base, 0.62 + (tone - 1) * 0.3);
    const tip = toned(base, 0.62 + 0.55 * tone + (tone - 1) * 0.3);
    // Some blades are a little yellower, some a little bluer
    for (const color of [root, tip]) {
      color[0] += tint * 18;
      color[2] -= tint * 10;
    }
    paintBlade(tile, at, length, lean, bend, root, tip);
  };
  // The lawn, row by row from the top, so that the lower blades cover the roots of those above
  const [across, down] = [cells(fieldWidth, 3), cells(fieldHeight, 3)];
  for (let cy = 0; cy < down; cy++) {
    for (let cx = 0; cx < across; cx++) {
      const x = ((cx + random(cx, cy, 0)) * fieldWidth) / across;
      const y = ((cy + random(cx, cy, 1)) * fieldHeight) / down;
      const length = 2 + random(cx, cy, 2) * 3;
      const lean = (random(cx, cy, 3) - 0.5) * 0.9;
      const bend = (random(cx, cy, 4) - 0.5) * 0.8;
      grow([x, y], length, lean, bend, 0.75 + random(cx, cy, 5) * 0.5, random(cx, cy, 6) - 0.5);
    }
  }
  const [columns, rows] = [cells(fieldWidth, 10), cells(fieldHeight, 10)];
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < columns; cx++) {
      if (random(cx, cy, 20) > 0.75) continue;
      const x = ((cx + random(cx, cy, 21)) * fieldWidth) / columns;
      const y = ((cy + random(cx, cy, 22)) * fieldHeight) / rows;
      for (let k = 3; k >= 1; k--) paintDot(tile, x * scale, y * scale, k * 0.9 * scale, toned(base, 0.45), 0.2);
      const blades = 5 + Math.floor(random(cx, cy, 23) * 4);
      const tone = 1 + random(cx, cy, 24) * 0.4;
      for (let k = 0; k < blades; k++) {
        const spread = (k / (blades - 1) - 0.5) * 1.5 + (random(cx, cy, 30 + k) - 0.5) * 0.3;
        const length = 4 + random(cx, cy, 40 + k) * 7 * (1 - Math.abs(spread) * 0.4);
        const from = x + (random(cx, cy, 50 + k) - 0.5) * 2;
        grow([from, y], length, spread * 0.8, spread * 0.6, tone, random(cx, cy, 25) - 0.5);
      }
    }
  }
}

/** The green: moss of small round cushions that grow into each other, each lit from the upper left. */
function paintMoss(tile: Tile, base: Rgb, seed: number) {
  paintUnder(tile, base, seed);
  const { width, height, fieldWidth, fieldHeight, scale, r, g, b } = tile;
  const random = (x: number, y: number, n: number) => hash(x, y, seed + 40 + n);
  const [across, down] = [cells(fieldWidth, 3), cells(fieldHeight, 3)];
  for (let cy = 0; cy < down; cy++) {
    for (let cx = 0; cx < across; cx++) {
      const mx = ((cx + random(cx, cy, 60)) * width) / across;
      const my = ((cy + random(cx, cy, 61)) * height) / down;
      const radius = (1.4 + random(cx, cy, 62) * 1.8) * scale;
      const tone = 0.8 + random(cx, cy, 63) * 0.35;
      const tint = random(cx, cy, 64) - 0.5;
      const soft = Math.max(1, radius * 0.45);
      for (let y = Math.floor(my - radius); y <= my + radius; y++) {
        const row = wrap(y, height) * width;
        const v = (y + 0.5 - my) / radius;
        // Only the pixels of the row inside the cushion and its soft edge
        const half = Math.sqrt(Math.max(0, (1 + 0.5 / radius) ** 2 - v * v)) * radius;
        for (let x = Math.ceil(mx - half - 0.5); x <= mx + half - 0.5; x++) {
          const u = (x + 0.5 - mx) / radius;
          const away = u * u + v * v;
          const cover = 0.9 * Math.min(1, ((1 - Math.sqrt(away)) * radius + 0.5) / soft);
          if (cover <= 0) continue;
          const at = row + wrap(x, width);
          const lit = 1 + (-u * 0.5 - v * 0.6) * 0.35 - away * 0.3;
          const by = tone * lit + (hash(x, y, seed + 17) - 0.5) * 0.08;
          // As toned: towards black below one, towards white above it
          const towards = by <= 1 ? 0 : Math.min(1, (by - 1) * 0.8);
          const dark = Math.min(1, by);
          r[at] += (base[0] * dark + (255 - base[0]) * towards + tint * 16 - r[at]) * cover;
          g[at] += (base[1] * dark + (255 - base[1]) * towards - g[at]) * cover;
          b[at] += (base[2] * dark + (255 - base[2]) * towards - tint * 8 - b[at]) * cover;
        }
      }
    }
  }
}

/** How much of its contrast the grass and the moss keep once they are painted: less than all makes them calm. */
const GRASS_CONTRAST = 0.6;

/**
 * The tile of the material of a dirt colour (#rrggbb), for a part of the field of a size at `scale` pixels of the
 * screen to one of the field. It goes on over its edges, and its mean is the measured colour.
 */
export function dirtTile(
  color: string,
  seed: number,
  scale: number,
  fieldWidth: number,
  fieldHeight: number,
  look: DirtLook
): Pixels {
  const [width, height] = [Math.max(1, Math.round(fieldWidth * scale)), Math.max(1, Math.round(fieldHeight * scale))];
  const size = width * height;
  const planes = [new Float32Array(size), new Float32Array(size), new Float32Array(size)];
  const [r, g, b] = planes;
  const tile: Tile = { width, height, fieldWidth, fieldHeight, scale, r, g, b };
  const palette = dirtPalette(color);
  const base = palette[0];
  const texture = dirtTextureOf(color);
  if (texture === "grains") paintGrains(tile, palette, seed, look);
  else if (texture === "moss") paintMoss(tile, base, seed);
  else paintTufts(tile, base, seed);
  const keep = texture === "grains" ? 1 : GRASS_CONTRAST;
  const data = new Uint8ClampedArray(size * 4);
  planes.forEach((plane, k) => {
    let sum = 0;
    for (let at = 0; at < size; at++) sum += plane[at];
    const shift = base[k] - (sum / size) * keep;
    for (let at = 0; at < size; at++) data[at * 4 + k] = plane[at] * keep + shift;
  });
  for (let at = 3; at < data.length; at += 4) data[at] = 255;
  return { width, height, data };
}

/** Stones: by chance one in a square of this many pixels of the field, and how many different ones there are. */
export const STONE_CELL = 14;
export const STONE_KINDS = 24;

/**
 * A small round stone at the pixels of the screen, a little wider than tall and a little uneven, of the other dirt
 * colour or of five sixths of the colour with `cover` of it over the colour of the dirt, lit from the upper left, with a soft shadow where it sits in the dirt.
 */
export function stonePixels(palette: Rgb[], kind: number, seed: number, scale: number, cover: number): Pixels {
  const h = (n: number) => hash(kind, n, seed + 100);
  const radius = (0.9 + h(0) * 1.6) * scale;
  const [rx, ry] = [radius * 1.25, radius];
  const side = Math.ceil(rx * 2 + 2 * scale + 2);
  const color = palette[h(1) < 0.5 ? 1 : 2].map(
    (value, k) => (palette[0][k] + (value - palette[0][k]) * cover) * (0.85 + h(2) * 0.3)
  );
  const data = new Uint8ClampedArray(side * side * 4);
  const [bump, turn] = [0.05 + h(3) * 0.08, h(4) * 2 * Math.PI];
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const at = (y * side + x) * 4;
      const [u, v] = [(x + 0.5 - side / 2) / rx, (y + 0.5 - side / 2) / ry];
      const away = Math.hypot(u, v) * (1 + bump * Math.sin(Math.atan2(v, u) * 3 + turn));
      const inside = Math.min(1, Math.max(0, (1 - away) * radius + 0.5));
      // The shadow falls below it and to its right
      const shadow = Math.max(0, 1 - Math.max(0, Math.hypot(u - 0.2, v - 0.3) - 0.75) / 0.6) * 0.3 * cover;
      const high = Math.sqrt(Math.max(0, 1 - away * away));
      const lit = 0.88 + 0.3 * (-u * 0.45 - v * 0.75 + high * 0.55);
      const alpha = inside + shadow * (1 - inside);
      if (alpha <= 0) continue;
      for (let k = 0; k < 3; k++) data[at + k] = (color[k] * lit * inside) / alpha;
      data[at + 3] = alpha * 255;
    }
  }
  return { width: side, height: side, data };
}
