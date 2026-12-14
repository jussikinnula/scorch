/**
 * The bodies of the sky, our own (issues 276, 277 and 281): a sun of the Sunset sky that looks real, and on the Stars
 * sky a moon, shooting stars and an aurora. The sun and the moon stand still, so they are drawn into the sky layer
 * once for a round and a size of the screen (drawSun, drawMoon); the shooting stars and the aurora move, and are drawn
 * on every frame, cheaply (drawSkyMotion). Everything comes from the seed of the round and the clock, so every screen
 * sees the same. They are only drawn: nothing in the game changes.
 *
 * While their looks are tried on the page #/skies, each has a few looks to choose from.
 */
import type { FieldState } from "../../shared/protocol";
import type { Terrain } from "../../shared/sim/terrain";

/** The height of the playing area of the original in 640x480, to which the sizes here are measured. */
const ORIGINAL_HEIGHT = 440;

/** A number from 0 to 1 for two whole numbers, the same for the same two. */
export function hash2(a: number, b: number) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A source of numbers from 0 to 1 for a seed and a number, the same for the same two. */
function numbers(seed: number, slot: number) {
  let at = 0;
  return () => hash2(hash2(seed, slot) * 4294967296, at++);
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const smoothstep = (low: number, high: number, value: number) => smooth(clamp((value - low) / (high - low)));

/** Smooth noise along a line, from 0 to 1. */
function noise1(x: number, seed: number) {
  const i = Math.floor(x);
  return hash2(i, seed) + (hash2(i + 1, seed) - hash2(i, seed)) * smooth(x - i);
}

/** Smooth noise in space, from 0 to 1. */
function noise3(x: number, y: number, z: number, seed: number) {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [smooth(x - i), smooth(y - j), smooth(z - k)];
  const at = (a: number, b: number, c: number) => hash2(hash2(a, b) * 4294967296 + c * 7919, seed);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  return lerp(
    lerp(lerp(at(i, j, k), at(i + 1, j, k), u), lerp(at(i, j + 1, k), at(i + 1, j + 1, k), u), v),
    lerp(lerp(at(i, j, k + 1), at(i + 1, j, k + 1), u), lerp(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), u), v),
    w
  );
}

function fbm3(x: number, y: number, z: number, seed: number, octaves: number) {
  let [sum, weight, total] = [0, 1, 0];
  for (let octave = 0; octave < octaves; octave++) {
    sum += weight * noise3(x, y, z, seed + octave);
    total += weight;
    weight /= 2;
    [x, y, z] = [x * 2.03, y * 2.03, z * 2.03];
  }
  return sum / total;
}

// --- The sun --------------------------------------------------------------------------------------------------------

/** How the sun of the Sunset sky looks, while its looks are tried: flat is the yellow disc of the original. */
export type SunLook = "flat" | "limb" | "glow" | "haze" | "rays";

/**
 * Draws the sun half set in the middle of the bottom of the field, where the original has it and as large (215 rows
 * of its 440): flat as the original's, or with a bright core darkening to its edge, a glow into the bands of the sky,
 * reddening low down, streaks of haze across it and rays.
 */
