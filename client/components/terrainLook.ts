/**
 * Looks of the ground a step more photorealistic (issue 275), while they are tried on the page #/terrain: the
 * original's colours and patterns, with light from the sky's side on the slopes, a darker band under the surface,
 * depth, a faint shadow in hollows and under overhangs, and, in some looks, a finer grain, small stones and grass of
 * many blades. All of it is drawn inside the outline of the dirt, so its edge stays as sharp as before.
 *
 * The picture of the ground comes from the place and the seed of the round, the same on every screen, and does not
 * move when the dirt is carved or falls. The light is read from the terrain each time the dirt changes.
 */
import type { Mountain, Sky } from "../../shared/protocol";
import type { Terrain } from "../../shared/sim/terrain";
import { DIRT_TEXTURES, dirtPalette, dirtShades } from "./dirtTexture";
import { MOUNTAIN_PALETTES, mountainLightSide, mountainShades } from "./mountainPicture";

/** The looks to choose from: the ground as now, and three steps of more of it. */
export type TerrainLook = "now" | "lit" | "grains" | "deep";

/** A kind of ground: one of the six flat colours of the original, or a scanned mountain. */
export type Ground = { color: string } | { mountain: Mountain };

/** A part of the field from a column on, with a ground of its own: so the page shows every ground side by side. */
export interface GroundStrip {
  from: number;
  ground: Ground;
  seed: number;
}

/** How strong each part of a look is. Zero leaves it out. */
interface Recipe {
  /** The light along the very top of the dirt, and on the faces turned to the light (and the shade of the others). */
  rim: number;
  slope: number;
  /** How dark the band under the surface is, and how deep it reaches, in pixels of the field. */
  band: number;
  bandDepth: number;
  /** How dark the dirt is at the bottom of the field, against the top of the land. */
  depth: number;
  /** How dark a hollow is at most (a deep narrow one), and the underside of dirt over air. */
  occlusion: number;
  underside: number;
  /** The finer picture: at the pixels of the field, not of the original. */
  fine: boolean;
  /** How much the colour wanders over larger patches and from pixel to pixel. */
  mottle: number;
  grain: number;
  /** Stones: one in how large a square of pixels, by chance, and how large at most (radius). */
  stoneCell: number;
  stoneChance: number;
  stoneSize: number;
  /** Faint layers in the dirt, lying flat. */
  strata: number;
}

const RECIPES: Record<Exclude<TerrainLook, "now">, Recipe> = {
  lit: {
    rim: 0,
    slope: 0.35,
    band: 0.16,
    bandDepth: 26,
    depth: 0.14,
    occlusion: 0.35,
    underside: 0.3,
    fine: false,
    mottle: 0,
    grain: 0,
    stoneCell: 0,
    stoneChance: 0,
    stoneSize: 0,
    strata: 0
  },
  grains: {
    rim: 0,
    slope: 0.4,
    band: 0.18,
    bandDepth: 30,
    depth: 0.16,
    occlusion: 0.4,
    underside: 0.35,
    fine: true,
    mottle: 0.07,
    grain: 0.05,
    stoneCell: 14,
    stoneChance: 0.28,
    stoneSize: 2.4,
    strata: 0
  },
  deep: {
    rim: 0,
    slope: 0.55,
    band: 0.26,
    bandDepth: 40,
    depth: 0.26,
    occlusion: 0.5,
    underside: 0.45,
    fine: true,
    mottle: 0.1,
    grain: 0.07,
    stoneCell: 16,
    stoneChance: 0.4,
    stoneSize: 3.6,
    strata: 0.05
  }
};

/**
 * The light of each sky: its colour and how strong it is. The skies of the day light the ground most; the night,
 * the storm and the cave little. Our own values.
 */
export const SKY_LIGHTS: Record<Sky, { color: [number, number, number]; strength: number }> = {
  plain: { color: [255, 248, 230], strength: 1 },
  shaded: { color: [235, 240, 255], strength: 1 },
  sunset: { color: [255, 200, 140], strength: 0.9 },
  storm: { color: [190, 200, 235], strength: 0.5 },
  stars: { color: [170, 190, 255], strength: 0.45 },
  black: { color: [200, 200, 215], strength: 0.3 },
  cavern: { color: [255, 215, 170], strength: 0.4 }
};

