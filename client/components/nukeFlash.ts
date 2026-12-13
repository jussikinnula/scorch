/**
 * The flash of light when a nuclear weapon goes off (issue 237). The original does not flash for a nuke
 * (docs/ORIGINAL.md, "The flash of a nuke"): every flash here is our own.
 *
 * The flash is read from the explosions that every screen already draws, at the moment each screen learns
 * of them, so the big screen, the phones and the players of an online game all see it, with nothing new in
 * the protocol. It is a single short pulse: the explosions that go off together, such as the warheads of a
 * Death's Head or a tank that a nuke destroys and that blows up as one, give one flash, and no other flash
 * comes for a while after it.
 */
import type { Scenery } from "../../shared/protocol";
import type { Terrain } from "../../shared/sim/terrain";

/**
 * How a nuke flashes: the whole field whitens, a core blooms at the hit, or the sky lights up as with lightning. The
 * original does not flash: only its Black sky turns red at the first explosion of a round, and stays so.
 */
export type FlashLook = "none" | "original" | "white" | "core" | "sky";

/** The weapons that flash when they go off: the nuclear ones. */
const STRENGTHS: Record<string, number> = { "baby-nuke": 0.6, nuke: 1, "deaths-head": 0.85 };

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

/** The most the whole field is whitened, for a Nuke: never quite white, so that what is on it stays seen. */
const WHITE_MOST = 0.55;
/** The colour of the light: white with a little of the warmth of the fire. */
const WHITE_LIGHT = "255, 246, 226";

/**
 * What is drawn under the tanks, the explosions and the texts: the light over the sky and the dirt. Look A whitens
 * the whole field; look C lights the sky, from the top down, as lightning does in the original, and the dirt near
 * the blast. Look O turns the Black sky red once something has exploded in the round. Drawn in pixels of the field.
 *
 * @param struck Whether anything has exploded in the round so far.
 */
export function drawFlashUnder(
  context: CanvasRenderingContext2D,
  flash: Flash | null,
  look: FlashLook,
  now: number,
  field: { width: number; height: number; terrain: Terrain; scenery?: Scenery },
  soft: boolean,
  struck: boolean
) {
  if (look === "original") {
    if (struck && field.scenery?.sky === "black") {
      context.drawImage(
        picture(redSkies, context, field, "red", (red) => paintRedSky(red, field)),
        0,
        0,
        field.width,
        field.height
      );
    }
    return;
  }
  if (!flash || look === "none" || look === "core") return;
  const level = flashLevel(now - flash.at) * flash.strength * (soft ? SOFT_FLASH : 1);
  if (level <= 0) return;
  context.save();
  if (look === "white") {
    context.globalAlpha = WHITE_MOST * level;
    context.fillStyle = `rgb(${WHITE_LIGHT})`;
    context.fillRect(0, 0, field.width, field.height);
  } else {
    // The light is painted once for each flash and only blended in each frame: a gradient clipped to the sky, made
    // again in every frame, costs a 4K screen its frame rate
    const key = `${flash.x},${flash.y},${flash.radius}`;
    const lit = picture(skyLights, context, field, key, (light) => paintSkyLight(light, flash, field));
    context.globalCompositeOperation = "lighter";
    context.globalAlpha = level;
    context.drawImage(lit, 0, 0, field.width, field.height);
  }
  context.restore();
}

/**
 * The light of look C at its brightest: added to the sky, most at the top, as the lightning of the original adds it,
 * and to the ground and the tanks near the blast, fading with the distance.
 */
function paintSkyLight(
  context: CanvasRenderingContext2D,
  flash: Flash,
  field: { width: number; height: number; terrain: Terrain }
) {
  context.save();
  context.clip(skyPath(field.terrain, field.width));
  const sky = context.createLinearGradient(0, 0, 0, field.height);
  sky.addColorStop(0, "rgb(110, 110, 125)");
  sky.addColorStop(0.5, "rgb(60, 56, 52)");
  sky.addColorStop(1, "rgb(36, 30, 24)");
  context.fillStyle = sky;
  context.fillRect(0, 0, field.width, field.height);
  context.restore();
  const reach = Math.max(160, flash.radius * 4);
  const glow = context.createRadialGradient(flash.x, flash.y, 0, flash.x, flash.y, reach);
  glow.addColorStop(0, "rgba(255, 230, 180, 0.5)");
  glow.addColorStop(0.35, "rgba(255, 170, 90, 0.22)");
  glow.addColorStop(1, "rgba(255, 120, 40, 0)");
  context.globalCompositeOperation = "lighter";
  context.fillStyle = glow;
  context.fillRect(flash.x - reach, flash.y - reach, 2 * reach, 2 * reach);
}

/** How high a band of the red sky is, in rows of the 440 of the field of the original: as the Shaded sky. */
const RED_BAND = 15.5;
const ORIGINAL_ROWS = 440;

