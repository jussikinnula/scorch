/**
 * The materials of bare ground (issue 305, materials.ts): stony soil, sand and layered rock, and which colour of dirt
 * is painted in which (MATERIALS). Each is a relief lit from the upper left and a colour that wanders around the
 * colour of the dirt.
 */
import { cells, clamp01, hash01, hash32, layers, lightOn, smooth } from "./materialNoise";
import type { Cells, Rgb } from "./materialNoise";
import { lit } from "./materials";
import type { Painter, Patch } from "./materials";

/** A colour between two. */
const mix = (a: Rgb, b: Rgb, part: number): Rgb => [
  a[0] + (b[0] - a[0]) * part,
  a[1] + (b[1] - a[1]) * part,
  a[2] + (b[2] - a[2]) * part
];

/** The grey of a colour, as light as it. */
const grey = (color: Rgb): Rgb => {
  const value = color[0] * 0.3 + color[1] * 0.5 + color[2] * 0.2;
  return [value, value, value];
};

/** How much of the colour of the soil is on a stone in it. */
const STONE_SOILED = 0.2;
/** How much of the light on the lit side of a ripple of sand is kept: all of it glares. */
const SAND_SHINE = 0.72;

/** A number from 0 to 1 from some of the bits of the number of a cell. */
const bits = (id: number, shift: number) => ((id >>> shift) & 0xff) / 255;

/**
 * How far inside a stone a point of a cell is, from 0 at its rim to 1: the stone is the cell drawn in by `inset`
 * (in cells) with its corners cut round, at most `size` cells from its middle.
 */
function stoneAt(of: Cells, at: number, inset: number, size: number) {
  const round = 1 - (of.near[at] * of.near[at]) / (size * size);
  const inside = (of.edge[at] - inset) * 4;
  return clamp01(inside < round ? inside : round);
}

/** Fine grains at each point of the picture: most a little lighter or darker, a few dark and a few bright. */
function grain(patch: Patch, at: number, i: number, j: number, amount: number) {
  const { grid } = patch;
  // By the place on the field in points of this picture, so a finer picture has finer grains
  const roll = hash32(Math.round(grid.x0 / grid.step) + i, Math.round(grid.y0 / grid.step) + j, patch.seed + 91);
  const value = (roll & 0xffff) / 65536;
  const speck = roll >>> 16 < 1300 ? 0.76 : roll >>> 16 > 64500 ? 1.2 : 1;
  return (1 + (value - 0.5) * 2 * amount) * speck;
}

/**
 * Soil: clods and crumbs, drier and damper in patches and damper deeper down, with stones in it lit from the upper
 * left: `stones` of its cells of `stoneSize` pixels of the field have one.
 */
export function soil(options: { stones: number; stoneSize: number }): Painter {
  return (patch, base) => {
    const { grid, seed, r, g, b } = patch;
    const clods = layers(grid, 26, seed + 1, { octaves: 6, gain: 0.55 });
    const crumbs = layers(grid, 7, seed + 2, { octaves: 4, fold: "billow", gain: 0.6 });
    const damp = layers(grid, 110, seed + 3, { octaves: 4 });
    const bendX = layers(grid, 9, seed + 5, { octaves: 2 });
    const bendY = layers(grid, 9, seed + 6, { octaves: 2 });
    for (let at = 0; at < bendX.length; at++) {
      bendX[at] *= 1.5;
      bendY[at] *= 1.5;
    }
    const stones = cells(grid, options.stoneSize, seed + 4, bendX, bendY, 1.5);
    const heights = new Float32Array(clods.length);
    const stone = new Float32Array(clods.length);
    for (let at = 0; at < heights.length; at++) {
      heights[at] = clods[at] * 3 + crumbs[at] * 1.5;
      const id = stones.id[at];
      if (bits(id, 0) >= options.stones) continue;
      // A stone: the middle of a cell, smaller or larger, its corners rounded, standing a little out of the soil
      const inside = stoneAt(stones, at, 0.05 + bits(id, 8) * 0.12, 0.2 + bits(id, 12) * 0.25);
      if (inside <= 0) continue;
      stone[at] = Math.sqrt(clamp01(inside * 1.6));
      heights[at] = heights[at] * 0.35 + stone[at] * options.stoneSize * 0.056 * (1 + bits(id, 16));
    }
    const light = lightOn(grid, heights, 0.75);
    const dry = mix(base, grey(base), 0.3);
    const pebble = mix(grey(base), [214, 204, 186], 0.6);
    for (let j = 0; j < grid.rows; j++) {
      const deep = (grid.y0 + j * grid.step) / patch.fieldHeight;
      for (let i = 0; i < grid.cols; i++) {
        const at = j * grid.cols + i;
        // Damper and darker in patches and further down; the hollows between the clods are darker too
        const wet = clamp01(0.5 - damp[at] * 1.3 + (deep - 0.6) * 0.5);
        let tone = (1.16 - wet * 0.34) * (1 + clods[at] * 0.1 + crumbs[at] * 0.1);
        let color = mix(dry, base, wet);
        if (stone[at] > 0) {
          const id = stones.id[at];
          const kind = bits(id, 24);
          // A little of the soil is on every stone, so that they do not stand out of it too much
          color = mix(
            mix(pebble, kind < 0.3 ? base : [120, 112, 104], kind < 0.3 ? 0.5 : kind * 0.5),
            base,
            STONE_SOILED
          );
          tone = (0.76 + bits(id, 4) * 0.32) * (0.5 + 0.5 * smooth(0, 0.7, stone[at])) * (1 + crumbs[at] * 0.12);
        }
        tone *= grain(patch, at, i, j, stone[at] > 0 ? 0.05 : 0.09);
        r[at] = lit(color[0] * tone, light[at]);
        g[at] = lit(color[1] * tone, light[at]);
        b[at] = lit(color[2] * tone, light[at]);
      }
    }
  };
}