export function drawSun(
  context: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  look: SunLook,
  seed: number
) {
  const unit = height / ORIGINAL_HEIGHT;
  const [x, y, radius] = [left + width / 2, top + height, 215 * unit];
  const disc = () => {
    context.beginPath();
    context.arc(x, y, radius, Math.PI, 2 * Math.PI);
    context.closePath();
  };
  if (look === "flat") {
    context.fillStyle = "#ffff00";
    disc();
    context.fill();
    return;
  }
  const random = numbers(seed, 276);
  context.save();
  context.globalCompositeOperation = "screen";
  if (look === "rays") {
    // Light through gaps in the haze, fanning out from the sun: each ray is soft at its sides, drawn as wedges inside
    // each other, and fades out into the sky
    for (let ray = 0; ray < 14; ray++) {
      const angle = Math.PI * (1.08 + 0.84 * ((ray + 0.2 + 0.6 * random()) / 14));
      const spread = 0.02 + 0.035 * random();
      const reach = radius * (2 + 1.2 * random());
      const strength = 0.025 + 0.03 * random();
      const light = context.createRadialGradient(x, y, radius, x, y, reach);
      light.addColorStop(0, `rgba(255, 220, 160, ${strength})`);
      light.addColorStop(0.4, `rgba(255, 200, 150, ${strength * 0.5})`);
      light.addColorStop(1, "rgba(255, 170, 120, 0)");
      context.fillStyle = light;
      for (const part of [1, 0.65, 0.35]) {
        context.beginPath();
        context.moveTo(x, y);
        context.arc(x, y, reach, angle - spread * part, angle + spread * part);
        context.closePath();
        context.fill();
      }
    }
  }
  if (look !== "limb") {
    // The glow of the sun into the bands of the sky around it: wide and faint, and nearer and brighter
    const wide = context.createRadialGradient(x, y, radius * 0.9, x, y, radius * 3);
    wide.addColorStop(0, "rgba(255, 170, 70, 0.35)");
    wide.addColorStop(0.35, "rgba(255, 120, 80, 0.12)");
    wide.addColorStop(1, "rgba(255, 90, 90, 0)");
    context.fillStyle = wide;
    context.fillRect(left, top, width, height);
    const near = context.createRadialGradient(x, y, radius * 0.97, x, y, radius * 1.35);
    near.addColorStop(0, "rgba(255, 230, 150, 0.85)");
    near.addColorStop(0.25, "rgba(255, 200, 110, 0.35)");
    near.addColorStop(1, "rgba(255, 180, 90, 0)");
    context.fillStyle = near;
    context.fillRect(left, top, width, height);
  } else {
    const edge = context.createRadialGradient(x, y, radius * 0.97, x, y, radius * 1.12);
    edge.addColorStop(0, "rgba(255, 200, 90, 0.55)");
    edge.addColorStop(1, "rgba(255, 170, 80, 0)");
    context.fillStyle = edge;
    context.fillRect(left, top, width, height);
  }
  context.restore();

  // The disc, brightest in the middle and darker and redder towards its edge, as a star is (limb darkening)
  const face = context.createRadialGradient(x, y, 0, x, y, radius);
  face.addColorStop(0, "#ffffff");
  face.addColorStop(0.55, "#fffad0");
  face.addColorStop(0.8, "#fff08a");
  face.addColorStop(0.92, "#ffd658");
  face.addColorStop(0.98, "#ffb640");
  face.addColorStop(1, "#ff9e30");
  context.fillStyle = face;
  disc();
  context.fill();

  if (look === "haze" || look === "rays") {
    context.save();
    disc();
    context.clip();
    // Redder where it sinks: the low sun is seen through more air
    const low = context.createLinearGradient(0, y - radius, 0, y);
    low.addColorStop(0, "rgba(255, 90, 30, 0)");
    low.addColorStop(0.45, "rgba(255, 90, 30, 0.12)");
    low.addColorStop(1, "rgba(240, 50, 20, 0.6)");
    context.fillStyle = low;
    context.fillRect(x - radius, y - radius, 2 * radius, radius);
    context.restore();
    // Thin streaks of haze across it and out over the sky, lit at their edges
    for (let streak = 0; streak < 5; streak++) {
      const at = y - radius * (0.12 + 0.62 * random());
      const long = radius * (0.9 + 1.4 * random());
      const thin = radius * (0.012 + 0.025 * random());
      const middle = x + radius * (random() - 0.5) * 1.2;
      context.save();
      context.translate(middle, at);
      context.scale(long, thin);
      const shade = context.createRadialGradient(0, 0, 0, 0, 0, 1);
      shade.addColorStop(0, `rgba(170, 60, 80, ${0.3 + 0.25 * random()})`);
      shade.addColorStop(0.6, "rgba(190, 70, 90, 0.15)");
      shade.addColorStop(1, "rgba(200, 80, 100, 0)");
      context.fillStyle = shade;
      context.beginPath();
      context.arc(0, 0, 1, 0, 2 * Math.PI);
      context.fill();
      context.restore();
    }
  }
}

// --- The moon -------------------------------------------------------------------------------------------------------

/** How the moon looks, while its looks are tried. */
export type MoonLook = "clear" | "glow" | "large" | "ring";

