/**
 * The materials of the scanned mountains (issue 305, materials.ts). The mountain itself is the one of the game
 * (mountainTones in mountainPicture.ts: its ridges, gullies, light and snow); a material gives its face a fine relief
 * of its own, worked out as finely as the screen shows it: the blocks and cracks of rock, the gloss and the crevasses
 * of ice, the grain and the drifts of snow. The colours are those of the palette of the mountain.
 */
import type { Mountain } from "../../shared/protocol";
import { cells, clamp01, hash32, layers, lightOn, smooth } from "./materialNoise";
import type { Grid } from "./materialNoise";
import { MOUNTAIN_PALETTES, mountainTones } from "./mountainPicture";
import { rgbOf } from "./materials";
import type { Painter, Patch } from "./materials";

/** The face of a mountain of the game for a field: its tones and its snow at the pixels of the field. */
interface Face {
  tones: Float32Array;
  snow: Float32Array;
  width: number;
  height: number;
}

/** The faces that were made, by their kind, seed and size: the latest few are kept. */
const faces = new Map<string, Face>();

function faceOf(kind: Mountain, seed: number, width: number, height: number): Face {
  const key = `${kind} ${seed} ${width} ${height}`;
  const made = faces.get(key);
  if (made) return made;
  // Without the fine relief of the game: the material brings its own
  const level = new Float32Array(width * height).fill(0.5);
  const face = { ...mountainTones(kind, seed, width, height, level), width, height };
  // Its light is worked out on a face eased between the pixels of the original, which shows as small flat squares
  // without the fine relief of the game: they are smoothed away
  for (let pass = 0; pass < 2; pass++) {
    soften(face.tones, width, height);
    if (kind === "snow") soften(face.snow, width, height);
  }
  if (faces.size > 3) faces.delete(faces.keys().next().value!);
  faces.set(key, face);
  return face;
}

/** Smooths a picture at the pixels of the field a little: each pixel towards those beside, above and below it. */
function soften(values: Float32Array, width: number, height: number) {
  const row = new Float32Array(width);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const n = y * width + x;
      row[x] = (values[x > 0 ? n - 1 : n] + 2 * values[n] + values[x < width - 1 ? n + 1 : n]) / 4;
    }
    values.set(row, y * width);
  }
  const column = new Float32Array(height);
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      const n = y * width + x;
      column[y] = (values[y > 0 ? n - width : n] + 2 * values[n] + values[y < height - 1 ? n + width : n]) / 4;
    }
    for (let y = 0; y < height; y++) values[y * width + x] = column[y];
  }
}

/** A value of a picture at the pixels of the field, at any place of the field, eased between its pixels. */
function at(values: Float32Array, face: Face, x: number, y: number) {
  const fx = Math.min(face.width - 1.001, Math.max(0, x - 0.5));
  const fy = Math.min(face.height - 1.001, Math.max(0, y - 0.5));
  const [ix, iy] = [Math.floor(fx), Math.floor(fy)];
  const [u, v] = [fx - ix, fy - iy];
  const from = iy * face.width + ix;
  const top = values[from] + (values[from + 1] - values[from]) * u;
  const bottom = values[from + face.width] + (values[from + face.width + 1] - values[from + face.width]) * u;
  return top + (bottom - top) * v;
}

/** The side the light of a mountain comes from: -1 from the left, 1 from the right, as mountainTones draws it. */
export function lightSide(seed: number) {
  let h = Math.imul(1, 374761393) ^ Math.imul(2, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296 < 0.5 ? -1 : 1;
}

/** The light on a fine relief from the side the mountain is lit from. */
function fineLight(grid: Grid, heights: Float32Array, seed: number, steep: number) {
  if (lightSide(seed) < 0) return lightOn(grid, heights, steep);
  // Lit from the right: the relief is mirrored, lit, and mirrored back
  const { cols, rows } = grid;
  const mirrored = new Float32Array(heights.length);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) mirrored[j * cols + i] = heights[j * cols + cols - 1 - i];
  const light = lightOn(grid, mirrored, steep);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols >> 1; i++) {
      const [a, b] = [j * cols + i, j * cols + cols - 1 - i];
      [light[a], light[b]] = [light[b], light[a]];
    }
  }
  return light;
}

