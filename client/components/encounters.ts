/**
 * The random encounters of the sky, our own (issue 389): small surprises that come now and then, rare and short, so
 * that one calls the others to look. A cyclist with a basket on the handlebars across a full moon, and a jet plane high
 * in a day sky. At most one of them in a round, and none in most: which one, and when, come from the seed of the round
 * and the clock, as the shooting stars do, so every screen sees the same at the same time. They are only drawn: they
 * stop no shot and change nothing in the game.
 */
import type { FieldState, Scenery, Sky } from "../../shared/protocol";
import { hash2, hasMoon, landTop, MOON_FULL, MOON_RADIUS, moonPhase, moonPlace } from "./skyBodies";
import { driftSpeed } from "./storm";

/** The height of the playing area of the original in 640x480, to which the sizes here are measured. */
const ORIGINAL_HEIGHT = 440;

export const ENCOUNTERS = ["cyclist", "jet"] as const;
export type EncounterKind = (typeof ENCOUNTERS)[number];

/** How often the encounters come: our own values. */
export interface EncounterChances {
  /** How many of the rounds with a full moon have the cyclist. */
  cyclist: number;
  /** How many of the rounds under a day sky or a sunset have the jet. */
  jet: number;
  /** A round that has one sees it once in this many milliseconds, at a time of its own. */
  period: number;
}

export const ENCOUNTER_CHANCES: EncounterChances = { cyclist: 0.5, jet: 0.15, period: 180_000 };

/** The skies the jet flies in: by day and at sunset. */
export const JET_SKIES: readonly Sky[] = ["plain", "shaded", "sunset"];

/** How long the cyclist takes across the moon, in milliseconds. */
export const CYCLIST_TIME = 9000;
/** How long the jet takes across the field, and how long its trail is seen after it, in milliseconds. */
export const JET_TIME = 16000;
export const JET_TRAIL = 12000;

const lasts = (kind: EncounterKind) => (kind === "cyclist" ? CYCLIST_TIME : JET_TIME + JET_TRAIL);

/** An encounter in the sky: when it starts (ms of the clock), which way it goes, and how high, from 0 to 1. */
export interface Encounter {
  kind: EncounterKind;
  start: number;
  leftward: boolean;
  height: number;
}

/** Whether the moon of a Stars round is full. */
export const hasFullMoon = (seed: number) => hasMoon(seed) && moonPhase(seed).lit >= MOON_FULL;

/**
 * The encounter of a round, from its seed: none in most. One number decides, so a round never has two: the cyclist
 * only in some of the rounds with a full moon, so that it stays a treat, and the jet in some of the day skies.
 */
export function encounterOf(scenery: Scenery | undefined, chances = ENCOUNTER_CHANCES): EncounterKind | null {
  if (!scenery) return null;
  const chance = hash2(scenery.seed, 3890);
  if (scenery.sky === "stars") return hasFullMoon(scenery.seed) && chance < chances.cyclist ? "cyclist" : null;
  if (JET_SKIES.includes(scenery.sky)) return chance < chances.jet ? "jet" : null;
  return null;
}

/** The encounter of a slot of the clock: when in the slot it comes is the same in all of them, its way not. */
function encounterIn(seed: number, kind: EncounterKind, slot: number, period: number): Encounter {
  const at = hash2(seed, 3891) * Math.max(0, period - lasts(kind));
  const random = (n: number) => hash2(hash2(seed, slot) * 4294967296, 3892 + n);
  return { kind, start: slot * period + at, leftward: random(0) < 0.5, height: random(1) };
}

/** The encounter of a round that is in the sky at a time, if any, from the seed and the clock. */
export function encounterAt(scenery: Scenery | undefined, time: number, chances = ENCOUNTER_CHANCES) {
  const kind = encounterOf(scenery, chances);
  if (!kind || !scenery) return null;
  const slot = Math.floor(time / chances.period);
  for (const k of [slot, slot - 1]) {
    const one = encounterIn(scenery.seed, kind, k, chances.period);
    if (time >= one.start && time <= one.start + lasts(kind)) return one;
  }
  return null;
}

// --- The trial page -------------------------------------------------------------------------------------------------

/** How the jet looks: one white trail behind it, two from its engines that soon become one, or none. */
export const JET_LOOKS = ["one", "two", "none"] as const;
export type JetLook = (typeof JET_LOOKS)[number];
/** How large the cyclist is to the moon: about as in the film, or larger. */
export const CYCLIST_SIZES = ["film", "large"] as const;
export type CyclistSize = (typeof CYCLIST_SIZES)[number];

