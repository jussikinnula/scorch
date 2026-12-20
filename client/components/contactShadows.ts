/**
 * Soft contact shadows (issue 465), our own: the original draws its tanks on the dirt with nothing under them. Here a
 * small soft shadow lies on the dirt under each tank, wreck and tree, a little away from the light of the land
 * (surfaceLight.ts), which comes from the upper left as the light of the tanks does (tankPaint.ts). It grounds them,
 * most of all on a slope, where a tank otherwise looks pasted on.
 *
 * It is drawn in each frame with what casts it, as tanks fall and trees burn: one small shape with a soft edge for
 * each, tilted to the surface under it and filled only in the dirt, so that it never darkens the sky. It is
 * only how the field is drawn: where a shot hits and what it hits are as they were.
 */
import type { Sky } from "../../shared/protocol";
import { ORIGINAL_SCALE } from "../../shared/sim/shots";
import { groundBelow, type Terrain } from "../../shared/sim/terrain";
import { LAND_LIGHT, SURFACE_LIGHT_STRENGTH } from "./surfaceLight";

/** How a contact shadow looks: how dark it is and how far its soft edge reaches. */
export interface ShadowLook {
  /** How dark it is where it is darkest, from 0 (none) to 1 (black), on flat ground in full light. */
  strength: number;
  /** How far it reaches past the foot of what casts it and fades there, in pixels of the field. */
  softness: number;
}

/** No shadow: as the field was drawn before issue 465. */
export const NO_SHADOW: ShadowLook = { strength: 0, softness: 0 };

/** The looks on the trial page (#/shadows), beside none. Our own values. */
export const SHADOW_LOOKS: readonly { name: string; look: ShadowLook }[] = [
  { name: "0 · Now", look: NO_SHADOW },
  { name: "A · Faint", look: { strength: 0.3, softness: 4 } },
  { name: "B · Soft", look: { strength: 0.42, softness: 6 } },
  { name: "C · Firm", look: { strength: 0.55, softness: 4 } },
  { name: "D · Wide", look: { strength: 0.45, softness: 10 } }
];

/** The look of the game: the recommendation of issue 465, until one is chosen on the trial page. */
export const SHADOW_LOOK: ShadowLook = SHADOW_LOOKS[2].look;

/** What casts a shadow: its middle, its foot and how wide and tall it is, in pixels of the field. */
export interface Caster {
  x: number;
  /** The bottom of it, where it stands on the dirt. */
  y: number;
  half: number;
  high: number;
}

/** A shadow as it is drawn: an ellipse on the surface, tilted to it, in pixels of the field. */
export interface Shadow {
  x: number;
  y: number;
  /** The tilt of the surface under it, in radians: positive where the surface goes down to the right. */
  angle: number;
  /** Its half width along the surface and its half height across it. */
  across: number;
  down: number;
  /** How dark it is at its middle, from 0 to 1. */
  alpha: number;
}

/**
 * How far a shadow is moved away from the light, for each pixel of the height of what casts it: a contact shadow is
 * the part of the cast shadow nearest to the foot, so it lies only a little to the side.
 */
const LEAN = 0.25;
/** How high over the dirt what casts a shadow can be, for each pixel of its height, before its shadow is gone. */
const LIFT = 1.5;
/** How steep a surface the shadow is tilted to at most: a cliff under a tank is not what it lies on. */
const STEEPEST = 1.2;
/** How thin the shadow is across the surface, against its width, before its soft edge. */
const FLAT = 0.18;

/**
 * The shadow of what stands on the dirt, or null where it casts none: over no dirt, too high over it, or with no
 * strength. Weaker and nearer to the foot under a diffuse light (a storm, the night, a cavern), as the light on the
 * shape of the land is (SURFACE_LIGHT_STRENGTH).
 */
export function shadowOf(caster: Caster, terrain: Terrain, height: number, sky: Sky, look: ShadowLook): Shadow | null {
  if (look.strength <= 0 || terrain.length === 0) return null;
  const light = SURFACE_LIGHT_STRENGTH[sky];
  const ground = groundBelow(terrain, caster.x, caster.y, height);
  if (ground >= height) return null;
  const lift = ground - caster.y;
  const fade = 1 - lift / (LIFT * caster.high);
  if (fade <= 0) return null;
  // The tilt of the surface across the foot, from the surface on each side of it near the ground it lies on
  const reach = Math.max(2, caster.half);
  const surface = (x: number) => Math.min(height, groundBelow(terrain, x, ground - reach * STEEPEST, height));
  const slope = Math.max(
    -STEEPEST,
    Math.min(STEEPEST, (surface(caster.x + reach) - surface(caster.x - reach)) / (2 * reach))
  );
  // Away from the light: to the right, as the light comes from the left
  const shift = ((caster.high * LEAN * LAND_LIGHT[0]) / LAND_LIGHT[1]) * light;
  return {
    x: caster.x + shift,
    y: ground + slope * shift,
    angle: Math.atan(slope),
    across: caster.half + look.softness,
    down: caster.half * FLAT + look.softness * 0.6,
    alpha: Math.min(1, look.strength * light * fade)
  };
}