/** What a material adds to the face of a mountain at each point of a patch. */
interface Fine {
  /** Added to the tone of the face (from 0, the darkest colour of the palette, to 1, the lightest). */
  tone: Float32Array;
  /** Added to how much of the point is snow. */
  snow?: Float32Array;
}

/** A painter of a mountain: its face in the colours of its palette, with the fine relief of a material. */
function mountain(kind: Mountain, fine: (patch: Patch, face: Face) => Fine): Painter {
  const palette = MOUNTAIN_PALETTES[kind].map(rgbOf);
  const last = palette.length - 1;
  // The colour of a tone along the palette, from its colour `low` to its colour `high`
  const along = (tone: number, low: number, high: number, k: number) => {
    const place = low + clamp01(tone) * (high - low);
    const below = Math.min(high - 1, Math.floor(place));
    return palette[below][k] + (palette[below + 1][k] - palette[below][k]) * (place - below);
  };
  return (patch) => {
    const { grid, r, g, b } = patch;
    const face = faceOf(kind, patch.seed, patch.fieldWidth, patch.fieldHeight);
    const added = fine(patch, face);
    for (let j = 0; j < grid.rows; j++) {
      const y = grid.y0 + j * grid.step;
      for (let i = 0; i < grid.cols; i++) {
        const n = j * grid.cols + i;
        const x = grid.x0 + i * grid.step;
        const tone = at(face.tones, face, x, y) + added.tone[n];
        // Under snow the rock takes the darker colours and the snow the lighter ones, as in the game
        const white = kind === "snow" ? clamp01(at(face.snow, face, x, y) + (added.snow ? added.snow[n] : 0)) : 0;
        const channels = [r, g, b];
        for (let k = 0; k < 3; k++) {
          const rock = white < 1 ? along(tone, 0, kind === "snow" ? 10 : last, k) : 0;
          const cover = white > 0 ? along(tone, 5, last, k) : 0;
          channels[k][n] = rock + (cover - rock) * white;
        }
      }
    }
  };
}

/** Fine grains at each point of the picture, from -1 to 1. */
const grainAt = (patch: Patch, i: number, j: number) =>
  (hash32(
    Math.round(patch.grid.x0 / patch.grid.step) + i,
    Math.round(patch.grid.y0 / patch.grid.step) + j,
    patch.seed + 91
  ) &
    0xffff) /
    32768 -
  1;

const bits = (id: number, shift: number) => ((id >>> shift) & 0xff) / 255;

/**
 * The fine relief of broken rock: blocks between cracks, each with a face that leans its own way and so catches the
 * light differently, rough with pits, and dark in the cracks.
 */