/** How far the light leans from straight above, towards its side: our own value. */
const LIGHT_LEAN = (50 * Math.PI) / 180;
/** How far to each side a hollow is looked at for the walls that shade it, and how near air lights the dirt. */
const HOLLOW_REACH = 60;
const NEAR_REACH = 32;
/** How much of the light is added to the dirt where it is the strongest: the rest would wash the colour out. */
const LIGHT_ADDED = 0.55;
/** How many pixels of the field each way a pixel of the layers of light and shade is: one of the original. */
const RELIEF_PIXEL = 2;

/** A number from 0 to 1 that looks random, for a point and a seed. */
function hash(x: number, y: number, seed: number) {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(seed, 0x61c88647);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth noise from 0 to 1 over cells of a size, for a point and a seed. */
function smoothNoise(x: number, y: number, cell: number, seed: number) {
  const [fx, fy] = [x / cell, y / cell];
  const [ix, iy] = [Math.floor(fx), Math.floor(fy)];
  const [u, v] = [fx - ix, fy - iy];
  const [su, sv] = [u * u * (3 - 2 * u), v * v * (3 - 2 * v)];
  const top = hash(ix, iy, seed) + (hash(ix + 1, iy, seed) - hash(ix, iy, seed)) * su;
  const bottom = hash(ix, iy + 1, seed) + (hash(ix + 1, iy + 1, seed) - hash(ix, iy + 1, seed)) * su;
  return top + (bottom - top) * sv;
}

const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];

/** The side the light comes from for a ground and a seed: that of the picture of a mountain, else from the left. */
export function lightSide(ground: Ground, seed: number) {
  return "mountain" in ground ? mountainLightSide(seed) : -1;
}

/**
 * Paints a ground into the pixels of a picture of the whole field (a pixel of it to one of the field), in the columns
 * from `from` to `to`. Each pixel comes from its place and the seed alone.
 */
function paintGround(image: ImageData, ground: Ground, seed: number, from: number, to: number, look: TerrainLook) {
  const { width, height, data } = image;
  const recipe = look === "now" ? null : RECIPES[look];
  const fine = !!recipe?.fine;
  const [columns, rows] = [Math.ceil(to / 2), Math.ceil(height / 2)];
  const mountain = "mountain" in ground ? ground.mountain : null;
  const color = mountain ? "" : (ground as { color: string }).color;
  const palette = mountain ? MOUNTAIN_PALETTES[mountain].map(rgb) : dirtPalette(color);
  const grass = !mountain && DIRT_TEXTURES[color] === "blades";
  // The pattern of the original's pixels, two of the field each way: the dither of a fine look is at the field's
  const shades = mountain
    ? mountainShades(mountain, seed, columns, rows)
    : fine
      ? dirtShades(color, seed, width, height)
      : dirtShades(color, seed, columns, rows);
  for (let y = 0; y < height; y++) {
    for (let x = from; x < to; x++) {
      let shade: number;
      if (mountain || !fine) shade = shades[(y >> 1) * columns + (x >> 1)];
      // Grass is drawn blade by blade below; the dither of a fine look is at the pixels of the field
      else shade = grass ? 0 : shades[y * width + x];
      const [r, g, b] = palette[shade];
      let tone = 1;
      if (recipe && recipe.fine) {
        // The colour wanders over patches and from pixel to pixel, less on a mountain, whose picture has its own
        const mottle = mountain ? recipe.mottle / 2 : recipe.mottle;
        tone +=
          mottle * ((smoothNoise(x, y, 28, seed + 11) - 0.5) * 1.4 + (smoothNoise(x, y, 7, seed + 12) - 0.5) * 0.8);
        tone += (hash(x, y, seed + 13) - 0.5) * 2 * recipe.grain;
        if (recipe.strata && !mountain) {
          // Faint layers, a little bent
          const layer = Math.floor((y + (smoothNoise(x, 0, 90, seed + 14) - 0.5) * 30) / 9);
          tone += (hash(layer, 3, seed + 15) - 0.5) * 2 * recipe.strata;
        }
      }
      const at = (y * width + x) * 4;
      data[at] = r * tone;
      data[at + 1] = g * tone;
      data[at + 2] = b * tone;
      data[at + 3] = 255;
    }
  }
  if (!recipe?.fine) return;
  if (grass) paintGrass(image, palette, seed, from, to, look === "deep");
  if (!mountain && recipe.stoneCell) paintStones(image, recipe, palette, seed, from, to, lightSide(ground, seed));
}