/** The phase of the moon: how much of its disc is lit, from 0 to 1, and whether it is waxing (lit on the right). */
export interface MoonPhase {
  lit: number;
  waxing: boolean;
}

export const MOON_PHASES = {
  full: { lit: 1, waxing: true },
  gibbous: { lit: 0.8, waxing: true },
  half: { lit: 0.5, waxing: false },
  crescent: { lit: 0.18, waxing: true }
} satisfies Record<string, MoonPhase>;

/** The phase of the moon of a round, from its seed: any from a thin crescent to full, waxing or waning. */
export function moonPhase(seed: number): MoonPhase {
  const random = numbers(seed, 2771);
  return { lit: 0.12 + 0.88 * random() ** 0.7, waxing: random() < 0.5 };
}

/** The radius of the moon in rows of the original, by its look. */
const MOON_RADIUS: Record<MoonLook, number> = { clear: 15, glow: 17, large: 25, ring: 17 };

/**
 * Where the moon of a round is, from its seed, in parts of the width and the height of the field: high enough that no
 * land reaches it, and clear of the wind written in the top right corner.
 */
export function moonPlace(seed: number) {
  const random = numbers(seed, 2772);
  return { x: 0.12 + 0.52 * random(), y: 0.13 + 0.1 * random() };
}

/** The face of the moon is the same in every round, as the real one's is: only its phase and place change. */
const MOON_FACE = 277;

interface Crater {
  center: [number, number, number];
  radius: number;
  depth: number;
  bright: number;
  rays: boolean;
  across: [number, number, number];
  up: [number, number, number];
}

function makeCraters(): Crater[] {
  const random = numbers(MOON_FACE, 1);
  const craters: Crater[] = [];
  for (let k = 0; k < 90; k++) {
    // On the face towards us, spread evenly over the sphere
    const z = 0.05 + 0.95 * random();
    const angle = 2 * Math.PI * random();
    const ring = Math.sqrt(1 - z * z);
    const center: [number, number, number] = [ring * Math.cos(angle), ring * Math.sin(angle), z];
    // Many small and a few large
    const radius = 0.018 + 0.16 * random() ** 3.2;
    const rays = k < 2;
    const across = normalize(cross(center, [0, 1, 0.0001]));
    craters.push({
      center,
      radius: rays ? 0.035 : radius,
      depth: 0.5 + 0.5 * random(),
      bright: rays ? 0.25 : 0.12 * random() - 0.02,
      rays,
      across,
      up: cross(center, across)
    });
  }
  return craters;
}

