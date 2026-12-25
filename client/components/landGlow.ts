/**
 * The light of explosions and fires on the shape of the land at night (issue 466), our own: the original draws its
 * dirt flat and lit by nothing. Under the Stars, the black sky and in the Cavern a ball of fire, burning Napalm or a
 * burning wreck casts a short warm light on the dirt around it: more on a slope that faces it, less on one that turns
 * from it, fading with the distance and a little way into the dirt under its surface.
 *
 * It changes in every frame, so it is not baked into the background as the light of the shape of the land is
 * (surfaceLight.ts): it is worked out for each light in a small box around it, in cells of two pixels of the field,
 * from the slopes of the surface, and laid over the land additively, enlarged and smoothed. It is only how the dirt
 * is drawn: what is lit and where nothing changes in the game.
 */
import { onPicturesLost } from "../lostPictures";
import type { ExplosionScale, Sky, TankState } from "../../shared/protocol";
import { TANK_HEIGHT } from "../../shared/sim/field";
import type { Terrain } from "../../shared/sim/terrain";
import type { Quality } from "../quality";
import { ballTime, blastKind, Explosion } from "./blasts";
import type { Rgb } from "./fireFilm";
import { Burn, fireStrength } from "./flames";
import { Flash, flashes, flashLevel } from "./nukeFlash";
import { Dead, wreckFire } from "./wrecks";

/** The skies dark enough for the light of a fire to be seen on the land. */
export const NIGHT_SKIES: ReadonlySet<Sky> = new Set<Sky>(["stars", "black", "cavern"]);

/**
 * Whether the light of fires is drawn on the land: at night, and only at the qualities that light the land by its
 * shape (Ultra and Balanced), as it is worked out from the same slopes and costs a slow phone its frames.
 */
export const glowShown = (sky: Sky | undefined, quality: Pick<Quality, "surfaceLight">) =>
  quality.surfaceLight && sky !== undefined && NIGHT_SKIES.has(sky);

/** How the light looks: how bright, how far and how deep. */
export interface GlowLook {
  /**
   * How bright it is: how many times its colour is added to dirt that faces a fire right beside it, at most all of
   * it, so that above 1 the light is full over more of the land around the fire.
   */
  strength: number;
  /** How far it reaches, as a share of the reach of each light. */
  reach: number;
  /** How deep under the surface of the dirt it is seen, in pixels of the field. */
  depth: number;
}

/** The look of the game, chosen on a trial page among four as "B · Warm". */
export const GLOW_LOOK: GlowLook = { strength: 1.8, reach: 1, depth: 26 };

/** A light: a point, or a line of fire along the ground from `x` to `x + wide` (burning Napalm). */
export interface GlowLight {
  x: number;
  y: number;
  /** For a line of fire, how far it reaches to the right of x, in pixels of the field; 0 for a point. */
  wide: number;
  /** For a line of fire, the height of the light over each of its columns; for a point, null. */
  ys: Float32Array | null;
  /** How far the light reaches, in pixels of the field, before the look widens or narrows it. */
  reach: number;
  /** How bright it is now, from 0 to 1. */
  level: number;
  color: Rgb;
}

/** The colours of the light: of fire, and the cold white of a Plasma Blast. */
const FIRE_LIGHT: Rgb = [255, 140, 60];
const PLASMA_LIGHT: Rgb = [170, 200, 255];

/** How large a cell of the light is, in pixels of the field: as a pixel of the original, two columns wide. */
export const CELL = 2;
/** How much light a surface that turns from a light still gets, of what one that faces it gets. */
const WRAP = 0.18;
/** The slope of a column is taken over so many columns on each side, as for the light of the land. */
const SLOPE_REACH = 3;
/** How many lights are drawn at most: the brightest ones, as the others are not told from them. */
export const MOST_LIGHTS = 12;
/** How long a ball of fire takes to light the land, in milliseconds. */
const RISE = 60;
/** The radius of the ball of fire of a tank that blows up (wrecks.ts). */
const TANK_BALL = 17;

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

/** How bright the light of an explosion is at an age, from 0 to 1, by how long its ball is seen. */
export function blastGlow(age: number, time: number) {
  if (age < 0 || age >= time) return 0;
  return Math.min(1, age / RISE) * (1 - age / time) ** 0.6;
}

