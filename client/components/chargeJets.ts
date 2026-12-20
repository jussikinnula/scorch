/**
 * The Riot Charge, the Riot Blast and the Dirt Charge as what they do (issue 454), our own: how the original draws
 * them was not measured, and SCORCH drew a small ball at the turret, where the wedge just appeared. A riot charge is a billow of dust out of the turret, along
 * the wedge it clears; a Dirt Charge is a spray of dirt from the turret that lands as the wedge it throws.
 *
 * The wedge is read from the changes of the terrain that are told right after the charge goes off: the circles that
 * the simulation carves (or fills) from the turret outwards (`charge` in shared/sim/shots.ts). So its direction and
 * its reach are exactly those of the wedge on every screen, with Extra Dirt too, and nothing new is told. Everything
 * else comes from the place of the turret and the time since, so every screen draws the same. Only the look: the
 * wedge, its reach and the time do not change.
 *
 * The dust, the flying crumbs and the colours of the ground are the shared parts of dirtSpray.ts (issue 384).
 */
import type { FieldState } from "../../shared/protocol";
import { isDirt, TerrainOp } from "../../shared/sim/terrain";
import { findWeapon } from "../../shared/weapons";
import { hash } from "./blasts";
import { addClod, Clod, DIRT, DustPuff, dustColor, flyingDirt, groundColors, lightAt, shine } from "./dirtSpray";
import type { SkyWindFollow } from "./skyWind";
import { puffPictures } from "./smoke";

/** The wedge of a charge, as read from the changes of the terrain. Lengths are in pixels of the field. */
export interface Wedge {
  /** The end of the turret, where it went off. */
  x: number;
  y: number;
  /** Which way it points, in radians as on the canvas (y down). */
  direction: number;
  /** How wide, as an angle to each side of the direction. */
  spread: number;
  /** Where the wedge begins and how far it reaches from the turret: a Dirt Charge throws its dirt a little away. */
  near: number;
  reach: number;
  /** Whether it throws dirt (a Dirt Charge) instead of clearing it. */
  dirt: boolean;
}

/** Whether a weapon is a charge: it goes off at the turret, with no projectile. */
export const isCharge = (weapon: string) => findWeapon(weapon)?.kind === "charge";

/**
 * The wedge of a charge that went off at a place, read from the changes of the terrain told after it: the circles it
 * carved (or filled, for a Dirt Charge) along the way the turret points, the farthest of them where the wedge ends.
 * Null when the explosion is not that of a charge, or no such circles are among the changes.
 */
export function wedgeFrom(explosion: { x: number; y: number; weapon: string }, changes: readonly TerrainOp[]) {
  const weapon = findWeapon(explosion.weapon);
  if (weapon?.kind !== "charge") return null;
  const dirt = weapon.dirt === true;
  let [near, far, end] = [Infinity, -1, null as { x: number; y: number; r: number } | null];
  for (const change of changes) {
    if (change.op !== (dirt ? "fill" : "carve")) continue;
    const distance = Math.hypot(change.x - explosion.x, change.y - explosion.y);
    // The circles grow with the distance: one much larger than its distance would allow is something else
    if (distance > (weapon.radius ?? 60) * 4) continue;
    near = Math.min(near, distance);
    if (distance > far) [far, end] = [distance, change];
  }
  if (!end || far <= 0) return null;
  const wedge: Wedge = {
    x: explosion.x,
    y: explosion.y,
    direction: Math.atan2(end.y - explosion.y, end.x - explosion.x),
    spread: ((weapon.spread ?? 30) * Math.PI) / 180,
    near: dirt ? near : 0,
    reach: far + end.r,
    dirt
  };
  return wedge;
}

/**
 * How a charge looks: a billow of dust that rolls out along the wedge and hangs, with few crumbs, and no fire, as
 * the charges burn nothing. Our own values, chosen by Jussi on a trial page (PR 490) from four looks.
 */
export const JET = {
  /** How much dust, how large its puffs, and how long they hang, in seconds. */
  dust: 2.2,
  dustSize: 1.35,
  linger: 2.6,
  /** How strong the flying crumbs of a riot charge are, as for a spray of dirtSpray.ts. */
  crumbs: 0.45,
  /** How many clods a Dirt Charge throws into its wedge, as from a hose. */
  hose: 36
};

/** A charge as it is followed: its wedge, when it went off (on the clock of the beams), how far the wind had blown then. */
export interface ChargeSource {
  wedge: Wedge;
  start: number;
  blown: number | null;
  landed: Map<number, number>;
}

/** How long a charge is followed at most, in milliseconds: its dust, and its crumbs as they land. */
const FOLLOWED = Math.max(DIRT.flight, JET.linger * 1.4) * 1000;

/**
 * Takes the charges whose wedge has been read into those that are followed, and lets go of those that are over. now
 * is performance.now(), the clock of the beams.
 */
