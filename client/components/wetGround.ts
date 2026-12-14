/**
 * The wet ground of a storm (issue 274), our own: in the rain the top of the dirt gets a thin wet layer, a pixel of
 * the original deep, that grows in a shower, is wetter in a heavier rain and dries slowly after it. It is only drawn:
 * no water collects, and the dirt, the tanks and the shots are as before. How wet the ground is comes from the
 * showers (storm.ts), which come from the seed of the round and the clock, so every screen sees the same; where it is
 * wet is read from the terrain on every frame, so it follows new craters, falling dirt and digging.
 */
import type { FieldState } from "../../shared/protocol";
import { ORIGINAL_SCALE } from "../../shared/sim/shots";
import type { Terrain } from "../../shared/sim/terrain";
import type { SpeckLook } from "./wetSpecks";

/** How wet the ground gets in a light, a medium and a heavy shower, from 0 to 1, by the strength of the rain. */
export const WET_LIGHT = 0.45;
export const WET_HEAVY = 1;
/** How fast the ground gets wet in the rain and dries after it: about two thirds of the way in this many seconds. */
export const WETTING = 8;
export const DRYING = 45;
/** How far back the clock is followed to tell how wet the ground is, and in steps of how many seconds. */
const MEMORY = 4 * DRYING;
const STEP = 1;

/** How much rain falls at a time and how hard, as the showers of storm.ts give them. */
export type RainAt = (time: number) => { level: number; strength: number };

/**
 * What wetness last followed the rain to, kept between frames: key names the rain (the seed of the round, or a trial
 * of it), and what was followed is used again while the key and the whole step of the clock stay the same.
 */
export interface WetMemo {
  key: string;
  of?: string;
  last?: number;
  wet?: number;
}

/** How wet the rain at a moment would make the ground, from 0 to 1. */
export const wetTarget = ({ level, strength }: { level: number; strength: number }) =>
  level * (WET_LIGHT + ((WET_HEAVY - WET_LIGHT) * Math.min(2, Math.max(0, strength))) / 2);

/**
 * How wet the ground is at a time (milliseconds), from 0 to 1: the rain of the last few minutes followed in steps of
 * a second, at the same points of the clock on every screen, getting wetter quickly towards how wet the rain makes it
 * and drying slowly when the rain eases.
 */
export function wetness(rainAt: RainAt, time: number, memo?: WetMemo) {
  const seconds = time / 1000;
  const last = Math.floor(seconds / STEP) * STEP;
  const towards = (wet: number, target: number, span: number) =>
    wet + (target - wet) * (1 - Math.exp(-span / (target > wet ? WETTING : DRYING)));
  // The minutes of rain before the last whole step are followed once for each step, not on every frame
  let wet = memo && memo.last === last && memo.key === memo.of ? (memo.wet ?? NaN) : NaN;
  if (Number.isNaN(wet)) {
    wet = 0;
    for (let at = last - MEMORY; at < last; at += STEP) wet = towards(wet, wetTarget(rainAt(at * 1000)), STEP);
    if (memo) Object.assign(memo, { of: memo.key, last, wet });
  }
  // The part of a step since the last whole one, so that it changes smoothly from a frame to the next
  return towards(wet, wetTarget(rainAt(last * 1000)), seconds - last);
}

/** How the wet layer looks, while its looks are tried on the page #/storm. */
export type WetLook = "none" | "dark" | "sheen" | "sky" | "soak" | "glint" | SpeckLook;

/** Whether a look is one of blue specks (wetSpecks.ts) rather than a wet band. */
export const isSpeckLook = (look: WetLook): look is SpeckLook =>
  look === "specks" || look === "deep" || look === "soaked";

/** The heights of the top of a piece of dirt at the edges of its column, as the dirt is drawn (Field.tsx). */
export type Surface = (terrain: Terrain, x: number, top: number, bottom: number) => [number, number];

/**
 * The outline of the wet layer: a band a pixel of the original deep under the top of the dirt of each column, as
 * smoothed as the dirt is drawn, and no deeper than the dirt. Only the top of the dirt is wet, where the rain falls:
 * not under an overhang. Columns side by side are one shape, so that no seam shows between them.
 */
function wetOutline(context: Path2D, terrain: Terrain, height: number, surface: Surface, depth: number) {
  let lower: [number, number][] = [];
  const close = () => {
    for (let i = lower.length - 1; i >= 0; i--) context.lineTo(lower[i][0], lower[i][1]);
    context.closePath();
    lower = [];
  };
  terrain.forEach((column, x) => {
    if (column.length < 2 || column[0] >= height) {
      if (lower.length > 0) close();
      return;
    }
    const [top, bottom] = [column[0], column[1]];
    const [left, right] = surface(terrain, x, top, bottom);
    if (lower.length === 0) context.moveTo(x, left);
    else context.lineTo(x, left);
    context.lineTo(x + 1, right);
    lower.push([x, Math.min(bottom, left + depth)], [x + 1, Math.min(bottom, right + depth)]);
  });
  if (lower.length > 0) close();
}