/**
 * The lights on the field now, the brightest first and at most MOST_LIGHTS: the balls of the explosions of fire, the
 * Napalm that burns and the wrecks that burn. The light of a nuclear explosion comes as its flash fades, so that the
 * flash (nukeFlash.ts), which lights the ground near it evenly, and this do not light it twice.
 */
export function glowLights(
  { explosions, burns }: { explosions: readonly Explosion[]; burns: readonly Burn[] },
  wrecks: readonly { tank: Pick<TankState, "x" | "y">; one: Dead }[],
  terrain: Terrain,
  now: number,
  scale: ExplosionScale,
  flash: Flash | null,
  calm: boolean
): GlowLight[] {
  const lights: GlowLight[] = [];
  const flashed = flash ? clamp01(flashLevel(now - flash.at) * flash.strength) : 0;
  const ball = (explosion: Explosion) => {
    const kind = blastKind(explosion, scale);
    if (kind === "other") return;
    let level = blastGlow(now - explosion.at, ballTime(explosion, scale));
    if (flashes(explosion.weapon)) level *= 1 - flashed;
    if (level <= 0.01) return;
    const color = kind === "plasma" ? PLASMA_LIGHT : FIRE_LIGHT;
    lights.push({
      x: explosion.x,
      y: explosion.y,
      wide: 0,
      ys: null,
      reach: 30 + explosion.radius * 2.2,
      level,
      color
    });
  };
  explosions.forEach(ball);
  for (const burn of burns) {
    const level = fireStrength(now - burn.at) * 0.8 * flicker(burn.id, now, calm);
    if (level <= 0.01 || burn.depths.length === 0) continue;
    // The light stands in the flames, over the dirt on which the Napalm lies
    const ys = new Float32Array(burn.depths.length);
    let middle = 0;
    burn.depths.forEach((depth, i) => {
      ys[i] = groundUnder(terrain, burn.x + i) - Math.min(12, 4 + depth);
      middle += ys[i];
    });
    const y = middle / ys.length;
    lights.push({ x: burn.x, y, wide: burn.depths.length - 1, ys, reach: 80, level, color: FIRE_LIGHT });
  }
  for (const { tank, one } of wrecks) {
    const fire = wreckFire(one, now);
    if (fire > 0.01)
      lights.push({
        x: tank.x,
        y: tank.y - 7,
        wide: 0,
        ys: null,
        reach: 70,
        level: fire * 0.85 * flicker(tank.x, now, calm),
        color: FIRE_LIGHT
      });
    if (one.ball && one.blew !== null)
      ball({ x: tank.x, y: tank.y - TANK_HEIGHT / 2, radius: TANK_BALL, weapon: "missile", at: one.blew });
  }
  return lights.sort((a, b) => b.level * b.reach - a.level * a.reach).slice(0, MOST_LIGHTS);
}

/** A fire flickers a little, slowly; not when less motion is asked for. */
function flicker(seed: number, now: number, calm: boolean) {
  if (calm) return 1;
  return 0.9 + 0.1 * Math.sin(now * 0.011 + seed * 1.7) * Math.sin(now * 0.0067 + seed);
}

/** The top of the dirt of a column under the open air (in the Cavern, under its roof), or the bottom of the field. */
function groundUnder(terrain: Terrain, x: number) {
  const column = terrain[Math.round(x)];
  if (!column) return Infinity;
  for (let i = 0; i + 1 < column.length; i += 2) if (column[i] > 0) return column[i];
  return Infinity;
}

/** The top of the piece of a column next to a piece from `top` to `bottom`, as in surfaceLight.ts. */
function surfaceNear(column: number[] | undefined, top: number, bottom: number) {
  if (!column) return null;
  for (let i = 0; i + 1 < column.length; i += 2) {
    if (column[i + 1] <= top) continue;
    return column[i] < bottom ? column[i] : null;
  }
  return null;
}

/** The part of the field the light of a light falls on, in cells: its first column and row and how many of each. */
export interface GlowBox {
  left: number;
  top: number;
  columns: number;
  rows: number;
}

