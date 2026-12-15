/**
 * The materials that grow (issue 305, materials.ts): grass of blades, moss of cushions, leaves, and lichen on stone.
 */
import {
  cells,
  clamp01,
  DIRECTIONS_X,
  DIRECTIONS_Y,
  hash01,
  hash32,
  layers,
  layersAt,
  lightOn,
  smooth
} from "./materialNoise";
import type { Rgb } from "./materialNoise";
import { dab, lit } from "./materials";
import type { Painter } from "./materials";

const mix = (a: Rgb, b: Rgb, part: number): Rgb => [
  a[0] + (b[0] - a[0]) * part,
  a[1] + (b[1] - a[1]) * part,
  a[2] + (b[2] - a[2]) * part
];

const bits = (id: number, shift: number) => ((id >>> shift) & 0xff) / 255;

export interface Grass {
  /** A blade grows in each square of this many pixels of the field. */
  room: number;
  /** How long the blades are, in pixels of the field: the shortest, and how much longer the longest. */
  short: number;
  long: number;
  /** How far the blades are combed aside by the wind, the same way over a wide patch. */
  combed: number;
  /** The colour the tips turn towards, and how far. */
  tip: Rgb;
  tipped: number;
  /** How many of the blades are dry: of the colour of straw. */
  dry: number;
}

/**
 * Grass: blades that grow close together, each dark at its root and lit towards its tip, thin, bent, and combed the
 * same way over a patch as the wind left them; longer and shorter in patches, some a little yellower and some
 * bluer, over dark ground. The blades are drawn from the top of the field down, so that the lower ones cover the
 * roots of those above them.
 */
export function grass(options: Grass): Painter {
  return (patch, base) => {
    const { grid, seed, r, g, b } = patch;
    const ground = layers(grid, 30, seed + 1, { octaves: 4 });
    for (let at = 0; at < ground.length; at++) {
      const tone = 0.42 + ground[at] * 0.12;
      r[at] = base[0] * tone;
      g[at] = base[1] * tone;
      b[at] = base[2] * tone * 0.9;
    }
    const { room } = options;
    const reach = options.short + options.long * 1.6 + 2;
    const right = grid.x0 + grid.cols * grid.step;
    const bottom = grid.y0 + grid.rows * grid.step;
    const straw: Rgb = [214, 196, 120];
    for (let cy = Math.floor((grid.y0 - 1) / room); cy * room < bottom + reach; cy++) {
      for (let cx = Math.floor((grid.x0 - reach) / room); cx * room < right + reach; cx++) {
        const roll = hash32(cx, cy, seed + 40);
        const x = (cx + (roll & 0xff) / 255) * room;
        const y = (cy + ((roll >>> 8) & 0xff) / 255) * room;
        // Longer where the patch is lush, and combed the way of the patch
        const lush = layersAt(x, y, 46, seed + 41, 2);
        const length = (options.short + (((roll >>> 16) & 0xff) / 255) * options.long) * (1 + lush * 0.7);
        const way = layersAt(x, y, 90, seed + 42, 2) * options.combed;
        const lean = way + ((roll >>> 24) / 255 - 0.5) * 0.7;
        const bend = way * 0.8 + (hash01(cx, cy, seed + 43) - 0.5) * 0.9;
        const shade = hash32(cx, cy, seed + 44);
        const tint = (shade & 0xff) / 255 - 0.5;
        const dry = ((shade >>> 8) & 0xff) / 255 < options.dry;
        // A blade that leans to the light is lit more
        const tone = (0.8 + (((shade >>> 16) & 0xff) / 255) * 0.4 + lush * 0.25) * (1 - (lean + bend) * 0.18);
        const of = dry ? mix(base, straw, 0.75) : base;
        const root: Rgb = [of[0] * 0.5 * tone + tint * 14, of[1] * 0.5 * tone, of[2] * 0.5 * tone - tint * 10];
        const high = mix(of, options.tip, options.tipped);
        const tip: Rgb = [high[0] * 1.12 * tone + tint * 26, high[1] * 1.12 * tone, high[2] * 1.12 * tone - tint * 16];
        const width = 0.32 + (shade >>> 24) / 255 / 4;
        // As many dots to a point of the grid whatever its step, so that a coarse picture is as light as a fine one
        const steps = Math.ceil(length / (grid.step * 0.7));
        for (let step = 0; step <= steps; step++) {
          const part = step / steps;
          const at = part * length;
          dab(
            patch,
            x + (lean + bend * part) * at,
            y - at * (1 - 0.2 * part * (bend < 0 ? -bend : bend)),
            width * (1 - part * 0.8),
            root[0] + (tip[0] - root[0]) * part,
            root[1] + (tip[1] - root[1]) * part,
            root[2] + (tip[2] - root[2]) * part,
            0.9
          );
        }
      }
    }
  };
}