/** The choices of the trial page (issue 389): the looks, and an encounter started with a key. */
export interface EncounterTrial {
  jet: JetLook;
  cyclist: CyclistSize;
  /** An encounter started now, in place of the round's own. */
  started?: { kind: EncounterKind; at: number; leftward: boolean };
}

const DEFAULT_TRIAL: EncounterTrial = { jet: "one", cyclist: "film" };

// --- The cyclist ----------------------------------------------------------------------------------------------------

/** A point of a leg: the knee between the hip and the pedal, bent forwards. */
function knee(hx: number, hy: number, px: number, py: number, thigh: number) {
  const [dx, dy] = [px - hx, py - hy];
  const reach = Math.min(Math.hypot(dx, dy), thigh * 2 - 1e-6);
  const bend = Math.sqrt(Math.max(0, thigh * thigh - (reach * reach) / 4));
  const [mx, my] = [hx + dx / 2, hy + dy / 2];
  const length = Math.hypot(dx, dy) || 1;
  // The knee comes forwards, to the right of the way down from the hip
  return [mx - (dy / length) * bend, my + (dx / length) * bend];
}

/**
 * Draws the cyclist, facing right, standing on the point at x and y, with wheels of a radius u: a black silhouette of
 * our own, a rider in a hood who pedals, and a basket on the handlebars with a bundle in a blanket in it.
 */
export function drawCyclist(context: CanvasRenderingContext2D, x: number, y: number, u: number, turn: number) {
  context.save();
  context.translate(x, y);
  context.fillStyle = context.strokeStyle = "#06060c";
  context.lineCap = context.lineJoin = "round";
  const line = (width: number, ...points: number[]) => {
    context.lineWidth = width * u;
    context.beginPath();
    context.moveTo(points[0] * u, points[1] * u);
    for (let i = 2; i < points.length; i += 2) context.lineTo(points[i] * u, points[i + 1] * u);
    context.stroke();
  };
  // The wheels, thin rims with a few spokes
  for (const cx of [-1.65, 1.65]) {
    context.beginPath();
    context.arc(cx * u, -u, u * 0.92, 0, 2 * Math.PI);
    context.lineWidth = 0.2 * u;
    context.stroke();
    for (let k = 0; k < 3; k++) {
      const a = turn * 2.4 + (k * Math.PI) / 3;
      line(0.06, cx + Math.cos(a) * 0.9, -1 + Math.sin(a) * 0.9, cx - Math.cos(a) * 0.9, -1 - Math.sin(a) * 0.9);
    }
  }
  // The frame, from the rear hub to the seat, the crank and the head, and the fork down to the front hub
  const [crank, seat, head] = [
    [0, -0.95],
    [-0.55, -2.45],
    [1.1, -2.4]
  ];
  line(0.16, -1.65, -1, ...seat, ...crank, -1.65, -1);
  line(0.16, ...seat, ...head, ...crank);
  line(0.16, ...head, 1.65, -1);
  line(0.16, ...head, 1.15, -2.85, 1.45, -2.85);
  // The basket in front of the handlebars, and the bundle in it
  context.beginPath();
  context.moveTo(1.35 * u, -2.95 * u);
  context.lineTo(2.35 * u, -2.95 * u);
  context.lineTo(2.2 * u, -2.3 * u);
  context.lineTo(1.45 * u, -2.3 * u);
  context.closePath();
  context.fill();
  context.beginPath();
  context.ellipse(1.88 * u, -3.15 * u, 0.42 * u, 0.36 * u, 0, 0, 2 * Math.PI);
  context.fill();
  // The rider: the far leg first, then the body leaning to the bars, the arm, the hooded head and the near leg
  const hip = [-0.45, -2.75];
  const leg = (phase: number) => {
    const [px, py] = [crank[0] + Math.cos(phase) * 0.6, crank[1] + Math.sin(phase) * 0.6];
    const [kx, ky] = knee(hip[0], hip[1], px, py, 1.15);
    line(0.42, hip[0], hip[1], kx, ky, px, py);
    line(0.22, px - 0.25, py, px + 0.3, py);
  };
  leg(turn + Math.PI);
  line(0.62, ...hip, 0.15, -4.05);
  line(0.28, 0.15, -3.9, 0.85, -3.25, 1.3, -2.9);
  context.beginPath();
  context.ellipse(0.42 * u, -4.55 * u, 0.48 * u, 0.44 * u, -0.3, 0, 2 * Math.PI);
  context.fill();
  // The point of the hood
  line(0.2, 0.1, -4.75, -0.35, -4.4);
  leg(turn);
  context.restore();
}