/**
 * Grass of many blades: 1 to 6 pixels of the field long, in shades between five and three sixths of the green and
 * some with a tip of the other green, some leaning. Each column has places for blades, shifted by chance so that
 * neighbouring columns do not line up.
 */
function paintGrass(
  image: ImageData,
  palette: [number, number, number][],
  seed: number,
  from: number,
  to: number,
  dense: boolean
) {
  const { width, height, data } = image;
  const ROOM = 7;
  const chance = dense ? 0.55 : 0.42;
  const put = (x: number, y: number, color: [number, number, number], mix: number) => {
    if (x < from || x >= to || y < 0 || y >= height) return;
    const at = (y * width + x) * 4;
    for (let k = 0; k < 3; k++) data[at + k] = data[at + k] * (1 - mix) + color[k] * mix;
  };
  const [base, accent] = [palette[0], palette[1]];
  for (let x = from - 2; x < to + 2; x++) {
    const shift = Math.floor(hash(x, 7, seed + 4) * ROOM);
    for (let room = -1; room * ROOM < height; room++) {
      const roll = hash(x, room, seed + 5);
      if (roll >= chance) continue;
      const length = 1 + Math.floor((roll / chance) * 6);
      const start = room * ROOM - shift + Math.floor(hash(x, room, seed + 6) * (ROOM - 1));
      const darkness = 1 / 6 + hash(x, room, seed + 8) * (2 / 6);
      const dark = base.map((value) => value * (1 - darkness)) as [number, number, number];
      const lean = hash(x, room, seed + 9) < 0.3 ? (hash(x, room, seed + 10) < 0.5 ? -1 : 1) : 0;
      const tipped = hash(x, room, seed + 7) < 0.3;
      for (let along = 0; along < length; along++) {
        // The tip is at the top; a leaning blade bends over at its upper half
        const bend = lean !== 0 && along < length / 2 ? lean : 0;
        put(x + bend, start + along, along === 0 && tipped && length > 1 ? accent : dark, 0.85);
      }
    }
  }
}

/**
 * Small stones in the dirt, by chance one in a square of pixels: round, a little wider than tall, of a shade of the
 * dirt or its other colour, lit on the side of the light and with a dark rim on the other.
 */
function paintStones(
  image: ImageData,
  recipe: Recipe,
  palette: [number, number, number][],
  seed: number,
  from: number,
  to: number,
  side: number
) {
  const { width, height, data } = image;
  const cell = recipe.stoneCell;
  for (let cx = Math.floor(from / cell); cx * cell < to; cx++) {
    for (let cy = 0; cy * cell < height; cy++) {
      if (hash(cx, cy, seed + 20) >= recipe.stoneChance) continue;
      const radius = 0.9 + hash(cx, cy, seed + 21) * (recipe.stoneSize - 0.9);
      const [rx, ry] = [radius * 1.25, radius];
      const middle = [
        cx * cell + rx + hash(cx, cy, seed + 22) * (cell - 2 * rx),
        cy * cell + ry + hash(cx, cy, seed + 23) * (cell - 2 * ry)
      ];
      const of = palette[hash(cx, cy, seed + 24) < 0.5 ? 1 : 2];
      const tone = 0.85 + hash(cx, cy, seed + 25) * 0.3;
      for (let y = Math.floor(middle[1] - ry - 1); y <= middle[1] + ry + 1; y++) {
        for (let x = Math.floor(middle[0] - rx - 1); x <= middle[0] + rx + 1; x++) {
          if (x < from || x >= to || y < 0 || y >= height) continue;
          const [u, v] = [(x + 0.5 - middle[0]) / rx, (y + 0.5 - middle[1]) / ry];
          const inside = u * u + v * v;
          const at = (y * width + x) * 4;
          if (inside > 1.6) continue;
          if (inside > 1) {
            // A soft dark rim away from the light, where the stone sits in the dirt
            if (v > 0 || u * side < 0) for (let k = 0; k < 3; k++) data[at + k] *= 0.82;
            continue;
          }
          // Lit on the side of the light and on its top, darker below
          const lit = 1 + 0.22 * (-v * 0.8 + u * side * 0.6) * (1 - inside * 0.3);
          for (let k = 0; k < 3; k++) data[at + k] = of[k] * tone * lit;
        }
      }
    }
  }
}