/**
 * Moss: soft cushions close together, each made of small tufts, lumpy over what it grows on, lit from the upper
 * left and dark in the folds between the cushions, each a little yellower or bluer, with bright tips of new growth.
 */
export function moss(options: { cushion: number; tuft: number; lumps: number; dry?: number }): Painter {
  return (patch, base) => {
    const { grid, seed, r, g, b } = patch;
    const bendX = layers(grid, 16, seed + 1, { octaves: 3 });
    const bendY = layers(grid, 16, seed + 2, { octaves: 3 });
    for (let at = 0; at < bendX.length; at++) {
      bendX[at] *= 4;
      bendY[at] *= 4;
    }
    const cushions = cells(grid, options.cushion, seed + 3, bendX, bendY, 4);
    const tufts = cells(grid, options.tuft, seed + 4, bendX, bendY, 4);
    const lumps = layers(grid, 55, seed + 5, { octaves: 4 });
    const fuzz = layers(grid, 1.7, seed + 6, { octaves: 2 });
    const heights = new Float32Array(bendX.length);
    const tones = new Float32Array(bendX.length);
    for (let at = 0; at < heights.length; at++) {
      // A cushion is a soft mound over the middle of its cell, and each small tuft of it a knob
      const out = cushions.near[at] / 0.8;
      const mound = clamp01(1 - out * out);
      const far = tufts.near[at] / 0.62;
      const knob = clamp01(1 - far * far);
      const high = 0.5 + bits(cushions.id[at], 0) * 0.7;
      heights[at] =
        mound * options.cushion * 0.2 * high + knob * options.tuft * 0.3 + lumps[at] * options.lumps + fuzz[at] * 0.25;
      tones[at] =
        (0.66 + 0.34 * smooth(0, 0.7, mound)) *
        (0.74 + 0.34 * knob) *
        (0.92 + bits(cushions.id[at], 8) * 0.16) *
        (1 + lumps[at] * 0.2 + fuzz[at] * 0.1);
    }
    const light = lightOn(grid, heights, 0.85);
    const yellow = mix(base, [226, 220, 70], 0.4);
    const blue = mix(base, [30, 110, 80], 0.3);
    const dry = mix(base, [190, 170, 110], 0.6);
    for (let j = 0; j < grid.rows; j++) {
      for (let i = 0; i < grid.cols; i++) {
        const at = j * grid.cols + i;
        const hue = bits(cushions.id[at], 16) - 0.5 + lumps[at] * 0.5;
        let color = hue > 0 ? mix(base, yellow, clamp01(hue * 1.6)) : mix(base, blue, clamp01(-hue * 1.6));
        if (options.dry && bits(cushions.id[at], 24) < options.dry) color = mix(color, dry, 0.7);
        // Grains, and here and there the bright tip of a new shoot
        const roll = hash32(Math.round(grid.x0 / grid.step) + i, Math.round(grid.y0 / grid.step) + j, seed + 91);
        const tone = tones[at] * (1 + ((roll & 0xffff) / 65536 - 0.5) * 0.12) * (roll >>> 16 < 1600 ? 1.3 : 1);
        r[at] = lit(color[0] * tone, light[at]);
        g[at] = lit(color[1] * tone, light[at]);
        b[at] = lit(color[2] * tone, light[at]);
      }
    }
  };
}