/**
 * Sand: ripples of the wind that run across and fade in and out, low dunes under them, fine grains that glint, and
 * a pebble here and there.
 */
export function sand(options: { ripple: number; pebbles: number }): Painter {
  return (patch, base) => {
    const { grid, seed, r, g, b } = patch;
    const dunes = layers(grid, 150, seed + 1, { octaves: 4 });
    const bend = layers(grid, 70, seed + 2, { octaves: 3 });
    const strength = layers(grid, 45, seed + 3, { octaves: 2 });
    const fine = layers(grid, 3, seed + 4, { octaves: 2 });
    const pebbles = cells(grid, 26, seed + 5);
    const heights = new Float32Array(dunes.length);
    const pebble = new Float32Array(dunes.length);
    for (let j = 0; j < grid.rows; j++) {
      const y = grid.y0 + j * grid.step;
      for (let i = 0; i < grid.cols; i++) {
        const at = j * grid.cols + i;
        const x = grid.x0 + i * grid.step;
        // A ripple rises slowly on the side of the wind and falls steeply behind its crest
        const along = (y + x * 0.1 + bend[at] * 22 + dunes[at] * 30) / options.ripple;
        const part = along - Math.floor(along);
        const wave = part < 0.68 ? part / 0.68 : (1 - part) / 0.32;
        const shown = clamp01(0.55 + strength[at] * 1.4);
        heights[at] = dunes[at] * 9 + wave * wave * (3 - 2 * wave) * options.ripple * 0.11 * shown + fine[at] * 0.22;
        const id = pebbles.id[at];
        if (bits(id, 0) >= options.pebbles) continue;
        const size = 0.05 + bits(id, 8) * 0.09;
        const away = Math.sqrt(pebbles.dx[at] * pebbles.dx[at] * 0.7 + pebbles.dy[at] * pebbles.dy[at] * 1.4) / size;
        if (away >= 1) continue;
        pebble[at] = Math.sqrt(1 - away * away);
        heights[at] += pebble[at] * size * 26 * 0.7;
      }
    }
    const light = lightOn(grid, heights, 1.1);
    for (let at = 0; at < light.length; at++) if (light[at] > 1) light[at] = 1 + (light[at] - 1) * SAND_SHINE;
    const shade = mix(base, [120, 104, 110], 0.4);
    const stone = mix(grey(base), [110, 100, 92], 0.55);
    for (let j = 0; j < grid.rows; j++) {
      for (let i = 0; i < grid.cols; i++) {
        const at = j * grid.cols + i;
        let tone = 1 + dunes[at] * 0.07 + fine[at] * 0.03;
        let color: Rgb = base;
        if (pebble[at] > 0) {
          color = mix(stone, base, bits(pebbles.id[at], 16) * 0.6);
          tone = 0.75 + bits(pebbles.id[at], 24) * 0.4;
        } else if (light[at] < 1) color = mix(shade, base, clamp01(light[at] * 1.6 - 0.6));
        tone *= grain(patch, at, i, j, 0.07);
        r[at] = lit(color[0] * tone, light[at]);
        g[at] = lit(color[1] * tone, light[at]);
        b[at] = lit(color[2] * tone, light[at]);
      }
    }
  };
}

/**
 * Layered rock or sediment: beds of different hardness and shade that run across, bent, the harder ones standing
 * out as ledges, with thin layers inside each. With `joints`, cracks down through the beds cut them into blocks, as
 * in limestone; with `cross`, the thin layers of a bed slant their own way, as in sandstone laid down by the wind.
 */