/**
 * The Black sky of the original after its first explosion: the bands of its Shaded sky in red, from #ff0000 at the
 * top, 4 lighter in green and blue at each band, measured (docs/ORIGINAL.md, "The flash of a nuke").
 */
function paintRedSky(context: CanvasRenderingContext2D, field: { width: number; height: number; terrain: Terrain }) {
  const unit = field.height / ORIGINAL_ROWS;
  context.clip(skyPath(field.terrain, field.width));
  for (let band = 0; band * RED_BAND < ORIGINAL_ROWS; band++) {
    const from = band * RED_BAND * unit;
    const to = Math.min(field.height, (band + 1) * RED_BAND * unit);
    context.fillStyle = `rgb(255, ${band * 4}, ${band * 4})`;
    // A little over the next band, so that no seam shows between them
    context.fillRect(0, from, field.width, to - from + 1);
  }
}

/** The side of the picture of the core of look B, in its pixels: it is drawn scaled. */
const CORE_SIZE = 256;
let corePicture: HTMLCanvasElement | null = null;

/** The core of look B at its brightest, painted once and drawn as large as it is at each moment. */
function core() {
  if (corePicture) return corePicture;
  corePicture = document.createElement("canvas");
  corePicture.width = corePicture.height = CORE_SIZE;
  const context = corePicture.getContext("2d");
  if (context) {
    const half = CORE_SIZE / 2;
    const glow = context.createRadialGradient(half, half, 0, half, half, half);
    glow.addColorStop(0, "rgba(255, 255, 250, 1)");
    glow.addColorStop(0.2, "rgba(255, 248, 215, 0.9)");
    glow.addColorStop(0.5, "rgba(255, 190, 110, 0.4)");
    glow.addColorStop(1, "rgba(255, 140, 60, 0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, CORE_SIZE, CORE_SIZE);
  }
  return corePicture;
}

/**
 * What is drawn over the explosions: look B, a white-hot core at the hit that blooms out, as the ball begins to grow,
 * and fades. Drawn in pixels of the field.
 */
export function drawFlashOver(
  context: CanvasRenderingContext2D,
  flash: Flash | null,
  look: FlashLook,
  now: number,
  soft: boolean
) {
  if (!flash || look !== "core") return;
  const age = now - flash.at;
  const level = flashLevel(age) * flash.strength * (soft ? SOFT_FLASH : 1);
  if (level <= 0) return;
  // From a third of the ball out to twice its size, fast at first
  const grown = 1 - Math.pow(1 - Math.min(1, age / FLASH_TIME), 3);
  const reach = Math.max(12, flash.radius * (0.35 + 1.65 * grown));
  // Laid over the ball, not added to it: adding light over so much of a 4K screen costs it frames
  context.save();
  context.globalAlpha = level;
  context.drawImage(core(), flash.x - reach, flash.y - reach, 2 * reach, 2 * reach);
  context.restore();
}

type Painted = { key: string; width: number; height: number; canvas: HTMLCanvasElement };
const skyLights = new WeakMap<Terrain, Painted>();
const redSkies = new WeakMap<Terrain, Painted>();

/**
 * A picture of the field at the size it is drawn at, painted once for its terrain, the size and a key, and then only
 * drawn: the light of a flash, or the red sky.
 */
function picture(
  made: WeakMap<Terrain, Painted>,
  context: CanvasRenderingContext2D,
  field: { width: number; height: number; terrain: Terrain },
  key: string,
  paint: (context: CanvasRenderingContext2D) => void
) {
  // As many pixels as the field has on the canvas
  const scale = context.getTransform().a || 1;
  const width = Math.max(1, Math.ceil(field.width * scale));
  const height = Math.max(1, Math.ceil(field.height * scale));
  const old = made.get(field.terrain);
  if (old && old.key === key && old.width === width && old.height === height) return old.canvas;
  const canvas = old?.canvas ?? document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const painting = canvas.getContext("2d");
  if (painting) {
    painting.setTransform(width / field.width, 0, 0, height / field.height, 0, 0);
    paint(painting);
  }
  made.set(field.terrain, { key, width, height, canvas });
  return canvas;
}

const skies = new WeakMap<Terrain, Path2D>();

/** The shape of the sky: the field above the top of the dirt of each column. Made once for each terrain. */
function skyPath(terrain: Terrain, width: number) {
  const made = skies.get(terrain);
  if (made) return made;
  const path = new Path2D();
  path.moveTo(0, 0);
  path.lineTo(width, 0);
  for (let x = terrain.length - 1; x >= 0; x--) {
    const top = terrain[x]?.[0] ?? Infinity;
    const y = Number.isFinite(top) ? top : 10000;
    path.lineTo(x + 1, y);
    path.lineTo(x, y);
  }
  path.closePath();
  skies.set(terrain, path);
  return path;
}