/**
 * Leaves: small pointed leaves that overlap every way, as of a creeper or a low bush seen from the front. Each is
 * folded along its rib, with the half that faces the light brighter, and the leaves that lie deeper are darker. The
 * leaves are drawn from the deepest up.
 */
export function leaves(options: { room: number; size: number; slim: number; gloss: number }): Painter {
  return (patch, base) => {
    const { grid, seed, r, g, b } = patch;
    const dark = layers(grid, 24, seed + 1, { octaves: 3 });
    for (let at = 0; at < dark.length; at++) {
      const tone = 0.22 + dark[at] * 0.08;
      r[at] = base[0] * tone;
      g[at] = base[1] * tone;
      b[at] = base[2] * tone;
    }
    const { room, size } = options;
    const reach = size * 1.6;
    const right = grid.x0 + grid.cols * grid.step;
    const bottom = grid.y0 + grid.rows * grid.step;
    const yellow = mix(base, [214, 220, 60], 0.4);
    const blue = mix(base, [20, 100, 70], 0.35);
    const DEPTHS = 4;
    for (let depth = 0; depth < DEPTHS; depth++) {
      for (let cy = Math.floor((grid.y0 - reach) / room); cy * room < bottom + reach; cy++) {
        for (let cx = Math.floor((grid.x0 - reach) / room); cx * room < right + reach; cx++) {
          const roll = hash32(cx, cy, seed + 50);
          if ((roll & 3) !== depth) continue;
          const x = (cx + ((roll >>> 2) & 0xff) / 255) * room;
          const y = (cy + ((roll >>> 10) & 0xff) / 255) * room;
          const long = size * (0.7 + (((roll >>> 18) & 0xff) / 255) * 0.6);
          const wide = long * (options.slim + (roll >>> 26) / 63 / 5);
          // The way the leaf points: between two of the sixteen directions, more often down than up
          const shape = hash32(cx, cy, seed + 51);
          const way = shape & 15;
          const turn = ((shape >>> 4) & 0xff) / 255;
          let ax = DIRECTIONS_X[way] + (DIRECTIONS_X[(way + 1) & 15] - DIRECTIONS_X[way]) * turn;
          let ay = DIRECTIONS_Y[way] + (DIRECTIONS_Y[(way + 1) & 15] - DIRECTIONS_Y[way]) * turn + 0.5;
          const length = Math.sqrt(ax * ax + ay * ay) || 1;
          [ax, ay] = [ax / length, ay / length];
          const hue = ((shape >>> 12) & 0xff) / 255 - 0.5 + layersAt(x, y, 60, seed + 52, 2) * 0.6;
          const color = hue > 0 ? mix(base, yellow, clamp01(hue * 1.5)) : mix(base, blue, clamp01(-hue * 1.5));
          const tone =
            (0.5 + depth * 0.2 + (((shape >>> 20) & 0xff) / 255) * 0.25) *
            (1 + layersAt(x, y, 40, seed + 53, 2) * 0.25);
          // The side of the rib that faces the light from the upper left is the brighter one
          const facing = -ay * -0.48 + ax * -0.62;
          const from = {
            x: Math.floor((x - long - grid.x0) / grid.step),
            y: Math.floor((y - long - grid.y0) / grid.step)
          };
          const to = { x: Math.ceil((x + long - grid.x0) / grid.step), y: Math.ceil((y + long - grid.y0) / grid.step) };
          for (let j = Math.max(0, from.y); j <= Math.min(grid.rows - 1, to.y); j++) {
            for (let i = Math.max(0, from.x); i <= Math.min(grid.cols - 1, to.x); i++) {
              const [px, py] = [grid.x0 + i * grid.step - x, grid.y0 + j * grid.step - y];
              const along = (px * ax + py * ay) / long;
              if (along <= -1 || along >= 1) continue;
              const across = -px * ay + py * ax;
              // Pointed at the tip, round at the stem
              const half = wide * (1 - along * along) * (1 - along * 0.35);
              const inside = half - (across < 0 ? -across : across);
              if (inside <= -grid.step) continue;
              const cover = clamp01(inside / grid.step + 0.5);
              const side = across * facing > 0 ? 1.18 : 0.8;
              const rib = (across < 0 ? -across : across) < 0.22 ? 1.25 : 1;
              // Darker at the edge, where the next leaf shades it, and a sheen along the lit half
              const sheen =
                across * facing > 0
                  ? 1 + options.gloss * smooth(0.5, 0, (across < 0 ? -across : across) / half - 0.45)
                  : 1;
              const light = tone * side * rib * sheen * (0.72 + 0.28 * smooth(0, 0.5, inside / wide));
              const at = j * grid.cols + i;
              r[at] += (lit(color[0], light) - r[at]) * cover;
              g[at] += (lit(color[1], light) - g[at]) * cover;
              b[at] += (lit(color[2], light) - b[at]) * cover;
            }
          }
        }
      }
    }
  };
}