/** The pictures that were painted, by their grounds, look and size: painted once for a round. */
const pictures = new Map<string, HTMLCanvasElement>();

/**
 * The picture of the ground of the whole field, a pixel of it to one of the field, or null where it cannot be drawn:
 * the strips of grounds side by side, each from its column on.
 */
export function groundPicture(strips: GroundStrip[], width: number, height: number, look: TerrainLook) {
  if (typeof document === "undefined") return null;
  const key = `${JSON.stringify(strips)} ${width} ${height} ${look}`;
  const made = pictures.get(key);
  if (made) return made;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const image = context.createImageData(width, height);
  strips.forEach((strip, i) =>
    paintGround(image, strip.ground, strip.seed, strip.from, strips[i + 1]?.from ?? width, look)
  );
  context.putImageData(image, 0, 0);
  if (pictures.size > 12) pictures.delete(pictures.keys().next().value!);
  pictures.set(key, canvas);
  return canvas;
}

/**
 * The shade of a pixel of burnt dirt in a look, from 1, the darkest, to 5, the lightest, or 0 when it is left as it
 * was, by how deep it lies under the top of its mark. The look of now is the original's speckle (burntShade in
 * Field.tsx); the others char the dirt in patches at the pixels of the field: darkest and most at the surface, as
 * measured, and less deeper in.
 */
export function burntShadeIn(
  look: TerrainLook,
  x: number,
  y: number,
  depth: number,
  now: (x: number, y: number) => number
) {
  if (look === "now" || look === "lit") return now(x, y);
  const patch = smoothNoise(x, y, 5, 31);
  const speck = hash(x, y, 32);
  const value = patch * 0.6 + speck * 0.4;
  // Nearly all at the surface, half at the deepest of a mark
  const left = 0.95 - Math.min(1, depth / 6) * 0.45;
  if (value >= left) return 0;
  // Darkest at the surface, as the char of the original is, and lighter deeper in
  return Math.min(5, 1 + Math.floor((value / left) * 2 + depth / 4));
}

/**
 * The layers of shade and of light over the dirt, at the pixels of the field: kept and drawn into again. The shade
 * darkens the dirt; the light is added to it, which keeps its hue where a mix with the light would grey it.
 */
let layers: {
  shade: HTMLCanvasElement;
  light: HTMLCanvasElement;
  shadeImage: ImageData;
  lightImage: ImageData;
} | null = null;

/**
 * Draws the light and the shade of a look over the dirt, inside the outline that the context is clipped to: light
 * along the top and on faces turned to it, shade on the faces turned away, a darker band under the surface, a faint
 * shadow in hollows and under overhangs and on the underside of dirt over air, and darker dirt deeper down.
 */
