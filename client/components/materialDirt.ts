/**
 * The materials of bare ground (issue 305, materials.ts): soil, sand, gravel, layered rock and cracked clay. Each is
 * a relief lit from the upper left and a colour that wanders around the colour of the dirt.
 */
import { cells, clamp01, hash01, hash32, layers, layersAt, lightOn, smooth } from "./materialNoise";
import type { Cells, Rgb } from "./materialNoise";
import { dab, lit } from "./materials";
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
 * Thin roots that wander through the soil: one here and there, pale, with a shadow under it. Each starts in a
 * square of the field and goes its own way, so the same roots are drawn whatever patch they are seen through.
 */
function roots(patch: Patch, base: Rgb) {
  const { grid, seed } = patch;
  const cell = 110;
  const reach = 130;
  const pale = mix(base, [236, 214, 176], 0.55);
  const dark = mix(base, [0, 0, 0], 0.55);
  const right = grid.x0 + grid.cols * grid.step;
  const bottom = grid.y0 + grid.rows * grid.step;
  for (let cy = Math.floor((grid.y0 - reach) / cell); cy * cell < bottom + reach; cy++) {
    for (let cx = Math.floor((grid.x0 - reach) / cell); cx * cell < right + reach; cx++) {
      if (hash01(cx, cy, seed + 60) > 0.55) continue;
      let x = (cx + hash01(cx, cy, seed + 61)) * cell;
      let y = (cy + hash01(cx, cy, seed + 62)) * cell;
      let [dx, dy] = [hash01(cx, cy, seed + 63) < 0.5 ? -1 : 1, 0.35];
      const length = 50 + hash01(cx, cy, seed + 64) * 75;
      const thick = 0.45 + hash01(cx, cy, seed + 65) * 0.5;
      for (let along = 0; along < length; along += 0.5) {
        const turn = layersAt(x + cx * 7, y - cy * 5, 22, seed + 66, 2);
        [dx, dy] = [dx - dy * turn * 0.16, dy + dx * turn * 0.16 + 0.004];
        const long = Math.sqrt(dx * dx + dy * dy);
        [dx, dy] = [dx / long, dy / long];
        x += dx * 0.5;
        y += dy * 0.5;
        if (x < grid.x0 - 2 || x > right + 2 || y < grid.y0 - 2 || y > bottom + 2) continue;
        const width = thick * (1 - (along / length) * 0.8);
        dab(patch, x + 0.3, y + 0.7, width, dark[0], dark[1], dark[2], 0.2);
        dab(patch, x, y, width, pale[0], pale[1], pale[2], 0.55);
      }
    }
  }
}

/**
 * Soil: clods and crumbs, drier and damper in patches and damper deeper down, with stones in it lit from the upper
 * left, and, if asked for, thin roots.
 */
export function soil(options: { stones: number; stoneSize: number; roots: boolean }): Painter {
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
      heights[at] = heights[at] * 0.35 + stone[at] * options.stoneSize * 0.07 * (1 + bits(id, 16));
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
          color = mix(pebble, kind < 0.3 ? base : [120, 112, 104], kind < 0.3 ? 0.5 : kind * 0.5);
          tone = (0.72 + bits(id, 4) * 0.4) * (0.5 + 0.5 * smooth(0, 0.7, stone[at])) * (1 + crumbs[at] * 0.12);
        }
        tone *= grain(patch, at, i, j, stone[at] > 0 ? 0.05 : 0.09);
        r[at] = lit(color[0] * tone, light[at]);
        g[at] = lit(color[1] * tone, light[at]);
        b[at] = lit(color[2] * tone, light[at]);
      }
    }
    if (options.roots) roots(patch, base);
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
 * Gravel: round stones packed against each other, large ones on a bed of small ones, each of its own shade of the
 * colour, greyer or browner, speckled, and dark in the gaps between them.
 */