/**
 * Lichen on stone: crusts of lichen that grow outwards in round patches with raised, paler rims, cracked into small
 * scales, over stone that shows between them.
 */
export function lichen(): Painter {
  return (patch, base) => {
    const { grid, seed, r, g, b } = patch;
    const bendX = layers(grid, 18, seed + 1, { octaves: 3 });
    const bendY = layers(grid, 18, seed + 2, { octaves: 3 });
    for (let at = 0; at < bendX.length; at++) {
      bendX[at] *= 6;
      bendY[at] *= 6;
    }
    const crusts = cells(grid, 24, seed + 3, bendX, bendY, 6);
    const scales = cells(grid, 3.4, seed + 4, bendX, bendY, 6);
    const ragged = layers(grid, 12, seed + 5, { octaves: 4, gain: 0.6 });
    const stone = layers(grid, 22, seed + 6, { octaves: 5, fold: "ridge", gain: 0.55 });
    const stain = layers(grid, 90, seed + 7, { octaves: 3 });
    const heights = new Float32Array(bendX.length);
    const cover = new Float32Array(bendX.length);
    const tones = new Float32Array(bendX.length);
    for (let at = 0; at < heights.length; at++) {
      // A crust reaches from the middle of its cell nearly to its edge, with a ragged rim
      const size = 0.48 + bits(crusts.id[at], 0) * 0.3;
      const inside = size - crusts.near[at] + ragged[at] * 0.16;
      const on = smooth(0, 0.03, inside);
      // Rings as it grew, and a raised rim
      const rim = on * (1 - smooth(0.02, 0.1, inside));
      const ring = crusts.near[at] * 9 + ragged[at] * 0.6;
      const wave = ring - Math.floor(ring);
      const crack = smooth(0.02, 0.2, scales.edge[at]);
      cover[at] = on;
      heights[at] =
        stone[at] * 1.6 * (1 - on) + on * (1.2 + rim * 1.1 + crack * 0.7 + (wave < 0.5 ? wave : 1 - wave) * 0.5);
      tones[at] =
        on > 0.5
          ? (0.72 + 0.28 * crack) * (0.92 + rim * 0.25 + bits(scales.id[at], 0) * 0.14) * (1 + stain[at] * 0.1)
          : 1 + stone[at] * 0.25 + stain[at] * 0.15;
    }
    const light = lightOn(grid, heights, 0.9);
    const rock = mix([128, 126, 118], base, 0.22);
    const pale = mix(base, [236, 244, 200], 0.45);
    const deep = mix(base, [70, 130, 60], 0.4);
    for (let j = 0; j < grid.rows; j++) {
      for (let i = 0; i < grid.cols; i++) {
        const at = j * grid.cols + i;
        const kind = bits(crusts.id[at], 8);
        const crust = kind < 0.4 ? mix(base, pale, kind * 2) : kind > 0.75 ? mix(base, deep, (kind - 0.75) * 3) : base;
        const color = mix(rock, crust, cover[at]);
        const roll = hash32(Math.round(grid.x0 / grid.step) + i, Math.round(grid.y0 / grid.step) + j, seed + 91);
        const tone = tones[at] * (1 + ((roll & 0xffff) / 65536 - 0.5) * 0.12);
        r[at] = lit(color[0] * tone, light[at]);
        g[at] = lit(color[1] * tone, light[at]);
        b[at] = lit(color[2] * tone, light[at]);
      }
    }
  };
}