function cross(a: number[], b: number[]): [number, number, number] {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalize(v: [number, number, number]): [number, number, number] {
  const length = Math.hypot(...v) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

let craters: Crater[] | null = null;

/**
 * The picture of the moon, a disc of a radius in pixels of the screen, drawn from nothing: dark seas and bright
 * highlands, craters with rims that throw shadows near the line between day and night and none at full moon, bright
 * rays around two young craters, a soft edge to the night side and the faint earthshine on it. It is lit as the moon
 * is, almost evenly to its edge (after Lommel and Seeliger), so a full moon is a flat bright disc as the real one is.
 */
export function moonPixels(radius: number, phase: MoonPhase, tilt = -0.35) {
  craters ??= makeCraters();
  const size = Math.ceil(2 * radius) + 2;
  const middle = size / 2;
  const pixels = new Uint8ClampedArray(size * size * 4);
  // The direction of the sun: behind the moon at new moon, behind us at full
  const phaseAngle = Math.acos(clamp(2 * phase.lit - 1, -1, 1));
  const side = phase.waxing ? 1 : -1;
  const sideways = Math.sin(phaseAngle) * side;
  const light = [sideways * Math.cos(tilt), sideways * Math.sin(tilt), Math.cos(phaseAngle)];
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const nx = (column + 0.5 - middle) / radius;
      const ny = (row + 0.5 - middle) / radius;
      const away = Math.hypot(nx, ny);
      const cover = clamp((1 - away) * radius + 0.5);
      if (cover <= 0) continue;
      const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, away) ** 2));
      const n = [nx, -ny, nz];
      // The seas: dark, smooth, a little blue; and the grain of the highlands
      const sea = smoothstep(0.47, 0.6, fbm3(n[0] * 1.2 + 3, n[1] * 1.2 + 1, n[2] * 1.2, MOON_FACE, 3));
      const grain = fbm3(n[0] * 9, n[1] * 9, n[2] * 9, MOON_FACE + 9, 3);
      let albedo = 0.95 - 0.38 * sea + 0.14 * (grain - 0.5) * (1 - 0.6 * sea);
      let slope = 0;
      for (const crater of craters) {
        const v = [n[0] - crater.center[0], n[1] - crater.center[1], n[2] - crater.center[2]];
        const distance = Math.hypot(v[0], v[1], v[2]);
        const reach = crater.rays ? 7 : 1.3;
        const t = distance / crater.radius;
        if (t >= reach) continue;
        // Which way is out from the middle of the crater, and how the sun falls along it
        const out = distance > 1e-6 ? [v[0] / distance, v[1] / distance, v[2] / distance] : [0, 0, 0];
        const towards = out[0] * light[0] + out[1] * light[1] + out[2] * light[2];
        if (t < 1) {
          // The bowl: its wall facing the sun is lit, the other in shadow
          slope -= towards * crater.depth * 0.9 * t ** 1.5;
          albedo += crater.bright * (1 - t) * 0.6 - 0.04 * crater.depth * (1 - t);
        } else if (t < 1.3) {
          // The rim stands up and falls away outside
          const rim = 1 - (t - 1) / 0.3;
          slope += towards * crater.depth * 0.5 * rim;
          albedo += 0.07 * rim;
        }
        if (crater.rays && t > 0.8) {
          const a = Math.atan2(
            v[0] * crater.up[0] + v[1] * crater.up[1] + v[2] * crater.up[2],
            v[0] * crater.across[0] + v[1] * crater.across[1] + v[2] * crater.across[2]
          );
          const ray = noise1(((a + Math.PI) / (2 * Math.PI)) * 23, MOON_FACE + 5) ** 5;
          albedo += 0.5 * ray * (1 - t / reach) * (t < 1.4 ? (t - 0.8) / 0.6 : 1);
        }
      }
      // The relief shows only where the sun falls from the side: at full moon it casts no shadows
      const facing = n[0] * light[0] + n[1] * light[1] + n[2] * light[2] + slope * 0.5 * Math.sin(phaseAngle);
      // Lit almost evenly out to the edge, and fading to nothing at the line between day and night
      const lit = Math.max(0, facing);
      const shine = 0.85 * ((2 * lit) / (lit + nz + 0.004)) + 0.15 * lit;
      const day = smoothstep(0, 0.05, facing);
      // The night side shows the sky through it, and the faint light of the earth on it, most at a thin crescent
      const earthshine = 0.35 * (1 - phase.lit) ** 2;
      const level = clamp(albedo) * Math.min(1.05, shine) + 0.12 * earthshine * albedo * (1 - day);
      const at = (row * size + column) * 4;
      pixels[at] = 255 * Math.min(1, level * (1.02 - 0.03 * sea)) ** 0.75;
      pixels[at + 1] = 255 * Math.min(1, level * (1 - 0.01 * sea)) ** 0.75;
      pixels[at + 2] = 255 * Math.min(1, level * (0.95 + 0.05 * sea) + 0.02 * (1 - day)) ** 0.75;
      pixels[at + 3] = 255 * cover * (day + (1 - day) * earthshine);
    }
  }
  return { pixels, size };
}

/**
 * Draws the moon of a Stars round into its sky: first a darkening of the sky around it, which dims the stars near it as
 * a bright moon does, then its halo, then the moon itself.
 */