function brokenRock(patch: Patch, block: number, tall: number, layered: number) {
  const { grid, seed } = patch;
  const bendX = layers(grid, 24, seed + 21, { octaves: 3 });
  const bendY = layers(grid, 24, seed + 22, { octaves: 3 });
  for (let n = 0; n < bendX.length; n++) {
    bendX[n] *= 7;
    // Taller blocks: the cells are looked up squeezed
    bendY[n] = bendY[n] * 7 + ((grid.y0 + Math.floor(n / grid.cols) * grid.step) * (1 - tall)) / tall;
  }
  const blocks = cells(grid, block, seed + 23, bendX, bendY, 7 + (patch.fieldHeight * Math.abs(1 - tall)) / tall);
  const chips = cells(grid, block * 0.36, seed + 24, bendX, bendY, 7 + (patch.fieldHeight * Math.abs(1 - tall)) / tall);
  const pits = layers(grid, 6, seed + 25, { octaves: 4, fold: "ridge", gain: 0.6 });
  const beds = layered > 0 ? layers(grid, 160, seed + 26, { octaves: 3 }) : null;
  const heights = new Float32Array(bendX.length);
  const tone = new Float32Array(bendX.length);
  for (let j = 0; j < grid.rows; j++) {
    const y = grid.y0 + j * grid.step;
    for (let i = 0; i < grid.cols; i++) {
      const n = j * grid.cols + i;
      const id = blocks.id[n];
      const edge = blocks.edge[n] * block;
      // The face of a block and of a chip of it lean their own way
      const lean = (bits(id, 0) - 0.5) * blocks.dx[n] + (bits(id, 8) - 0.5) * blocks.dy[n];
      const small = (bits(chips.id[n], 0) - 0.5) * chips.dx[n] + (bits(chips.id[n], 8) - 0.5) * chips.dy[n];
      heights[n] = lean * block * 2.4 + small * block * 0.5 + smooth(0, 1.2, edge) * 0.6 + pits[n] * 1.1;
      // A crack shows only here and there: elsewhere the blocks are told apart by their light
      const open = clamp01(pits[n] * 1.2 + bendX[n] * 0.12 + 0.15);
      tone[n] = (bits(id, 16) - 0.5) * 0.08 - (1 - smooth(0.1, 0.8, edge)) * 0.15 * open;
      if (beds) {
        // Thin layers of the rock, a little lighter and darker, the harder ones standing out
        const level = (y + (grid.x0 + i * grid.step) * 0.18 + beds[n] * 50) / 3.2;
        const hard = (hash32(Math.floor(level), 3, seed + 27) & 0xff) / 255 - 0.5;
        heights[n] += hard * 1.2 * layered * smooth(0, 0.3, level - Math.floor(level));
        tone[n] += hard * 0.09 * layered;
      }
    }
  }
  const light = fineLight(grid, heights, seed, 0.8);
  for (let j = 0; j < grid.rows; j++) {
    for (let i = 0; i < grid.cols; i++) {
      const n = j * grid.cols + i;
      tone[n] += (light[n] - 1) * 0.26 + grainAt(patch, i, j) * 0.02;
    }
  }
  return tone;
}

/** Rock broken into blocks, and rock in thin layers. */
export const blockRock = mountain("rock", (patch) => ({ tone: brokenRock(patch, 20, 1, 0) }));
export const layerRock = mountain("rock", (patch) => ({ tone: brokenRock(patch, 34, 0.7, 1) }));

/**
 * The fine relief of ice: smooth and glossy, so that the light glints off it in small bright spots; with long cracks
 * that run down it, dark where they go deep, and pale veins of air caught in it.
 */