export function followCharges(
  sources: ChargeSource[],
  seen: WeakSet<object>,
  explosions: readonly { at: number; wedge?: Wedge }[],
  follow: Pick<SkyWindFollow, "blown">,
  now: number
): ChargeSource[] {
  const kept = sources.filter((source) => now < source.start + FOLLOWED);
  for (const explosion of explosions) {
    if (!explosion.wedge || seen.has(explosion)) continue;
    seen.add(explosion);
    kept.push({ wedge: explosion.wedge, start: explosion.at, blown: null, landed: new Map() });
  }
  for (const source of kept) if (source.blown === null && now >= source.start) source.blown = follow.blown;
  return kept;
}

/** How strong a wedge is, by its size: 1 for a Riot Charge (reach 72), two thirds more for a Riot Blast (120). */
export const sizeOf = (wedge: Wedge) => Math.min(2.2, Math.max(0.5, wedge.reach / 72));

/**
 * The puffs of dust of a charge at a time, in seconds since it went off: they burst out along the wedge, roll on a
 * little past it, swell, rise and thin, and the wind blows them. None start right over the turret, so that a buried
 * tank and its name are hidden for a moment only. With soft (prefers-reduced-motion), fewer that stand still.
 */
export function wedgePuffs(
  wedge: Wedge,
  seconds: number,
  blown: number,
  row: number,
  soft = false,
  particles = 1
): DustPuff[] {
  if (seconds <= 0) return [];
  const size = sizeOf(wedge);
  // A Dirt Charge throws dirt, not dust: a little, where it lands
  const amount = JET.dust * (wedge.dirt ? 0.35 : 1);
  const count = Math.max(1, Math.round(4 * amount * size ** 0.5 * particles * (soft ? 0.5 : 1)));
  const seed = hash(Math.round(wedge.x), Math.round(wedge.y), Math.round(wedge.reach), 454);
  const puffs: DustPuff[] = [];
  for (let each = 0; each < count; each++) {
    const h = (salt: number) => hash(seed, each, salt);
    const life = JET.linger * (0.65 + 0.7 * h(1)) * (wedge.dirt ? 0.7 : 1);
    if (seconds >= life) continue;
    const u = seconds / life;
    const angle = wedge.direction + (h(2) + h(3) - 1) * wedge.spread;
    // From the near end of the wedge (or a third of the way, for a riot charge) to a little past its end
    const start = wedge.dirt ? 0.55 : 0.3;
    const at = wedge.near + (wedge.reach - wedge.near) * (start + (1.05 - start) * h(4));
    const out = soft ? at : at * (1 - Math.exp(-seconds / 0.16)) + wedge.reach * 0.18 * seconds;
    const up = soft ? 0 : wedge.reach * (0.1 + 0.25 * h(5)) * (1 - Math.exp(-seconds / 1.2));
    const x = wedge.x + Math.cos(angle) * out + blown * DIRT.drift * row * (0.6 + 0.4 * h(6));
    const y = wedge.y + Math.sin(angle) * out - up;
    const swell = soft ? 1 : 0.5 + 0.9 * (1 - Math.exp(-seconds / 0.5));
    const radius = wedge.reach * (0.15 + 0.09 * h(7)) * JET.dustSize * swell * (0.8 + 0.2 * size);
    const alpha = DIRT.alpha * Math.min(1, seconds / 0.05) * (1 - u) ** 1.6 * (soft ? 0.6 : 1);
    // A puff that is nearly gone is hardly seen, and a large one costs as much to draw as a thick one
    if (alpha <= 0.05) continue;
    puffs.push({ x, y, wide: radius * 1.15, high: radius, alpha, picture: Math.floor(h(8) * 3) });
  }
  return puffs;
}

/** Where a piece goes from the turret to its place in the wedge: straight, a little lifted, and when it is there. */
function hoseFlight(wedge: Wedge, each: number, seed: number) {
  const h = (salt: number) => hash(seed, each, salt);
  // More of it far out, where the wedge is wider
  const distance = wedge.near + (wedge.reach - wedge.near) * Math.sqrt(h(1)) * 0.92;
  const angle = wedge.direction + (2 * h(2) - 1) * wedge.spread * 0.85;
  return {
    to: { x: wedge.x + Math.cos(angle) * distance, y: wedge.y + Math.sin(angle) * distance },
    leaves: h(3) * 0.2,
    takes: 0.08 + 0.08 * h(4) + distance / 1600,
    lift: distance * (0.08 + 0.1 * h(5))
  };
}

/**
 * The clods of a Dirt Charge at a time, in seconds since it went off: each leaves the turret, one after another as
 * from a hose, and flies to its place in the wedge, where it becomes the dirt that is there. None with soft.
 */