/** The top edge of the wet layer alone, for its sheen. */
function sheenLine(context: Path2D, terrain: Terrain, height: number, surface: Surface) {
  let drawing = false;
  terrain.forEach((column, x) => {
    if (column.length < 2 || column[0] >= height) {
      drawing = false;
      return;
    }
    const [left, right] = surface(terrain, x, column[0], column[1]);
    if (drawing) context.lineTo(x, left);
    else context.moveTo(x, left);
    context.lineTo(x + 1, right);
    drawing = true;
  });
}

/**
 * How dark the wettest layer is (the black over it: wet dirt is about this much darker, on every colour of dirt
 * alike), how dark the blue of the sky in it (look C), and how strong the light of its sheen: our own values, tried
 * on the six dirt colours and the three mountains.
 */
const WET_DARK = 0.38;
const WET_SKY = 0.48;
const WET_SHEEN = 0.4;

/**
 * Where water would stand in puddles: runs of the surface at least PUDDLE_WIDTH pixels of the field wide whose top
 * does not change by more than half a pixel from a column to the next, as on a flat spot or the bottom of a crater.
 * The line is half a pixel of the original down, inside the dirt.
 */
const PUDDLE_WIDTH = 6;

function puddleLines(context: Path2D, terrain: Terrain, height: number) {
  let from = -1;
  const end = (to: number) => {
    if (from >= 0 && to - from >= PUDDLE_WIDTH) {
      const y = terrain[from][0] + ORIGINAL_SCALE / 2;
      context.moveTo(from + 1, y);
      context.lineTo(to - 1, y);
    }
    from = -1;
  };
  terrain.forEach((column, x) => {
    if (column.length < 2 || column[0] >= height) return end(x);
    if (from >= 0 && Math.abs(column[0] - terrain[x - 1][0]) > 0.5) end(x);
    if (from < 0) from = x;
  });
  end(terrain.length);
}

/**
 * The shapes of the wet layer of a depth (in pixels of the field), of its sheen and of its puddles, made once for
 * each terrain: the terrain is new when the dirt changes.
 */
const shapes = new WeakMap<Terrain, Map<number, { band: Path2D; sheen: Path2D; puddles: Path2D }>>();

function shapesOf(terrain: Terrain, height: number, surface: Surface, depth = ORIGINAL_SCALE) {
  const ofTerrain = shapes.get(terrain) ?? new Map();
  shapes.set(terrain, ofTerrain);
  const made = ofTerrain.get(depth);
  if (made) return made;
  const [band, sheen, puddles] = [new Path2D(), new Path2D(), new Path2D()];
  wetOutline(band, terrain, height, surface, depth);
  sheenLine(sheen, terrain, height, surface);
  puddleLines(puddles, terrain, height);
  const shape = { band, sheen, puddles };
  ofTerrain.set(depth, shape);
  return shape;
}

/** The outline of the wet band of a terrain, `depth` pixels of the original deep, made once for it. */
export const wetBand = (terrain: Terrain, height: number, surface: Surface, depth = 1) =>
  shapesOf(terrain, height, surface, depth * ORIGINAL_SCALE).band;

/** How many steps the soaked band (looks G and H) fades in towards the dirt under it. */
const SOAK_STEPS = 4;

/**
 * Draws the wet layer on the top of the dirt, in pixels of the field, as wet as `wet` (0 to 1): darker, as wet dirt
 * is, and with sheen, a faint pale line of light in it, or sky, the dark of it tinted by the blue of the sky that it
 * mirrors; soak fades from dark on the top into the dirt under it, and glint adds the light of the sky in puddles on
 * flat spots and in the bottoms of craters. depth is how deep the band is in pixels of the original, and strength
 * how much darker and brighter than the faintest it is drawn. pixel is a pixel of the screen in pixels of the field.
 */