/** The box of cells around a light within its reach, inside the field. */
export function glowBox(light: GlowLight, look: GlowLook, width: number, height: number): GlowBox | null {
  const reach = light.reach * look.reach;
  const ys = light.ys;
  const [high, low] = ys ? [Math.min(...ys), Math.max(...ys)] : [light.y, light.y];
  const left = Math.max(0, Math.floor((light.x - reach) / CELL));
  const right = Math.min(Math.ceil(width / CELL), Math.ceil((light.x + light.wide + reach) / CELL));
  const top = Math.max(0, Math.floor((high - reach) / CELL));
  const bottom = Math.min(Math.ceil(height / CELL), Math.ceil((low + reach + look.depth) / CELL));
  if (right <= left || bottom <= top) return null;
  return { left, top, columns: right - left, rows: bottom - top };
}

/**
 * How much of a light falls on each cell of its box, from 0 to 1, written to `out` row by row (`box.columns` to a
 * row). A cell whose middle is not dirt gets none: the light is only on the land, never over the sky. A surface gets
 * more as it faces the light, less with the distance, and the dirt under it less the deeper it lies. The roof of the
 * Cavern and what hangs over open air are lit on their undersides.
 */
export function shadeGlow(
  terrain: Terrain,
  height: number,
  light: GlowLight,
  look: GlowLook,
  box: GlowBox,
  out: Float32Array
) {
  out.fill(0, 0, box.columns * box.rows);
  const reach = light.reach * look.reach;
  const depth = look.depth;
  for (let c = 0; c < box.columns; c++) {
    const x = (box.left + c + 0.5) * CELL;
    const column = terrain[Math.floor(x)];
    if (!column) continue;
    // Where the light is seen from this column: the nearest point of a line of fire
    const along = Math.max(light.x, Math.min(light.x + light.wide, x));
    const lx = along;
    const ly = light.ys ? light.ys[Math.round(along - light.x)] : light.y;
    for (let i = 0; i + 1 < column.length; i += 2) {
      const [top, bottom] = [column[i], column[i + 1]];
      const [from, to] = [
        Math.max(box.top, Math.ceil(top / CELL - 0.5)),
        Math.min(box.top + box.rows, bottom / CELL - 0.5)
      ];
      if (to <= from) continue;
      // How much the surface on top of the piece gets, by its slope, and the underside of it
      let lit = 0;
      if (top > 0) {
        let [sum, squares] = [0, 0];
        for (let d = -SLOPE_REACH; d <= SLOPE_REACH; d++) {
          const near = d === 0 ? top : surfaceNear(terrain[Math.floor(x) + d], top, bottom);
          if (near === null) continue;
          sum += d * (near - top);
          squares += d * d;
        }
        const slope = squares > 0 ? sum / squares : 0;
        // The way out of the surface, up and away from where it falls
        const length = Math.hypot(slope, 1);
        lit = facing(slope / length, -1 / length, lx - x, ly - top, reach);
      }
      const under = bottom < height ? facing(0, 1, lx - x, ly - bottom, reach) : 0;
      if (lit <= 0 && under <= 0) continue;
      for (let r = Math.ceil(from - box.top); r + box.top < to; r++) {
        const y = (box.top + r + 0.5) * CELL;
        const fromTop = lit > 0 ? lit * fade((y - top) / depth) : 0;
        const fromUnder = under > 0 ? under * fade((bottom - y) / depth) : 0;
        out[r * box.columns + c] = Math.max(fromTop, fromUnder) * light.level;
      }
    }
  }
  return out;
}

/** How much light a surface facing (nx, ny) gets from a light at (dx, dy) from it, by the way it faces and the distance. */
function facing(nx: number, ny: number, dx: number, dy: number, reach: number) {
  const distance = Math.hypot(dx, dy);
  if (distance >= reach) return 0;
  const near = 1 - (distance / reach) ** 2;
  const turned = distance > 0 ? (nx * dx + ny * dy) / distance : 1;
  return near * (WRAP + (1 - WRAP) * Math.max(0, turned));
}

/** How much of the light of a surface is seen at a depth under it, as a share of the depth it reaches. */
const fade = (share: number) => (share >= 1 ? 0 : (1 - Math.max(0, share)) ** 2);