export function drawMoon(
  context: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  look: MoonLook,
  phase: MoonPhase,
  seed: number,
  sky = "#141428"
) {
  if (typeof document === "undefined") return;
  const unit = height / ORIGINAL_HEIGHT;
  const radius = MOON_RADIUS[look] * unit;
  const place = moonPlace(seed);
  const [x, y] = [left + place.x * width, top + place.y * height];
  const bright = 0.35 + 0.65 * phase.lit;
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(sky.slice(at, at + 2), 16));

  // The stars near a bright moon fade into its light
  const dim = context.createRadialGradient(x, y, radius, x, y, radius * (look === "clear" ? 5 : 8));
  dim.addColorStop(0, `rgba(${red}, ${green}, ${blue}, ${0.95 * bright})`);
  dim.addColorStop(0.5, `rgba(${red}, ${green}, ${blue}, ${0.5 * bright})`);
  dim.addColorStop(1, `rgba(${red}, ${green}, ${blue}, 0)`);
  context.fillStyle = dim;
  context.fillRect(x - radius * 8, y - radius * 8, radius * 16, radius * 16);

  context.save();
  context.globalCompositeOperation = "screen";
  const halo = (from: number, to: number, alpha: number) => {
    const glow = context.createRadialGradient(x, y, radius * from, x, y, radius * to);
    glow.addColorStop(0, `rgba(185, 195, 225, ${alpha * bright})`);
    glow.addColorStop(0.3, `rgba(150, 160, 205, ${alpha * bright * 0.35})`);
    glow.addColorStop(1, "rgba(120, 130, 190, 0)");
    context.fillStyle = glow;
    context.fillRect(x - radius * to, y - radius * to, radius * to * 2, radius * to * 2);
  };
  if (look === "clear") halo(0.95, 2.2, 0.35);
  else halo(0.95, look === "large" ? 4 : 5, 0.45);
  if (look === "ring") {
    // The ring of 22 degrees that ice in high cloud makes around the moon, faint and red on its inside
    const ring = context.createRadialGradient(x, y, radius * 4.4, x, y, radius * 6.2);
    ring.addColorStop(0, "rgba(160, 120, 130, 0)");
    ring.addColorStop(0.3, `rgba(190, 160, 165, ${0.14 * bright})`);
    ring.addColorStop(0.45, `rgba(170, 180, 215, ${0.1 * bright})`);
    ring.addColorStop(1, "rgba(150, 160, 210, 0)");
    context.fillStyle = ring;
    context.fillRect(x - radius * 6.2, y - radius * 6.2, radius * 12.4, radius * 12.4);
  }
  context.restore();

  // The night side of the moon hides the stars and some of the glow behind it, and is a little darker than the sky
  const disc = context.createRadialGradient(x, y, radius * 0.9, x, y, radius * 1.02);
  disc.addColorStop(0, `rgba(${red}, ${green}, ${blue}, 0.5)`);
  disc.addColorStop(1, `rgba(${red}, ${green}, ${blue}, 0)`);
  context.fillStyle = disc;
  context.beginPath();
  context.arc(x, y, radius * 1.02, 0, 2 * Math.PI);
  context.fill();

  const { pixels, size } = moonPixels(radius, phase);
  const picture = document.createElement("canvas");
  picture.width = picture.height = size;
  const drawing = picture.getContext("2d");
  if (!drawing) return;
  drawing.putImageData(new ImageData(pixels, size, size), 0, 0);
  context.drawImage(picture, x - size / 2, y - size / 2);
}

// --- What moves: shooting stars and the aurora -----------------------------------------------------------------------

/** How a shooting star looks, while its looks are tried. */
export type MeteorLook = "thin" | "glow" | "train";

/** How the aurora looks, while its looks are tried. */
export type AuroraLook = "green" | "red" | "violet";

/** The shooting stars of a time: they are looked for in slots of the clock of this many milliseconds. */
const METEOR_SLOT = 6000;
/** How likely a slot is to have a shooting star: about one in 27 seconds. */
const METEOR_CHANCE = 0.22;
/** How likely a shooting star is to have another close after it. */
const METEOR_TWIN = 0.2;
/** How long the train that some leave behind them glows, in milliseconds. */
const TRAIN_TIME = 1600;

/** A shooting star: when it starts (ms of the clock), how long it takes, and where it goes in parts of the field. */
export interface Meteor {
  start: number;
  time: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  bright: number;
}