/** The columns of the field a shadow can darken, from the first to the one after the last. */
export function shadowColumns(shadow: Shadow, width: number): [number, number] {
  const reach = Math.abs(Math.cos(shadow.angle)) * shadow.across + Math.abs(Math.sin(shadow.angle)) * shadow.down;
  return [Math.max(0, Math.floor(shadow.x - reach)), Math.min(width, Math.ceil(shadow.x + reach) + 1)];
}

/**
 * How far the top of the dirt is drawn moved towards the next column at their edge, in pixels of the field: half a
 * pixel of the original, as SURFACE_SMOOTHING of Field.tsx (which this cannot import, as Field.tsx imports this).
 */
export const SHADOW_SMOOTHING = ORIGINAL_SCALE / 2;

/** The top of the piece of dirt of a column between two heights, and its bottom, or null where it has none. */
function pieceNear(column: number[] | undefined, from: number, to: number): [number, number] | null {
  if (!column) return null;
  for (let i = 0; i + 1 < column.length; i += 2) {
    if (column[i + 1] <= from) continue;
    return column[i] < to ? [Math.max(from, column[i]), column[i + 1]] : null;
  }
  return null;
}

/**
 * Adds to the path the dirt a shadow can darken, as shapes whose top is the top of the dirt as it is drawn (smoothed
 * between the columns as Field.tsx does, never above it) and whose bottom is where the shadow has faded, or the bottom
 * of the dirt. Where a column has no dirt near the shadow, the shape ends. Drawing the shadow in this shape cuts it by
 * the outline of the dirt without a clip, which a phone without a graphics chip pays much more for.
 */
export function shadowGround(
  context: Pick<CanvasPath, "moveTo" | "lineTo" | "closePath">,
  shadow: Shadow,
  terrain: Terrain
) {
  const [first, end] = shadowColumns(shadow, terrain.length);
  const reach = shadow.across + shadow.down;
  const [from, to] = [shadow.y - reach, shadow.y + reach];
  const pieces = Array.from({ length: end - first }, (_, i) => pieceNear(terrain[first + i], from, to));
  /** The top at the edge between a column and the next (or the one before), which both are drawn to meet at. */
  const edge = (top: number, beside: [number, number] | null) =>
    beside === null ? top : Math.max(top, beside[0]) - Math.min(Math.abs(beside[0] - top) / 2, SHADOW_SMOOTHING);
  let run: { x: number; bottom: number }[] = [];
  const close = () => {
    for (let i = run.length - 1; i >= 0; i--) context.lineTo(run[i].x, run[i].bottom);
    if (run.length > 0) context.closePath();
    run = [];
  };
  pieces.forEach((piece, i) => {
    if (!piece) return close();
    const x = first + i;
    const [top, bottom] = [piece[0], Math.min(piece[1], to)];
    const left = edge(top, pieces[i - 1] ?? pieceNear(terrain[x - 1], from, to));
    const right = edge(top, pieces[i + 1] ?? pieceNear(terrain[x + 1], from, to));
    if (run.length === 0) context.moveTo(x, left);
    else context.lineTo(x, left);
    context.lineTo(x + 1, right);
    run.push({ x, bottom }, { x: x + 1, bottom });
  });
  close();
}

/**
 * Draws the shadows on a canvas whose transform is that of the field: each a soft disc stretched along the surface,
 * filled only in the dirt under it (shadowGround), so that the sky is never darkened.
 */
export function drawContactShadows(context: CanvasRenderingContext2D, shadows: readonly Shadow[], terrain: Terrain) {
  if (shadows.length === 0) return;
  // One soft disc, darkest in its middle and fading smoothly to nothing at its edge, stretched for each shadow
  const soft = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  soft.addColorStop(0, "rgba(0, 0, 0, 1)");
  soft.addColorStop(0.3, "rgba(0, 0, 0, 0.82)");
  soft.addColorStop(0.6, "rgba(0, 0, 0, 0.38)");
  soft.addColorStop(0.82, "rgba(0, 0, 0, 0.1)");
  soft.addColorStop(1, "rgba(0, 0, 0, 0)");
  context.save();
  context.fillStyle = soft;
  for (const shadow of shadows) {
    if (shadow.alpha <= 0) continue;
    context.save();
    // The shape of the dirt is laid down in pixels of the field; the disc is then stretched and tilted, which moves
    // the gradient it is filled with and not the shape
    context.beginPath();
    shadowGround(context, shadow, terrain);
    context.translate(shadow.x, shadow.y);
    context.rotate(shadow.angle);
    context.scale(shadow.across, shadow.down);
    context.globalAlpha = shadow.alpha;
    context.fill();
    context.restore();
  }
  context.restore();
}