/** Where the cyclist is at a part of its way, from 0 to 1, in pixels of the field: across the moon, a little rising. */
export function cyclistPlace(field: Pick<FieldState, "width" | "height">, seed: number, one: Encounter, t: number) {
  const radius = (MOON_RADIUS * field.height) / ORIGINAL_HEIGHT;
  const moon = moonPlace(seed);
  const [mx, my] = [moon.x * field.width, moon.y * field.height];
  const along = (t - 0.5) * 14 * radius;
  return {
    x: mx + (one.leftward ? -along : along),
    y: my + radius * (0.4 + (0.5 - t) * 1.1 + (one.height - 0.5) * 0.5),
    radius
  };
}

function drawCyclistOf(
  context: CanvasRenderingContext2D,
  field: FieldState,
  one: Encounter,
  time: number,
  size: CyclistSize
) {
  const t = (time - one.start) / CYCLIST_TIME;
  if (t < 0 || t > 1) return;
  const { x, y, radius } = cyclistPlace(field, field.scenery!.seed, one, t);
  const u = radius * (size === "film" ? 0.15 : 0.22);
  const turn = ((time - one.start) / 1000) * 1.3 * 2 * Math.PI;
  if (one.leftward) {
    context.save();
    context.translate(x, y);
    context.scale(-1, 1);
    drawCyclist(context, 0, 0, u, turn);
    context.restore();
  } else drawCyclist(context, x, y, u, turn);
}

// --- The jet --------------------------------------------------------------------------------------------------------

/** Where the jet is a time after it came, in pixels of the field: across the field high up, climbing a little. */
export function jetPlace(field: Pick<FieldState, "width" | "height" | "terrain">, one: Encounter, ms: number) {
  const [w, h] = [field.width, field.height];
  const t = ms / JET_TIME;
  const along = -0.08 * w + 1.16 * w * t;
  // High in the sky, and always over the highest land
  const floor = landTop(field.terrain, h) - (40 * h) / ORIGINAL_HEIGHT;
  const y = Math.min((0.05 + 0.11 * one.height) * h, floor) - 0.012 * h * t;
  return { x: one.leftward ? w - along : along, y, seen: floor > 0.04 * h };
}

/** Draws the jet facing right, its middle at x and y and of a length: a small airliner from the side, lit by the sky. */
export function drawJet(context: CanvasRenderingContext2D, x: number, y: number, length: number, sunset: boolean) {
  const L = length;
  context.save();
  context.translate(x, y);
  const [top, under] = sunset ? ["#ffd2a8", "#6d4258"] : ["#eef1f6", "#9aa1b2"];
  const body = context.createLinearGradient(0, -0.07 * L, 0, 0.07 * L);
  body.addColorStop(0, top);
  body.addColorStop(1, under);
  context.fillStyle = body;
  // The far wing, under the body, and the engine under it
  context.beginPath();
  context.moveTo(0.08 * L, 0.02 * L);
  context.lineTo(-0.2 * L, 0.11 * L);
  context.lineTo(-0.1 * L, 0.11 * L);
  context.lineTo(0.16 * L, 0.02 * L);
  context.fill();
  context.beginPath();
  context.ellipse(0.06 * L, 0.07 * L, 0.07 * L, 0.025 * L, 0, 0, 2 * Math.PI);
  context.fill();
  // The body, round at the nose and narrowing up to the tail, and the fin and the tailplane at its back
  const shape = (...points: number[]) => {
    context.beginPath();
    context.moveTo(points[0] * L, points[1] * L);
    for (let i = 2; i < points.length; i += 2) context.lineTo(points[i] * L, points[i + 1] * L);
    context.fill();
  };
  context.beginPath();
  context.moveTo(0.5 * L, 0.01 * L);
  context.quadraticCurveTo(0.47 * L, -0.055 * L, 0.36 * L, -0.055 * L);
  context.lineTo(-0.3 * L, -0.055 * L);
  context.lineTo(-0.5 * L, -0.045 * L);
  context.lineTo(-0.5 * L, -0.015 * L);
  context.lineTo(-0.3 * L, 0.05 * L);
  context.lineTo(0.36 * L, 0.055 * L);
  context.quadraticCurveTo(0.49 * L, 0.05 * L, 0.5 * L, 0.01 * L);
  context.fill();
  shape(-0.27, -0.05, -0.43, -0.25, -0.5, -0.25, -0.49, -0.04);
  shape(-0.34, -0.02, -0.5, 0.04, -0.45, 0.04, -0.28, -0.01);
  context.restore();
}