function meteor(random: () => number, start: number, from?: Meteor): Meteor {
  // Two close together come from the same point of the sky, so they fly almost the same way; each falls at a slant
  const leftward = from ? from.dx < 0 : random() < 0.5;
  const slope = from ? Math.atan2(from.dy, Math.abs(from.dx)) + (random() - 0.5) * 0.15 : 0.25 + 0.6 * random();
  const length = 0.1 + 0.18 * random();
  return {
    start,
    time: 300 + 500 * random(),
    x: from ? from.x + (random() - 0.5) * 0.15 : leftward ? 0.3 + 0.65 * random() : 0.05 + 0.65 * random(),
    y: from ? from.y + (random() - 0.5) * 0.06 : 0.03 + 0.18 * random(),
    dx: (leftward ? -1 : 1) * Math.cos(slope) * length,
    dy: Math.sin(slope) * length,
    bright: 0.6 + 0.4 * random()
  };
}

/** The shooting stars of a round that may be seen at a time, from the seed and the clock. */
export function meteorsAt(seed: number, time: number): Meteor[] {
  const found: Meteor[] = [];
  const slot = Math.floor(time / METEOR_SLOT);
  for (let k = slot - 1; k <= slot; k++) {
    const random = numbers(seed, k);
    if (random() >= METEOR_CHANCE) continue;
    const first = meteor(random, k * METEOR_SLOT + random() * METEOR_SLOT);
    found.push(first);
    if (random() < METEOR_TWIN) found.push(meteor(random, first.start + 300 + 1200 * random(), first));
  }
  return found;
}

/** A shooting star fired at a time by hand, on the page #/skies. */
export function firedMeteor(time: number): Meteor {
  return meteor(numbers(time, 7), time);
}

/** The highest point of the land in a field, in its rows: shooting stars and the aurora stay above it. */
const highest = new WeakMap<Terrain, number>();
function landTop(terrain: Terrain, height: number) {
  let top = highest.get(terrain);
  if (top === undefined) {
    top = height;
    for (const column of terrain) if (column.length > 0) top = Math.min(top, column[0]);
    highest.set(terrain, top);
  }
  return top;
}

/** Draws a shooting star of the field at a time, if it is in the sky then, staying above the highest land. */
function drawMeteor(
  context: CanvasRenderingContext2D,
  field: FieldState,
  one: Meteor,
  time: number,
  look: MeteorLook,
  pixel: number
) {
  const age = time - one.start;
  const lasts = look === "train" ? one.time + TRAIN_TIME : one.time;
  if (age < 0 || age > lasts) return;
  const [w, h] = [field.width, field.height];
  // Never down to the tanks: it burns out over the highest land, and is not seen at all if the land is too high
  const floor = Math.min(0.42 * h, landTop(field.terrain, h) - 50);
  const [x0, y0] = [one.x * w, one.y * h];
  if (y0 > floor - 20) return;
  let [dx, dy] = [one.dx * w, one.dy * h];
  if (y0 + dy > floor) [dx, dy] = [(dx * (floor - y0)) / dy, floor - y0];
  const t = Math.min(1, age / one.time);
  const [hx, hy] = [x0 + dx * t, y0 + dy * t];
  // It flares up and burns out
  const level = one.bright * Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 0.6;
  const tail = Math.min(t, 0.45);
  const [tx, ty] = [x0 + dx * (t - tail), y0 + dy * (t - tail)];

  context.save();
  context.globalCompositeOperation = "lighter";
  context.lineCap = "round";
  if (look === "train" && age > 0) {
    // What it leaves behind glows faintly green for a moment and fades
    const fade = Math.max(0, 1 - (age - one.time * 0.4) / TRAIN_TIME);
    if (fade > 0) {
      context.strokeStyle = `rgba(120, 230, 170, ${0.16 * fade * one.bright})`;
      context.lineWidth = 2.2 * pixel + 1.2;
      context.beginPath();
      context.moveTo(x0, y0);
      context.lineTo(tx, ty);
      context.stroke();
    }
  }
  if (t < 1 && level > 0.01) {
    if (look !== "thin") {
      const outer = context.createLinearGradient(tx, ty, hx, hy);
      outer.addColorStop(0, "rgba(255, 190, 120, 0)");
      outer.addColorStop(1, `rgba(255, 220, 180, ${0.3 * level})`);
      context.strokeStyle = outer;
      context.lineWidth = Math.max(3 * pixel, 2.5);
      context.beginPath();
      context.moveTo(tx, ty);
      context.lineTo(hx, hy);
      context.stroke();
    }
    const core = context.createLinearGradient(tx, ty, hx, hy);
    core.addColorStop(0, "rgba(255, 255, 255, 0)");
    core.addColorStop(0.7, `rgba(235, 240, 255, ${0.45 * level})`);
    core.addColorStop(1, `rgba(255, 255, 255, ${level})`);
    context.strokeStyle = core;
    context.lineWidth = Math.max(1.2 * pixel, 0.9);
    context.beginPath();
    context.moveTo(tx, ty);
    context.lineTo(hx, hy);
    context.stroke();
    if (look !== "thin") {
      const reach = Math.max(6 * pixel, 4);
      const head = context.createRadialGradient(hx, hy, 0, hx, hy, reach);
      head.addColorStop(0, `rgba(235, 245, 255, ${0.9 * level})`);
      head.addColorStop(0.3, `rgba(170, 220, 255, ${0.35 * level})`);
      head.addColorStop(1, "rgba(150, 200, 255, 0)");
      context.fillStyle = head;
      context.fillRect(hx - reach, hy - reach, reach * 2, reach * 2);
    }
  }
  context.restore();
}