/** The picture of the light of a light at its full level, and where it lies on the field, in cells. */
interface Painted {
  canvas: HTMLCanvasElement;
  left: number;
  top: number;
  columns: number;
  rows: number;
}

/**
 * The pictures of the lights drawn lately, by where each is and what it lights. A light stays where it is while it
 * fades or flickers, so that its picture is worked out once and only blended in the frames after: the work and the
 * pixels of a picture in every frame cost a slow phone its frame rate.
 */
const painted = new Map<string, Painted | null>();
onPicturesLost(() => painted.clear());
let paintedFor: { terrain: Terrain; look: GlowLook } | null = null;
/** How many pictures are kept: as many as there are lights at the most, and as many again of those just gone. */
const KEPT = 2 * MOST_LIGHTS;
let shade = new Float32Array(0);

const keyOf = (light: GlowLight) =>
  `${light.x},${light.y},${light.wide},${light.reach},${light.color},${light.ys?.reduce((sum, y) => sum + y, 0) ?? ""}`;

/** Paints the light of a light at its full level, cut to the cells that it lights; null where it lights none. */
function paint(light: GlowLight, field: { width: number; height: number; terrain: Terrain }, look: GlowLook) {
  const box = glowBox(light, look, field.width, field.height);
  if (!box) return null;
  const cells = box.columns * box.rows;
  if (shade.length < cells) shade = new Float32Array(cells);
  shadeGlow(field.terrain, field.height, { ...light, level: 1 }, look, box, shade);
  // Only the cells that are lit: along the surface, a band much lower than the box
  let [left, right, top, bottom] = [box.columns, 0, box.rows, 0];
  for (let r = 0; r < box.rows; r++)
    for (let c = 0; c < box.columns; c++) {
      if (shade[r * box.columns + c] <= 0) continue;
      left = Math.min(left, c);
      right = Math.max(right, c + 1);
      top = Math.min(top, r);
      bottom = Math.max(bottom, r + 1);
    }
  if (right <= left) return null;
  // A cell more on each side, so that the light fades out to its edge when it is enlarged
  [left, top] = [Math.max(0, left - 1), Math.max(0, top - 1)];
  [right, bottom] = [Math.min(box.columns, right + 1), Math.min(box.rows, bottom + 1)];
  const [columns, rows] = [right - left, bottom - top];
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [columns, rows];
  const context = canvas.getContext("2d");
  if (!context) return null;
  const pixels = context.createImageData(columns, rows);
  const [red, green, blue] = light.color;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < columns; c++) {
      const at = (r * columns + c) * 4;
      pixels.data[at] = red;
      pixels.data[at + 1] = green;
      pixels.data[at + 2] = blue;
      pixels.data[at + 3] = Math.round(Math.min(1, shade[(r + top) * box.columns + c + left] * look.strength) * 255);
    }
  context.putImageData(pixels, 0, 0);
  return { canvas, left: box.left + left, top: box.top + top, columns, rows };
}

/** Draws the light of the lights on the land, under what is on the field: the context is in pixels of the field. */
export function drawLandGlow(
  context: CanvasRenderingContext2D,
  field: { width: number; height: number; terrain: Terrain },
  lights: readonly GlowLight[],
  look: GlowLook
) {
  if (lights.length === 0 || look.strength <= 0) return;
  // What was painted for another land or another look is of no use
  if (paintedFor?.terrain !== field.terrain || paintedFor.look !== look) {
    painted.clear();
    paintedFor = { terrain: field.terrain, look };
  }
  context.save();
  context.globalCompositeOperation = "lighter";
  context.imageSmoothingEnabled = true;
  for (const light of lights) {
    const key = keyOf(light);
    let picture = painted.get(key);
    if (picture === undefined) {
      picture = paint(light, field, look);
      if (painted.size >= KEPT) painted.delete(painted.keys().next().value!);
      painted.set(key, picture);
    }
    if (!picture) continue;
    context.globalAlpha = Math.min(1, light.level);
    const { canvas, left, top, columns, rows } = picture;
    context.drawImage(canvas, left * CELL, top * CELL, columns * CELL, rows * CELL);
  }
  context.restore();
}
