/**
 * The flash of light when a Baby Nuke or a Nuke goes off (issue 237): the sky lights up from the top down, as
 * lightning lights it in the original, and the ground and the tanks near the blast catch the light. The original
 * does not flash for a nuke (docs/ORIGINAL.md, "The flash of a nuke"): this is our own, chosen among four looks.
 *
 * The flash is read from the explosions that every screen already draws, at the moment each screen learns
 * of them, so the big screen, the phones and the players of an online game all see it, with nothing new in
 * the protocol. It is a single short pulse: the nukes that go off together, such as a tank that a nuke destroys
 * and that blows up as one, give one flash, and no other flash comes for a while after it.
 */
import { onPicturesLost } from "../lostPictures";
import type { Terrain } from "../../shared/sim/terrain";
import { Layout, openSky } from "./Field";

/** The weapons that flash when they go off, and how brightly: the nuclear ones, a Baby Nuke less than a Nuke. */
const STRENGTHS: Record<string, number> = { "baby-nuke": 0.6, nuke: 1 };

/** How long a flash is seen, in milliseconds: it rises at once and has faded well before this. */
export const FLASH_TIME = 700;
/** How long a flash takes to rise to its brightest, in milliseconds: about three frames. */
const FLASH_RISE = 45;
/** How fast it fades after that: to about a third in this many milliseconds. */
const FLASH_FADE = 170;
/** The explosions that go off within this many milliseconds of the first are of the same flash. */
export const FLASH_GATHER = 400;
/**
 * No new flash comes for this many milliseconds after one, as long as the ball of a Nuke is shown: a chain of
 * nukes, or a tank that blows up as a nuke 1.2 seconds after the nuke that destroyed it, is one flash. It also
 * keeps the flashes far under the three a second that the guidance on flashing content allows.
 */
export const FLASH_REST = 3000;

export interface Flash {
  /** When it began, on the clock of performance.now(). */
  at: number;
  /** The middle of the explosions it is of, in pixels of the field. */
  x: number;
  y: number;
  /** How far from that middle the explosions reach, in pixels of the field. */
  radius: number;
  /** How bright it is at its brightest, from 0 to 1: a Nuke 1, a Baby Nuke less. */
  strength: number;
}

type Explosion = { x: number; y: number; radius: number; weapon: string; at: number };

export const flashes = (weapon: string) => weapon in STRENGTHS;

/**
 * The flash to show now, from the one shown before and the explosions that are on the field. A nuclear explosion
 * that has just gone off begins a flash unless one began less than FLASH_REST ago; the explosions that go off
 * soon after the first are gathered into it. An explosion older than a flash lasts begins none: a screen that
 * opens while a nuke is on the field does not flash late.
 */
export function followFlash(flash: Flash | null, explosions: readonly Explosion[], now: number): Flash | null {
  const nuclear = explosions.filter((explosion) => flashes(explosion.weapon) && explosion.at <= now);
  if (flash && now - flash.at < FLASH_REST) {
    const gathered = nuclear.filter((explosion) => explosion.at >= flash.at && explosion.at - flash.at < FLASH_GATHER);
    return gathered.length > 0 ? { ...gatherInto(gathered), at: flash.at } : flash;
  }
  const fresh = nuclear.filter((explosion) => now - explosion.at < FLASH_TIME && (!flash || explosion.at > flash.at));
  if (fresh.length === 0) return flash && now - flash.at < FLASH_TIME ? flash : null;
  const at = Math.min(...fresh.map((explosion) => explosion.at));
  return { ...gatherInto(fresh.filter((explosion) => explosion.at - at < FLASH_GATHER)), at };
}

function gatherInto(explosions: Explosion[]): Omit<Flash, "at"> {
  const x = explosions.reduce((sum, explosion) => sum + explosion.x, 0) / explosions.length;
  const y = explosions.reduce((sum, explosion) => sum + explosion.y, 0) / explosions.length;
  return {
    x,
    y,
    radius: Math.max(...explosions.map((explosion) => Math.hypot(explosion.x - x, explosion.y - y) + explosion.radius)),
    strength: Math.max(...explosions.map((explosion) => STRENGTHS[explosion.weapon] ?? 0))
  };
}

/** How bright a flash is at an age, in milliseconds, from 0 to 1: up at once, and fading fast. One pulse. */
export function flashLevel(age: number) {
  if (age < 0 || age >= FLASH_TIME) return 0;
  if (age < FLASH_RISE) return age / FLASH_RISE;
  // Fades to nothing at FLASH_TIME, without a step there
  const fading = Math.exp(-(age - FLASH_RISE) / FLASH_FADE);
  const end = Math.exp(-(FLASH_TIME - FLASH_RISE) / FLASH_FADE);
  return (fading - end) / (1 - end);
}

/** How much softer the flash is for those who ask for less motion (prefers-reduced-motion). */
export const SOFT_FLASH = 0.2;