/** Whether a round of a seed has an aurora, and how long the aurora takes to wax and wane, while its looks are tried. */
const AURORA_COLUMNS = 240;
const AURORA_ROWS = 72;
/** How far down the field the aurora reaches, in parts of its height. */
const AURORA_DEPTH = 0.45;
/** How much slower the aurora moves when less motion is asked for. */
export const SOFT_AURORA = 0.12;

/** The colour of a curtain of the aurora from its lower edge (0) to its top (1), for each look. */
const AURORA_COLORS: Record<AuroraLook, [number, number, number, number][]> = {
  green: [
    [0, 150, 255, 170],
    [0.12, 70, 255, 140],
    [0.5, 40, 200, 110],
    [1, 20, 90, 90]
  ],
  red: [
    [0, 160, 255, 170],
    [0.15, 70, 255, 140],
    [0.45, 60, 190, 110],
    [0.7, 170, 70, 110],
    [1, 160, 30, 90]
  ],
  violet: [
    [0, 220, 110, 255],
    [0.07, 120, 255, 170],
    [0.2, 70, 255, 140],
    [0.55, 50, 190, 120],
    [0.8, 130, 60, 160],
    [1, 90, 30, 140]
  ]
};

/** A curtain of the aurora drawn once for each look: a column from its bright lower edge to its faint top. */
const strips = new Map<AuroraLook, HTMLCanvasElement>();
function auroraStrip(look: AuroraLook) {
  let strip = strips.get(look);
  if (!strip) {
    strip = document.createElement("canvas");
    strip.width = 1;
    strip.height = 64;
    const context = strip.getContext("2d")!;
    const fill = context.createLinearGradient(0, 64, 0, 0);
    for (const [at, red, green, blue] of AURORA_COLORS[look]) {
      // Brightest right at the lower edge, fading up
      const alpha = at < 0.04 ? 0.6 + 10 * at : Math.max(0, 1 - at) ** 1.3;
      fill.addColorStop(at, `rgba(${red}, ${green}, ${blue}, ${alpha})`);
    }
    fill.addColorStop(1, "rgba(0, 0, 0, 0)");
    context.fillStyle = fill;
    context.fillRect(0, 0, 1, 64);
    strips.set(look, strip);
  }
  return strip;
}

let auroraCanvas: HTMLCanvasElement | null = null;

/**
 * Draws the aurora of a round at a time (seconds): two curtains that hang high in the sky and fold and wave slowly,
 * with rays in them that brighten and fade, drawn small and spread over the top of the field so that they are soft and
 * cost little, and above the highest land.
 */