export function strata(options: { bed: number; joints: number; cross: number; rough: number }): Painter {
  return (patch, base) => {
    const { grid, seed, r, g, b } = patch;
    const bend = layers(grid, 190, seed + 1, { octaves: 3 });
    const waver = layers(grid, 40, seed + 2, { octaves: 3 });
    const pits = layers(grid, 9, seed + 3, { octaves: 4, fold: "ridge", gain: 0.6 });
    const stain = layers(grid, 80, seed + 4, { octaves: 4 });
    const heights = new Float32Array(bend.length);
    const tones = new Float32Array(bend.length);
    const hues = new Float32Array(bend.length);
    const { bed } = options;
    for (let j = 0; j < grid.rows; j++) {
      const y = grid.y0 + j * grid.step;
      for (let i = 0; i < grid.cols; i++) {
        const at = j * grid.cols + i;
        const x = grid.x0 + i * grid.step;
        const level = (y + bend[at] * 46 + waver[at] * 7 + x * 0.04) / bed;
        // The beds are of uneven thickness: each edge between two is moved up or down
        const edgeOf = (k: number) => k + (hash01(k, 1, seed + 10) - 0.5) * 0.6;
        let index = Math.floor(level);
        if (level < edgeOf(index)) index -= 1;
        else if (level >= edgeOf(index + 1)) index += 1;
        const inside = (level - edgeOf(index)) / (edgeOf(index + 1) - edgeOf(index));
        const hard = hash01(index, 2, seed + 10);
        const thick = bed * (edgeOf(index + 1) - edgeOf(index));
        // How far to the nearest edge of the bed, and to a crack down through it, in pixels of the field
        let crack = Math.min(inside, 1 - inside) * thick;
        if (options.joints > 0) {
          const wide = bed * options.joints * (0.7 + hash01(index, 3, seed + 10));
          const across = (x + hash01(index, 4, seed + 10) * wide + waver[at] * 9 + pits[at] * 2) / wide;
          const block = Math.floor(across);
          const from = across - block;
          // Not every crack is there, and none goes straight
          const side = from < 0.5 ? block : block + 1;
          if (hash01(side, index, seed + 13) < 0.7) crack = Math.min(crack, Math.min(from, 1 - from) * wide);
          tones[at] = (hash01(block, index, seed + 11) - 0.5) * 0.1;
        }
        // Thin layers inside the bed, slanting their own way in each
        const slant = options.cross * (hash01(index, 5, seed + 10) - 0.5) * 2;
        const thin = (y + bend[at] * 46 + waver[at] * 7 + x * slant) / 2.6;
        const line = thin - Math.floor(thin);
        const fine = (hash01(Math.floor(thin), index, seed + 12) - 0.5) * (line < 0.85 ? 1 : 0.2);
        tones[at] += (hard - 0.5) * 0.2 + fine * 0.1 + stain[at] * 0.16;
        hues[at] = (hash01(index, 6, seed + 10) - 0.5) * 0.7 + stain[at] * 0.4;
        const round = smooth(0, 3, crack);
        heights[at] = hard * 1.3 * round + round * 0.7 + pits[at] * options.rough + fine * 0.5;
        const open = 0.3 + clamp01(0.5 + waver[at] * 1.5 + pits[at]) * 0.4;
        if (crack < open) tones[at] -= 0.3 * (1 - crack / open);
      }
    }
    const light = lightOn(grid, heights, 0.9);
    const warm = mix(base, [214, 120, 70], 0.3);
    const cool = mix(base, grey(base), 0.35);
    for (let j = 0; j < grid.rows; j++) {
      for (let i = 0; i < grid.cols; i++) {
        const at = j * grid.cols + i;
        const color =
          hues[at] > 0 ? mix(base, warm, clamp01(hues[at] * 1.6)) : mix(base, cool, clamp01(-hues[at] * 1.6));
        const tone = (1 + tones[at]) * grain(patch, at, i, j, 0.06);
        r[at] = lit(color[0] * tone, light[at]);
        g[at] = lit(color[1] * tone, light[at]);
        b[at] = lit(color[2] * tone, light[at]);
      }
    }
  };
}

/**
 * The material the dirt of a colour of the original is painted in, chosen on a trial page: the pale one is limestone
 * in beds cut into blocks, the brown one soil full of stones, and the salmon one sand with the ripples of the wind.
 * The dirt of the other colours, the mountains and all dirt of the Cavern are drawn by groundPicture.ts.
 */
export const MATERIALS: Record<string, Painter | undefined> = {
  "#d7d7be": strata({ bed: 20, joints: 1.6, cross: 0, rough: 1.1 }),
  "#9a6545": soil({ stones: 0.7, stoneSize: 15 }),
  "#db9271": sand({ ripple: 12, pebbles: 0.1 })
};
