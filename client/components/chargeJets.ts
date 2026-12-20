/**
 * The Riot Charge, the Riot Blast and the Dirt Charge as what they do (issue 454), our own: the original shows a
 * small ball at the turret, and the wedge just appears. A riot charge is a blast of dust and crumbs out of the turret,
 * shaped as the wedge it clears; a Dirt Charge is a spray of dirt from the turret that lands as the wedge it throws.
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
 * How a charge looks (CHARGE_LOOKS). The strengths are from 0 (none) up; the trial page (#/charges) shows them side
 * by side, and CHARGE_LOOK is the one in the game.
 */
export interface ChargeLook {
  name: string;
  /** Whether it is the small light blue ball at the turret, as before: no jet. */
  ball?: boolean;
  /** How bright the flash at the muzzle is, and the shock that runs out along the wedge. */
  flash: number;
  shock: number;
  /** How much dust, how large its puffs, and how long they hang, in seconds. */
  dust: number;
  dustSize: number;
  linger: number;
  /** How strong the flying crumbs of a riot charge are, as for a spray of dirtSpray.ts. */
  crumbs: number;
  /** How many streaks of dirt shoot out along the wedge. */
  streaks: number;
  /** How many clods a Dirt Charge throws into its wedge, as from a hose. */
  hose: number;
}

/** The looks to choose from. Our own values, chosen by eye. */
export const CHARGE_LOOKS: readonly ChargeLook[] = [
  { name: "0 · Now", ball: true, flash: 0, shock: 0, dust: 0, dustSize: 0, linger: 0, crumbs: 0, streaks: 0, hose: 0 },
  // A blast: a flash and a shock at the muzzle, a jet of crumbs along the wedge and dust that soon thins
  { name: "1 · Blast", flash: 1, shock: 1, dust: 1, dustSize: 1, linger: 1.6, crumbs: 1, streaks: 0, hose: 40 },
  // A cloud: no fire, a thick billow of dust that rolls out along the wedge and hangs, few crumbs
  { name: "2 · Cloud", flash: 0, shock: 0, dust: 2.2, dustSize: 1.35, linger: 2.6, crumbs: 0.45, streaks: 0, hose: 36 },
  // Streaks: a bright flash and lines of dirt that shoot out along the wedge, hardly any dust
  {
    name: "3 · Streaks",
    flash: 1.4,
    shock: 0.6,
    dust: 0.35,
    dustSize: 0.8,
    linger: 1,
    crumbs: 0.7,
    streaks: 26,
    hose: 0
  }
];

/** The look in the game. */
export const CHARGE_LOOK = 1;

/** A charge as it is followed: its wedge, when it went off (on the clock of the beams), how far the wind had blown then. */
export interface ChargeSource {
  wedge: Wedge;
  start: number;
  blown: number | null;
  landed: Map<number, number>;
}

/** How long a charge is followed at most, in milliseconds: its dust, and its crumbs as they land. */
const FOLLOWED = Math.max(DIRT.flight, ...CHARGE_LOOKS.map((look) => look.linger * 1.4)) * 1000;