/**
 * Draws the trail of the jet: white where it is new, wider and fainter as it ages, blown along by the wind and slowly
 * blurred, and warm in the light of a sunset.
 */
function drawTrail(
  context: CanvasRenderingContext2D,
  field: FieldState,
  one: Encounter,
  ms: number,
  wind: number,
  look: JetLook,
  L: number
) {
  const drift = driftSpeed(field, wind) * 1.5;
  const color = field.scenery?.sky === "sunset" ? "255, 214, 190" : "255, 255, 255";
  const step = 250;
  const lines = look === "two" ? [-0.035, 0.035] : [0];
  context.save();
  // Square ends, so that the pieces of the trail do not overlap into beads
  context.lineCap = "butt";
  for (const apart of lines) {
    let last: [number, number] | null = null;
    for (let age = 300; age <= Math.min(ms, JET_TRAIL); age += step) {
      const made = ms - age;
      if (made > JET_TIME) continue;
      const at = jetPlace(field, one, made);
      const a = age / 1000;
      // Two trails spread into one as they age
      const together = Math.min(1, a / 2.5);
      const wave = Math.sin(at.x * 0.06 + one.height * 40) * a * 0.12 * (L / 11);
      const point: [number, number] = [
        at.x + (one.leftward ? 0.42 : -0.42) * L + drift * a,
        at.y + 0.02 * L + apart * L * (1 - together) + wave
      ];
      if (last) {
        const fade = Math.min(1, a / 0.6) * (1 - age / JET_TRAIL) ** 1.4;
        context.strokeStyle = `rgba(${color}, ${(look === "two" ? 0.5 : 0.7) * fade})`;
        context.lineWidth = (0.05 + 0.06 * a) * L * (look === "two" ? 0.75 + 0.5 * together : 1);
        context.beginPath();
        context.moveTo(last[0], last[1]);
        context.lineTo(point[0], point[1]);
        context.stroke();
      }
      last = point;
    }
  }
  context.restore();
}

function drawJetOf(
  context: CanvasRenderingContext2D,
  field: FieldState,
  one: Encounter,
  time: number,
  wind: number,
  look: JetLook
) {
  const ms = time - one.start;
  if (ms < 0 || ms > JET_TIME + JET_TRAIL) return;
  const L = (11 * field.height) / ORIGINAL_HEIGHT;
  if (!jetPlace(field, one, 0).seen) return;
  if (look !== "none") drawTrail(context, field, one, ms, wind, look, L);
  if (ms > JET_TIME) return;
  const { x, y } = jetPlace(field, one, ms);
  const sunset = field.scenery?.sky === "sunset";
  context.save();
  context.translate(x, y);
  if (one.leftward) context.scale(-1, 1);
  drawJet(context, 0, 0, L, sunset);
  // A light that blinks on it
  if (ms % 1300 < 90) {
    context.fillStyle = "rgba(255, 255, 255, 0.95)";
    context.beginPath();
    context.arc(-0.1 * L, 0.03 * L, Math.max(0.05 * L, 0.6), 0, 2 * Math.PI);
    context.fill();
  }
  context.restore();
}

/**
 * Draws the encounter of the round that is in the sky at a time, in pixels of the field, if any: none when less motion
 * is asked for. A trial page can start one at once.
 */
export function drawEncounters(
  context: CanvasRenderingContext2D,
  field: FieldState,
  time: number,
  soft: boolean,
  wind: number,
  trial?: EncounterTrial
) {
  if (soft || !field.scenery) return;
  const started = trial?.started;
  const one: Encounter | null = started
    ? { kind: started.kind, start: started.at, leftward: started.leftward, height: 0.5 }
    : encounterAt(field.scenery, time);
  if (!one) return;
  const look = trial ?? DEFAULT_TRIAL;
  if (one.kind === "cyclist") drawCyclistOf(context, field, one, time, look.cyclist);
  else drawJetOf(context, field, one, time, wind, look.jet);
}