export function drawWetGround(
  context: CanvasRenderingContext2D,
  field: Pick<FieldState, "terrain" | "height">,
  wet: number,
  look: WetLook,
  pixel: number,
  surface: Surface,
  depth = 1,
  strength = 1
) {
  if (look === "none" || isSpeckLook(look) || wet <= 0.01 || typeof Path2D === "undefined") return;
  const deep = depth * ORIGINAL_SCALE;
  const { band, sheen, puddles } = shapesOf(field.terrain, field.height, surface, deep);
  const dark = Math.min(0.85, WET_DARK * strength) * wet;
  context.save();
  if (look === "soak" || look === "glint") {
    // Bands from thin to the whole depth over each other: the top is under all of them and darkest
    for (let step = 1; step <= SOAK_STEPS; step++) {
      const { band } = shapesOf(field.terrain, field.height, surface, (deep * step) / SOAK_STEPS);
      context.fillStyle = `rgba(0, 0, 0, ${1 - Math.pow(1 - dark, 1 / SOAK_STEPS)})`;
      context.fill(band);
    }
    if (look === "glint") {
      context.strokeStyle = `rgba(150, 175, 255, ${Math.min(0.9, 0.55 * strength) * wet})`;
      context.lineWidth = Math.max(pixel, ORIGINAL_SCALE / 2);
      context.lineCap = "round";
      context.stroke(puddles);
    }
    context.restore();
    return;
  }
  context.fillStyle =
    look === "sky" ? `rgba(8, 8, 70, ${Math.min(0.9, WET_SKY * strength) * wet})` : `rgba(0, 0, 0, ${dark})`;
  context.fill(band);
  if (look !== "dark") {
    // In the middle of the band, at least a pixel of the screen down: on its very top the line would melt into the
    // soft edge between the dirt and the dark sky, and read as an outline more than as wet gloss
    context.translate(0, Math.max(pixel, Math.min(deep / 2, ORIGINAL_SCALE / 2)));
    context.strokeStyle = `rgba(205, 215, 255, ${Math.min(0.9, WET_SHEEN * strength) * wet})`;
    context.lineWidth = Math.max(pixel, strength > 1 ? (pixel * 3) / 2 : pixel);
    context.lineJoin = "round";
    context.stroke(sheen);
  }
  context.restore();
}

/**
 * How many shades of wetness the wet layer is drawn in. The background with the wet layer on it is drawn again only
 * when the shade or the dirt changes (wetGroundOver), which is a few times a second at most while the ground gets
 * wet and far more rarely as it dries; a step is a hundredth of the darkness, too little to be seen.
 */
export const WET_SHADES = 32;

/** The shade of the wet layer for a wetness from 0 to 1: 0 draws none. */
export const wetShade = (wet: number) => Math.round(Math.min(1, Math.max(0, wet)) * WET_SHADES);

/** The background of a field with its wet layer on it, kept for a canvas, and what it was drawn for. */
export interface WetLayer {
  picture: HTMLCanvasElement;
  of: HTMLCanvasElement | null;
  stamp: string;
  /** The tick that drawSince last added to the layer (wetSpecks.ts). */
  at?: number;
}

/**
 * The background of the field (the sky and the dirt) with the wet ground drawn on it by `draw`, in pixels of the
 * field, or the background itself when stamp is null (the ground is dry). Filling the wet ground on every frame costs
 * a phone that draws without its graphics chip several frames a second, so it is drawn once into a canvas of its own
 * (layer, given back), which is copied in the place of the background until the dirt changes or the stamp, which
 * names what is drawn (a shade of wetness, a tick of the specks), does.
 */
export function wetGroundOver(
  background: HTMLCanvasElement,
  layer: WetLayer | null,
  field: Pick<FieldState, "width" | "height">,
  layout: { scale: number; left: number; top: number },
  stamp: string | null,
  draw: (context: CanvasRenderingContext2D) => void,
  at?: number,
  drawSince?: (context: CanvasRenderingContext2D, since: number) => void
): { picture: HTMLCanvasElement; layer: WetLayer | null } {
  if (stamp === null || typeof document === "undefined") return { picture: background, layer };
  const inField = (context: CanvasRenderingContext2D) => {
    context.setTransform(layout.scale, 0, 0, layout.scale, layout.left, layout.top);
    context.beginPath();
    context.rect(0, 0, field.width, field.height);
    context.clip();
  };
  if (layer && layer.of === background && layer.stamp === stamp) {
    // What is new since the layer was drawn is added to it, when there is a way to add it
    const context =
      drawSince && at !== undefined && layer.at !== undefined && at > layer.at && layer.picture.getContext("2d");
    if (context) {
      context.save();
      inField(context);
      drawSince!(context, layer.at!);
      context.restore();
      layer.at = at;
    }
    return { picture: layer.picture, layer };
  }
  const picture = layer?.picture ?? document.createElement("canvas");
  picture.width = background.width;
  picture.height = background.height;
  const context = picture.getContext("2d");
  if (!context) return { picture: background, layer };
  context.drawImage(background, 0, 0);
  context.save();
  inField(context);
  draw(context);
  context.restore();
  return { picture, layer: { picture, of: background, stamp, at } };
}