/** How long the flash at the muzzle and the shock last, in milliseconds. */
export const FLASH_TIME = 110;
export const SHOCK_TIME = 260;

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
  look: ChargeLook,
  seconds: number,
  blown: number,
  row: number,
  soft = false,
  particles = 1
): DustPuff[] {
  if (seconds <= 0 || look.dust <= 0) return [];
  const size = sizeOf(wedge);
  // A Dirt Charge throws dirt, not dust: a little, where it lands
  const amount = look.dust * (wedge.dirt ? 0.35 : 1);
  const count = Math.max(1, Math.round(4 * amount * size ** 0.5 * particles * (soft ? 0.5 : 1)));
  const seed = hash(Math.round(wedge.x), Math.round(wedge.y), Math.round(wedge.reach), 454);
  const puffs: DustPuff[] = [];
  for (let each = 0; each < count; each++) {
    const h = (salt: number) => hash(seed, each, salt);
    const life = look.linger * (0.65 + 0.7 * h(1)) * (wedge.dirt ? 0.7 : 1);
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
    const radius = wedge.reach * (0.15 + 0.09 * h(7)) * look.dustSize * swell * (0.8 + 0.2 * size);
    const alpha = DIRT.alpha * Math.min(1, seconds / 0.05) * (1 - u) ** 1.6 * (soft ? 0.6 : 1);
    if (alpha <= 0.005) continue;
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
export function hoseClods(wedge: Wedge, look: ChargeLook, seconds: number, soft = false, particles = 1): Clod[] {
  // The last clod has landed by then: leaves (0.2) and takes at most 0.16 and its distance over 1600
  if (soft || look.hose <= 0 || !wedge.dirt || seconds >= 0.36 + wedge.reach / 1600) return [];
  const count = Math.round(look.hose * sizeOf(wedge) * particles);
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

/** A streak of dirt as it is drawn: from where its tail is to its head, how clear, and which colour of the ground. */
export interface Streak {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  alpha: number;
  color: number;
}

/**
 * The streaks of a charge at a time, in seconds since it went off: lines of dirt that shoot out of the turret along
 * the wedge and a little past it for a riot charge, to where they land in it for a Dirt Charge, and fade. None with soft.
 */
export function streaksOf(wedge: Wedge, look: ChargeLook, seconds: number, soft = false, particles = 1): Streak[] {
  // The last has faded by then: it starts at most 0.06 late, runs at most 0.2 and fades in 0.25
  if (soft || look.streaks <= 0 || seconds >= 0.51) return [];
  const count = Math.round(look.streaks * sizeOf(wedge) ** 0.7 * particles);
  const seed = hash(Math.round(wedge.x), Math.round(wedge.y), Math.round(wedge.reach), 456);
  const streaks: Streak[] = [];
  for (let each = 0; each < count; each++) {
    const h = (salt: number) => hash(seed, each, salt);
    const t = seconds - h(1) * 0.06;
    if (t <= 0) continue;
    const angle = wedge.direction + (2 * h(2) - 1) * wedge.spread * 0.95;
    const far = wedge.dirt
      ? wedge.near + (wedge.reach - wedge.near) * (0.4 + 0.55 * h(3))
      : wedge.reach * (0.85 + 0.55 * h(3));
    const run = 0.12 + 0.08 * h(4);
    const head = far * (1 - (1 - Math.min(1, t / run)) ** 3);
    const tail = Math.max(0, head - wedge.reach * (0.35 + 0.3 * h(5)) * (1 - Math.max(0, t - run) / 0.25));
    const alpha = Math.min(1, t / 0.02) * (t < run ? 1 : Math.max(0, 1 - (t - run) / 0.25));
    if (alpha <= 0.01 || head - tail < 0.5) continue;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    streaks.push({
      x0: wedge.x + cos * tail,
      y0: wedge.y + sin * tail,
      x1: wedge.x + cos * head,
      y1: wedge.y + sin * head,
      alpha,
      color: Math.min(3, Math.floor(h(6) * 3.4))
    });
  }
  return streaks;
}

/** The crumbs that a riot charge blows out of its wedge: a spray of dirtSpray.ts along it. */
export function crumbSpray(wedge: Wedge, look: ChargeLook) {
  return {
    x: wedge.x,
    y: wedge.y,
    size: wedge.reach * 0.85,
    direction: wedge.direction,
    spread: wedge.spread * 0.85,
    strength: look.crumbs * (wedge.dirt ? 0.3 : 1)
  };
}

const css = ([red, green, blue]: readonly number[], alpha = 1) => `rgba(${red}, ${green}, ${blue}, ${alpha})`;

/** The flash at the muzzle of a riot charge: a short white light in the shape of the wedge, brightest at the turret. */
function drawFlash(context: CanvasRenderingContext2D, wedge: Wedge, look: ChargeLook, time: number) {
  if (wedge.dirt || look.flash <= 0 || time < 0 || time >= FLASH_TIME) return;
  const t = time / FLASH_TIME;
  const reach = wedge.reach * (0.45 + 0.35 * Math.min(1, look.flash)) * (0.6 + 0.4 * Math.min(1, t * 3));
  const light = context.createRadialGradient(wedge.x, wedge.y, 0, wedge.x, wedge.y, reach);
  const alpha = Math.min(1, 0.85 * look.flash) * (1 - t) ** 1.5;
  light.addColorStop(0, `rgba(255, 255, 250, ${alpha})`);
  light.addColorStop(0.35, `rgba(255, 236, 190, ${alpha * 0.7})`);
  light.addColorStop(1, "rgba(255, 220, 160, 0)");
  context.fillStyle = light;
  context.beginPath();
  context.moveTo(wedge.x, wedge.y);
  context.arc(wedge.x, wedge.y, reach, wedge.direction - wedge.spread * 1.1, wedge.direction + wedge.spread * 1.1);
  context.closePath();
  context.fill();
  // A small round light at the muzzle itself
  context.fillStyle = `rgba(255, 255, 245, ${alpha})`;
  context.beginPath();
  context.arc(wedge.x, wedge.y, Math.max(2, wedge.reach * 0.08) * (1 - t * 0.5), 0, 2 * Math.PI);
  context.fill();
}

/** The shock of a riot charge: a pale front of air that runs out along the wedge, as far as a little past its end. */
function drawShock(context: CanvasRenderingContext2D, wedge: Wedge, look: ChargeLook, time: number, pixel: number) {
  if (wedge.dirt || look.shock <= 0 || time < 0 || time >= SHOCK_TIME) return;
  const t = time / SHOCK_TIME;
  const radius = wedge.reach * (0.25 + 1.15 * (1 - (1 - t) ** 3));
  context.strokeStyle = `rgba(255, 252, 240, ${Math.min(1, 0.45 * look.shock) * (1 - t) ** 1.4})`;
  context.lineWidth = Math.max(pixel * 1.5, wedge.reach * 0.045 * (1 - t * 0.5));
  context.lineCap = "round";
  context.beginPath();
  context.arc(wedge.x, wedge.y, radius, wedge.direction - wedge.spread * 1.15, wedge.direction + wedge.spread * 1.15);
  context.stroke();
}

/** How many puffs and pieces are drawn at most for all charges at once, at the full quality. */
export const JET_PUFFS = 20;
export const JET_PIECES = 200;

/**
 * Draws the charges that are followed, in pixels of the field, in a look: the dust under, then the flash and the
 * shock, the streaks, and the clods and crumbs over them. With soft (prefers-reduced-motion) only a little dust that
 * stands still; `particles` (the quality of the device) draws a share of the rest.
 *
 * @param pixel A pixel of the screen, in pixels of the field: no line or piece is drawn thinner than that.
 */
export function drawCharges(
  context: CanvasRenderingContext2D,
  field: Pick<FieldState, "width" | "height" | "terrain" | "scenery">,
  sources: readonly ChargeSource[],
  look: ChargeLook,
  follow: Pick<SkyWindFollow, "blown">,
  now: number,
  pixel: number,
  soft: boolean,
  particles = 1
) {
  if (look.ball || sources.length === 0 || typeof document === "undefined") return;
  const live = sources.filter((source) => source.blown !== null && now >= source.start);
  if (live.length === 0) return;
  const row = field.height / 440;
  const sky = field.scenery?.sky ?? "plain";
  const colors = groundColors(field.scenery);
  const solid = (x: number, y: number) => isDirt(field.terrain, x, y);
  context.save();

  const puffs = live
    .flatMap((source) =>
      wedgePuffs(
        source.wedge,
        look,
        (now - source.start) / 1000,
        follow.blown - (source.blown ?? 0),
        row,
        soft,
        particles
      )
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
    const time = now - source.start;
    const seconds = time / 1000;
    if (!soft) {
      drawFlash(context, wedge, look, time);
      drawShock(context, wedge, look, time, pixel);
    }
    const gain = lightAt(sky, wedge.y / field.height);
    const tones = colors.dirt.map((color) => shine(color, gain));

    const streaks = streaksOf(wedge, look, seconds, soft, particles);
    if (streaks.length > 0) {
      context.lineCap = "round";
      context.lineWidth = Math.max(pixel * 1.2, Math.min(2, wedge.reach * 0.025));
      for (const streak of streaks) {
        context.strokeStyle = css(tones[streak.color], streak.alpha);
        context.beginPath();
        context.moveTo(streak.x0, streak.y0);
        context.lineTo(streak.x1, streak.y1);
        context.stroke();
      }
    }

    if (left <= 0) continue;
    const spray = crumbSpray(wedge, look);
    const pieces = [
      ...hoseClods(wedge, look, seconds, soft, particles),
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
      context.fillStyle = css(color < 0 ? shine(colors.tuft, gain) : tones[color]);
      context.beginPath();
      for (const piece of these) addClod(context, piece, pixel * 0.6);
      context.fill();
    }
  }
  context.restore();
}