export function drawRelief(
  context: CanvasRenderingContext2D,
  fieldTerrain: Terrain,
  size: { width: number; height: number },
  layout: { scale: number; left: number; top: number },
  look: TerrainLook,
  sky: Sky,
  side: number
) {
  if (look === "now" || typeof document === "undefined") return;
  const recipe = RECIPES[look];
  // The light and the shade are soft, and drawn smoothed: they are worked out at the pixels of the original, a
  // quarter as many as of the field, which keeps the redraw after a crater quick on a phone
  const S = RELIEF_PIXEL;
  const [width, height] = [Math.ceil(size.width / S), Math.ceil(size.height / S)];
  const terrain: Terrain = [];
  for (let x = 0; x < width; x++) {
    const column: number[] = [];
    const whole = fieldTerrain[x * S] ?? [];
    for (let i = 0; i + 1 < whole.length; i += 2) {
      const top = Math.round(whole[i] / S);
      const bottom = whole[i + 1] >= size.height ? height : Math.round(whole[i + 1] / S);
      if (top < bottom) column.push(top, bottom);
    }
    terrain.push(column);
  }
  if (!layers || layers.shade.width !== width || layers.shade.height !== height) {
    const [shade, light] = [0, 1].map(() => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      return canvas;
    });
    const made = shade.getContext("2d");
    if (!made) return;
    layers = {
      shade,
      light,
      shadeImage: made.createImageData(width, height),
      lightImage: made.createImageData(width, height)
    };
  }
  const { shade, shadeImage, lightImage } = layers;
  const [shadeData, lightData] = [shadeImage.data, lightImage.data];
  shadeData.fill(0);
  lightData.fill(0);
  const light = SKY_LIGHTS[sky] ?? SKY_LIGHTS.plain;
  const strength = light.strength;
  // The lowest that the shade of the slopes goes at night: the faces away from a dim light are dim too
  const shadeStrength = 0.5 + 0.5 * strength;
  const [lx, ly] = [side * Math.sin(LIGHT_LEAN), -Math.cos(LIGHT_LEAN)];

  // The top of the land of each column, under the ceiling of a cave: for the hollows
  const land = new Float32Array(width);
  terrain.forEach((column, x) => {
    const i = column[0] === 0 && column.length > 2 ? 2 : 0;
    land[x] = column.length > i ? column[i] : height;
  });
  const occlusionAt = (x: number) => {
    const here = land[x];
    let [left, right] = [0, 0];
    for (let d = 1; d <= HOLLOW_REACH / S; d++) {
      if (x - d >= 0) left = Math.max(left, (here - land[x - d]) / d);
      if (x + d < width) right = Math.max(right, (here - land[x + d]) / d);
    }
    return (Math.atan(left) + Math.atan(right)) / Math.PI;
  };
  // How deep the land lies at most a reach to each side of a column: deeper than that no wall of air is near
  const reach = Math.ceil(Math.max(recipe.bandDepth, NEAR_REACH) / S);
  const deepest = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    let most = 0;
    for (let c = Math.max(0, x - reach); c <= Math.min(width - 1, x + reach); c++) most = Math.max(most, land[c]);
    deepest[x] = most;
  }

  // How far a row of a column is from the air in that column, up or down (the sign tells which), 0 in the air, and
  // Infinity beside the field, where the dirt is taken to go on. The top and the bottom of the field are not air.
  const vertical = (c: number, y: number) => {
    if (c < 0 || c >= width) return Infinity;
    const column = terrain[c];
    for (let i = 0; i + 1 < column.length; i += 2) {
      if (y < column[i]) return 0;
      if (y < column[i + 1]) {
        const up = column[i] > 0 ? y - column[i] + 1 : Infinity;
        const down = column[i + 1] < height ? column[i + 1] - y : Infinity;
        return up <= down ? -up : down;
      }
    }
    return 0;
  };

  // Darkens a pixel of the dirt and adds light to it
  const [cr, cg, cb] = light.color;
  const add = (x: number, y: number, dark: number, lit: number) => {
    const at = (y * width + x) * 4;
    shadeData[at + 3] = Math.min(1, dark) * 255;
    if (lit <= 0) return;
    lightData[at] = cr;
    lightData[at + 1] = cg;
    lightData[at + 2] = cb;
    lightData[at + 3] = Math.min(1, lit * LIGHT_ADDED) * 255;
  };

  const flat = -ly;
  terrain.forEach((column, x) => {
    for (let i = 0; i + 1 < column.length; i += 2) {
      const [top, bottom] = [column[i], column[i + 1]];
      // A hollow is darker, and so is the top of dirt under other dirt
      const ground = i === 0 || (column[0] === 0 && i === 2);
      let hollow = ground ? occlusionAt(x) * 2 : 0;
      if (i > 0 && column[i - 1] > 0) hollow = Math.max(hollow, 1 - ((top - column[i - 1]) * S) / 80);
      const occlusion = recipe.occlusion * Math.min(1, hollow);
      // The rows near enough to air: under the top, beside the walls of the land near, and over the bottom
      const last = Math.min(bottom, Math.max(top + reach, ground ? deepest[x] + reach : 0));
      // The top of the field is no surface: a ceiling is only lit from below
      const rows: [number, number][] = top > 0 ? [[top, last]] : [];
      if (bottom < height) rows.push([Math.max(top > 0 ? last : top, bottom - reach), bottom]);
      for (const [from, to] of rows) {
        for (let y = Math.max(0, from); y < to; y++) {
          // The nearest air, and the way to it, which is the way the surface faces
          const here = vertical(x, y);
          let best = Math.abs(here);
          let nx = 0;
          let ny = Math.sign(here);
          for (let dx = 1; dx < best && dx <= reach; dx++) {
            const left = vertical(x - dx, y);
            const right = vertical(x + dx, y);
            const v = Math.abs(left) < Math.abs(right) ? left : right;
            const d = Math.sqrt(dx * dx + v * v);
            if (d < best) {
              best = d;
              nx = v === left ? -dx : dx;
              ny = v;
            }
          }
          if (best > reach || best === 0) continue;
          const length = Math.sqrt(nx * nx + ny * ny) || 1;
          nx /= length;
          ny /= length;
          // How deep under the surface, in pixels of the field
          const d = (best - 1) * S;
          const near = Math.exp(-d / 10);
          const facing = nx * lx + ny * ly;
          const turn = facing - flat;
          const rimAt = d < 1.5 ? 1 : Math.max(0, 1 - (d - 1.5) / 2.5);
          const bandAt =
            d < 1
              ? 0
              : d < 6
                ? (d - 1) / 5
                : Math.max(0, 1 - (d - 6) / Math.max(1, recipe.bandDepth - 6)) * 0.85 + 0.15;
          const lit =
            recipe.rim * strength * Math.max(0, facing) * rimAt +
            (turn > 0 ? recipe.slope * strength * turn * 1.5 * Math.min(1, d / 3) * Math.exp(-d / 24) : 0);
          const dark =
            recipe.band * bandAt * (d < recipe.bandDepth ? 1 : 0) +
            (turn < 0 ? recipe.slope * shadeStrength * Math.min(1, -turn) * 0.8 * near : 0) +
            occlusion * near +
            (ny > 0 ? recipe.underside * ny * Math.exp(-d / 6) : 0);
          add(x, y, dark, lit);
        }
      }
    }
  });

  const own = shade.getContext("2d")!;
  own.putImageData(shadeImage, 0, 0);
  layers.light.getContext("2d")!.putImageData(lightImage, 0, 0);
  // Darker deeper down, from the top of the land to the bottom of the field
  let highest = height;
  for (let x = 0; x < width; x++) highest = Math.min(highest, land[x]);
  const gradient = own.createLinearGradient(0, highest, 0, height);
  gradient.addColorStop(0, "rgba(0, 0, 0, 0)");
  gradient.addColorStop(1, `rgba(0, 0, 0, ${recipe.depth})`);
  own.fillStyle = gradient;
  own.fillRect(0, highest, width, height - highest);

  context.save();
  context.imageSmoothingEnabled = true;
  const place = [layout.left, layout.top, width * S * layout.scale, height * S * layout.scale] as const;
  context.drawImage(shade, ...place);
  context.globalCompositeOperation = "lighter";
  context.drawImage(layers.light, ...place);
  context.restore();
}