/**
 * Draws the flash, under the tanks, the explosions and the texts, so that the names and the bars stay readable on
 * it: light added to the sky and to the dirt near the blast.
 *
 * @param layout Where the field is on the canvas: the light of the sky is cut along the land as it is drawn there.
 */
export function drawFlash(
  context: CanvasRenderingContext2D,
  flash: Flash | null,
  now: number,
  field: { width: number; height: number; terrain: Terrain },
  soft: boolean,
  layout: Layout
) {
  if (!flash) return;
  const level = flashLevel(now - flash.at) * flash.strength * (soft ? SOFT_FLASH : 1);
  if (level <= 0) return;
  // The light is painted once for each flash and only blended in each frame: a gradient clipped to the sky, made
  // again in every frame, costs a 4K screen its frame rate
  const { width: wide = Infinity, height: high = Infinity } = context.canvas ?? {};
  const { canvas, left, top } = picture(
    field,
    layout,
    `${flash.x},${flash.y},${flash.radius}`,
    (light) => paintLight(light, flash, field, layout),
    { width: wide, height: high }
  );
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalCompositeOperation = "lighter";
  context.globalAlpha = level;
  context.drawImage(canvas, left, top);
  context.restore();
}

/**
 * The light of a flash at its brightest: added to the sky, most at the top, as the lightning of the original adds
 * it, and to the ground and the tanks near the blast, fading with the distance.
 */
function paintLight(
  context: CanvasRenderingContext2D,
  flash: Flash,
  field: { width: number; height: number; terrain: Terrain },
  layout: Layout
) {
  context.save();
  context.clip(openSky(field.terrain, layout, field.height));
  context.transform(layout.scale, 0, 0, layout.scale, layout.left, layout.top);
  const sky = context.createLinearGradient(0, 0, 0, field.height);
  sky.addColorStop(0, "rgb(110, 110, 125)");
  sky.addColorStop(0.5, "rgb(60, 56, 52)");
  sky.addColorStop(1, "rgb(36, 30, 24)");
  context.fillStyle = sky;
  context.fillRect(0, 0, field.width, field.height);
  context.restore();
  context.save();
  context.transform(layout.scale, 0, 0, layout.scale, layout.left, layout.top);
  const reach = Math.max(160, flash.radius * 4);
  const glow = context.createRadialGradient(flash.x, flash.y, 0, flash.x, flash.y, reach);
  glow.addColorStop(0, "rgba(255, 230, 180, 0.5)");
  glow.addColorStop(0.35, "rgba(255, 170, 90, 0.22)");
  glow.addColorStop(1, "rgba(255, 120, 40, 0)");
  context.globalCompositeOperation = "lighter";
  context.fillStyle = glow;
  context.fillRect(flash.x - reach, flash.y - reach, 2 * reach, 2 * reach);
  context.restore();
}

/** A picture of the field and where its top left corner is on the canvas. */
type Painted = { key: string; left: number; top: number; canvas: HTMLCanvasElement };
/**
 * The pictures of a terrain: one for the field and one for its close-up, which a phone held upright shows at the same
 * time. With one picture for both, each put out that of the other in every frame (issue 504).
 */
let lights = new WeakMap<Terrain, { field?: Painted; near?: Painted }>();
onPicturesLost(() => (lights = new WeakMap()));

/**
 * A picture of the field, painted once for its terrain, its place on the canvas and a key, and then only drawn. Its
 * pixels are those of the canvas, so that what is cut along the land stays there, and it is painted in them: a
 * smaller picture scaled up in every frame costs more than this. Only as much of the field as the canvas shows: of a
 * close-up that is a small part of it.
 *
 * @param room The size of the canvas it is drawn on.
 */
function picture(
  field: { width: number; height: number; terrain: Terrain },
  layout: Layout,
  of: string,
  paint: (context: CanvasRenderingContext2D) => void,
  room: { width: number; height: number }
) {
  const key = `${of} ${layout.scale} ${layout.left} ${layout.top} ${room.width} ${room.height}`;
  const kept = lights.get(field.terrain) ?? {};
  const view = layout.near ? "near" : "field";
  const old = kept[view];
  if (old?.key === key) return old;
  const [left, top] = [Math.max(0, Math.floor(layout.left)), Math.max(0, Math.floor(layout.top))];
  const canvas = old?.canvas ?? document.createElement("canvas");
  canvas.width = Math.max(1, Math.min(room.width, Math.ceil(layout.left + field.width * layout.scale)) - left);
  canvas.height = Math.max(1, Math.min(room.height, Math.ceil(layout.top + field.height * layout.scale)) - top);
  const painting = canvas.getContext("2d");
  if (painting) {
    painting.setTransform(1, 0, 0, 1, -left, -top);
    paint(painting);
  }
  const painted = { key, left, top, canvas };
  lights.set(field.terrain, { ...kept, [view]: painted });
  return painted;
}