function drawAurora(
  context: CanvasRenderingContext2D,
  field: FieldState,
  look: AuroraLook,
  seconds: number,
  seed: number
) {
  if (typeof document === "undefined") return;
  auroraCanvas ??= document.createElement("canvas");
  const canvas = auroraCanvas;
  if (canvas.width !== AURORA_COLUMNS) [canvas.width, canvas.height] = [AURORA_COLUMNS, AURORA_ROWS];
  const small = canvas.getContext("2d");
  if (!small) return;
  small.clearRect(0, 0, AURORA_COLUMNS, AURORA_ROWS);
  small.globalCompositeOperation = "lighter";
  const strip = auroraStrip(look);
  const random = numbers(seed, 281);
  const t = seconds % 100000;
  // It waxes and wanes over a few minutes
  const strength = 0.65 + 0.35 * noise1(t / 90, seed);
  const lively = look === "violet" ? 1.6 : 1;
  for (let curtain = 0; curtain < 2; curtain++) {
    const phases = [0, 1, 2, 3, 4].map(() => 2 * Math.PI * random());
    const middle = 0.3 + 0.4 * random();
    const span = 0.35 + 0.3 * random();
    const level = curtain === 0 ? 1 : 0.6;
    for (let column = 0; column < AURORA_COLUMNS; column++) {
      const x = column / AURORA_COLUMNS;
      // Where along the sky the curtain is, faded at its ends
      const along = 1 - smoothstep(span * 0.5, span, Math.abs(x - middle - 0.08 * Math.sin(t / 70 + phases[4])));
      if (along <= 0) continue;
      const base =
        AURORA_ROWS *
        (0.62 +
          0.1 * curtain +
          0.12 * Math.sin(2 * Math.PI * (1.1 * x + 0.012 * t) + phases[0]) +
          0.06 * Math.sin(2 * Math.PI * (2.7 * x - 0.02 * t) + phases[1]) +
          0.025 * Math.sin(2 * Math.PI * (6.3 * x + 0.05 * lively * t) + phases[2]));
      const tall = AURORA_ROWS * (0.32 + 0.12 * Math.sin(2 * Math.PI * (1.9 * x + 0.008 * t) + phases[3]));
      // Rays in the curtain that brighten and fade
      const rays =
        0.45 +
        0.35 * noise1(x * 14 + t * 0.05 * lively, seed + curtain) +
        0.3 * noise1(x * 55 - t * 0.12 * lively, seed + 7 + curtain);
      small.globalAlpha = clamp(level * along * rays * strength);
      small.drawImage(strip, column, base - tall, 1, tall);
    }
  }
  small.globalAlpha = 1;
  // It lights the sky a little under it
  small.globalCompositeOperation = "source-over";
  small.globalAlpha = 0.12 * strength;
  small.drawImage(strip, 0, AURORA_ROWS * 0.45, AURORA_COLUMNS, AURORA_ROWS * 0.6);
  small.globalAlpha = 1;

  // Over the highest land, so that it never needs to be cut where the land is
  const depth = Math.min(AURORA_DEPTH * field.height, landTop(field.terrain, field.height));
  context.save();
  context.globalCompositeOperation = "lighter";
  context.imageSmoothingEnabled = true;
  context.drawImage(canvas, 0, 0, field.width, depth);
  context.restore();
}

/** What moves in the sky of a Stars round, while its looks are tried on the page #/skies. */
export interface SkyMotion {
  meteors: MeteorLook | null;
  aurora: AuroraLook | null;
  /** The times (ms of the clock) at which shooting stars were fired by hand. */
  fired: number[];
}

/**
 * Draws what moves in the sky of a Stars round, in pixels of the field: the aurora and the shooting stars. With less
 * motion the aurora moves much slower and no shooting stars fly.
 */
export function drawSkyMotion(
  context: CanvasRenderingContext2D,
  field: FieldState,
  motion: SkyMotion,
  time: number,
  pixel: number,
  soft: boolean
) {
  if (field.scenery?.sky !== "stars") return;
  const seed = field.scenery.seed;
  if (motion.aurora) drawAurora(context, field, motion.aurora, (time / 1000) * (soft ? SOFT_AURORA : 1), seed);
  if (!motion.meteors || soft) return;
  for (const one of meteorsAt(seed, time)) drawMeteor(context, field, one, time, motion.meteors, pixel);
  for (const at of motion.fired) drawMeteor(context, field, firedMeteor(at), time, motion.meteors, pixel);
}

/**
 * The bodies of the sky as they are tried on the page #/skies: the look of the sun (with which every Sunset has a
 * sun), of the moon and its phase (null for the phase of the seed), and what moves. None in the game until chosen.
 */
export interface SkyTrial extends SkyMotion {
  sun: SunLook;
  moon: MoonLook | null;
  phase: MoonPhase | null;
}