function ice(patch: Patch, shattered: boolean) {
  const { grid, seed } = patch;
  const waves = layers(grid, 18, seed + 31, { octaves: 3 });
  const ripples = layers(grid, 4, seed + 32, { octaves: 2 });
  const cracks = layers(grid, 46, seed + 33, { octaves: 4, tall: 2.4, fold: "ridge", gain: 0.55 });
  const veins = layers(grid, 20, seed + 34, { octaves: 4, tall: 0.4, fold: "ridge", gain: 0.6 });
  const heights = new Float32Array(waves.length);
  const tone = new Float32Array(waves.length);
  let shards = null;
  if (shattered) {
    const bendX = layers(grid, 30, seed + 35, { octaves: 2 });
    const bendY = layers(grid, 30, seed + 36, { octaves: 2 });
    for (let n = 0; n < bendX.length; n++) {
      bendX[n] *= 6;
      bendY[n] *= 6;
    }
    shards = cells(grid, 26, seed + 37, bendX, bendY, 6);
  }
  for (let n = 0; n < heights.length; n++) {
    heights[n] = waves[n] * 2.2 + ripples[n] * 0.3;
    // A crack where the folded noise is at its crest: thin, and dark
    const crack = smooth(0.4, 0.52, cracks[n]);
    const vein = smooth(0.3, 0.5, veins[n]);
    tone[n] = -crack * 0.3 + vein * 0.09 * (1 - crack);
    heights[n] -= crack * 2;
    if (shards) {
      // Each shard is a flat face that leans its own way, with a bright line where two meet
      const id = shards.id[n];
      heights[n] += ((bits(id, 0) - 0.5) * shards.dx[n] + (bits(id, 8) - 0.5) * shards.dy[n]) * 14;
      const edge = shards.edge[n] * 26;
      tone[n] += (bits(id, 16) - 0.5) * 0.05 - (1 - smooth(0, 0.7, edge)) * 0.12 * clamp01(0.4 + waves[n] * 2);
    }
  }
  const light = fineLight(grid, heights, seed, 1.1);
  for (let j = 0; j < grid.rows; j++) {
    for (let i = 0; i < grid.cols; i++) {
      const n = j * grid.cols + i;
      // The gloss: where the ice faces the light squarely it glints, and a grain of it here and there sparkles
      const glint = clamp01((light[n] - 1.22) * 3);
      const sparkle = grainAt(patch, i, j) > 0.985 ? 0.25 : 0;
      tone[n] += (light[n] - 1) * 0.22 + glint * glint * 0.5 + sparkle * clamp01(light[n] - 0.6);
    }
  }
  return tone;
}

export const glacierIce = mountain("ice", (patch) => ({ tone: ice(patch, false) }));
export const shatteredIce = mountain("ice", (patch) => ({ tone: ice(patch, true) }));

/**
 * The fine relief of a snowy mountain: broken rock where it is bare, and on the snow soft drifts, or the ridges the
 * wind carves in it, with grains that sparkle. The edge of the snow is ragged as finely as the screen shows.
 */
function snowy(patch: Patch, face: Face, carved: boolean): Fine {
  const { grid, seed } = patch;
  const rock = brokenRock(patch, 18, 1, 0.6);
  const drifts = layers(grid, 34, seed + 41, { octaves: 4 });
  const ragged = layers(grid, 10, seed + 42, { octaves: 4, gain: 0.6 });
  const ridges = carved ? layers(grid, 9, seed + 43, { octaves: 3, tall: 0.22, fold: "ridge", gain: 0.5 }) : null;
  const soft = layers(grid, 5, seed + 44, { octaves: 2 });
  const heights = new Float32Array(drifts.length);
  for (let n = 0; n < heights.length; n++)
    heights[n] = drifts[n] * 3.5 + soft[n] * 0.35 + (ridges ? ridges[n] * 1.5 * clamp01(0.6 + drifts[n]) : 0);
  const light = fineLight(grid, heights, seed, 0.9);
  const tone = new Float32Array(drifts.length);
  const snow = new Float32Array(drifts.length);
  for (let j = 0; j < grid.rows; j++) {
    const y = grid.y0 + j * grid.step;
    for (let i = 0; i < grid.cols; i++) {
      const n = j * grid.cols + i;
      const white = clamp01(at(face.snow, face, grid.x0 + i * grid.step, y));
      snow[n] = white > 0 && white < 1 ? ragged[n] * 0.8 : 0;
      const grain = grainAt(patch, i, j);
      const lies = clamp01(white + snow[n]);
      const onSnow = (light[n] - 1) * 0.24 + grain * 0.012 + (grain > 0.975 ? 0.09 : 0);
      tone[n] = rock[n] * (1 - lies) + onSnow * lies;
    }
  }
  return { tone, snow };
}

export const powderSnow = mountain("snow", (patch, face) => snowy(patch, face, false));
export const carvedSnow = mountain("snow", (patch, face) => snowy(patch, face, true));