export function gravel(options: { size: number }): Painter {
  return (patch, base) => {
    const { grid, seed, r, g, b } = patch;
    const bendX = layers(grid, 14, seed + 1, { octaves: 2 });
    const bendY = layers(grid, 14, seed + 2, { octaves: 2 });
    for (let at = 0; at < bendX.length; at++) {
      bendX[at] *= 1.6;
      bendY[at] *= 1.6;
    }
    const large = cells(grid, options.size, seed + 3, bendX, bendY, 3);
    const small = cells(grid, options.size * 0.42, seed + 4, bendX, bendY, 3);
    const speckle = layers(grid, 2.2, seed + 5, { octaves: 2 });
    const bed = layers(grid, 60, seed + 6, { octaves: 3 });
    const heights = new Float32Array(bendX.length);
    const top = new Uint8Array(bendX.length);
    for (let at = 0; at < heights.length; at++) {
      // A large stone is a dome over the middle of its cell; the small ones show in the gaps between them
      const round = stoneAt(large, at, 0.03 + bed[at] * 0.03, 0.4 + bits(large.id[at], 8) * 0.2);
      const pebble = stoneAt(small, at, 0.02, 0.5);
      const high = round > 0 ? (0.25 + Math.sqrt(round * (2 - round))) * options.size * 0.3 : 0;
      const low = Math.sqrt(pebble * (2 - pebble)) * options.size * 0.13;
      top[at] = high > low ? 1 : 0;
      heights[at] = Math.max(high, low);
    }
    const light = lightOn(grid, heights, 0.55);
    const shades: Rgb[] = [
      base,
      mix(base, [250, 246, 236], 0.4),
      mix(grey(base), [150, 150, 150], 0.5),
      mix(base, [150, 110, 84], 0.45),
      mix(grey(base), [84, 84, 90], 0.6),
      mix(base, [198, 170, 132], 0.5)
    ];
    for (let j = 0; j < grid.rows; j++) {
      for (let i = 0; i < grid.cols; i++) {
        const at = j * grid.cols + i;
        const of = top[at] ? large : small;
        const id = of.id[at];
        const color = shades[Math.floor(bits(id, 16) * 5.99)];
        // Dark where the stones meet, and the small ones lie deeper in the shade of the large
        const gap =
          0.45 + 0.55 * smooth(0, 0.5, stoneAt(of, at, top[at] ? 0.03 : 0.02, top[at] ? 0.4 + bits(id, 8) * 0.2 : 0.5));
        const tone =
          (0.82 + bits(id, 24) * 0.36) *
          gap *
          (top[at] ? 1 : 0.72) *
          (1 + speckle[at] * 0.1) *
          grain(patch, at, i, j, 0.05);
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
export function strata(options: {
  bed: number;
  joints: number;
  cross: number;
  rough: number;
  streaks?: number;
}): Painter {
  return (patch, base) => {
    const { grid, seed, r, g, b } = patch;
    const bend = layers(grid, 190, seed + 1, { octaves: 3 });
    const waver = layers(grid, 40, seed + 2, { octaves: 3 });
    const pits = layers(grid, 9, seed + 3, { octaves: 4, fold: "ridge", gain: 0.6 });
    const stain = layers(grid, 80, seed + 4, { octaves: 4 });
    const run = options.streaks ? layers(grid, 7, seed + 5, { octaves: 3, tall: 9 }) : null;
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
        if (run) tones[at] -= clamp01(run[at] * 1.6 - 0.15) * options.streaks!;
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
 * Dried, cracked clay: plates with bent edges that curl up a little, deep dark cracks between them and hairline
 * cracks across them, each plate of its own shade.
 */
export function crackedClay(options: { plate: number }): Painter {
  return (patch, base) => {
    const { grid, seed, r, g, b } = patch;
    const bendX = layers(grid, 20, seed + 1, { octaves: 3 });
    const bendY = layers(grid, 20, seed + 2, { octaves: 3 });
    for (let at = 0; at < bendX.length; at++) {
      bendX[at] *= 5;
      bendY[at] *= 5;
    }
    const plates = cells(grid, options.plate, seed + 3, bendX, bendY, 5);
    const hairs = cells(grid, options.plate * 0.31, seed + 4, bendX, bendY, 5);
    const wide = layers(grid, 50, seed + 5, { octaves: 2 });
    const dust = layers(grid, 5, seed + 6, { octaves: 3 });
    const stain = layers(grid, 120, seed + 7, { octaves: 3 });
    const heights = new Float32Array(bendX.length);
    const tones = new Float32Array(bendX.length);
    for (let at = 0; at < heights.length; at++) {
      // The edge of a plate in pixels of the field; the crack is wider in places
      const edge = plates.edge[at] * options.plate;
      const gap = 0.45 + clamp01(0.5 + wide[at]) * 0.9;
      const open = smooth(gap * 0.4, gap, edge);
      // A plate curls up towards its edge, and is dished in the middle
      const curl = smooth(0, options.plate * 0.3, edge);
      heights[at] = open * 2.6 + (1 - curl) * open * 1.3 + dust[at] * 0.35;
      const hair = hairs.edge[at] * options.plate * 0.31;
      const fine = bits(hairs.id[at], 0) < 0.5 ? smooth(0.05, 0.4, hair) : 1;
      heights[at] -= (1 - fine) * 0.5;
      const id = plates.id[at];
      tones[at] =
        (0.28 + 0.72 * open) *
        (0.9 + bits(id, 0) * 0.2) *
        (0.78 + 0.22 * fine) *
        (1 + dust[at] * 0.06 + stain[at] * 0.1);
    }
    const light = lightOn(grid, heights, 1);
    const pale = mix(base, [246, 232, 214], 0.35);
    for (let j = 0; j < grid.rows; j++) {
      for (let i = 0; i < grid.cols; i++) {
        const at = j * grid.cols + i;
        const color = mix(base, pale, bits(plates.id[at], 8) * 0.7);
        const tone = tones[at] * grain(patch, at, i, j, 0.05);
        r[at] = lit(color[0] * tone, light[at]);
        g[at] = lit(color[1] * tone, light[at]);
        b[at] = lit(color[2] * tone, light[at]);
      }
    }
  };
}

/**
 * The wall of a cave: massive rock, rugged with sharp crests and hollows, wet, so that it is darker where water
 * seeps over it and glints where a crest faces the light.
 */
export function caveWall(): Painter {
  return (patch, base) => {
    const { grid, seed, r, g, b } = patch;
    const crags = layers(grid, 44, seed + 1, { octaves: 6, fold: "ridge", gain: 0.55 });
    const bulges = layers(grid, 90, seed + 2, { octaves: 3 });
    const seeps = layers(grid, 60, seed + 3, { octaves: 4 });
    const heights = new Float32Array(crags.length);
    for (let at = 0; at < heights.length; at++) heights[at] = crags[at] * 9 + bulges[at] * 6;
    const light = lightOn(grid, heights, 0.8);
    const pale = mix(base, [240, 232, 214], 0.3);
    const dark = mix(base, [40, 44, 52], 0.35);
    for (let j = 0; j < grid.rows; j++) {
      for (let i = 0; i < grid.cols; i++) {
        const at = j * grid.cols + i;
        const wet = clamp01(seeps[at] * 1.8 + 0.2 - crags[at] * 0.5);
        const color = mix(mix(base, pale, clamp01(crags[at] * 0.9)), dark, wet * 0.6);
        const gloss = clamp01((light[at] - 1.25) * 2.5) * (0.4 + wet * 0.6);
        const tone = (1 + crags[at] * 0.22 - wet * 0.12) * grain(patch, at, i, j, 0.05);
        r[at] = lit(color[0] * tone, light[at]) + gloss * gloss * 60;
        g[at] = lit(color[1] * tone, light[at]) + gloss * gloss * 60;
        b[at] = lit(color[2] * tone, light[at]) + gloss * gloss * 60;
      }
    }
  };
}