export function hoseClods(wedge: Wedge, seconds: number, soft = false, particles = 1): Clod[] {
  // The last clod has landed by then: leaves (0.2) and takes at most 0.16 and its distance over 1600
  if (soft || !wedge.dirt || seconds >= 0.36 + wedge.reach / 1600) return [];
  const count = Math.round(JET.hose * sizeOf(wedge) * particles);
  const seed = hash(Math.round(wedge.x), Math.round(wedge.y), Math.round(wedge.reach), 455);
  const clods: Clod[] = [];
  for (let each = 0; each < count; each++) {
    const { to, leaves, takes, lift } = hoseFlight(wedge, each, seed);
    const t = (seconds - leaves) / takes;
    if (t <= 0 || t >= 1) continue;
    const h = (salt: number) => hash(seed, each, salt);
    // Fast out of the turret, slowing as it comes down where it lands
    const along = 1 - (1 - t) ** 2;
    clods.push({
      x: wedge.x + (to.x - wedge.x) * along,
      y: wedge.y + (to.y - wedge.y) * along - lift * 4 * along * (1 - along),
      size: Math.min(3, wedge.reach * (0.012 + 0.022 * h(6))),
      turn: h(7) * 2 * Math.PI + seconds * 10,
      color: Math.min(3, Math.floor(h(8) * 3.4)),
      shape: h(9)
    });
  }
  return clods;
}

/** The crumbs that a riot charge blows out of its wedge: a spray of dirtSpray.ts along it. */
export function crumbSpray(wedge: Wedge) {
  return {
    x: wedge.x,
    y: wedge.y,
    size: wedge.reach * 0.85,
    direction: wedge.direction,
    spread: wedge.spread * 0.85,
    strength: JET.crumbs * (wedge.dirt ? 0.3 : 1)
  };
}

/** How many puffs and pieces are drawn at most for all charges at once, at the full quality. */
export const JET_PUFFS = 14;
export const JET_PIECES = 200;

/**
 * Draws the charges that are followed, in pixels of the field: the dust under, and the clods and crumbs over it.
 * With soft (prefers-reduced-motion) only a little dust that stands still; `particles` (the quality of the device)
 * draws a share of it.
 *
 * @param pixel A pixel of the screen, in pixels of the field: no piece is drawn smaller than that.
 */
export function drawCharges(
  context: CanvasRenderingContext2D,
  field: Pick<FieldState, "width" | "height" | "terrain" | "scenery">,
  sources: readonly ChargeSource[],
  follow: Pick<SkyWindFollow, "blown">,
  now: number,
  pixel: number,
  soft: boolean,
  particles = 1
) {
  if (sources.length === 0 || typeof document === "undefined") return;
  const live = sources.filter((source) => source.blown !== null && now >= source.start);
  if (live.length === 0) return;
  const row = field.height / 440;
  const sky = field.scenery?.sky ?? "plain";
  const colors = groundColors(field.scenery);
  const solid = (x: number, y: number) => isDirt(field.terrain, x, y);
  context.save();

  const puffs = live
    .flatMap((source) =>
      wedgePuffs(source.wedge, (now - source.start) / 1000, follow.blown - (source.blown ?? 0), row, soft, particles)
    )
    .sort((a, b) => b.alpha - a.alpha)
    .slice(0, Math.round(JET_PUFFS * particles));
  const pictures = puffs.length > 0 ? puffPictures(dustColor(field.scenery)) : [];
  if (pictures.length > 0) {
    context.imageSmoothingEnabled = true;
    for (const puff of puffs) {
      context.globalAlpha = puff.alpha;
      const picture = pictures[puff.picture % pictures.length];
      context.drawImage(picture, puff.x - puff.wide, puff.y - puff.high, 2 * puff.wide, 2 * puff.high);
    }
    context.globalAlpha = 1;
  }

  let left = Math.round(JET_PIECES * particles);
  for (const source of live) {
    const { wedge } = source;
    const seconds = (now - source.start) / 1000;
    const gain = lightAt(sky, wedge.y / field.height);
    const tones = colors.dirt.map((color) => shine(color, gain));

    if (left <= 0) continue;
    const spray = crumbSpray(wedge);
    const pieces = [
      ...hoseClods(wedge, seconds, soft, particles),
      ...(spray.strength > 0
        ? flyingDirt(spray, seconds, row, solid, source.landed, {
            soft,
            particles,
            tufts: colors.tufts,
            bottom: field.height
          })
        : [])
    ].slice(0, left);
    left -= pieces.length;
    for (let color = -1; color < 4; color++) {
      const these = pieces.filter((piece) => piece.color === color);
      if (these.length === 0) continue;
      const [red, green, blue] = color < 0 ? shine(colors.tuft, gain) : tones[color];
      context.fillStyle = `rgb(${red}, ${green}, ${blue})`;
      context.beginPath();
      for (const piece of these) addClod(context, piece, pixel * 0.6);
      context.fill();
    }
  }
  context.restore();
}
