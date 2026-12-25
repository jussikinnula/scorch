import React, { useEffect, useRef, useState } from "react";

import {
  BombIcon,
  DEFAULT_TANK,
  ExplosionScale,
  FieldPoint,
  FieldState,
  MAX_ENERGY,
  PlayerInfo,
  ShotState,
  SHOTS_INTERVAL,
  TankState,
  WallMode,
  Sky
} from "../../shared/protocol";
import { findAccessory } from "../../shared/accessories";
import { FIELD_WIDTH, TANK_HEIGHT, TURRET_LENGTH, widthOf } from "../../shared/sim/field";
import {
  BURN_TIME,
  DEATH_BEAM_TIME,
  EXPLOSION_GROWTH,
  explosionTime,
  isFunkyLast,
  fallSeconds,
  FALL_GRAVITY,
  airKeeps,
  funkyAside,
  FUNKY_PACE,
  funkyUp,
  gravityOf,
  ORIGINAL_SCALE,
  STEPS_PER_SECOND,
  TUNNEL_DEPTH
} from "../../shared/sim/shots";
import { groundBelow, hasCeiling, isDirt, SCORCH_REACH, standBelow, Terrain } from "../../shared/sim/terrain";
import { EMBLEM_SIZE, powerScale, Team, TEAM_LIST, teamPower } from "../../shared/teams";
import { Layer, metalLayers, Paint, shade } from "../emblemMetal";
import { findWeapon, WeaponKind } from "../../shared/weapons";
import { playerColor } from "../colors";
import { Allowance, drawBarrels, drawTankBody } from "../tankPaint";
import { dentCount, dentsOf, drawDents, drawTankSmoke, smokeLevel } from "./damage";
import { drawLandGlow, GLOW_LOOK, glowLights, glowShown } from "./landGlow";
import { drawFlash, Flash, followFlash } from "./nukeFlash";
import { drawFlames, LINGER } from "./flames";
import { materialPicture } from "./materialPicture";
import { dirtColor, drawScenery } from "./Scenery";
import { ballTime, drawBlast, lingerOf, prepareBlasts } from "./blasts";
import {
  Dead,
  drawBehindWrecks,
  drawDead,
  drawWreckFires,
  followDead,
  isCold,
  isWreck,
  prepareDead,
  WreckSounds
} from "./wrecks";
import { auroraOf, drawAurora, drawAuroraHaze } from "./aurora";
import { drawSkyMotion } from "./skyBodies";
import { drawEncounters } from "./encounters";
import {
  Box,
  CROSS_TAIL,
  followTexts,
  LEAST_WIND,
  lineTo,
  nothingPlaced,
  Obstacle,
  Placed,
  textGrowth,
  TEXT_SIZE,
  Wanted
} from "./fieldText";
import { drawStruck, followStruck, Struck } from "./electric";
import { BEAM_LINGER, drawPlasmaBeam } from "./plasmaBeam";
import { deferred, picturesArrived, picturesIdle, picturesMissed } from "./pictureJobs";
import { BEAM_TIME, drawLaser, LASER_LINGER } from "./laserBeam";
import { drawBolt, drawStorm, showers, StormFollow } from "./storm";
import { hash } from "./dirtTexture";
import { drawBurnt, groundPainted, groundPicture, pictureScale } from "./groundPicture";
import { lightUp } from "./skyLight";
import { SURFACE_LIGHT_REACH, surfaceLight } from "./surfaceLight";
import { changedSpans } from "./changedSpans";
import { auto, canvasRatio, Quality, QualityChoice, qualityOf, useQuality } from "../quality";
import { SpeckMemo, speckColumns, specksAt, WetLayer, wetGroundOver } from "./wetGround";
import { drawSmokes, followSmoke, hasBlownSmoke, smokeColor, SmokeSource } from "./smoke";
import { DirtSource, drawDirt, followDirt, prepareDust, spraysDirt } from "./dirtSpray";
import { ChargeSource, drawCharges, followCharges, isCharge, Wedge } from "./chargeJets";
import { dirtOfWeapon, Fall, followHoles, followPulses, Hole, Pulse } from "./dirtWeapons";
import { fallsDust } from "./fallDust";
import { followSkyWind, SkyWindFollow } from "./skyWind";
import { drawCases, drawProjectile, Flights, followFlights, isPictured, noFlights, pictureSize } from "./projectiles";
import { drawParachute, followParachutes, noParachutes, PARACHUTE_HEIGHT, Parachutes, poseOf } from "./parachute";
import { drawThinClouds, hasThinClouds } from "./thinClouds";
import { drawRainCloud, NO_RAIN, rainsIn, rainWeather } from "./rainCloud";
import { movedPart, partsToDraw, sharedPart, TilePart } from "./nearTile";
import { drawWreckSnow, followNewSnow, NewSnow } from "./newSnow";
import { drawSnowClouds, hasSnowClouds, SNOW_CLOUD_DEPTH, SnowClouds } from "./snowCloud";
import { drawFlakes, snowsIn, snowWeather, WeatherAgo } from "./snowfall";
import { SnowLayer, snowOver } from "./snowLayer";
import { windText } from "./Wind";
import { drawTrees, followTrees, Grove, treeCasters } from "./trees";
import { Caster, drawContactShadows, Shadow, SHADOW_LOOK, shadowOf } from "./contactShadows";
import { drawMud, dryingTime, followMud, Mud, pouring } from "./mud";
import { useTreesShown } from "../treesSetting";
import { fireballs, flashNow, isLit, lightsOf } from "../lit/lights";
import { lightAsked } from "../lit/litSetting";
import { useLitField } from "../lit/useLitField";
import { Bubbles } from "../hooks/useBubbles";
import { drawShield, ShieldStage } from "./shieldBubble";
import {
  eventsOn,
  followLives,
  followShields,
  lifeOf,
  newShieldFollow,
  newShieldLives,
  ShieldEvent,
  ShieldLives
} from "./shieldEvents";
import { drawSparks, followSparks, SPARK_LOOK, SparkBurst } from "./deathSparks";

/**
 * What moves on the field faster than the rest of it is redrawn: the projectiles and the explosions.
 * The screen writes them here as the server tells them, and the field reads them on every frame.
 */
export interface Action {
  /** The projectiles as the server last told them, and as it told them the time before. */
  shots: ShotState[];
  previous: ShotState[];
  /** When the latest ones were told, on the clock of performance.now(). */
  at: number;
  /**
   * The explosions that went off. One that is a tank going up in sparks is marked so (sparks), and drawn as its sparks
   * are, and not as the ball of its weapon (deathSparks.ts). One of a charge has the wedge it cleared or threw, once
   * that is told (chargeJets.ts).
   */
  explosions: {
    x: number;
    y: number;
    radius: number;
    weapon: string;
    part?: number;
    at: number;
    sparks?: boolean;
    /** Whether it is drawn as the dust and the dirt of its weapon, and not as a ball (dirtWeapons.ts). */
    dirt?: boolean;
    wedge?: Wedge;
  }[];
  /** The tanks that go up in sparks, with the rays the sparks fly along (deathSparks.ts). */
  sparks?: SparkBurst[];
  /**
   * When dirt fell, and in which columns, since the field last looked: the dust of a digger or a sandhog comes then
   * (dirtWeapons.ts). The field takes them.
   */
  falls?: Fall[];
  /** The beams that are shown right now: from where to where, and since when. */
  beams: { x1: number; y1: number; x2: number; y2: number; at: number; lightning?: boolean; death?: boolean }[];
  /**
   * What burns on the ground, by its id: how deep it lies on each column from x to the right, and
   * when it was last told: it burns on for a while after that.
   */
  burns: { id: number; x: number; depths: number[]; weapon: string; at: number }[];
  /**
   * The traces of this round: the places the server told of each projectile that leaves a trace, by
   * the id of the projectile, with the id of the player who fired it. They stay until the next round,
   * but for those of the bombs that a weapon threw (part), which stay in the air while those bombs fly and
   * explode, and are taken away when the last of their explosions is over.
   */
  traces: Map<number, Trace>;
  /**
   * The tanks whose parachute the server told to have opened, until the field has begun to draw them
   * coming down under it: by the id of the tank, how low it comes down (its y after the fall).
   */
  parachutes: Map<number, number>;
  /**
   * Until when the fire of a tank that blows up with no explosion told of it is seen, on the clock of performance.now():
   * the field draws it by itself, and writes it here (followDead).
   */
  blowsUntil?: number;
}

export interface Trace {
  owner: number;
  /** Which of the bombs that a weapon threw this is the trace of, if it is of one. */
  part?: number;
  /** When its projectile was first seen to be gone, on the clock of performance.now(). */
  gone?: number;
  /** Where it went. A point with gap is where the trace goes on after an explosion took a piece of it. */
  points: { x: number; y: number; gap?: boolean }[];
  /**
   * Of a bomb that a weapon threw: the places it was told at, from where it was thrown. Such a bomb is in the air
   * for a fraction of a second, so they are few, and its trace is drawn as the arc through them (arcOf).
   */
  told?: { x: number; y: number }[];
}

/** How far apart the points of the arc of a thrown bomb are at the most, in pixels of the field. */
const ARC_STEP = 4;
/** How far from an arc the places a bomb was told at may be, in pixels, for its trace to be drawn as that arc. */
const ARC_FIT = 3;

/**
 * The arc of a bomb that a weapon threw, through the few places it was told at: what flies freely flies a parabola,
 * so its trace is that parabola and not the straight lines between a handful of places. Null when the places are
 * not on one: too few, above one another, or the bomb did not fly freely (it went through dirt, or off a wall).
 */
export function arcOf(told: { x: number; y: number }[]) {
  if (told.length < 3) return null;
  const from = told[0];
  const span = told[told.length - 1].x - from.x;
  const way = Math.sign(span);
  if (Math.abs(span) < 2 * ARC_STEP || told.some((point, i) => i > 0 && (point.x - told[i - 1].x) * way <= 0)) {
    return null;
  }
  // The parabola y = a + b u + c u u nearest to the places, by least squares, with u counted from the first place
  const sums = [0, 0, 0, 0, 0];
  const right = [0, 0, 0];
  for (const point of told) {
    const u = point.x - from.x;
    for (let power = 0; power <= 4; power++) sums[power] += u ** power;
    for (let power = 0; power <= 2; power++) right[power] += point.y * u ** power;
  }
  const rows = [0, 1, 2].map((row) => [sums[row], sums[row + 1], sums[row + 2], right[row]]);
  for (let column = 0; column < 3; column++) {
    const pivot = rows[column][column];
    if (Math.abs(pivot) < 1e-9) return null;
    for (let row = 0; row < 3; row++) {
      if (row === column) continue;
      const times = rows[row][column] / pivot;
      for (let k = column; k < 4; k++) rows[row][k] -= times * rows[column][k];
    }
  }
  const [a, b, c] = rows.map((row, i) => row[3] / row[i]);
  const at = (u: number) => a + b * u + c * u * u;
  if (told.some((point) => Math.abs(at(point.x - from.x) - point.y) > ARC_FIT)) return null;
  const pieces = Math.ceil(Math.abs(span) / ARC_STEP);
  return Array.from({ length: pieces + 1 }, (_, i) => {
    const u = (span * i) / pieces;
    return { x: from.x + u, y: at(u) };
  });
}

/**
 * How many steps of the simulation a bomb of a Funky Bomb flies between two tellings of where the projectiles are:
 * the steps of a tick (SHOTS_INTERVAL), each FUNKY_PACE steps for such a bomb.
 */
const FUNKY_TELLING = ((STEPS_PER_SECOND * SHOTS_INTERVAL) / 1000) * FUNKY_PACE;

/**
 * How near a place comes to a way from a step of it on, up to a step, and at which step of the way, with the part of
 * one.
 */
function nearestOnWay(
  way: { x: number; y: number }[],
  point: { x: number; y: number },
  start = 0,
  until = way.length - 1
) {
  let best = { distance: Infinity, step: start };
  for (let k = Math.max(start, 0); k < Math.min(until, way.length - 1); k++) {
    const [a, b] = [way[k], way[k + 1]];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const along = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    const distance = Math.hypot(a.x + along * dx - point.x, a.y + along * dy - point.y);
    if (distance < best.distance) best = { distance, step: k + along };
  }
  return best;
}

/**
 * How near a way of a bomb comes to the places it was told at, one after another from a step of it on, and on to
 * where it went off. A place near where it went off may have been in the dirt it dug into there, and may be as far
 * off its way as where it went off is. Null when the way does not go through them all.
 */
function alongWay(
  way: { x: number; y: number }[],
  middle: { x: number; y: number }[],
  end: { x: number; y: number },
  start = 0
) {
  const dug = TUNNEL_DEPTH + ARC_FIT;
  let step = start;
  let worst = 0;
  let first: number | undefined;
  for (const point of middle) {
    const near = nearestOnWay(way, point, Math.floor(step));
    if (near.distance > (Math.hypot(point.x - end.x, point.y - end.y) <= dug ? dug : ARC_FIT)) return null;
    worst = Math.max(worst, near.distance);
    step = near.step;
    first ??= near.step;
  }
  const last = nearestOnWay(way, end, Math.floor(step));
  if (last.distance > dug || last.step <= start) return null;
  return { worst, first: first ?? last.step, last };
}

/**
 * The way of a bomb of a Funky Bomb that dug its way out of the dirt where it was thrown, slowly, while gravity
 * pulled it, and flew freely only from where it came out. How it flew from there is found from two places it was
 * told at a telling or a few apart (FUNKY_TELLING; a hurried round tells of several at once): the one way through
 * both that the simulation could have moved it. That way is followed back to beside where it was thrown, and on to
 * where it went off. Null when no two places give a way that goes through the other places too.
 */
function dugOutArc(told: { x: number; y: number }[], field: Pick<FieldState, "height" | "gravity" | "viscosity">) {
  const [from, ...after] = told;
  const end = after[after.length - 1];
  const middle = after.slice(0, -1);
  const dt = 1 / STEPS_PER_SECOND;
  const keeps = airKeeps(field.viscosity ?? 0, dt);
  const gravity = gravityOf(field);
  const bottom = Math.max(field.height, ...after.map((point) => point.y)) + TUNNEL_DEPTH;
  // How far from where it was thrown it may have come out of the dirt: a dig, and as far aside as it went meanwhile
  const out = 2 * TUNNEL_DEPTH + ARC_FIT;
  let chosen: { points: { x: number; y: number }[]; worst: number } | null = null;
  for (let index = 0; index + 1 < middle.length; index++) {
    const [place, next] = [middle[index], middle[index + 1]];
    for (let tellings = 1; tellings <= 4; tellings++) {
      // Over the steps between the two places it goes aside by its speed times `across`, and down by its speed
      // up times `across` and `fall` more, as the air slows it and gravity pulls it
      const steps = tellings * FUNKY_TELLING;
      let across = 0;
      let fall = 0;
      let pulled = 0;
      for (let k = 1; k <= steps; k++) {
        pulled = pulled * keeps + gravity * dt;
        across += keeps ** k * dt;
        fall += pulled * dt;
      }
      let vx = (next.x - place.x) / across;
      let vy = (next.y - place.y - fall) / across;
      if (Math.abs(vx) > funkyAside(field) + 1) continue;
      const forward = [{ x: place.x, y: place.y }];
      while ((vy <= 0 || forward[forward.length - 1].y <= bottom) && forward.length < 100000) {
        vx *= keeps;
        vy = vy * keeps + gravity * dt;
        const at = forward[forward.length - 1];
        forward.push({ x: at.x + vx * dt, y: at.y + vy * dt });
      }
      // Back from the place, to below where it was thrown on its way up
      vx = (next.x - place.x) / across;
      vy = (next.y - place.y - fall) / across;
      const back: { x: number; y: number }[] = [];
      let at = { x: place.x, y: place.y };
      while (!(vy < 0 && at.y > from.y + out) && back.length < 100000) {
        at = { x: at.x - vx * dt, y: at.y - vy * dt };
        vx /= keeps;
        vy = (vy - gravity * dt) / keeps;
        back.push(at);
      }
      const way = [...back.reverse(), ...forward];
      const placed = back.length;
      const start = nearestOnWay(way, from, 0, placed);
      if (start.distance > out) continue;
      // The places from this one on are on the way
      const along = alongWay(way, middle.slice(index), end, placed);
      if (!along || (chosen && along.worst >= chosen.worst)) continue;
      const { worst, last } = along;
      const points = [{ x: from.x, y: from.y }, ...way.slice(Math.ceil(start.step), Math.floor(last.step) + 1)];
      points.push({ x: end.x, y: end.y });
      chosen = { points, worst };
    }
  }
  return chosen?.points ?? null;
}

/**
 * The arc of a bomb that a Funky Bomb threw, from where it was thrown to where it went off, by how it flies: it is
 * thrown up as fast as funkyUp says, gravity pulls it down, the air slows it, and nothing pushes it sideways. The
 * arc is followed a step at a time, as the simulation moves the bomb, so that the places it was told at are on it to
 * the pixel. How fast it went sideways is found from those places: the one sideways speed that takes it through all
 * of them.
 *
 * Such a bomb is in the air for a moment, and is told at few places or none (docs/ORIGINAL.md, "The Funky Bomb"). A
 * place it was told at, and where it went off, may be on its way up as well as down: one that went off in dirt over
 * where it was thrown hit it on its way up, often before it was ever told. The first place told after it was
 * thrown is at most a telling (FUNKY_TELLING) after it left, which tells the two apart when nothing else does. With
 * Tunneling it went on into the dirt where it came down before it went off, a little way off its arc: its arc is
 * followed to there, and a line goes on to where it went off.
 *
 * Null when the places are not on the way of such a bomb: it went through dirt, off a wall or was pushed by a
 * shield.
 */
export function funkyArc(
  told: { x: number; y: number }[],
  field: Pick<FieldState, "height" | "gravity" | "viscosity">
) {
  if (told.length < 2) return null;
  const [from, ...after] = told;
  const end = after[after.length - 1];
  const dt = 1 / STEPS_PER_SECOND;
  const keeps = airKeeps(field.viscosity ?? 0, dt);
  const gravity = gravityOf(field);
  // How high it is after each step, and how far it has gone sideways for each pixel a second it was thrown aside:
  // the same for every bomb thrown from here. Followed until it has fallen past the bottom of the field
  const heights = [from.y];
  const aside = [0];
  const bottom = Math.max(field.height, ...after.map((point) => point.y)) + TUNNEL_DEPTH;
  let vy = -funkyUp(field, from.y);
  let speed = 1;
  while ((vy <= 0 || heights[heights.length - 1] <= bottom) && heights.length < 100000) {
    speed *= keeps;
    vy = vy * keeps + gravity * dt;
    heights.push(heights[heights.length - 1] + vy * dt);
    aside.push(aside[aside.length - 1] + speed * dt);
  }
  const top = Math.min(...heights);
  // The steps, with a part of one, at which it is at a height: on its way up and on its way down. A place a little
  // over the top is the top, as the places are told rounded
  const stepsAt = (y: number) => {
    const found: number[] = [];
    if (y < top) {
      if (top - y <= ARC_FIT) found.push(heights.indexOf(top));
      return found;
    }
    for (let k = 0; k + 1 < heights.length; k++) {
      const [a, b] = [heights[k], heights[k + 1]];
      if (a !== b && (a - y) * (b - y) <= 0 && b !== y) found.push(k + (y - a) / (b - a));
    }
    return found;
  };
  const asideAt = (k: number) => {
    const whole = Math.floor(k);
    return aside[whole] + (aside[Math.min(whole + 1, aside.length - 1)] - aside[whole]) * (k - whole);
  };
  // Each place it was told at, and where it went off, is at a step on its way up or down: each gives a sideways
  // speed. None is thrown aside faster than funkyAside
  const speeds = after
    .flatMap((point) =>
      stepsAt(point.y)
        .filter((k) => k > 0)
        .map((k) => (point.x - from.x) / asideAt(k))
    )
    .filter((vx) => Math.abs(vx) <= funkyAside(field) + 1);
  let chosen: { points: { x: number; y: number }[]; late: boolean; worst: number; off: number } | null = null;
  for (const vx of speeds) {
    const way = heights.map((y, k) => ({ x: from.x + vx * aside[k], y }));
    const along = alongWay(way, after.slice(0, -1), end);
    if (!along) continue;
    const { worst, first, last } = along;
    const late = first > FUNKY_TELLING + 1;
    const better =
      !chosen ||
      (late !== chosen.late ? !late : worst !== chosen.worst ? worst < chosen.worst : last.distance < chosen.off);
    if (!better) continue;
    const points = way.slice(0, Math.floor(last.step) + 1);
    const reached = points[points.length - 1];
    if (reached.x !== end.x || reached.y !== end.y) points.push({ x: end.x, y: end.y });
    chosen = { points, late, worst, off: last.distance };
  }
  // One that dug its way out of the dirt it was thrown from came out later and slower
  return chosen?.points ?? dugOutArc(told, field);
}

/**
 * Adds a place to the trace of a bomb that a weapon threw, and draws the trace anew through all its places: as
 * their arc when they are on one, else from one to the next.
 *
 * The way of a bomb of a Funky Bomb (with the field given) is known from where it was thrown, and is drawn so also
 * when the places it was told at are too few for arcOf, or so close above one another that the arc through them is
 * not its arc (funkyArc). One that was slowed by dirt on its way out flew freely from where it was first told: its
 * trace is a line from where it was thrown to there, and its arc from there on.
 *
 * @param field The field, given for a bomb of a Funky Bomb.
 */
export function extendPartTrace(
  trace: Trace,
  point: { x: number; y: number },
  field?: Pick<FieldState, "height" | "gravity" | "viscosity">
) {
  trace.told = [...(trace.told ?? trace.points.map(({ x, y }) => ({ x, y }))), { x: point.x, y: point.y }];
  const [from, ...rest] = trace.told;
  const freed = field && arcOf(rest);
  trace.points =
    (field && funkyArc(trace.told, field)) ??
    arcOf(trace.told) ??
    (freed ? [{ x: from.x, y: from.y }, ...freed] : null) ??
    trace.told.map(({ x, y }) => ({ x, y }));
}

/**
 * Takes away the traces of the bombs that weapons threw, all of them at once.
 *
 * @param others The ids of those of another weapon that still throws, which stay.
 */
export function dropPartTraces(traces: Map<number, Trace>, others: ReadonlySet<number> = new Set()) {
  for (const [id, trace] of traces) if (trace.part !== undefined && !others.has(id)) traces.delete(id);
}

/**
 * Takes away what an explosion covers of the traces: the points inside it, and the line from one
 * point to the next where it goes through it. What is left of a trace goes on after a gap.
 *
 * The explosion of a bomb that a weapon threw (thrown) leaves the traces of such bombs whole: they are seen to
 * where the bombs came down while the balls pulse over them, and go all together when the last is over
 * (sweepPartTraces), as in the original (docs/ORIGINAL.md, "The Funky Bomb").
 */
export function eraseTraces(traces: Map<number, Trace>, x: number, y: number, radius: number, thrown = false) {
  const inside = (point: { x: number; y: number }) => Math.hypot(point.x - x, point.y - y) < radius;
  // Whether the line between two points passes through the explosion
  const crosses = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const along = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return inside({ x: a.x + along * dx, y: a.y + along * dy });
  };
  for (const [id, trace] of traces) {
    if (thrown && trace.part !== undefined) continue;
    if (!trace.points.some(inside) && !trace.points.some((point, i) => i > 0 && crosses(trace.points[i - 1], point))) {
      continue;
    }
    const kept: Trace["points"] = [];
    let cut = false;
    trace.points.forEach((point, i) => {
      if (inside(point)) {
        cut = true;
        return;
      }
      const before = trace.points[i - 1];
      const gap = point.gap || cut || (before !== undefined && crosses(before, point));
      kept.push(gap && kept.length > 0 ? { ...point, gap: true } : { x: point.x, y: point.y });
      cut = false;
    });
    if (kept.length === 0) traces.delete(id);
    else trace.points = kept;
  }
}

export const noAction = (): Action => ({
  shots: [],
  previous: [],
  at: 0,
  explosions: [],
  burns: [],
  beams: [],
  traces: new Map(),
  parachutes: new Map()
});

interface Props {
  field: FieldState;
  players: PlayerInfo[];
  /** The speech bubbles to show: the text by the id of the player. */
  bubbles?: Bubbles;
  action?: Action;
  /** The id of the player whose turn it is, in the classic mode: the tank is pointed out. */
  turn?: number | null;
  /** The ids of the players who are ready, in the synchronous mode: their tanks are marked. */
  ready?: readonly number[];
  /** The wind now, which the original writes in the top right corner of the field. */
  wind?: number;
  /** The walls in effect now, which the edge of the field is drawn in the colour of. */
  walls?: WallMode;
  /**
   * Whether the field is a part of the page, as wide as the place it is in, instead of covering the
   * whole window: so it is in an online game, where the controls are on the same page.
   */
  boxed?: boolean;
  /** Whether the game is played in teams: the mark of its team is written after the name of each tank. */
  teams?: boolean;
  /** Whether the field is cast to a TV, where it fills the screen (see `edgeShown`). */
  cast?: boolean;
  /** The point of the field that the player has chosen as the target of a guidance system: it is marked. */
  mark?: FieldPoint | null;
  /**
   * Told the point of the field that was clicked or tapped, while the player chooses the target of a guidance
   * system: the field is then something to point at.
   */
  onPoint?: (point: FieldPoint) => void;
  /** Told when a tank is seen to blow up and when what flew from it lands, so that it is heard then. */
  sounds?: WreckSounds;
  /** How many times the usual pace the round goes at now. Without it, always the usual one. */
  pace?: () => number;
  /** The quality to draw at, in place of the one chosen on this device (a trial page). */
  quality?: QualityChoice;
  /** Whether this is a close-up of a part of the field, and of which (see CloseUp). */
  closeUp?: CloseUp;
  /**
   * Told the point of the field under a finger that touches the field and moves on it, and null when it is lifted:
   * the close-up of a phone held upright shows that place (issue 380). The page does not scroll under the finger then.
   */
  onLook?: (point: FieldPoint | null) => void;
  /** Whether a finger that is lifted from the field chooses the point there, while a point is to be chosen (onPoint). */
  chooseOnLift?: boolean;
  /** The part of the field that is framed, asked for in each frame: what a close-up shows (issue 380). */
  frame?: () => FieldPart | null;
}

/**
 * A close-up of a part of the field (issue 379): the same drawing, larger, around a point of the field that is asked
 * for each frame. Our own: the original shows the whole field only.
 */
export interface CloseUp {
  /** How large a pixel of the field is drawn, in pixels of the page. */
  scale: number;
  /** The point of the field to show, or null to keep the last one. */
  at: () => FieldPoint | null;
  /** Told in each frame which part of the field the close-up shows, in pixels of the field. */
  seen?: (part: FieldPart) => void;
}

/** A part of the field, in its pixels. */
export interface FieldPart {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The part of the field that a layout shows on a canvas of a size. */
export const partShown = (layout: Layout, width: number, height: number): FieldPart => ({
  x: -layout.left / layout.scale,
  y: -layout.top / layout.scale,
  width: width / layout.scale,
  height: height / layout.scale
});

/** The thin frame on the field around the part of it that a close-up shows: light, with a dark edge on both sides. */
function drawPartFrame(context: CanvasRenderingContext2D, part: FieldPart, pixel: number) {
  context.save();
  context.lineJoin = "round";
  for (const [style, width] of [
    ["rgba(0, 0, 0, 0.55)", 3],
    ["rgba(255, 255, 255, 0.95)", 1]
  ] as const) {
    context.strokeStyle = style;
    context.lineWidth = width * pixel;
    context.strokeRect(part.x, part.y, part.width, part.height);
  }
  context.restore();
}

/** Where the playing field is on a canvas: how large a pixel of the field is, and where its top left corner is. */
export interface Layout {
  scale: number;
  left: number;
  top: number;
  /** Whether this is the layout of a close-up, whose background is drawn often and at a large scale. */
  near?: boolean;
}

/** How far down a close-up has the point it shows, of its height: the barrel over a tank has more room. */
export const CLOSE_UP_LOW = 0.62;

/**
 * Where the field is on the canvas of a close-up: a pixel of the field `scale` pixels of the canvas, and the point in
 * the middle, a little low, as far as the field reaches. At an edge of the field the point is nearer to that edge of
 * the canvas, so that nothing beside the field is shown. In whole pixels of the canvas, so that a point that moves a
 * little does not draw the background anew for each fraction of a pixel.
 */
export function closeUpLayout(
  field: { width: number; height: number },
  width: number,
  height: number,
  point: FieldPoint,
  scale: number
): Layout {
  const place = (size: number, length: number, at: number, share: number) => {
    const room = size - length * scale;
    return Math.round(room >= 0 ? room / 2 : Math.min(0, Math.max(room, size * share - at * scale)));
  };
  return {
    scale,
    left: place(width, field.width, point.x, 0.5),
    top: place(height, field.height, point.y, CLOSE_UP_LOW),
    near: true
  };
}

/** Fits the entire field at its native aspect ratio, centered in the available canvas. */
export function layoutField(
  field: { width: number; height: number },
  width: number,
  height: number,
  alignLeft = false
): Layout {
  const scale = Math.min(width / field.width, height / field.height);
  return { scale, left: alignLeft ? 0 : (width - field.width * scale) / 2, top: (height - field.height * scale) / 2 };
}

/**
 * The point of the field that is at a place of the canvas, in whole pixels of the field, or null when the place is
 * beside the field. The place is in pixels of the canvas itself, not of the page.
 */
export function pointOnField(
  field: { width: number; height: number },
  layout: Layout,
  x: number,
  y: number
): FieldPoint | null {
  const point = { x: Math.round((x - layout.left) / layout.scale), y: Math.round((y - layout.top) / layout.scale) };
  return point.x >= 0 && point.x <= field.width && point.y >= 0 && point.y <= field.height ? point : null;
}

/** How far from the point the mark of a target reaches, in pixels of the field, and how wide its gap in the middle is. */
const MARK_REACH = 14;
const MARK_GAP = 4;

/**
 * Marks the point that a guidance system is aimed at: a cross with a ring, white with a dark edge so that it shows
 * on any sky and on the dirt. Only the player who chose it sees it. Our own drawing.
 */
function drawMark(context: CanvasRenderingContext2D, point: FieldPoint, now: number, minDot: number) {
  // It breathes a little, so that it is not taken for something that lies on the field
  const reach = MARK_REACH + Math.sin(now / 250);
  const lines = () => {
    context.beginPath();
    context.arc(point.x, point.y, reach * 0.6, 0, 2 * Math.PI);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ]) {
      context.moveTo(point.x + dx * MARK_GAP, point.y + dy * MARK_GAP);
      context.lineTo(point.x + dx * reach, point.y + dy * reach);
    }
    context.stroke();
  };
  const width = Math.max(1.5, minDot);
  context.lineCap = "butt";
  context.strokeStyle = "rgba(0, 0, 0, 0.7)";
  context.lineWidth = width * 2.5;
  lines();
  context.strokeStyle = "#fff";
  context.lineWidth = width;
  lines();
}

/** The skies that were drawn, by their scenery and where they are on a canvas of a size: the latest few are kept. */
const skies = new Map<string, SkyLayer>();
/** Those of a close-up, which follows a finger and so needs one for each place: they do not push out those of the field. */
const nearSkies = new Map<string, SkyLayer>();
/**
 * A sky that was drawn. One whose moon or stars were still being made beside the page (pictureJobs.ts) has `paint` to
 * draw it again with them, and how many pictures had come when it was last tried.
 */
interface SkyLayer {
  picture: HTMLCanvasElement;
  dirt: string;
  paint?: () => boolean;
  arrived?: number;
}
let skiesDrawnAgain = 0;

/**
 * How many times a sky was drawn again with a picture that had not been made when the sky was first drawn: what has
 * drawn a sky draws it again when this grows. It also draws those skies again, once all that was asked for has come.
 */
function skiesPainted() {
  if (!picturesIdle()) return skiesDrawnAgain;
  for (const layer of skies.values()) {
    if (!layer.paint || layer.arrived === picturesArrived()) continue;
    layer.arrived = picturesArrived();
    if (layer.paint()) delete layer.paint;
    skiesDrawnAgain++;
  }
  return skiesDrawnAgain;
}

/**
 * How fine the picture of the ground is for a layout. A close-up is not made finer than this: the picture of all the
 * ground at the scale of a close-up would be many times that of the field, and it is a texture, not a line to be read.
 */
const NEAR_DETAIL = 2;
const pictureDetail = (layout: Layout) => (layout.near ? Math.min(layout.scale, NEAR_DETAIL) : layout.scale);

/** How far the tile of the background of a close-up reaches past its canvas on each side, of the longer side of it. */
const NEAR_MARGIN = 0.35;
/**
 * How far ahead of a close-up that moves its background is drawn, in pixels of the canvas: a strip every few frames
 * and not a sliver in each (nearTile.ts).
 */
const NEAR_AHEAD = 48;
/** How far beside what a close-up shows its background is kept when more of it is drawn, in pixels of the canvas. */
const NEAR_BESIDE = 96;

/**
 * Draws a part of the tile of a close-up on a background drawn before (nearTile.ts): the columns of the field that
 * the part shows, as an explosion draws its columns anew.
 */
function drawTilePart(
  over: HTMLCanvasElement,
  field: FieldState,
  tile: { width: number; height: number; layout: Layout },
  lit: boolean,
  withSky: boolean,
  part: TilePart
) {
  // All of the part is cleared, also what of it is beside the field, where something may be left from before a leap
  over.getContext("2d")?.clearRect(part.left, part.top, part.right - part.left, part.bottom - part.top);
  const column = (at: number) => (at - tile.layout.left) / tile.layout.scale;
  const span = [Math.max(0, Math.floor(column(part.left))), Math.min(field.width, Math.ceil(column(part.right)))];
  drawBackground(field, tile.width, tile.height, tile.layout, lit, withSky, over, [span[0], span[1]], part);
}

/** Moves what is drawn on a canvas `across` and `down` pixels, in place. What moves in from beside it is clear. */
function moveDrawn(canvas: HTMLCanvasElement, across: number, down: number) {
  const context = canvas.getContext("2d");
  if (!context) return;
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalCompositeOperation = "copy";
  context.drawImage(canvas, across, down);
  context.restore();
}

/** Whether a tile at an offset from the canvas covers it: between 0 and the room the tile has past the canvas. */
const within = (offset: number, room: number) => offset <= 0 && offset >= room;

/**
 * The sky of a round on a canvas of its own, drawn once for the round and the size of the canvas: the terrain changes
 * with each explosion, and the background with it, but the sky does not, and its soft cloud is not cheap to draw.
 */
function skyLayer(field: FieldState, width: number, height: number, layout: Layout) {
  const { scale, left, top } = layout;
  const key = `${JSON.stringify(field.scenery ?? null)} ${field.width} ${field.height} ${width} ${height} ${scale} ${left} ${top}`;
  const cache = layout.near ? nearSkies : skies;
  const made = cache.get(key);
  if (made) return made;
  const picture = document.createElement("canvas");
  picture.width = width;
  picture.height = height;
  const context = picture.getContext("2d");
  const layer: SkyLayer = { picture, dirt: dirtColor(field.scenery ?? { seed: 0 }) };
  // The sky of the field does not wait for its moon and stars, which take long to work out: it is drawn without
  // them, and again when they have been made beside the page (issue 508). That of a close-up waits, as it is drawn
  // once for each place of the close-up
  const paint = () => {
    if (!context) return true;
    const before = picturesMissed();
    context.save();
    context.clearRect(0, 0, width, height);
    deferred(() => paintSky(context, field, layout));
    context.restore();
    return picturesMissed() === before;
  };
  if (layout.near) {
    if (context) paintSky(context, field, layout);
  } else if (!paint()) [layer.paint, layer.arrived] = [paint, picturesArrived()];
  if (cache.size > (layout.near ? 1 : 3)) cache.delete(cache.keys().next().value!);
  cache.set(key, layer);
  return layer;
}

/**
 * How far down the sky can be seen in the columns of a field from `first` up to `end`, in pixels of the field: to the
 * top of the dirt that reaches the bottom of the field in the column where that is lowest. Above it there can be a
 * hole in the dirt, through which the sky shows; a column whose dirt does not reach the bottom shows it all the way.
 */
export function skyDepth(terrain: Terrain, first: number, end: number, height: number) {
  let depth = 0;
  for (let x = Math.max(0, first); x < Math.min(terrain.length, end); x++) {
    const column = terrain[x];
    const last = column.length - 2;
    depth = Math.max(depth, last >= 0 && column[last + 1] >= height ? column[last] : height);
  }
  return depth;
}

/** Paints the sky of a round where the field is on a canvas. */
function paintSky(context: CanvasRenderingContext2D, field: FieldState, { scale, left, top }: Layout) {
  const fieldWidth = field.width * scale;
  const fieldHeight = field.height * scale;
  context.beginPath();
  context.rect(left, top, fieldWidth, fieldHeight);
  context.clip();
  drawScenery(context, left, top, fieldWidth, fieldHeight, field.scenery);
  // The faint glow that the aurora of a night round gives the sky stands still
  const aurora = field.scenery?.sky === "stars" ? auroraOf(field.scenery.seed) : null;
  if (aurora) drawAuroraHaze(context, left, top, fieldWidth, fieldHeight, aurora);
}

/**
 * Draws the sky and the terrain, which change rarely, to a canvas of their own to be copied on each redraw. Without
 * the sky, the terrain alone, so that what moves in the sky behind it can be drawn between the two.
 *
 * With `over` and `span`, only the columns of the field from span[0] to span[1] are drawn anew on a background that
 * was drawn before: an explosion changes a few columns, and drawing the whole of it again, with the light of the sky
 * laid over the whole ground, cost a phone without a graphics chip most of its frames (issue 413). With a graphics
 * chip the pixels are those of the whole drawn anew, to a few steps of 255. Without one, a few dozen pixels on the
 * edge of the dirt can be smoothed differently, as a shorter outline is smoothed a little differently.
 */
function drawBackground(
  field: FieldState,
  width: number,
  height: number,
  layout: Layout,
  lit: boolean,
  withSky = true,
  over: HTMLCanvasElement | null = null,
  span: readonly [number, number] = [0, field.width],
  part: TilePart = { left: 0, top: 0, right: width, bottom: height }
) {
  if (!over) {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [width, height];
    const context = canvas.getContext("2d");
    if (context) paintBackground(context, field, width, height, layout, lit, withSky, span);
    return canvas;
  }
  // Only the columns, from whole pixels to whole pixels of the canvas, cleared before any clip that is not on whole
  // pixels, so that nothing of what was there is left at their edges
  // Of them, only what is in `part`: the tile of a close-up has only a part of it drawn (nearTile.ts)
  const [from, to] = [
    Math.max(part.left, Math.floor(layout.left + span[0] * layout.scale)),
    Math.min(part.right, Math.ceil(layout.left + span[1] * layout.scale))
  ];
  const context = over.getContext("2d");
  if (!context || to <= from || part.bottom <= part.top) return over;
  context.save();
  context.clearRect(from, part.top, to - from, part.bottom - part.top);
  context.beginPath();
  context.rect(from, part.top, to - from, part.bottom - part.top);
  context.clip();
  paintBackground(context, field, width, height, layout, lit, withSky, span, { ...part, left: from, right: to });
  context.restore();
  return over;
}

/** Draws the sky and the terrain of the columns of a span of the field (all of them by default) on a canvas. */
function paintBackground(
  context: CanvasRenderingContext2D,
  field: FieldState,
  width: number,
  height: number,
  layout: Layout,
  lit: boolean,
  withSky: boolean,
  [first, end]: readonly [number, number],
  part?: TilePart
) {
  const { scale, left, top } = layout;
  const right = left + field.width * scale;
  const bottom = top + field.height * scale;
  context.save();
  context.beginPath();
  context.rect(left, top, right - left, bottom - top);
  context.clip();
  // Of the tile of a close-up the sky is painted where the part is drawn, which the canvas is cut to here: a sky as
  // large as the tile for each place the tile is moved to cost a phone more than all else that a close-up draws when
  // it moves (issue 504). Of all else, the sky of the canvas is kept (skyLayer)
  const direct = !!part && !!layout.near;
  const dirt = direct ? dirtColor(field.scenery ?? { seed: 0 }) : skyLayer(field, width, height, layout).dirt;
  if (withSky && direct) {
    // Not where all of these columns are dirt, which hides it: the smooth sky is what costs most to paint without a
    // graphics chip. Down to a whole pixel under where the top of the dirt can be drawn, so no pixel changes
    const column = (at: number) => (at - left) / scale;
    const columns = [Math.floor(column(part.left)) - 2, Math.ceil(column(part.right)) + 2] as const;
    const under = skyDepth(field.terrain, columns[0], columns[1], field.height) + SURFACE_SMOOTHING;
    const rows = Math.min(part.bottom, Math.ceil(top + under * scale) + 1) - part.top;
    if (rows > 0) {
      context.save();
      context.beginPath();
      context.rect(part.left, part.top, part.right - part.left, rows);
      context.clip();
      paintSky(context, field, layout);
      context.restore();
    }
  } else if (withSky) context.drawImage(skyLayer(field, width, height, layout).picture, 0, 0);

  // The dirt is the picture of the ground of the round where there is dirt, or its flat colour where there is none
  const detail = pictureDetail(layout);
  const fine = field.scenery ? materialPicture(field.scenery, field.width, field.height, detail) : null;
  const picture =
    fine?.canvas ?? (field.scenery ? groundPicture(field.scenery, dirt, field.width, field.height, detail) : null);
  context.save();
  context.beginPath();
  // The columns beside those drawn too, as their edges can reach into the same pixels
  dirtOutline(context, field.terrain, layout, first - 1, end + 1);
  context.clip();
  if (picture) {
    if (fine && field.scenery) {
      // The picture of a material sharpens while it is shown, so the light of the sky is laid on it here
      context.drawImage(fine.canvas, left, top, field.width * scale, field.height * scale);
      context.translate(left, top);
      lightUp(context, field.width * scale, field.height * scale, field.scenery.sky);
      context.translate(-left, -top);
    } else {
      // A pixel of it to one of the screen, so that it stays sharp; larger only on a screen larger than 4K
      const larger = scale / pictureScale(field.width, field.height, detail);
      context.drawImage(picture, Math.floor(left), Math.floor(top), picture.width * larger, picture.height * larger);
    }
  } else {
    context.fillStyle = dirt;
    context.fillRect(left, top, right - left, bottom - top);
  }
  // The dirt that Napalm has blackened, in five darker shades of it
  if (field.burnt?.some((marks) => marks.length > 0)) {
    // Of the columns drawn, and two beside them, as a smooth picture of them is softened over its edge
    const [from, to] = [Math.max(0, first - 2), Math.min(field.width, end + 2)];
    drawBurnt(
      context,
      field.burnt.slice(from, to),
      (x, y, depth) => burntDarkness(x + from, y, depth),
      { width: to - from, height: field.height },
      { ...layout, left: left + from * scale },
      !!fine || field.scenery?.mountain !== "ice"
    );
  }
  // The light on the shape of the land, over all of the dirt as it is now (issue 418)
  const light = lit && field.scenery ? surfaceLight(field.terrain, field.width, field.height, field.scenery.sky) : null;
  if (light) {
    // Of the columns drawn and one beside them, enlarged and smoothed from the pixels of the field
    const [from, to] = [Math.max(0, first - 1), Math.min(field.width, end + 1)];
    context.globalCompositeOperation = "soft-light";
    context.imageSmoothingEnabled = true;
    context.drawImage(
      light,
      from,
      0,
      to - from,
      field.height,
      left + from * scale,
      top,
      (to - from) * scale,
      bottom - top
    );
    context.globalCompositeOperation = "source-over";
  }
  context.restore();
  context.restore();
}

/**
 * How many shades of blackened dirt there are: the original darkens the colour of its dirt to five sixths of it,
 * four sixths and so on down to a sixth (docs/ORIGINAL.md, "Napalm").
 */
const BURNT_SHADES = 5;
/**
 * The shade of a pixel of burnt dirt, from 1, the darkest, to 5, the lightest, or 0 when it is left as it was, by how
 * deep it lies under the top of its mark, in pixels of the field. Our own (issue 275): the dirt is charred in patches
 * at the pixels of the field, nearly all of it and darkest at the surface, as measured, and less of it and lighter
 * deeper in, half at the depth of a mark (SCORCH_REACH). It is the same for the same pixel every time it is drawn,
 * and on every device.
 */
export function burntShade(x: number, y: number, depth: number) {
  const value = charPatch(x, y) * 0.6 + hash(x, y, 32) * 0.4;
  const left = 0.95 - Math.min(1, depth / SCORCH_REACH) * 0.45;
  if (value >= left) return 0;
  return Math.min(BURNT_SHADES, 1 + Math.floor((value / left) * 2 + depth / 4));
}

/** How much of the light of a pixel of burnt dirt is gone, from 0 (as it was) to five sixths, from its shade. */
function burntDarkness(x: number, y: number, depth: number) {
  const shade = burntShade(x, y, depth);
  return shade === 0 ? 0 : 1 - shade / (BURNT_SHADES + 1);
}

/** How large the patches of the char of burnt dirt are, in pixels of the field: our own value. */
const CHAR_PATCH = 5;

/** Smooth noise from 0 to 1 in patches of CHAR_PATCH, for the char of burnt dirt. */
function charPatch(x: number, y: number) {
  const [fx, fy] = [x / CHAR_PATCH, y / CHAR_PATCH];
  const [ix, iy] = [Math.floor(fx), Math.floor(fy)];
  const [u, v] = [fx - ix, fy - iy];
  const [su, sv] = [u * u * (3 - 2 * u), v * v * (3 - 2 * v)];
  const corner = (dx: number, dy: number) => hash(ix + dx, iy + dy, 31);
  const top = corner(0, 0) + (corner(1, 0) - corner(0, 0)) * su;
  const bottom = corner(0, 1) + (corner(1, 1) - corner(0, 1)) * su;
  return top + (bottom - top) * sv;
}

/**
 * How far up or down the surface of the dirt is moved at the edge of a column towards the surface of the next, in
 * pixels of the field: our own value, half a pixel of the original. A step of up to twice this between two columns
 * becomes a slope; a higher one keeps what is left of it as a step.
 */
export const SURFACE_SMOOTHING = ORIGINAL_SCALE / 2;

/**
 * The surface of the dirt of a column next to the top of a piece of dirt from `top` to `bottom` in another column:
 * the top of the dirt of the column there, the top of a piece of it that starts beside the piece, or null where it
 * has none, which leaves the edge as a step.
 */
function surfaceBeside(column: number[] | undefined, top: number, bottom: number) {
  if (!column) return null;
  for (let i = 0; i + 1 < column.length; i += 2) {
    // The pieces of a column go from the top down: the first that reaches to the top or below it is the one
    if (column[i + 1] <= top) continue;
    return column[i] < bottom ? column[i] : null;
  }
  return null;
}

/**
 * The heights of the top of a piece of dirt at the left and the right edge of its column, in pixels of the field: its
 * top moved towards the surface beside it by up to SURFACE_SMOOTHING. Two columns side by side move their edge to
 * the same height, so that the surface goes on without a step where it is smoothed.
 */
export function smoothedTop(terrain: Terrain, x: number, top: number, bottom: number): [number, number] {
  // Never below the bottom of the piece, which a thin one would otherwise go through
  const towards = (beside: number | null) =>
    beside === null
      ? top
      : Math.min(bottom, top + Math.max(-SURFACE_SMOOTHING, Math.min(SURFACE_SMOOTHING, (beside - top) / 2)));
  return [towards(surfaceBeside(terrain[x - 1], top, bottom)), towards(surfaceBeside(terrain[x + 1], top, bottom))];
}

/**
 * A piece of the dirt of a column as it is drawn, in pixels of the canvas: its sides, the heights of its top at them,
 * and its bottom. The sides and the bottom are at whole pixels: an edge between two pixels would be drawn half
 * see-through, which shows as stripes between the columns. Only the top is smoothed (smoothedTop): it slopes from one
 * column to the next, and the canvas softens it where it goes between pixels.
 *
 * @param i Where the piece is in its column: the index of its top.
 */
function drawnPiece(terrain: Terrain, x: number, i: number, { scale, left, top }: Layout) {
  const column = terrain[x];
  const [atLeft, atRight] = smoothedTop(terrain, x, column[i], column[i + 1]);
  // A top that is not smoothed stays at a whole pixel, as the sides do
  const y = (at: number) => (at === column[i] ? Math.round(top + at * scale) : top + at * scale);
  return {
    from: Math.floor(left + x * scale),
    to: Math.ceil(left + (x + 1) * scale),
    atLeft: y(atLeft),
    atRight: y(atRight),
    bottom: Math.round(top + column[i + 1] * scale)
  };
}

/**
 * Adds the outline of all the dirt to the path of the canvas, a shape for each piece of dirt of each column
 * (drawnPiece). The shapes go round the same way, so that where they touch the dirt is filled without a seam. With
 * `first` and `end`, only those columns.
 *
 * The shapes are left open: filling or clipping closes each of them the same, with the same pixels. Chrome measures
 * the whole path at each closePath, so closing them cost a time that grew with the square of the pieces of dirt:
 * about 90 ms for 8000 of them, which is what much hanging dirt has, in each frame in which it changed (issue 505).
 */
export function dirtOutline(
  context: CanvasRenderingContext2D,
  terrain: Terrain,
  layout: Layout,
  first = 0,
  end = terrain.length
) {
  terrain.forEach((column, x) => {
    if (x < first || x >= end) return;
    for (let i = 0; i + 1 < column.length; i += 2) {
      const { from, to, atLeft, atRight, bottom } = drawnPiece(terrain, x, i, layout);
      context.moveTo(from, atLeft);
      context.lineTo(to, atRight);
      context.lineTo(to, bottom);
      context.lineTo(from, bottom);
    }
  });
}

/**
 * The line where the sky over the land ends, from the left to the right, in pixels of the canvas: the top of the dirt
 * exactly as dirtOutline draws it, and no further down than a depth (in pixels of the field). Light that is added to
 * the sky after the land is drawn is cut along it: cut along the surface in pixels of the field instead, it lit the
 * edge of the land, which reaches up to a pixel further (issue 373).
 *
 * The columns are drawn out to whole pixels, so two of them, or more on a small canvas, can share a pixel: there the
 * highest of them is the edge.
 */
export function skyLine(terrain: Terrain, layout: Layout, depth: number) {
  const lowest = layout.top + depth * layout.scale;
  const first = Math.floor(layout.left);
  const pixels = Math.max(0, Math.ceil(layout.left + terrain.length * layout.scale) - first);
  // The tops in each pixel across: the height of each at the left and the right of the pixel
  const tops: [number, number][][] = Array.from({ length: pixels }, () => []);
  terrain.forEach((column, x) => {
    if (column.length < 2) return;
    const { from, to, atLeft, atRight } = drawnPiece(terrain, x, 0, layout);
    const at = (pixel: number) => atLeft + ((atRight - atLeft) * (pixel - from)) / (to - from);
    for (let pixel = from; pixel < to; pixel++) tops[pixel - first]?.push([at(pixel), at(pixel + 1)]);
  });
  const line: { x: number; y: number }[] = [];
  tops.forEach((lines, pixel) => {
    /** The highest of the tops a part of the way across the pixel. */
    const highest = (part: number) =>
      lines.reduce((y, [atLeft, atRight]) => Math.min(y, atLeft + (atRight - atLeft) * part), lowest);
    const x = first + pixel;
    line.push({ x, y: highest(0) });
    if (lines.length > 1) {
      // Where the one that is highest on the left goes under the one that is highest on the right
      const [a, b] = [0, 1].map((side) => lines.reduce((best, each) => (each[side] < best[side] ? each : best)));
      const part = (b[0] - a[0]) / (b[0] - a[0] + a[1] - b[1]);
      if (part > 0 && part < 1) line.push({ x: x + part, y: highest(part) });
    }
    line.push({ x: x + 1, y: highest(1) });
  });
  return line;
}

/**
 * The sky over the land as a shape to cut light with, kept for its terrain: a few, as a phone held upright shows the
 * field and a close-up of it at the same time, and one shape for both was made anew for each in every frame.
 */
const openSkies = new WeakMap<Terrain, Map<string, Path2D>>();

/**
 * The sky over the land of a field down to a depth (in pixels of the field), as a shape in pixels of the canvas
 * (skyLine). It is made again only when the dirt, or the size or the place of the field on the canvas, changes.
 */
export function openSky(terrain: Terrain, layout: Layout, depth: number) {
  const key = `${layout.scale} ${layout.left} ${layout.top} ${depth}`;
  let kept = openSkies.get(terrain);
  if (!kept) openSkies.set(terrain, (kept = new Map()));
  const made = kept.get(key);
  if (made) return made;
  const shape = new Path2D();
  const line = skyLine(terrain, layout, depth);
  const top = Math.floor(layout.top);
  shape.moveTo(line[0]?.x ?? 0, top);
  for (const { x, y } of line) shape.lineTo(x, y);
  shape.lineTo(line[line.length - 1]?.x ?? 0, top);
  shape.closePath();
  if (kept.size >= 4) kept.delete(kept.keys().next().value!);
  kept.set(key, shape);
  return shape;
}

/**
 * The colour of the edge of the field for each of the walls: as in the original, whose manual tells
 * them (grey, white, green, red, cyan and yellow), in the shades measured from its screen
 * (docs/ORIGINAL.md, "Walls").
 */
export const WALL_COLOURS: Record<WallMode, string> = {
  none: "#cbcbcb",
  concrete: "#ffffff",
  padded: "#5dff5d",
  rubber: "#ff5dff",
  spring: "#5dffff",
  wraparound: "#ffff5d"
};

/**
 * How thick the line of the edge of the field is on a canvas of a height, in its pixels: 2 up to the height of Full
 * HD, and grown in whole steps with the canvas beyond that, so that it keeps its share of the screen (our own value).
 */
export function edgeWidth(height: number) {
  return 2 * Math.max(1, Math.round(height / 1080));
}

/**
 * Whether the edge of the field is drawn. It tells which walls are in effect. On a TV the field fills the screen, and
 * the light grey line of no walls looks like a white border of the screen while it tells nothing: it is left out
 * there. The colours of the walls that do something stay, as they tell the players what the edge does.
 */
export function edgeShown(walls: WallMode, cast: boolean) {
  return !(cast && walls === "none");
}

/** Draws the edge of the field in the colour of the walls in effect, so that a player sees which they are. */
function drawEdge(context: CanvasRenderingContext2D, field: FieldState, layout: Layout, walls: WallMode) {
  const { scale, left, top } = layout;
  const width = field.width * scale;
  const height = field.height * scale;
  context.save();
  context.beginPath();
  context.rect(left, top, width, height);
  context.clip();
  // Half of the line is outside the field, where it is cut off: a whole pixel is left inside, and more on a canvas
  // larger than Full HD, so that the line is as easy to see on a display of 4K or 8K
  context.lineWidth = edgeWidth(context.canvas.height);
  context.strokeStyle = WALL_COLOURS[walls];
  context.strokeRect(left, top, width, height);
  context.restore();
}

/**
 * Where the ring of a shield is drawn: its middle, the radius of the middle of its line and how thick the line is,
 * all in pixels of the field, and the arcs of it that are in the sky, from one angle to another (clockwise, from
 * the right). The ring is around a point a little over the middle of the body of the tank (`RING_MIDDLE`), and a thick ring grows outwards, as the
 * original grows it. Only what of it is in the sky is there: the original does not show it over the dirt.
 */
export function shieldRing(tank: Pick<TankState, "x" | "y">, look: ReturnType<typeof shieldLook>, terrain: Terrain) {
  const middle = { x: tank.x, y: tank.y - RING_MIDDLE };
  const width = look.thick * SHIELD_PIXEL;
  const radius = RING_INSIDE + width / 2;
  const sky = Array.from({ length: RING_STEPS }, (_, step) => {
    const angle = ((step + 0.5) / RING_STEPS) * 2 * Math.PI;
    return !isDirt(terrain, middle.x + Math.cos(angle) * radius, middle.y + Math.sin(angle) * radius);
  });
  const arcs: { from: number; to: number }[] = [];
  const angle = (step: number) => (step / RING_STEPS) * 2 * Math.PI;
  for (let step = 0; step < RING_STEPS; step++) {
    if (!sky[step]) continue;
    const last = arcs[arcs.length - 1];
    if (last && last.to === angle(step)) last.to = angle(step + 1);
    else arcs.push({ from: angle(step), to: angle(step + 1) });
  }
  // An arc that runs over the right goes on from the last steps into the first
  if (arcs.length > 1 && arcs[0].from === 0 && arcs[arcs.length - 1].to === 2 * Math.PI) {
    const last = arcs.pop()!;
    arcs[0].from = last.from - 2 * Math.PI;
  }
  return { middle, radius, width, arcs };
}

/**
 * How high over the bottom of a tank the middle of the ring of its shield is drawn: a little over the middle of
 * its body, so that the tank sits low in the ring and the ring is no larger than it needs to be to clear the turret. In the simulation, and in the original, the shield is around the
 * middle of the bottom of the tank (`shieldMiddle`, `SHIELD_RADIUS`); the turret of a tank of SCORCH is longer
 * against the shield than in the original and reached through a ring drawn there, and a ring large enough to clear
 * it looked too large. So the ring is drawn smaller and higher than the shield of the simulation: our own, and
 * only a look. What the shield stops is not changed.
 */
export const RING_MIDDLE = TANK_HEIGHT / 2 + 3;

/** How far from its middle the inside of the ring is drawn: two pixels clear of the tip of the turret, whose line is 3 thick. */
export const RING_INSIDE = TANK_HEIGHT - RING_MIDDLE + TURRET_LENGTH + 1.5 + 2;

/**
 * How high over the bottom of a tank what is shown over it stands (its name, its energy bar and the arrow of the
 * turn), in pixels of the field: over the turret, with room between it and the energy bar (LABEL_GAP). A tank that comes down under
 * a parachute has the parachute where its turret would be, as in the original, and it is lifted over that; a tank
 * with the ring of a shield up is lifted over the ring.
 */
/** How far the energy bar stands clear of the tip of a turret standing straight up, in pixels of the field: our own. */
export const LABEL_GAP = 4;

export function labelLift(
  tank: Pick<TankState, "shield" | "shieldMax" | "deflects" | "repels" | "laserproof">,
  hangs: boolean
) {
  const over = TANK_HEIGHT + Math.max(TURRET_LENGTH + LABEL_GAP, hangs ? PARACHUTE_HEIGHT : 0);
  if (tank.shield <= 0) return over;
  const look = shieldLook(tank);
  if (look.shape !== "ring") return over;
  // The bar is 3 high and stands on the lift: its bottom is as far over the top of the ring as it is over the
  // tip of a turret standing up
  const clear = over + 3 - (TANK_HEIGHT + TURRET_LENGTH + 1.5);
  return Math.max(over, RING_MIDDLE + RING_INSIDE + look.thick * SHIELD_PIXEL - 3 + clear);
}

/** How much higher the bars of a Mag Deflector are drawn than the pixels of the original would put them. */
const BARS_LIFT = 3;

/** How many pieces the ring of a shield is looked at in for the dirt: about one for each pixel of its line. */
const RING_STEPS = 192;

/**
 * The two bars of a Mag Deflector over a tank, as lines through points in pixels of the field: each straight over
 * the tank with its ends a pixel of the original lower, as measured. They are as wide as the tank, a pixel of the
 * original short of it at each end. In the original the lower one is a pixel clear of the tank; a smooth line is
 * thicker to the eye, so here they are a little higher, to stand as clear of it (`BARS_LIFT`): our own.
 */
export function deflectorBars(tank: Pick<TankState, "x" | "y" | "width">) {
  const half = widthOf(tank as TankState) / 2 - SHIELD_PIXEL / 2;
  const top = tank.y - TANK_HEIGHT - BARS_LIFT;
  return [-5, -2].map((row) => {
    const y = top + row * SHIELD_PIXEL;
    return [
      [tank.x - half, y + SHIELD_PIXEL],
      [tank.x - half + SHIELD_PIXEL, y],
      [tank.x + half - SHIELD_PIXEL, y],
      [tank.x + half, y + SHIELD_PIXEL]
    ] as [number, number][];
  });
}

/** How high a parachute stands over a tank: see parachute.ts, where the parachutes are drawn. */
export { PARACHUTE_HEIGHT };

/** How large the emblem is before the name of a tank: about as high as its capital letters, and clear of the bar under the name. */
const EMBLEM_LABEL = 15;
const EMBLEM_GAP = 4;

/** The shapes of the emblems as the canvas draws them: made once for each. */
const emblemPaths = new Map<string, Path2D>();
const emblemPath = (d: string) => {
  let path = emblemPaths.get(d);
  if (!path) emblemPaths.set(d, (path = new Path2D(d)));
  return path;
};

/**
 * Draws the emblem of a team with its top left corner at a point, as it is on the field: one shape in the
 * colour of the team, with a dark edge around its outline so that it is seen against any sky.
 */
function drawEmblem(context: CanvasRenderingContext2D, team: Team, left: number, top: number, side: number) {
  // Where there are no paths to draw with (a test without a canvas) there is no emblem
  if (typeof Path2D === "undefined") return;
  context.save();
  context.translate(left, top);
  context.scale(side / EMBLEM_SIZE, side / EMBLEM_SIZE);
  context.lineJoin = "round";
  context.lineWidth = 3;
  context.strokeStyle = "rgba(0, 0, 0, 0.6)";
  context.stroke(emblemPath(team.emblem[0].d));
  // What is left out of the shape is dark as the edge is, and not the sky: the inside of the emblem is seen
  context.fillStyle = "rgba(0, 0, 0, 0.6)";
  context.fill(emblemPath(team.emblem[0].d));
  context.fillStyle = team.colours.main;
  context.fill(emblemPath(team.mono));
  context.restore();
}

/** The layers of the fine emblem of each team: made once. */
const metal = new Map<Team, Layer[]>();

/** A paint of a layer as the canvas paints it, in the units of the emblem as they are now. */
function canvasPaint(context: CanvasRenderingContext2D, paint: Paint) {
  if (typeof paint === "string") return paint;
  const gradient =
    "linear" in paint
      ? context.createLinearGradient(...paint.linear)
      : context.createRadialGradient(
          paint.radial[3],
          paint.radial[4],
          0,
          paint.radial[0],
          paint.radial[1],
          paint.radial[2]
        );
  for (const [offset, colour] of paint.stops) gradient.addColorStop(offset, colour);
  return gradient;
}

/**
 * Draws the fine emblem of a team, as if made of metal (`metalLayers`), with its top left corner at a point: as
 * `FineEmblem` draws it on the pages, for the power of the teams at the bottom of the field.
 */
function drawFineEmblem(context: CanvasRenderingContext2D, team: Team, left: number, top: number, side: number) {
  if (typeof Path2D === "undefined") return;
  let layers = metal.get(team);
  if (!layers) metal.set(team, (layers = metalLayers(team)));
  context.save();
  context.translate(left, top);
  context.scale(side / EMBLEM_SIZE, side / EMBLEM_SIZE);
  context.lineJoin = "round";
  context.lineCap = "round";
  for (const layer of layers) {
    context.save();
    for (const clip of layer.clips ?? []) {
      context.translate(clip.dx ?? 0, clip.dy ?? 0);
      context.clip(emblemPath(clip.d));
      context.translate(-(clip.dx ?? 0), -(clip.dy ?? 0));
    }
    context.translate(layer.dx ?? 0, layer.dy ?? 0);
    const paint = canvasPaint(context, layer.paint);
    if (layer.width === undefined) {
      context.fillStyle = paint;
      context.fill(emblemPath(layer.d));
    } else {
      context.lineWidth = layer.width;
      context.lineJoin = layer.join ?? "round";
      context.strokeStyle = paint;
      context.stroke(emblemPath(layer.d));
    }
    context.restore();
  }
  context.restore();
}

/** The font of the names, so many times larger than usual, and how wide the dark edge around them is. */
const nameFont = (growth: number) => `600 ${TEXT_SIZE * growth}px ${FIELD_FONT}`;
const NAME_EDGE = 3;

/**
 * Writes the name of a player over its tank. In a game of teams the name is in the colour of its team, and the
 * emblem of the team is before it in the same colour. The colours of the tanks stay those of the players.
 *
 * @param y The baseline of the name.
 * @param wreck Whether the tank is destroyed: the name and the emblem are faint, and the name has no outline.
 * @param growth How many times larger than usual it is written, on a small field (`textGrowth`).
 */
function drawLabel(
  context: CanvasRenderingContext2D,
  player: Pick<PlayerInfo, "name" | "team">,
  teams: boolean,
  x: number,
  y: number,
  wreck: boolean,
  growth = 1
) {
  const team = teams ? TEAM_LIST[player.team] : undefined;
  const [side, gap] = [EMBLEM_LABEL * growth, EMBLEM_GAP * growth];
  context.font = nameFont(growth);
  context.textAlign = "center";
  // The emblem and the name are centred over the tank together: the emblem first
  const middle = x + (team ? (gap + side) / 2 : 0);
  const alpha = context.globalAlpha;
  if (wreck) {
    context.globalAlpha = alpha * 0.45;
  } else {
    context.lineWidth = NAME_EDGE * growth;
    context.strokeStyle = "rgba(0, 0, 0, 0.6)";
    context.strokeText(player.name, middle, y);
  }
  context.fillStyle = team ? team.colours.main : "#fff";
  context.fillText(player.name, middle, y);
  if (team) {
    const left = Math.round(middle - context.measureText(player.name).width / 2 - gap - side);
    drawEmblem(context, team, left, Math.round(y - side + 2 * growth), side);
  }
  context.globalAlpha = alpha;
}

/**
 * How large the power of the teams is shown on the field, and how far from its bottom edge, in pixels of the
 * field: at the bottom, in the middle, where nothing else is written. A third larger than it first was, so that
 * it is read from across a room.
 */
const POWER_BOTTOM = 10;
const POWER_EMBLEM = 29;
const POWER_COUNT = 29;
const POWER_BAR = 260;
const POWER_HEIGHT = 16;
const POWER_FONT = 21;

/** Makes the path of a bar with its ends rounded where asked: half circles, as high as the bar. */
function pill(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  roundLeft: boolean,
  roundRight: boolean
) {
  const r = Math.min(height / 2, width / 2);
  context.beginPath();
  if (roundLeft) {
    context.arc(x + r, y + r, r, Math.PI / 2, (Math.PI * 3) / 2);
  } else {
    context.moveTo(x, y + height);
    context.lineTo(x, y);
  }
  if (roundRight) {
    context.arc(x + width - r, y + r, r, -Math.PI / 2, Math.PI / 2);
  } else {
    context.lineTo(x + width, y);
    context.lineTo(x + width, y + height);
  }
  context.closePath();
}

/** The colours of energy, as the bar of a tank has always had them: green, yellow under a half, red under a quarter. */
export function energyColour(fraction: number) {
  return fraction > 0.5 ? "#3ddc84" : fraction > 0.25 ? "#ffd23f" : "#ff5a5a";
}

/**
 * How bright the part of a bar that is being lost flashes, from 0 to 1, by how long ago it was bitten off, in
 * seconds: bright at once, then four times a second, so that what a hit bites off is seen before the bar runs
 * down over it.
 */
export const biteFlash = (age: number) => 0.5 + 0.5 * Math.cos(age * 2 * Math.PI * 4);

/**
 * Draws a gauge as a tube of shaded black through which the field is seen, rounded at both ends, as the energy
 * bars of the tanks and the bar of the power of the teams are.
 */
function drawTube(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) {
  const tube = context.createLinearGradient(0, y, 0, y + height);
  tube.addColorStop(0, "rgba(0, 0, 0, 0.4)");
  tube.addColorStop(0.5, "rgba(0, 0, 0, 0.2)");
  tube.addColorStop(1, "rgba(0, 0, 0, 0.4)");
  pill(context, x, y, width, height, true, true);
  context.fillStyle = tube;
  context.fill();
  context.lineWidth = Math.max(1, height / 12);
  context.strokeStyle = "rgba(0, 0, 0, 0.6)";
  context.stroke();
}

/**
 * Draws what fills a gauge: in its colour, rounded at the ends asked for, lit from above as a tube, with a gleam
 * along its top.
 */
function drawGauge(
  context: CanvasRenderingContext2D,
  colour: string,
  x: number,
  top: number,
  width: number,
  height: number,
  roundLeft: boolean,
  roundRight: boolean
) {
  if (width <= 0) return;
  const fill = context.createLinearGradient(0, top, 0, top + height);
  fill.addColorStop(0, shade(colour, 0.35));
  fill.addColorStop(0.5, colour);
  fill.addColorStop(1, shade(colour, -0.3));
  pill(context, x, top, width, height, roundLeft, roundRight);
  context.fillStyle = fill;
  context.fill();
  // The gleam: a thin light band along the top, clear of the rounded ends
  const inset = Math.min(height / 3, width / 2);
  const left = x + (roundLeft ? inset : 0);
  const gleamWidth = width - (roundLeft ? inset : 0) - (roundRight ? inset : 0);
  if (gleamWidth <= 0) return;
  const gleam = context.createLinearGradient(0, top + height * 0.12, 0, top + height / 2);
  gleam.addColorStop(0, "rgba(255, 255, 255, 0.55)");
  gleam.addColorStop(1, "rgba(255, 255, 255, 0)");
  pill(context, left, top + height * 0.12, gleamWidth, height * 0.4, roundLeft, roundRight);
  context.fillStyle = gleam;
  context.fill();
}

/**
 * Draws where a gauge was a moment ago, flashing white: drawn under what is left of it, so that what shows of it
 * is the part being lost, in one shape with the rest.
 *
 * @param age How long ago the part was bitten off, in seconds.
 */
function drawBite(
  context: CanvasRenderingContext2D,
  x: number,
  top: number,
  width: number,
  height: number,
  age: number,
  roundLeft: boolean,
  roundRight: boolean
) {
  if (width <= 0) return;
  pill(context, x, top, width, height, roundLeft, roundRight);
  context.fillStyle = `rgba(255, 255, 255, ${(0.45 + 0.5 * biteFlash(age)).toFixed(2)})`;
  context.fill();
}

/**
 * Shows how a round of teams stands, at the bottom of the field: the fine emblem of each team with the number of
 * its tanks that are left, and between them a bar in which the power those tanks have together reaches out from
 * the middle, that of each team to its own side.
 */
function drawTeamPower(
  context: CanvasRenderingContext2D,
  field: FieldState,
  players: PlayerInfo[],
  actual: ReadonlyMap<number, number>,
  bites: ReadonlyMap<number, number>,
  growth = 1
) {
  const teams = Object.fromEntries(players.map((player) => [player.id, player.team]));
  // The power as the bars of the tanks show it, running down after a hit, and as it is: between them is the bite
  const power = teamPower(field.tanks, teams);
  const truth = teamPower(
    field.tanks.map((tank) => ({ ...tank, energy: actual.get(tank.id) ?? tank.energy })),
    teams
  );
  const scale = powerScale(field.tanks, teams, power);
  const [first, second] = TEAM_LIST;
  const count = POWER_COUNT;
  const left = Math.round(field.width / 2 - POWER_BAR / 2 - count - POWER_EMBLEM);
  const top = field.height - POWER_BOTTOM - POWER_EMBLEM;
  const bar = left + POWER_EMBLEM + count;
  const middle = top + POWER_EMBLEM / 2;
  context.save();
  if (growth !== 1) {
    // On a small field all of it is larger, from the middle of the bottom edge, so that the numbers can be read
    context.translate(field.width / 2, field.height);
    context.scale(growth, growth);
    context.translate(-field.width / 2, -field.height);
  }
  context.font = `600 ${POWER_FONT}px ${FIELD_FONT}`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineWidth = 3;
  context.strokeStyle = "rgba(0, 0, 0, 0.6)";
  // The bar, a tube of shaded black through which the field is seen: the power of each team reaches out from the
  // middle, the first to the left and the second to the right, on the same scale, so that it is seen both how much
  // each has left and which is ahead
  const half = POWER_BAR / 2;
  const centre = bar + half;
  const tubeTop = middle - POWER_HEIGHT / 2;
  drawTube(context, bar - 2, tubeTop - 2, POWER_BAR + 4, POWER_HEIGHT + 4);
  // Each side in the colours of energy, by how full it is, as the bars of the tanks
  [0, 1].forEach((team) => {
    const shown = Math.round((half * power[team].energy) / scale);
    const kept = Math.min(shown, Math.round((half * truth[team].energy) / scale));
    const leftSide = team === 0;
    // The bite of the team flashes from the newest bite of its tanks
    const ages = field.tanks.filter((tank) => teams[tank.id] === team && bites.has(tank.id));
    const age = Math.min(...ages.map((tank) => bites.get(tank.id)!));
    const from = (reach: number) => (leftSide ? centre - reach : centre);
    if (shown > kept) drawBite(context, from(shown), tubeTop, shown, POWER_HEIGHT, age, leftSide, !leftSide);
    const colour = energyColour(power[team].energy / scale);
    drawGauge(context, colour, from(kept), tubeTop, kept, POWER_HEIGHT, leftSide, !leftSide);
  });
  // The middle, from which both reach
  context.fillStyle = "#fff";
  context.fillRect(centre - 1, tubeTop - 2, 2, POWER_HEIGHT + 4);
  context.lineWidth = 3;
  context.strokeStyle = "rgba(0, 0, 0, 0.6)";
  // The emblems at the ends, and beside each the tanks its team has left
  drawFineEmblem(context, first, left, top, POWER_EMBLEM);
  drawFineEmblem(context, second, bar + POWER_BAR + count, top, POWER_EMBLEM);
  [
    { team: first, tanks: power[0].tanks, x: left + POWER_EMBLEM + count / 2 },
    { team: second, tanks: power[1].tanks, x: bar + POWER_BAR + count / 2 }
  ].forEach(({ team, tanks, x }) => {
    context.strokeText(String(tanks), x, middle + 1);
    context.fillStyle = team.colours.main;
    context.fillText(String(tanks), x, middle + 1);
  });
  context.restore();
}

/** The room the power of the teams takes at the bottom of the field, so many times larger than usual. */
function powerBox(field: Pick<FieldState, "width" | "height">, growth: number): Box {
  const half = (POWER_BAR / 2 + POWER_COUNT + POWER_EMBLEM) * growth;
  const middle = field.width / 2;
  const top = field.height - (POWER_BOTTOM + POWER_EMBLEM) * growth;
  return { left: middle - half, top, right: middle + half, bottom: field.height };
}

/** How long the field has to go undrawn for what was destroyed in between to be an old wreck, in milliseconds. */
const UNSEEN = 2000;

/** How much of the size of the names is over the line they stand on, and how much under it. */
const NAME_ABOVE = 0.78;
const NAME_BELOW = 0.22;
/** How high the arrow of the turn or the tick of a set shot is with the room around it, in pixels of the field. */
const SIGN_ROOM = 18;

/** The texts of a small field: how much larger than usual they are, and where they are. */
interface SmallTexts {
  growth: number;
  /** Each tank with what stands over it but its name. */
  tanks: Map<number, Box>;
  names: Map<number, Box>;
  /** What a speech bubble must not cover. */
  obstacles: Obstacle[];
}

/**
 * Finds the places of the names on a small field, where they are larger than there is room for over each tank: clear
 * of each other, of the tanks, of the wind and of the power of the teams. The arrow of the turn and the tick of a set
 * shot are between a tank and its name there, as the name may be elsewhere.
 */
function placeNames(
  context: CanvasRenderingContext2D,
  field: FieldState,
  players: PlayerInfo[],
  teams: boolean,
  growth: number,
  wind: Box,
  power: Box | null,
  signed: (id: number) => boolean,
  hangs: (id: number) => boolean,
  wrecked: (id: number) => boolean,
  placed: Placed
): SmallTexts {
  context.font = nameFont(growth);
  const tanks = new Map<number, Box>();
  for (const tank of field.tanks) {
    const half = Math.max(widthOf(tank) / 2, tank.shield > 0 ? RING_INSIDE + 2 * SHIELD_PIXEL : 18);
    const over = wrecked(tank.id)
      ? TANK_HEIGHT
      : labelLift(tank, hangs(tank.id)) + TANK_BAR_TOP + 1 + (signed(tank.id) ? SIGN_ROOM * growth : 0);
    tanks.set(tank.id, { left: tank.x - half, top: tank.y - over, right: tank.x + half, bottom: tank.y });
  }
  // The tanks that are left choose first, the lowest of them before the others: the names go up from there
  const wanted = [...field.tanks]
    .sort((a, b) => Number(wrecked(a.id)) - Number(wrecked(b.id)) || b.y - a.y || a.id - b.id)
    .flatMap((tank): Wanted[] => {
      const player = players.find((candidate) => candidate.id === tank.id);
      if (!player) return [];
      const emblem = teams ? EMBLEM_GAP + EMBLEM_LABEL : 0;
      return [
        {
          id: tank.id,
          width: context.measureText(player.name).width + (NAME_EDGE + emblem) * growth,
          height: (NAME_ABOVE + NAME_BELOW) * TEXT_SIZE * growth,
          tank: tanks.get(tank.id)!
        }
      ];
    });
  const fixed = [{ box: wind, weight: 3 }, ...(power ? [{ box: power, weight: 2 }] : [])];
  const obstacles = [...fixed, ...[...tanks.values()].map((box) => ({ box, weight: 2 }))];
  const names = followTexts(placed, wanted, obstacles, field, growth);
  return {
    growth,
    tanks,
    names,
    obstacles: [...obstacles, ...[...names.values()].map((box) => ({ box, weight: 1 }))]
  };
}

/** Draws a thin line from each name that is not right at its tank to the tank, in the colour of the tank. */
function drawNameLines(context: CanvasRenderingContext2D, texts: SmallTexts, wrecked: (id: number) => boolean) {
  const { growth, names, tanks } = texts;
  context.save();
  context.lineCap = "round";
  for (const [id, box] of names) {
    const { from, to } = lineTo(tanks.get(id)!, box, (TEXT_SIZE * growth) / 2);
    if (Math.hypot(to.x - from.x, to.y - from.y) < 4 * growth) continue;
    context.globalAlpha = wrecked(id) ? 0.45 : 1;
    for (const [colour, width] of [
      ["rgba(0, 0, 0, 0.6)", 3],
      [playerColor(id), 1.5]
    ] as const) {
      context.strokeStyle = colour;
      context.lineWidth = width * growth;
      context.beginPath();
      context.moveTo(from.x, from.y);
      context.lineTo(to.x, to.y);
      context.stroke();
    }
  }
  context.restore();
}

function drawTanks(
  context: CanvasRenderingContext2D,
  field: FieldState,
  players: PlayerInfo[],
  turn: number | null | undefined,
  now: number,
  parachutes?: ReadonlySet<number>,
  ready?: readonly number[],
  teams = false,
  actual?: ReadonlyMap<number, number>,
  bites?: ReadonlyMap<number, number>,
  allowance?: Allowance,
  dead?: ReadonlyMap<number, Dead>,
  cloth?: { seen: Parachutes; wind: number; soft: boolean },
  texts?: SmallTexts | null,
  bare = false,
  shields?: { pixel: number; soft: boolean; events: readonly ShieldEvent[]; lives: ShieldLives }
) {
  const growth = texts?.growth ?? 1;
  /**
   * Writes the name of a player over its tank, or on a small field where there is room for it. Bare, as in a close-up,
   * the tanks have no names, and no bars of energy: the field over it has them.
   */
  const label = (player: PlayerInfo, x: number, y: number, wreck: boolean) => {
    if (bare) return;
    const box = texts?.names.get(player.id);
    if (!box) return drawLabel(context, player, teams, x, y, wreck);
    const line = box.bottom - NAME_BELOW * TEXT_SIZE * growth;
    drawLabel(context, player, teams, (box.left + box.right) / 2, line, wreck, growth);
  };
  for (const tank of field.tanks) {
    const player = players.find((candidate) => candidate.id === tank.id);
    const one = dead?.get(tank.id);
    if (one && isWreck(one, now)) {
      drawDead(context, tank, player?.tank ?? DEFAULT_TANK, playerColor(tank.id), one, allowance);
      if (player) label(player, tank.x, tank.y - TANK_HEIGHT - 6, true);
      continue;
    }
    const color = playerColor(tank.id);
    // The tank of a player whose device is not connected is faded
    context.globalAlpha = player?.connected === false ? 0.4 : 1;

    const hangs = parachutes?.has(tank.id) ?? false;
    const over = labelLift(tank, hangs);

    const type = player?.tank ?? DEFAULT_TANK;
    // The barrels, as tubes. Under a parachute they stay as they are, behind its lines and its canopy: the original
    // leaves the turret out for the fall, but a barrel that goes and comes back is a flicker (issue 312, our own)
    drawBarrels(context, type, tank.x, tank.y, tank.angle, color);

    // The shield, behind the tank: a bubble of energy, or the poles of a Mag Deflector (shieldBubble.ts, issue 475)
    // It grows out of the tank as it goes up, and bursts as it comes down (shieldEvents.ts)
    const life = shields && lifeOf(shields.lives, tank, now);
    if (shields && life) {
      const shielded = life.tank;
      const look = shieldLook(shielded);
      const stage: ShieldStage = {
        tank: shielded,
        look,
        ring: look.shape === "ring" ? shieldRing(shielded, look, field.terrain) : null,
        bars: look.shape === "bars" ? deflectorBars(shielded) : null,
        terrain: field.terrain,
        height: field.height,
        sky: field.scenery?.sky,
        pixel: shields.pixel,
        soft: shields.soft
      };
      // A hit crackles round it, and a Force Shield that throws a projectile back wobbles (shieldEvents.ts)
      const happened = eventsOn(shields.events, tank.id, stage.ring?.middle ?? tank, now);
      drawShield(context, stage, {
        // The time of day, so that its bands of light drift the same on every screen
        time: Date.now(),
        left: shielded.shieldMax > 0 ? shielded.shield / shielded.shieldMax : 1,
        grow: life.grow,
        fall: life.fall,
        ...happened
      });
    }

    // The dents of a tank that is hurt, from its id and the seed of the round, so every screen shows the same (issue 289)
    const dents = dentsOf(type, tank.id, field.scenery?.seed ?? 0).slice(0, dentCount(tank.energy / MAX_ENERGY));
    drawTankBody(
      context,
      type,
      tank.x,
      tank.y,
      color,
      tank.angle,
      (inside) => drawDents(inside, type, tank.x, tank.y, color, tank.angle, dents),
      allowance
    );
    // The parachute, while the tank hangs under it and for the moment in which the tank pulls it in (parachute.ts)
    const chute = cloth?.seen.of.get(tank.id);
    if (cloth && chute) {
      const pose = poseOf(chute, tank.id, cloth.seen.time, cloth.wind, cloth.soft);
      drawParachute(context, tank.x, tank.y - TANK_HEIGHT, color, pose, field.scenery?.sky);
    }

    // The name of the player over the tank: the original has none, but on a shared screen it tells
    // whose tank is whose
    if (player) {
      label(player, tank.x, tank.y - over - 11, false);
    }
    // On a small field the arrow or the tick is right over the energy bar, under the name
    const signTop = tank.y - over - TANK_BAR_TOP - 15 * growth;
    if (tank.id === turn) {
      // An arrow that bobs above the tank whose turn it is
      const top = (texts ? signTop : tank.y - over - 44) + Math.sin(now / 200) * 3;
      context.fillStyle = "#fff";
      context.beginPath();
      context.moveTo(tank.x - 8 * growth, top);
      context.lineTo(tank.x + 8 * growth, top);
      context.lineTo(tank.x, top + 12 * growth);
      context.fill();
    }
    if (ready?.includes(tank.id)) {
      // A tick above a tank whose shot is set, where the arrow of a turn would be: it stays still
      const top = texts ? signTop : tank.y - over - 44;
      context.lineCap = "round";
      context.lineJoin = "round";
      for (const [colour, width] of [
        ["rgba(0, 0, 0, 0.6)", 7],
        ["#3ddc84", 3]
      ] as const) {
        context.strokeStyle = colour;
        context.lineWidth = width * growth;
        context.beginPath();
        context.moveTo(tank.x - 8 * growth, top + 6 * growth);
        context.lineTo(tank.x - 2 * growth, top + 12 * growth);
        context.lineTo(tank.x + 9 * growth, top);
        context.stroke();
      }
      context.lineCap = "butt";
      context.lineJoin = "miter";
    }
    if (bare) {
      context.globalAlpha = 1;
      continue;
    }
    // The energy of the tank, as a bar under its name. The original has none, but the energy of the others
    // is worth seeing at a glance. A tube as the bar of the power of the teams is, and what a hit bites off flashes
    // while the bar runs down over it
    // The tube starts 2 pixels under the emblem before the name, with its dark edge (`TANK_BAR_TOP`)
    const tube = { x: tank.x - 17.6, y: tank.y - over - TANK_BAR_TOP, width: 35.2, height: TANK_BAR_HEIGHT };
    const inset = 0.6;
    const bar = {
      x: tube.x + inset,
      y: tube.y + inset,
      width: tube.width - 2 * inset,
      height: tube.height - 2 * inset
    };
    drawTube(context, tube.x, tube.y, tube.width, tube.height);
    const left = Math.min(tank.energy, actual?.get(tank.id) ?? tank.energy);
    const shownWidth = (bar.width * tank.energy) / MAX_ENERGY;
    const leftWidth = (bar.width * left) / MAX_ENERGY;
    if (shownWidth > leftWidth) {
      drawBite(context, bar.x, bar.y, shownWidth, bar.height, bites?.get(tank.id) ?? 0, true, true);
    }
    drawGauge(context, energyColour(tank.energy / MAX_ENERGY), bar.x, bar.y, leftWidth, bar.height, true, true);
    context.globalAlpha = 1;
  }
}

/**
 * The font of what is written on the field (the names, the wind, the bubbles and the power of the teams): Oxanium, as
 * on the pages, so that the field and the bar around it read as one game. The original writes them in its own font of
 * pixels; IBM VGA stays behind Oxanium for the signs it lacks, such as the arrow of the wind. Our own (Jussi, 0.81).
 */
export const FIELD_FONT = '"Oxanium", "IBM VGA", ui-monospace, monospace';

/** The colour of the wind that the original writes in the corner of the field. */
const WIND_COLOR = "#a2a2ff";
/** The edge around the wind, the same as around the names. Our own (#255). */
const WIND_EDGE = "rgba(0, 0, 0, 0.6)";

/**
 * Where the wind is written and how large, in pixels of the canvas: its top right corner.
 *
 * @param ratio How many pixels of the canvas a pixel of the page is: the wind has a least size on the page.
 */
export function windPlace(field: Pick<FieldState, "width" | "height">, layout: Layout, ratio: number) {
  // The original writes it 8 pixels high in its 440 rows, 20 from the right edge and 11 from the top
  const unit = (layout.scale * field.height) / 440;
  return {
    size: Math.max(Math.round(LEAST_WIND * ratio), Math.round(11 * unit)),
    x: layout.left + field.width * layout.scale - 20 * unit,
    y: layout.top + 10 * unit
  };
}

/** The room the wind takes, in pixels of the field. */
function windBox(
  context: CanvasRenderingContext2D,
  field: FieldState,
  layout: Layout,
  wind: number,
  ratio: number
): Box {
  const { size, x, y } = windPlace(field, layout, ratio);
  context.font = windFont(size);
  const width = context.measureText(windText(wind)).width;
  const edge = size / 10;
  return {
    left: (x - width - edge - layout.left) / layout.scale,
    top: (y - edge - layout.top) / layout.scale,
    right: (x + edge - layout.left) / layout.scale,
    bottom: (y + size + edge - layout.top) / layout.scale
  };
}

const windFont = (size: number) => `500 ${size}px ${FIELD_FONT}`;

/** Writes the wind in the top right corner of the field, as the original does, in pixels of the canvas. */
export function drawWind(
  context: CanvasRenderingContext2D,
  field: FieldState,
  layout: Layout,
  wind: number,
  ratio = 1
) {
  const { size, x, y } = windPlace(field, layout, ratio);
  context.font = windFont(size);
  context.textAlign = "right";
  context.textBaseline = "top";
  const text = windText(wind);
  // The light blue of the original is lost on a light sky: a dark edge, as the names have, keeps it read on any (#255)
  context.lineWidth = Math.max(2, size / 5);
  context.lineJoin = "round";
  context.strokeStyle = WIND_EDGE;
  context.strokeText(text, x, y);
  context.fillStyle = WIND_COLOR;
  context.fillText(text, x, y);
  context.textBaseline = "alphabetic";
}

/** The widest a line of a speech bubble can be, in pixels of the playing field. */
const BUBBLE_WIDTH = 200;
const BUBBLE_LINE = 18;
const BUBBLE_PADDING = 8;

/** Splits a text into lines that fit in a width. A word that does not fit on a line alone is cut. */
export function wrapText(text: string, fits: (line: string) => boolean) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line !== "" && fits(`${line} ${word}`)) {
      line += ` ${word}`;
      continue;
    }
    if (line !== "") lines.push(line);
    line = "";
    // A word that is too long is spread over lines of its own, a character at a time
    for (const character of word) {
      if (line !== "" && !fits(line + character)) {
        lines.push(line);
        line = "";
      }
      line += character;
    }
  }
  if (line !== "") lines.push(line);
  return lines;
}

/** A speech bubble that is shown: what it says in lines, and on a small field where it is and what it points at. */
interface Bubble {
  tank: TankState;
  lines: string[];
  width: number;
  height: number;
  place?: Box;
  anchor?: Box;
}

const bubbleFont = (growth: number) => `500 ${TEXT_SIZE * growth}px ${FIELD_FONT}`;

/**
 * The speech bubbles to draw. On a small field they get places where they cover neither each other nor the names, the
 * tanks and the wind.
 */
function placeBubbles(
  context: CanvasRenderingContext2D,
  field: FieldState,
  bubbles: Bubbles,
  texts: SmallTexts | null,
  placed: Placed
): Bubble[] {
  const growth = texts?.growth ?? 1;
  context.font = bubbleFont(growth);
  const said = field.tanks.flatMap((tank) => {
    const text = bubbles[tank.id];
    if (text === undefined) return [];
    const lines = wrapText(text, (line) => context.measureText(line).width <= BUBBLE_WIDTH * growth);
    const width = Math.max(...lines.map((line) => context.measureText(line).width)) + 2 * BUBBLE_PADDING * growth;
    return [{ tank, lines, width, height: (lines.length * BUBBLE_LINE + 2 * BUBBLE_PADDING) * growth }];
  });
  if (!texts) return said;
  const anchored = said.map((bubble) => ({ ...bubble, anchor: bubbleAnchor(texts, bubble.tank.id) }));
  const wanted = anchored.map(({ tank, width, height, anchor }) => ({ id: tank.id, width, height, tank: anchor }));
  const places = followTexts(placed, wanted, texts.obstacles, field, growth, BUBBLE_TAIL * growth, CROSS_TAIL);
  return anchored.map((bubble) => ({ ...bubble, place: places.get(bubble.tank.id) }));
}

/** Draws the tails of the bubbles of a small field, which are under the names, as they may have to go past one. */
function drawTails(context: CanvasRenderingContext2D, bubbles: readonly Bubble[], growth: number) {
  context.fillStyle = "#fff";
  for (const { place, anchor } of bubbles) {
    if (!place || !anchor) continue;
    const { from, to } = lineTo(anchor, place, 14 * growth);
    const beside = from.y > place.top && from.y < place.bottom;
    const [dx, dy] = beside ? [0, 6 * growth] : [6 * growth, 0];
    // It starts a little inside the bubble, so that no line is seen between them
    const x = from.x + (beside ? Math.sign(from.x - to.x) * growth : 0);
    const y = from.y + (beside ? 0 : Math.sign(from.y - to.y) * growth);
    context.beginPath();
    context.moveTo(x - dx, y - dy);
    context.lineTo(to.x, to.y);
    context.lineTo(x + dx, y + dy);
    context.fill();
  }
}

function drawBubbles(context: CanvasRenderingContext2D, field: FieldState, bubbles: readonly Bubble[], growth: number) {
  context.font = bubbleFont(growth);
  context.textAlign = "center";
  context.textBaseline = "middle";

  for (const { tank, lines, width, height, place } of bubbles) {
    // The bubble is above the name of the tank, and stays inside the field
    const tip = { x: tank.x, y: tank.y - TANK_HEIGHT - TURRET_LENGTH - 26 };
    const left = place?.left ?? Math.min(field.width - width - 4, Math.max(4, tank.x - width / 2));
    const top = place?.top ?? Math.max(4, tip.y - BUBBLE_TAIL - height);

    context.fillStyle = "#fff";
    context.beginPath();
    context.roundRect(left, top, width, height, 8 * growth);
    context.fill();
    if (!place) {
      // The tail points at the tank
      context.beginPath();
      context.moveTo(tip.x - 6, top + height - 1);
      context.lineTo(tip.x, tip.y);
      context.lineTo(tip.x + 6, top + height - 1);
      context.fill();
    }

    context.fillStyle = "#101018";
    lines.forEach((line, index) => {
      context.fillText(line, left + width / 2, top + (BUBBLE_PADDING + BUBBLE_LINE * (index + 0.5)) * growth);
    });
  }
  context.textBaseline = "alphabetic";
}

/** How far the tail of a bubble reaches from it, in pixels of the field. */
const BUBBLE_TAIL = 8;

/** What the bubble of a tank points at on a small field: the tank, with its name where that is right over it. */
function bubbleAnchor({ tanks, names, growth }: SmallTexts, id: number): Box {
  const tank = tanks.get(id)!;
  const name = names.get(id);
  const middle = (tank.left + tank.right) / 2;
  const over = name && name.left < middle && name.right > middle && Math.abs(tank.top - name.bottom) < 4 * growth;
  return over ? { ...tank, top: name.top } : tank;
}

/** The side of a pixel of the original on the field: the line of a shield is as thick as one, or two for a thick one. */
const SHIELD_PIXEL = 2;
/** A shield as strong as a Heavy Shield is drawn as one. */
const HEAVY_SHIELD = findAccessory("heavy-shield")?.strength ?? Infinity;

/**
 * How the shield of a tank looks, as measured from the original (docs/ORIGINAL.md, "Shields"): a ring a pixel of
 * the original thick with nothing inside it, white for a Shield and purple for a Force Shield; two pixels thick
 * for a Heavy Shield, in white, and a Super Mag, in a light orange; and for a Mag Deflector no ring, but two
 * yellow bars over the tank.
 */
export function shieldLook(tank: Pick<TankState, "shieldMax" | "deflects" | "repels" | "laserproof">): {
  shape: "ring" | "bars";
  thick: 1 | 2;
  color: [number, number, number];
} {
  if (tank.laserproof) return { shape: "ring", thick: 2, color: [255, 215, 134] };
  if (tank.repels) return { shape: "bars", thick: 1, color: [255, 255, 93] };
  if (tank.deflects) return { shape: "ring", thick: 1, color: [255, 93, 255] };
  return { shape: "ring", thick: tank.shieldMax >= HEAVY_SHIELD ? 2 : 1, color: [255, 255, 255] };
}

/**
 * How light the grey of a shield is, from 0 to 255: white when it is whole, nearly black when it is
 * about to go. The darkest is not quite black, so that it still shows against a dark sky.
 */
export function shieldShade(shield: number, shieldMax: number) {
  const left = shieldMax > 0 ? Math.min(1, Math.max(0, shield / shieldMax)) : 1;
  return Math.round(50 + 205 * left);
}

/**
 * Whether what a weapon does when it goes off is drawn as a ball. A dirt weapon draws none: in the original
 * its ball of dirt is in the ground at once, with no explosion (docs/ORIGINAL.md, "Dirt weapons").
 */
export function showsExplosion(weapon: string) {
  return findWeapon(weapon)?.kind !== "dirt";
}

/** The colours of what a weapon does when it goes off, from the middle outwards. */
const EXPLOSION_COLORS: Record<WeaponKind, [string, string, string]> = {
  blast: ["#fff", "#ffe066", "#f0562a"],
  mirv: ["#fff", "#ffe066", "#f0562a"],
  leapfrog: ["#fff", "#c8f76a", "#3fae4a"],
  funky: ["#fff", "#7cf5ff", "#d94cff"],
  roller: ["#fff", "#ffe066", "#f0562a"],
  // Not drawn (showsExplosion), but every kind has its colours
  dirt: ["#b98a52", "#a3743f", "#8a5f31"],
  riot: ["#fff", "#bfe6ff", "#5aa9e6"],
  charge: ["#fff", "#bfe6ff", "#5aa9e6"],
  digger: ["#fff", "#e0c080", "#8a5f31"],
  disrupter: ["#fff", "#e0c080", "#8a5f31"],
  plasma: ["#fff", "#9af2ff", "#7a4dff"],
  laser: ["#fff", "#ff8a8a", "#ff2a2a"],
  liquid: ["#b98a52", "#a3743f", "#8a5f31"],
  napalm: ["#fff", "#ffb347", "#e0401f"],
  sandhog: ["#fff", "#ffe066", "#f0562a"],
  tracer: ["#fff", "#fff", "#fff"]
};

/**
 * Where on the edge of the field a projectile that is outside it is shown: straight below one that
 * is above the field, and level with one that is past a side. Null for one that is on the field, which is as wide
 * as told.
 */
export function atEdge(shot: { x: number; y: number }, margin = 2, width = FIELD_WIDTH) {
  if (shot.x >= 0 && shot.x <= width && shot.y >= 0) return null;
  return { x: Math.min(width - margin, Math.max(margin, shot.x)), y: Math.max(margin, shot.y) };
}

/**
 * Where the projectiles are right now. The server tells their places a few times a second; between
 * two tellings a projectile is drawn on the way from the earlier place to the later one.
 */
export function placeShots(action: Pick<Action, "shots" | "previous" | "at">, now: number) {
  const progress = Math.min(1, Math.max(0, (now - action.at) / SHOTS_INTERVAL));
  return action.shots.map((shot) => {
    const from = action.previous.find((candidate) => candidate.id === shot.id) ?? shot;
    return { ...shot, x: from.x + (shot.x - from.x) * progress, y: from.y + (shot.y - from.y) * progress };
  });
}

/** The colour of the traces of the bombs that a weapon throws: the pale blue of the original, measured. */
const PART_TRACE_COLOR = "#7979ff";
/**
 * How long the trace of a thrown bomb waits for the explosion of its bomb, in milliseconds: the bomb
 * is gone from the projectiles a moment before its explosion is told.
 */
const PART_TRACE_WAIT = 300;

/**
 * Takes away the traces of the bombs that a weapon threw, once they are over. As in the original
 * (measured with a Funky Bomb), they all stay in the air while any of the bombs still flies or
 * explodes, and go together when the last explosion is over.
 */
export function sweepPartTraces(action: Pick<Action, "traces" | "explosions">, flying: { id: number }[], now: number) {
  const exploding = action.explosions.some(
    (explosion) =>
      explosion.part !== undefined && now - explosion.at < explosionTime(explosion.radius, explosion.weapon)
  );
  const parts = [...action.traces].filter(([, trace]) => trace.part !== undefined);
  for (const [id, trace] of parts) {
    if (flying.some((shot) => shot.id === id)) trace.gone = undefined;
    else trace.gone ??= now;
  }
  if (exploding || parts.some(([, trace]) => trace.gone === undefined || now - trace.gone < PART_TRACE_WAIT)) return;
  for (const [id] of parts) action.traces.delete(id);
}

/**
 * The points a trace is drawn through. The server tells where a projectile is a little before it is
 * drawn there: while it flies, its trace ends where the projectile is drawn, not ahead of it.
 */
/**
 * How much of the field shows through the traces of shots that are not the newest (issue 438). Our own: the original's
 * traces are solid palette colours, as VGA had no other, but on a busy field they cover the land, the sky and each other.
 */
export const TRACE_ALPHA = 0.65;

/**
 * How a trace is drawn: its colour, its width in pixels of the field and how much shows through it.
 * The trace of a thrown bomb is a thin pale line, solid, as it is gone in a moment. Any other trace, that of a Smoke
 * Tracer too, is a thin line in the colour of the one who fired: in the original it is a dot for each step of the
 * flight, which make a line a pixel wide. The trace of the newest shot is solid, as it is the one that the next aim
 * is corrected by, and the older ones are partly seen through (TRACE_ALPHA).
 */
export function traceLook(trace: Pick<Trace, "owner" | "part">, minDot: number, newest = false) {
  if (trace.part !== undefined) return { color: PART_TRACE_COLOR, width: 2, alpha: 1 };
  return { color: playerColor(trace.owner), width: Math.max(2, minDot), alpha: newest ? 1 : TRACE_ALPHA };
}

/** The id of the newest shot that has a trace, not counting the bombs that a weapon threw. */
export function newestTrace(traces: Map<number, Pick<Trace, "part">>) {
  let newest: number | undefined;
  for (const [id, trace] of traces) if (trace.part === undefined && (newest === undefined || id > newest)) newest = id;
  return newest;
}

/**
 * The lines a trace is drawn as: each is a run of points with no gap in it. The server tells where a
 * projectile is only every few steps, so the points are joined: dots at them would be far apart.
 */
export function traceLines<P extends { x: number; y: number; gap?: boolean }>(points: P[]) {
  const lines: P[][] = [];
  points.forEach((point, index) => {
    if (index === 0 || point.gap) lines.push([point]);
    else lines[lines.length - 1].push(point);
  });
  return lines;
}

/**
 * The points a trace is drawn through now. While its projectile flies, the trace reaches to where the projectile is
 * drawn, between the places it was told at. Once it has landed (a roller that rolls, a digger that digs) the trace
 * stays where it came down: the server tells no more places of it, and the line must not follow it along the ground.
 */
export function tracePoints(
  trace: Pick<Trace, "points" | "told">,
  flying: { x: number; y: number; landed?: true } | undefined
) {
  if (!flying || flying.landed) return trace.points;
  const told = trace.told;
  if (told && trace.points.length > told.length) {
    // The arc of a thrown bomb: as much of it as the bomb has behind it
    const way = Math.sign(told[told.length - 1].x - told[0].x);
    return [...trace.points.filter((point) => (flying.x - point.x) * way >= 0), { x: flying.x, y: flying.y }];
  }
  return [...trace.points.slice(0, -1), { x: flying.x, y: flying.y }];
}

/**
 * Until when the explosions that went off are seen, or the last of them was, on the clock of performance.now(): the
 * balls, the beams and the flames, and the tanks that the field blows up by itself. Not the smoke and the embers they
 * leave, which go on for longer.
 */
export const explosionsUntil = (action: Action, scale: ExplosionScale = "normal") =>
  Math.max(
    action.blowsUntil ?? 0,
    ...action.explosions.filter(({ weapon }) => showsExplosion(weapon)).map((one) => one.at + ballTime(one, scale)),
    ...action.beams.map((beam) => beam.at + beamTime(beam)),
    ...action.burns.map((burn) => burn.at + BURN_TIME)
  );

/**
 * How long a strike of lightning is shown, in milliseconds. Our own value: in the original it was on
 * the screen for well under a tenth of a second, which is too short to see where it struck.
 */
export const LIGHTNING_TIME = 450;

const beamTime = ({ death, lightning }: Action["beams"][number]) =>
  death ? DEATH_BEAM_TIME : lightning ? LIGHTNING_TIME : BEAM_TIME;

/** How long a beam is drawn: the dirt that a Laser went through and the shaft of a death beam glow after it. */
const beamLinger = ({ death, lightning }: Action["beams"][number]) =>
  death ? BEAM_LINGER : lightning ? 0 : LASER_LINGER;

/**
 * Draws the beams that are shown now, lightning among them. field is the size of the field, pixel a pixel of the
 * screen in pixels of the field, and soft whether less motion is asked for.
 */
function drawBeams(
  context: CanvasRenderingContext2D,
  action: Action,
  now: number,
  field: { width: number; height: number; terrain: Terrain; tanks: readonly TankState[] },
  pixel: number,
  soft: boolean
) {
  // What glows after a beam is gone is drawn for a moment longer: nothing waits for that (explosionsUntil)
  action.beams = action.beams.filter((beam) => now - beam.at < beamTime(beam) + beamLinger(beam));
  for (const beam of action.beams) {
    if (beam.death) {
      // A tube of plasma, whose shaft glows for a moment after it (issue 376)
      drawPlasmaBeam(context, beam, now - beam.at, field, pixel, soft);
      continue;
    }
    if (beam.lightning) {
      // A forked bolt with a glow, which flickers (issue 243): the original's is a thin yellow line
      drawBolt(context, beam, now - beam.at, LIGHTNING_TIME, pixel, field, soft);
      continue;
    }
    // A white-hot core in a soft red glow, which makes the dirt it goes through glow (issue 460)
    drawLaser(context, beam, now - beam.at, field, pixel, soft);
  }
}

/** What burns on the ground: its flames, and its smoke a moment after (client/components/flames.ts). */
function drawBurns(
  context: CanvasRenderingContext2D,
  action: Action,
  terrain: Terrain,
  height: number,
  now: number,
  ceiling: boolean,
  calm: boolean
) {
  action.burns = action.burns.filter((burn) => now - burn.at < BURN_TIME + LINGER);
  drawFlames(context, action.burns, terrain, height, now, ceiling, calm);
}

/**
 * How large the dot of a projectile in flight is, as a radius in pixels of the field, or null when it
 * is not drawn at all (the Bomb Icon of the original: Invisible, Small or Big). The sizes are our
 * own: small is half of big, which is only for what has no picture (projectiles.ts), as the tracers.
 * A tracer is only a light, smaller than what does harm.
 */
export function shotDot(icon: BombIcon, tracer: boolean, minDot: number) {
  if (icon === "invisible") return null;
  const radius = (tracer ? 1.5 : 3) * (icon === "small" ? 0.5 : 1);
  return Math.max(minDot * (icon === "small" ? 0.5 : 1), radius);
}

function drawAction(
  context: CanvasRenderingContext2D,
  action: Action,
  now: number,
  minDot: number,
  bombIcon: BombIcon = "big",
  scale?: ExplosionScale,
  fieldWidth = FIELD_WIDTH,
  pixel = 1,
  soft = false,
  smoke = true,
  sky?: Sky,
  seen?: { flights: Flights; tanks: TankState[]; cssPixel: number; light?: boolean }
) {
  const shots = placeShots(action, now);
  // The weapons are drawn as what they are by the Bomb Icon (projectiles.ts), and else as a dot
  const size = seen && pictureSize(bombIcon, seen.cssPixel);
  const view = seen && size && { at: action.at, now, scale: 1 / pixel, size, soft };
  if (view) {
    const barrelOf = (owner: number) => {
      const tank = seen.tanks.find(({ id }) => id === owner);
      return tank && (-tank.angle * Math.PI) / 180;
    };
    followFlights(seen.flights, action, barrelOf, fieldWidth);
    drawCases(context, seen.flights, view);
  }
  sweepPartTraces(action, shots, now);
  const newest = newestTrace(action.traces);
  for (const [id, trace] of action.traces) {
    const flying = shots.find((shot) => shot.id === id);
    const points = tracePoints(trace, flying);
    const look = traceLook(trace, minDot, id === newest);
    context.globalAlpha = look.alpha;
    context.strokeStyle = look.color;
    context.lineWidth = look.width;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    for (const line of traceLines<{ x: number; y: number; gap?: boolean }>(points)) {
      line.forEach((point, index) =>
        index === 0 ? context.moveTo(point.x, point.y) : context.lineTo(point.x, point.y)
      );
      // A trace of one point is still a dot
      if (line.length === 1) context.lineTo(line[0].x, line[0].y);
    }
    context.stroke();
    context.globalAlpha = 1;
  }

  const pictures: (() => void)[] = [];
  for (const shot of shots) {
    const dot = shotDot(bombIcon, findWeapon(shot.weapon)?.kind === "tracer", minDot);
    // An invisible projectile shows nothing of itself: no dot and no mark at the edge
    if (dot === null) continue;
    const radius = Math.max(2, minDot);
    const edge = atEdge(shot, radius, fieldWidth);
    if (edge) {
      // Outside the field, above it or past a side: a white dot on the edge shows where it is going, as in the original
      context.fillStyle = "#fff";
      context.fillRect(edge.x - radius, edge.y - radius, 2 * radius, 2 * radius);
      continue;
    }
    // No trail in the colour of the player behind it: the pictures have a look and a glow of their own (#435)
    const flight = view ? seen.flights.of.get(shot.id) : undefined;
    // The pictures over all the dots, as the warheads of a MIRV fly close together at first
    if (flight && view && isPictured(shot, flight)) {
      pictures.push(() => drawProjectile(context, shot, flight, view));
      continue;
    }
    context.fillStyle = "#fff";
    context.beginPath();
    context.arc(shot.x, shot.y, dot, 0, 2 * Math.PI);
    context.fill();
  }
  for (const draw of pictures) draw();

  // The last ball of a Funky Bomb is plasma, and lingers as plasma does
  const lasts = (explosion: Action["explosions"][number]) =>
    explosionTime(explosion.radius, explosion.weapon, isFunkyLast(explosion, scale));
  // The smoke of a nuke keeps its explosion a while longer, only to draw it: the turn does not wait for it
  action.explosions = action.explosions.filter(
    (explosion) => now - explosion.at < lasts(explosion) + lingerOf(explosion, scale ?? "normal")
  );
  for (const explosion of action.explosions) {
    // The riot bombs, the diggers and the Earth Disrupter are dust and flying dirt, drawn with those of the others
    // (dirtSpray.ts, dirtWeapons.ts), a tank that goes up in sparks is its sparks (deathSparks.ts), and a charge is a
    // jet along its wedge (chargeJets.ts)
    if (!showsExplosion(explosion.weapon) || spraysDirt(explosion.weapon) || explosion.sparks || explosion.dirt)
      continue;
    if (isCharge(explosion.weapon)) continue;
    // Drawn with light under the canvas (client/lit)
    if (seen?.light && isLit(explosion, scale ?? "normal")) continue;
    // The plain explosions, the nukes and the Funky Bomb (blasts.ts); the others are a ball of fire, as before
    if (drawBlast(context, explosion, now, scale ?? "normal", pixel, soft, smoke, smokeColor(sky), seen?.tanks))
      continue;
    if (now - explosion.at >= lasts(explosion)) continue;
    // The ball of fire grows fast to its full size and then fades
    const age = (now - explosion.at) / lasts(explosion);
    const radius = Math.max(1, explosion.radius * Math.min(1, age / EXPLOSION_GROWTH));
    const colors = EXPLOSION_COLORS[findWeapon(explosion.weapon)?.kind ?? "blast"];
    const fire = context.createRadialGradient(explosion.x, explosion.y, 0, explosion.x, explosion.y, radius);
    fire.addColorStop(0, colors[0]);
    fire.addColorStop(0.4, colors[1]);
    fire.addColorStop(1, colors[2]);
    context.globalAlpha = 1 - age * age;
    context.fillStyle = fire;
    context.beginPath();
    context.arc(explosion.x, explosion.y, radius, 0, 2 * Math.PI);
    context.fill();
    context.globalAlpha = 1;
  }
}

/**
 * Where the energy bar of a tank is, in pixels of the field over the line its name stands on (`labelLift`): its
 * top, 2 pixels under the emblem before the name and its dark edge, and how high it is, as a tube.
 */
const TANK_BAR_TOP = 6.4;
const TANK_BAR_HEIGHT = 4.6;

/** How fast the energy bar of a tank runs down to what the tank has left, in units of energy a second. */
export const DRAIN_SPEED = 60;

/** How long what a hit bites off an energy bar is held, flashing, before the bar runs down over it, in seconds. */
export const BITE_HOLD = 0.5;

/**
 * The tanks with the energy that is shown for each: when a tank loses energy, its bar runs down to
 * what is left and does not jump there. A tank that was destroyed is a wreck only when its bar is
 * empty. Energy that a tank gains, at the start of a round or from a battery, is shown at once.
 *
 * @param bites Where the bars that are being bitten keep how long ago they were, in seconds: a bar is held for
 *   `BITE_HOLD` before it runs down, so that what was bitten off is seen. Without it the bars run down at once.
 */
export function drainTanks(
  tanks: TankState[],
  shown: Map<number, number>,
  seconds: number,
  bites?: Map<number, number>
): TankState[] {
  return tanks.map((tank) => {
    const was = shown.get(tank.id);
    if (was === undefined || was <= tank.energy) {
      shown.set(tank.id, tank.energy);
      bites?.delete(tank.id);
      return tank;
    }
    const age = (bites?.get(tank.id) ?? -seconds) + seconds;
    bites?.set(tank.id, age);
    if (bites && age < BITE_HOLD) return { ...tank, energy: was };
    const energy = Math.max(tank.energy, was - DRAIN_SPEED * seconds);
    shown.set(tank.id, energy);
    return { ...tank, energy };
  });
}

/** How much lower than the ground it stands on a tank is drawn at most, in pixels. Our own value. */
export const SINK_MOST = TANK_HEIGHT / 2;

/** How tall a wreck is against a tank, for its shadow: what is left of it lies low. */
const WRECK_HIGH = 0.6;

/** What of the tanks casts a soft shadow on the dirt (contactShadows.ts): each tank and wreck where it is drawn. */
export function tankCasters(tanks: readonly TankState[], wrecked: (id: number) => boolean): Caster[] {
  return tanks.map((tank) => ({
    x: tank.x,
    y: tank.y,
    half: widthOf(tank) / 2,
    high: TANK_HEIGHT * (wrecked(tank.id) ? WRECK_HIGH : 1)
  }));
}

/**
 * The tanks where they are drawn on uneven ground. A tank stands on the highest ground under it, and
 * drawn there it seems to hover over the lower side, so it is drawn down on the lowest ground under
 * it, as if it leant on it, but at most SINK_MOST lower: over a narrow hole it does not go into the
 * hole. Only how it looks: what hits it is where it stands.
 */
export function sinkTanks(tanks: TankState[], ground: Pick<FieldState, "terrain" | "height">): TankState[] {
  return tanks.map((tank) => {
    const half = widthOf(tank) / 2;
    const from = Math.max(0, Math.round(tank.x - half));
    const to = Math.min(ground.terrain.length - 1, Math.round(tank.x + half));
    let lowest = tank.y;
    for (let column = from; column <= to; column++) {
      lowest = Math.max(lowest, groundBelow(ground.terrain, column, tank.y, ground.height));
    }
    const y = Math.min(lowest, tank.y + SINK_MOST);
    return y === tank.y ? tank : { ...tank, y };
  });
}

/** How fast a tank that slipped with fuel is shown sliding sideways, in pixels a second. Our own value. */
export const SLIDE_SPEED = 160;

/** Where a tank was drawn the last time, and how it is on its way down (see fallTanks). */
export interface Shown {
  x: number;
  y: number;
  speed: number;
  parachute?: number;
  open?: boolean;
}

/**
 * Where the tanks are drawn. The server moves a tank whose ground went straight to where it lands;
 * here it is shown falling there. One that went sideways and down, as a tank that slips with fuel
 * does, is shown sliding there along the ground and falling where the ground drops. Without the
 * terrain, and when it is higher than it was shown, a tank is drawn where it is.
 *
 * A tank whose parachute opened comes down under it at a steady speed, in the time of fallSeconds:
 * half as fast as without one, as in the original. The speed is set when the fall begins, from how
 * far the tank has to come down.
 *
 * @param shown Where each tank was drawn the last time, by its id. It is brought up to date. It is
 *   emptied for a new round, so that a tank is not shown sliding to its new place. Its parachute is
 *   the speed of a tank that comes down under one, in pixels a second, and open tells whether the
 *   parachute is seen: it is while the tank is in the air.
 * @param seconds The time since the last drawing.
 * @param ground The terrain the tanks slide along.
 * @param parachutes The tanks whose parachute the server told to have opened, with how low each comes
 *   down. One is taken away when its tank is seen to be that low: the tanks drawn can still be those
 *   from before the fall was told, and the parachute is for that fall only.
 */
export function fallTanks(
  tanks: TankState[],
  shown: Map<number, Shown>,
  seconds: number,
  ground?: Pick<FieldState, "terrain" | "height">,
  parachutes?: Map<number, number>
): TankState[] {
  return tanks.map((tank) => {
    const was = shown.get(tank.id);
    const opened = parachutes?.get(tank.id) === tank.y && parachutes.delete(tank.id);
    if (!was || was.y > tank.y || (was.x !== tank.x && !ground)) {
      shown.set(tank.id, { x: tank.x, y: tank.y, speed: 0 });
      return tank;
    }
    const parachute = opened && tank.y > was.y ? (tank.y - was.y) / fallSeconds(tank.y - was.y, true) : was.parachute;
    const reach = SLIDE_SPEED * seconds;
    const x = Math.abs(tank.x - was.x) <= reach ? tank.x : was.x + Math.sign(tank.x - was.x) * reach;
    // Down to the ground under the tank where it is now, at most as fast as it falls. Where it ends,
    // the server has already found its ground
    const floor =
      ground && x !== tank.x ? standBelow(ground.terrain, x, widthOf(tank) / 2, was.y, ground.height) : tank.y;
    const speed = parachute ?? was.speed + FALL_GRAVITY * seconds;
    const y = Math.min(tank.y, floor, was.y + speed * seconds);
    // On the ground it goes no faster than the ground goes down
    const landed = x === tank.x && y === tank.y;
    shown.set(tank.id, {
      x,
      y,
      speed: landed ? 0 : y === floor ? (y - was.y) / Math.max(seconds, 1e-3) : speed,
      // The parachute is kept until the tank is down, and seen while it has air under it
      ...(parachute !== undefined && !landed ? { parachute, open: y < floor } : {})
    });
    return { ...tank, x, y };
  });
}

/**
 * The size of what the field is drawn on in pixels of the device, kept up to date: the window, or
 * the place of the canvas on the page when the field is a part of the page.
 *
 * `known` tells whether it was measured. A field that is a part of the page has no place to measure when it is first
 * rendered, and the size of the window stands in for it until its effects have run. Nothing is drawn at that size:
 * the sky, the ground and the tanks of a round were painted for it and then again for the real one, which made the
 * first frame of a round on a TV twice as long (issue 508).
 */
function useCanvasSize(canvas: React.RefObject<HTMLCanvasElement | null>, boxed: boolean, quality: Quality) {
  const measure = () => {
    const box = boxed ? canvas.current : null;
    // Before the canvas has a place on the page, the shape of the field itself
    const width = box ? box.clientWidth || 640 : window.innerWidth;
    const height = box ? box.clientHeight || 360 : window.innerHeight;
    // As many pixels as the device has, as far as the quality allows (issue 413)
    const ratio = canvasRatio(window.devicePixelRatio || 1, width, height, quality);
    return { width: Math.round(width * ratio), height: Math.round(height * ratio), ratio, known: !boxed || !!box };
  };
  const [size, setSize] = useState(measure);

  useEffect(() => {
    const onResize = () =>
      setSize((current) => {
        const next = measure();
        return next.width === current.width &&
          next.height === current.height &&
          next.ratio === current.ratio &&
          next.known === current.known
          ? current
          : next;
      });
    // The density of the display can change without the size of the window changing, e.g. when the window is
    // moved from a laptop to a large display: the canvas then gets as many pixels as the new display has
    let density: MediaQueryList | undefined;
    const onDensity = () => {
      density?.removeEventListener?.("change", onDensity);
      density = window.matchMedia?.(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      density?.addEventListener?.("change", onDensity);
      onResize();
    };
    onDensity();
    window.addEventListener("resize", onResize);
    // Another quality gives the canvas another number of pixels
    onResize();
    // The place of the canvas can change without the window changing, e.g. when the phone is turned
    const observer = boxed && typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
    if (observer && canvas.current) observer.observe(canvas.current);
    return () => {
      window.removeEventListener("resize", onResize);
      density?.removeEventListener?.("change", onDensity);
      observer?.disconnect();
    };
  }, [boxed, quality]);

  return size;
}

/**
 * The window in which a field that is a part of the page is drawn from the left edge: a phone held sideways, where
 * the controls are a panel at the right of the field.
 */
const PHONE_SIDEWAYS = "(orientation: landscape) and (max-height: 500px) and (min-width: 520px)";

/** How long after a lifted finger chose a point the click of the same touch is not taken for another, in milliseconds. */
const LIFT_CLICK = 600;

/**
 * The playing field: the terrain, the tanks and what flies, drawn on a canvas that covers the whole window or, boxed,
 * its place on the page: the field of an online round, and that of the big screen above the bar of its round.
 */

export default function Field({
  field,
  players,
  bubbles,
  action,
  turn,
  ready,
  wind,
  walls,
  boxed = false,
  teams = false,
  cast = false,
  mark = null,
  onPoint,
  sounds,
  pace,
  quality: wanted,
  closeUp,
  onLook,
  chooseOnLift = false,
  frame
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // The trial that draws the sky, the dirt and the nukes with light (issue 529): only where the address asks for it
  const [lightOn] = useState(() => !closeUp && lightAsked());
  const litCanvas = useRef<HTMLCanvasElement>(null);
  const litField = useLitField(litCanvas, lightOn);
  const background = useRef<{
    of: number[][];
    /** The burnt dirt, the scenery and where the field is on the canvas, as they were when this was drawn. */
    burnt?: number[][];
    scenery?: FieldState["scenery"];
    layout: Layout;
    width: number;
    height: number;
    /** The sky and the terrain, drawn when they are first asked for. */
    picture: HTMLCanvasElement | null;
    /** The terrain alone, without the sky, drawn again over the thin clouds behind it, and the top of its highest hill. */
    land: HTMLCanvasElement | null;
    highest: number;
    /** Of the tile of a close-up: the parts of `picture` and of `land` that are drawn (nearTile.ts), or null when nothing is. */
    drawn?: TilePart | null;
    landDrawn?: TilePart | null;
    /** Whether the dirt was lit by its shape (surfaceLight.ts). */
    lit?: boolean;
    /** How much of the pictures of the ground and of the sky was painted when this was drawn, and when. */
    painted?: string;
    covered?: boolean;
    at?: number;
  } | null>(null);
  // The background with the blue specks of the rain of a storm on it, and the specks that are seen
  const wetted = useRef<WetLayer | null>(null);
  const specks = useRef<SpeckMemo>({ specks: [] });
  // The wet mud of Liquid Dirt on the field (issue 459)
  const mudded = useRef<Mud | null>(null);
  // How far the wind has blown the smoke and drifted the thin clouds in the last frame, and the smoke it blows
  const windFollowed = useRef<SkyWindFollow | null>(null);
  const smokes = useRef<{ seed: number; sources: SmokeSource[]; seen: WeakSet<object> }>({
    seed: -1,
    sources: [],
    seen: new WeakSet()
  });
  // The dust and the flying dirt of the riot bombs (issue 384)
  const sprays = useRef<{ seed: number; sources: DirtSource[]; seen: WeakSet<object> }>({
    seed: -1,
    sources: [],
    seen: new WeakSet()
  });
  // The pulses of the Earth Disrupters through the ground (issue 457)
  const pulses = useRef<{ pulses: Pulse[] }>({ pulses: [] });
  // The holes of the diggers and the sandhogs whose dirt has not fallen yet (dirtWeapons.ts)
  const holes = useRef<Hole[]>([]);
  // The jets of dust and dirt of the charges (issue 454)
  const jets = useRef<{ seed: number; sources: ChargeSource[]; seen: WeakSet<object> }>({
    seed: -1,
    sources: [],
    seen: new WeakSet()
  });
  // Where the drifting cloud of a storm and the lean of its rain were in the last frame
  const followed = useRef<StormFollow | null>(null);
  // Which way the projectiles fly, for their pictures
  const flights = useRef(noFlights());
  const shown = useRef(new Map<number, Shown>());
  // The parachutes that are seen, with the clock they move by
  const chutes = useRef(noParachutes());
  // The energy that is shown for each tank, while its bar runs down
  const drained = useRef(new Map<number, number>());
  // How long ago each bar that is being bitten was bitten, in seconds
  const bites = useRef(new Map<number, number>());
  const drawnAt = useRef(performance.now());
  // The tanks that were destroyed, of which round they are and when they were last followed (issue 299)
  const dead = useRef<{ seed?: number; at: number; tanks: Map<number, Dead> }>({ at: 0, tanks: new Map() });
  // The tanks that lightning struck a moment ago, and the bolts that were looked at for it
  const struck = useRef<Struck[]>([]);
  const struckSeen = useRef(new WeakSet<object>());
  // What happened to the shields a moment ago: hits, and projectiles that a Force Shield threw back (issue 475)
  const shieldFollow = useRef(newShieldFollow());
  const shieldLives = useRef(newShieldLives());
  // The flash of a nuke that is shown, or was last shown
  const flashed = useRef<Flash | null>(null);
  // Where the names and the speech bubbles of a small field are
  const placedNames = useRef(nothingPlaced());
  const placedBubbles = useRef(nothingPlaced());
  // The clouds that bring snow, and the new snow on the ground, as they were in the last frame
  const snowClouds = useRef<SnowClouds | null>(null);
  const newSnow = useRef<NewSnow | null>(null);
  const snowLayer = useRef<SnowLayer | null>(null);
  // The trees of the round, and whether this device draws them (issue 386)
  const grove = useRef<Grove | null>(null);
  const trees = useTreesShown();
  const chosen = useQuality();
  const choice = wanted ?? chosen.choice;
  const quality = wanted ? qualityOf(wanted) : chosen.quality;
  const { width, height, ratio, known } = useCanvasSize(canvas, boxed, quality);
  // What to draw is kept where the drawing of each frame finds the latest of it
  const scene = useRef({
    field,
    players,
    bubbles,
    action,
    turn,
    ready,
    wind,
    walls,
    width,
    height,
    mark,
    teams,
    cast,
    sounds,
    pace,
    ratio,
    quality,
    choice,
    trees,
    closeUp,
    frame
  });
  scene.current = {
    field,
    players,
    bubbles,
    action,
    turn,
    ready,
    wind,
    walls,
    width,
    height,
    mark,
    teams,
    cast,
    sounds,
    pace,
    ratio,
    quality,
    choice,
    trees,
    closeUp,
    frame
  };
  // The point a close-up showed last, which it keeps while it is told none
  const nearAt = useRef<FieldPoint | null>(null);
  /** Where the field is on the canvas: all of it, or the part of it that a close-up shows. */
  const layoutOf = (shown: FieldState, sideways: boolean): Layout => {
    const { closeUp: near, width, height, ratio } = scene.current;
    if (!near) return layoutField(shown, width, height, sideways);
    const at = (nearAt.current = near.at() ?? nearAt.current ?? { x: shown.width / 2, y: shown.height / 2 });
    const layout = closeUpLayout(shown, width, height, at, near.scale * ratio);
    near.seen?.(partShown(layout, width, height));
    return layout;
  };

  /**
   * The point of the field under a place of the page, or null when it is beside the field. Nearest, the point of the
   * field nearest to the place.
   */
  const pointAt = (target: HTMLCanvasElement, clientX: number, clientY: number, nearest = false) => {
    const box = target.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return null;
    // Where the field is on the canvas, as it is drawn
    const layout = layoutField(field, width, height, boxed && window.matchMedia?.(PHONE_SIDEWAYS)?.matches);
    // The canvas has more pixels than the page gives it on a dense screen
    const x = ((clientX - box.left) * width) / box.width;
    const y = ((clientY - box.top) * height) / box.height;
    if (!nearest) return pointOnField(field, layout, x, y);
    const within = (at: number, start: number, length: number) =>
      Math.min(start + length * layout.scale, Math.max(start, at));
    return pointOnField(field, layout, within(x, layout.left, field.width), within(y, layout.top, field.height));
  };
  // When a finger that was lifted chose the point: the click that the browser makes of the same touch then does not
  const liftedAt = useRef(-Infinity);

  /** A click or a tap on the canvas chooses the point of the field under it. */
  const point = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onPoint || performance.now() - liftedAt.current < LIFT_CLICK) return;
    const chosen = pointAt(event.currentTarget, event.clientX, event.clientY);
    if (chosen) onPoint(chosen);
  };

  /** A finger on the field: the close-up shows the place under it, nearest to the field when it is beside it. */
  const look = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!onLook || event.pointerType === "mouse") return;
    const at = pointAt(event.currentTarget, event.clientX, event.clientY, true);
    if (at) onLook(at);
  };
  const lift = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!onLook || event.pointerType === "mouse") return;
    onLook(null);
    if (event.type !== "pointerup" || !onPoint || !chooseOnLift) return;
    const chosen = pointAt(event.currentTarget, event.clientX, event.clientY);
    if (!chosen) return;
    liftedAt.current = performance.now();
    onPoint(chosen);
  };

  // The pictures of the explosions are made before the first shot, and again when another sky or size needs others
  const sky = field.scenery?.sky;
  const sideways = boxed && !!window.matchMedia?.(PHONE_SIDEWAYS)?.matches;
  const near = !!closeUp;
  // A close-up draws them at its own scale, which is larger than that of the field: it has pictures of its own, so
  // that they are not made while an explosion is drawn (issue 504)
  const pixels = closeUp ? closeUp.scale * ratio : layoutField(field, width, height, sideways).scale;
  const blastScale = field.scale ?? "normal";
  useEffect(() => {
    let stop = () => {};
    // A window that is being made larger or smaller settles first
    const wait = setTimeout(
      () => (stop = prepareBlasts(blastScale, smokeColor(sky), pixels, near ? "close-up" : "field")),
      300
    );
    return () => {
      clearTimeout(wait);
      stop();
    };
  }, [blastScale, sky, pixels, near]);
  // And the pictures of the dust, in the colour of the ground of the round
  const { seed: scenerySeed = 0, mountain } = field.scenery ?? {};
  useEffect(() => {
    const wait = setTimeout(() => prepareDust({ seed: scenerySeed, mountain, sky: sky ?? "plain" }), 400);
    return () => clearTimeout(wait);
  }, [scenerySeed, mountain, sky]);

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    // Not before the size of the canvas is known (useCanvasSize)
    if (!context || !known) return;

    const landscape = window.matchMedia?.(PHONE_SIDEWAYS);
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let lastAction: Action | undefined;
    const draw = () => {
      const { field, players, bubbles, action, turn, ready, wind, walls, width, height, mark, teams, cast } =
        scene.current;
      const layout = layoutOf(field, !!(boxed && landscape?.matches));
      if (action !== lastAction) {
        flights.current = noFlights();
        shown.current.clear();
        chutes.current.of.clear();
        flashed.current = null;
        lastAction = action;
      }

      // The sky and the dirt are drawn with light under the canvas, which then has only what is on the field
      const light = litField.current?.ready() ? litField.current : null;
      const now = performance.now();
      const soft = !!still?.matches;
      // How far the wind has blown the smoke and drifted the clouds
      const blown = (windFollowed.current = followSkyWind(
        windFollowed.current,
        field,
        wind ?? field.wind,
        Date.now(),
        soft
      ));
      // The snow that falls now and then in some of the rounds on a mountain
      const snow: WeatherAgo | null = snowsIn(field.scenery)
        ? (ago) => snowWeather(field.scenery!.seed, Date.now() / 1000 - ago, blown.wind)
        : null;
      const snowing = snow?.(0);
      const smoky = hasBlownSmoke(field.scenery?.sky);
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, width, height);
      if (!light) {
        // Whether the dirt is lit by its shape, at this quality
        const lit = scene.current.quality.surfaceLight;
        // Thin clouds drift between the sky and the land, so the land is then also a picture of its own
        const cloudy = hasThinClouds(field.scenery?.sky);
        // The background is drawn again only when the terrain or the size of the window has changed
        let drawn = background.current;
        // A material is painted finely piece by piece: the background follows it a few times a second
        const fine = field.scenery
          ? materialPicture(field.scenery, field.width, field.height, pictureDetail(layout))
          : null;
        // The picture of a mountain, the moon and the stars are made beside the page, and come a little after the
        // round has begun (issue 508): the background is drawn again with each
        const painted = `${fine?.version ?? 0} ${groundPainted()} ${skiesPainted()}`;
        // At once when the whole ground has come, which was in the flat colour of its dirt
        const covered = !fine || fine.whole;
        const finer =
          !!drawn &&
          drawn.painted !== painted &&
          (!fine || fine.done || covered !== drawn.covered || performance.now() - (drawn.at ?? 0) > 250);
        // The background of a close-up is drawn on a tile larger than its canvas, which moves under it as the close-up
        // follows a finger or a shot: it is drawn again only when the close-up leaves the tile (issue 380)
        const margin = layout.near ? Math.round(Math.max(width, height) * NEAR_MARGIN) : 0;
        // Of the tile of a close-up only what the close-up shows is drawn, and all of it only where something is made
        // of all of it: the specks of the rain of a storm, the snow (nearTile.ts)
        const whole = field.scenery?.sky === "storm" || snowsIn(field.scenery);
        // Whether what was drawn is still the background, but for where it is
        const kept =
          !!drawn &&
          !finer &&
          drawn.width === width + 2 * margin &&
          drawn.height === height + 2 * margin &&
          drawn.scenery === field.scenery &&
          drawn.of.length === field.terrain.length &&
          drawn.layout.scale === layout.scale &&
          drawn.lit === lit;
        if (
          drawn &&
          kept &&
          layout.near &&
          !(
            within(layout.left - drawn.layout.left, width - drawn.width) &&
            within(layout.top - drawn.layout.top, height - drawn.height)
          )
        ) {
          // The close-up left its tile: the tile is put under it again, and takes what was drawn on it along (issue
          // 504). Only what the close-up then shows that was not drawn is drawn, below
          const [across, down] = [layout.left + margin - drawn.layout.left, layout.top + margin - drawn.layout.top];
          const still = movedPart(drawn.drawn ?? null, across, down, drawn);
          const landStill = movedPart(drawn.landDrawn ?? null, across, down, drawn);
          if (still && drawn.picture) moveDrawn(drawn.picture, across, down);
          if (landStill && drawn.land) moveDrawn(drawn.land, across, down);
          drawn = background.current = {
            ...drawn,
            layout: { ...layout, left: layout.left + margin, top: layout.top + margin },
            drawn: still,
            landDrawn: landStill
          };
          // What is made of the background is made anew: the snow by itself, as this is another tile
          wetted.current = null;
        }
        const same =
          !!drawn && kept && (layout.near || (drawn.layout.left === layout.left && drawn.layout.top === layout.top));
        if (drawn && same && (drawn.of !== field.terrain || drawn.burnt !== field.burnt)) {
          // Only the columns that changed are drawn anew, with those beside them that the light on the land of a
          // column looks at: a span for each place that changed, and not the land between two of them
          const was = drawn;
          const spans = changedSpans(
            field.terrain.length,
            (x) => was.of[x] !== field.terrain[x] || was.burnt?.[x] !== field.burnt?.[x],
            2 + (lit ? SURFACE_LIGHT_REACH : 0)
          );
          const { width: wide, height: high } = drawn;
          // Of the tile of a close-up, where it is drawn and the close-up shows it now: what is drawn beside that is
          // let go, and drawn when the close-up comes to it
          const shown = whole
            ? { left: 0, top: 0, right: wide, bottom: high }
            : {
                left: drawn.layout.left - layout.left,
                top: drawn.layout.top - layout.top,
                right: drawn.layout.left - layout.left + width,
                bottom: drawn.layout.top - layout.top + height
              };
          const [part, landPart] = layout.near
            ? [sharedPart(drawn.drawn ?? null, shown), sharedPart(drawn.landDrawn ?? null, shown)]
            : [undefined, undefined];
          for (const span of spans) {
            if (drawn.picture && part !== null)
              drawBackground(field, wide, high, drawn.layout, lit, true, drawn.picture, span, part);
            if (drawn.land && landPart !== null)
              drawBackground(field, wide, high, drawn.layout, lit, false, drawn.land, span, landPart);
          }
          if (layout.near) drawn = { ...drawn, drawn: part ?? null, landDrawn: landPart ?? null };
          // What is made of the background (the specks of rain, the snow) is made anew, as it was when all of it was
          if (spans.length > 0) wetted.current = null;
          background.current = {
            ...drawn,
            of: field.terrain,
            burnt: field.burnt,
            highest: Math.min(...field.terrain.map((column) => column[0] ?? field.height))
          };
        } else if (!same) {
          background.current = {
            of: field.terrain,
            burnt: field.burnt,
            scenery: field.scenery,
            layout: { ...layout, left: layout.left + margin, top: layout.top + margin },
            width: width + 2 * margin,
            height: height + 2 * margin,
            picture: null,
            land: null,
            drawn: null,
            landDrawn: null,
            highest: Math.min(...field.terrain.map((column) => column[0] ?? field.height)),
            lit,
            painted,
            covered,
            at: performance.now()
          };
        }
        // What the background is drawn on, and where the canvas is on it
        const tile = background.current!;
        const [across, down] = [layout.left - tile.layout.left, layout.top - tile.layout.top];
        /** Draws what is not yet drawn of a part of the land alone on the tile of a close-up. */
        const landOf = (need: TilePart) => {
          const land = (tile.land ??= Object.assign(document.createElement("canvas"), {
            width: tile.width,
            height: tile.height
          }));
          const { drawn: reached, parts } = partsToDraw(tile.landDrawn ?? null, need, tile, NEAR_AHEAD, NEAR_BESIDE);
          for (const part of parts) drawTilePart(land, field, tile, lit, false, part);
          tile.landDrawn = reached;
          return land;
        };
        const all = { left: 0, top: 0, right: tile.width, bottom: tile.height };
        /**
         * The background of the tile of a close-up, with what the close-up shows of it drawn, or all of it. Asked for
         * where it is drawn or something is made of it, as that of the field is: while it snows, it is the land alone
         * that is used.
         */
        const nearPicture = () => {
          const need = whole ? all : { left: -across, top: -down, right: width - across, bottom: height - down };
          const before = tile.picture ? (tile.drawn ?? null) : null;
          const { drawn: reached, parts } = partsToDraw(before, need, tile, NEAR_AHEAD, NEAR_BESIDE);
          tile.picture ??= Object.assign(document.createElement("canvas"), { width: tile.width, height: tile.height });
          for (const part of parts) drawTilePart(tile.picture, field, tile, lit, true, part);
          tile.drawn = reached;
          // The specks of the rain that were drawn on it are drawn anew
          if (parts.length > 0) wetted.current = null;
          return tile.picture;
        };
        if (!layout.near && cloudy && !tile.land)
          tile.land = drawBackground(field, tile.width, tile.height, tile.layout, lit, false);

        // In the rain of a storm, drops tint the top of the dirt bluish here and there, fading: the background with
        // the specks on it, of which a strip is drawn anew in each tick of their clock
        const both = () =>
          layout.near
            ? nearPicture()
            : (tile.picture ??= drawBackground(field, tile.width, tile.height, tile.layout, lit, true));
        const landAlone = () =>
          layout.near
            ? landOf(all)
            : (tile.land ??= drawBackground(field, tile.width, tile.height, tile.layout, lit, false));
        let ground: HTMLCanvasElement | null = null;
        if (field.scenery?.sky === "storm" && !snow) {
          const { seed } = field.scenery;
          const seen = specksAt(seed, showers(seed), Date.now(), speckColumns(field.width), specks.current);
          const over = wetGroundOver(both(), wetted.current, field, tile.layout, seen.specks, seen.tick, smoothedTop);
          ground = over.picture;
          wetted.current = over.layer;
        } else wetted.current = null;

        if (snowing) {
          // It comes to lie on a wreck when that has burnt out
          const cold = [...dead.current.tanks].filter(([, one]) => isCold(one, now)).map(([id]) => id);
          newSnow.current = followNewSnow(newSnow.current, field, snowing, cold, now);
          snowLayer.current = snowOver(
            tile,
            tile,
            {
              sky: () => skyLayer(field, tile.width, tile.height, tile.layout).picture,
              land: landAlone,
              background: both
            },
            snowLayer.current,
            field,
            tile.layout,
            hasSnowClouds(field.scenery?.sky) ? snowing.cover : 0,
            newSnow.current,
            smoothedTop,
            now
          );
          ground = snowLayer.current?.picture ?? null;
        } else newSnow.current = snowLayer.current = snowClouds.current = null;
        context.drawImage(ground ?? both(), across, down);
        // Of the tile of a close-up, the land alone is drawn where it is laid over the clouds, below
        const land =
          layout.near && cloudy ? (tile.land ?? landOf({ left: 0, top: 0, right: 0, bottom: 0 })) : tile.land;
        // The fair weather clouds are gone when those that bring snow are there
        const fair = snowing ? Math.max(0, 1 - snowing.cover * 2.5) : 1;
        // A small rain cloud now and then in some rounds on a day sky, and its rainbow
        const raining = rainsIn(field.scenery) ? rainWeather(field.scenery!.seed, Date.now() / 1000) : NO_RAIN;
        const showery = raining.cloud > 0 && !snowing;
        if (cloudy && land && (fair > 0 || showery)) {
          // The clouds over the sky, and the land again over them, only as far down as the clouds reach
          context.save();
          context.setTransform(layout.scale, 0, 0, layout.scale, layout.left, layout.top);
          context.beginPath();
          context.rect(0, 0, field.width, field.height);
          context.clip();
          context.globalAlpha = fair;
          let reach = fair > 0 ? drawThinClouds(context, field, blown.clouds, layout.scale) : 0;
          context.globalAlpha = 1;
          if (showery) {
            const shower = drawRainCloud(
              context,
              field,
              raining,
              blown.clouds,
              blown.wind,
              Date.now(),
              layout.scale,
              soft
            );
            reach = Math.max(reach, shower);
          }
          context.restore();
          // Between the top of the highest hill and the bottom of the clouds
          const from = Math.max(0, Math.floor(layout.top + background.current!.highest * layout.scale) - 1);
          const to = Math.min(height, Math.ceil(layout.top + reach * layout.scale) + 1);
          if (to > from && layout.near)
            landOf({ left: -across, top: from - down, right: width - across, bottom: to - down });
          if (to > from) context.drawImage(land, -across, from - down, width, to - from, 0, from, width, to - from);
        }
      }
      context.save();
      context.setTransform(layout.scale, 0, 0, layout.scale, layout.left, layout.top);
      context.beginPath();
      context.rect(0, 0, field.width, field.height);
      context.clip();
      // The storm's drifting cloud, its flashes, the light of its strikes and its rain, under everything on the field
      followed.current = drawStorm(
        context,
        field,
        Date.now(),
        now,
        action?.beams ?? [],
        LIGHTNING_TIME,
        wind ?? field.wind,
        layout.scale,
        soft,
        followed.current,
        // Where it snows, the rain of a storm is snow
        ...(snow ? [{ level: 0, strength: 0 }] : [])
      );
      if (!light) {
        // The aurora of a night sky in some rounds, and its shooting stars over it
        if (snowing) context.globalAlpha = 1 - snowing.cover;
        drawAurora(context, field, Date.now(), soft, layout);
        drawSkyMotion(context, field, Date.now(), 1 / layout.scale, soft);
        // Now and then a small surprise: a cyclist across the full moon, a jet high in a day sky (issue 389)
        drawEncounters(context, field, Date.now(), soft, blown.wind);
        context.globalAlpha = 1;
        if (snowing && snowing.cover > 0 && hasSnowClouds(field.scenery?.sky)) {
          context.save();
          const depth = (SNOW_CLOUD_DEPTH * field.height) / 440;
          if (background.current!.highest < depth) {
            // Where the land reaches up into the clouds, they are behind it
            context.setTransform(1, 0, 0, 1, 0, 0);
            context.clip(openSky(field.terrain, layout, depth));
            context.setTransform(layout.scale, 0, 0, layout.scale, layout.left, layout.top);
          }
          snowClouds.current = drawSnowClouds(
            context,
            field,
            snowing,
            wind ?? field.wind,
            blown.clouds,
            layout.scale,
            now,
            snowClouds.current
          );
          context.restore();
        }
      }
      // The smoke of the explosions blown by the wind, over the sky and under everything on the field
      if (smoky) {
        const seed = field.scenery?.seed ?? 0;
        if (smokes.current.seed !== seed) smokes.current = { seed, sources: [], seen: new WeakSet() };
        const { sources, seen } = smokes.current;
        smokes.current.sources = followSmoke(
          sources,
          seen,
          action?.explosions ?? [],
          field.scale ?? "normal",
          blown,
          now
        );
        drawSmokes(context, field, smokes.current.sources, blown, now, soft, scene.current.quality.particles);
      }
      // The flash of a nuke lights the sky and the ground under what is on them, much softer when less motion is asked for
      flashed.current = followFlash(flashed.current, action?.explosions ?? [], now);
      if (!light) drawFlash(context, flashed.current, now, field, !!still?.matches, layout);
      // The light of explosions and fires on the shape of the land at night, where the land is lit by its shape
      const burningWrecks = () =>
        field.tanks.flatMap((tank) => {
          const one = dead.current.tanks.get(tank.id);
          return one ? [{ tank, one }] : [];
        });
      if (!light && glowShown(field.scenery?.sky, scene.current.quality)) {
        const lights = glowLights(
          action ?? noAction(),
          burningWrecks(),
          field.terrain,
          now,
          field.scale ?? "normal",
          flashed.current,
          soft
        );
        drawLandGlow(context, field, lights, GLOW_LOOK);
      }
      if (snow) {
        const dense = scene.current.ratio;
        drawFlakes(
          context,
          field,
          Date.now() / 1000,
          blown.blown,
          snow,
          1 / layout.scale,
          dense,
          soft,
          scene.current.quality.particles
        );
      }
      // The tanks as they are shown: one whose ground went is on its way down
      const seconds = Math.min(0.1, (now - drawnAt.current) / 1000);
      drawnAt.current = now;
      const seen = {
        ...field,
        tanks: sinkTanks(
          drainTanks(
            fallTanks(field.tanks, shown.current, seconds, field, action?.parachutes),
            drained.current,
            seconds,
            bites.current
          ),
          field
        )
      };
      const hanging = new Set([...shown.current].filter(([, tank]) => tank.open).map(([id]) => id));
      // The energy each tank has, which its bar runs down to: what is between is what a hit bites off
      const actual = new Map(field.tanks.map((tank) => [tank.id, tank.energy]));
      // The parachutes that are seen: a tank that is destroyed has none, in the air or just landed
      const alive = new Set(field.tanks.filter((tank) => tank.energy > 0).map((tank) => tank.id));
      followParachutes(chutes.current, hanging, alive, seconds, soft);
      // The trees of the land, behind the tanks (issue 386). They are followed also when they are not drawn, so that
      // turning them on shows them as they are
      grove.current = followTrees(grove.current, field, action, now);
      // The wet mud of Liquid Dirt while it flows and dries, on the dirt under all that is on it (issue 459)
      mudded.current = followMud(mudded.current, field, pouring(action?.shots ?? []), now, dryingTime(soft));
      drawMud(context, mudded.current, field, now, soft, smoothedTop);
      // The soft shadows on the dirt under the tanks, the wrecks and the trees, under all of them (issue 465)
      if (scene.current.quality.shadows) {
        const casters = tankCasters(seen.tanks, (id) => {
          const one = dead.current.tanks.get(id);
          return one !== undefined && isWreck(one, now);
        });
        if (scene.current.trees) casters.push(...treeCasters(grove.current, scene.current.quality.particles));
        const sky = field.scenery?.sky ?? "plain";
        const shadows = casters
          .map((caster) => shadowOf(caster, field.terrain, field.height, sky, SHADOW_LOOK))
          .filter((shadow): shadow is Shadow => shadow !== null);
        drawContactShadows(context, shadows, field.terrain);
      }
      if (scene.current.trees)
        drawTrees(context, grove.current, field, blown.wind, now, soft, scene.current.quality.particles);
      // The smoke of the tanks that are hurt, under them, so that their barrels and names stay over it (issue 289)
      const smokers = seen.tanks
        .filter((tank) => tank.energy > 0 && actual.get(tank.id)! > 0)
        .map((tank) => ({
          id: tank.id,
          x: tank.x,
          y: tank.y,
          angle: tank.angle,
          width: widthOf(tank),
          level: smokeLevel(tank.energy / MAX_ENERGY)
        }));
      drawTankSmoke(context, smokers, Date.now() / 1000, blown.wind, field.scenery?.sky, soft);
      // The tanks that were destroyed, by the energy they have and not by that which their bars still show
      const typeOf = (id: number) => players.find((player) => player.id === id)?.tank ?? DEFAULT_TANK;
      const seed = field.scenery?.seed ?? 0;
      const gone = dead.current;
      if (gone.seed !== seed) gone.tanks.clear();
      // What was destroyed before the page was opened, or while its tab was hidden, is an old wreck
      const fresh = gone.seed !== seed || now - gone.at > UNSEEN;
      [gone.seed, gone.at] = [seed, now];
      const { sounds, pace } = scene.current;
      followDead(gone.tanks, typeOf, action ?? noAction(), field, now, fresh, soft, sounds, pace?.());
      followLives(shieldLives.current, field.tanks, seed, now);
      drawBehindWrecks(context, seen.tanks, gone.tanks, typeOf, field, now, blown.wind, soft);
      // One new picture of a tank is painted in a frame, so that no frame waits for all of them
      const allowance = { left: 1 };
      const cloth = { seen: chutes.current, wind: blown.wind, soft };
      // On a small field what is written on it is larger than usual, and where there is room for it
      const { ratio } = scene.current;
      const growth = textGrowth(layout.scale, ratio);
      const powerGrowth = textGrowth(layout.scale, ratio, POWER_FONT);
      const wrecked = (id: number) => {
        const one = gone.tanks.get(id);
        return one !== undefined && isWreck(one, now);
      };
      const texts =
        growth > 1
          ? placeNames(
              context,
              seen,
              players,
              teams,
              growth,
              windBox(context, field, layout, wind ?? field.wind, ratio),
              teams ? powerBox(field, powerGrowth) : null,
              (id) => id === turn || !!ready?.includes(id),
              (id) => hanging.has(id),
              wrecked,
              placedNames.current
            )
          : null;
      const said = bubbles ? placeBubbles(context, seen, bubbles, texts, placedBubbles.current) : [];
      if (texts) {
        drawTails(context, said, growth);
        drawNameLines(context, texts, wrecked);
      }
      drawTanks(
        context,
        seen,
        players,
        turn,
        now,
        hanging,
        ready,
        teams,
        actual,
        bites.current,
        allowance,
        gone.tanks,
        cloth,
        texts,
        layout.near,
        {
          pixel: 1 / layout.scale,
          soft,
          events: action ? followShields(shieldFollow.current, action, field.tanks, now) : [],
          lives: shieldLives.current
        }
      );
      if (newSnow.current) {
        for (const tank of seen.tanks) {
          const lies = newSnow.current.wrecks.get(tank.id);
          const one = gone.tanks.get(tank.id);
          if (!lies || !one || !isWreck(one, now)) continue;
          const key = [seed, tank.id, typeOf(tank.id), tank.angle > 90].join(" ");
          drawWreckSnow(context, tank, key, lies, field.scenery?.sky ?? "plain", (own) =>
            drawDead(own, tank, typeOf(tank.id), playerColor(tank.id), one)
          );
        }
      }
      prepareDead(context, seen.tanks, gone.tanks, typeOf, playerColor, soft, allowance);
      const tint = smokeColor(field.scenery?.sky);
      drawWreckFires(context, seen.tanks, gone.tanks, typeOf, playerColor, now, 1 / layout.scale, soft, tint);
      if (teams) drawTeamPower(context, seen, players, actual, bites.current, powerGrowth);
      const minDot = boxed ? ratio / layout.scale : 0;
      // The dust and the dirt that the riot bombs and the dirt weapons throw up, over the tanks and under the shots
      {
        const seed = field.scenery?.seed ?? 0;
        if (sprays.current.seed !== seed) {
          sprays.current = { seed, sources: [], seen: new WeakSet() };
          pulses.current.pulses = [];
          holes.current = [];
        }
        const { sources, seen: known } = sprays.current;
        const more = (explosion: Action["explosions"][number]) => {
          const made = dirtOfWeapon(explosion);
          if (made.pulse) pulses.current.pulses.push(made.pulse);
          if (made.hole) holes.current.push(made.hole);
          return made.sources;
        };
        sprays.current.sources = followDirt(
          sources,
          known,
          action?.explosions ?? [],
          field.scale ?? "normal",
          blown,
          now,
          more
        );
        // The holes of the diggers and the sandhogs throw their dust when the dirt over them falls
        const falls = action?.falls?.splice(0) ?? [];
        const opened = followHoles(holes.current, falls, field);
        holes.current = opened.holes;
        sprays.current.sources.push(...opened.sources);
        const particles = scene.current.quality.particles;
        // Where any other dirt lands, a little dust (fallDust.ts)
        const pulsing = pulses.current.pulses.length > 0;
        sprays.current.sources.push(...fallsDust(opened.rest, field, { particles, soft, pulsing }));
        const pulsed = followPulses(pulses.current.pulses, field, now);
        pulses.current.pulses = pulsed.pulses;
        sprays.current.sources.push(...pulsed.raised);
        drawDirt(context, field, sprays.current.sources, blown, now, 1 / layout.scale, soft, particles);
        // And those of the charges, out of the turret along the wedge
        if (jets.current.seed !== seed) jets.current = { seed, sources: [], seen: new WeakSet() };
        const jet = jets.current;
        jet.sources = followCharges(jet.sources, jet.seen, action?.explosions ?? [], blown, now);
        drawCharges(context, field, jet.sources, blown, now, 1 / layout.scale, soft, particles);
      }
      if (action) {
        drawBurns(context, action, field.terrain, field.height, now, hasCeiling(field), soft);
        drawBeams(context, action, now, field, 1 / layout.scale, soft);
        // A tank that lightning struck glows and crackles for a moment (issue 377)
        struck.current = followStruck(struck.current, struckSeen.current, action.beams, field.tanks, now);
        for (const strike of struck.current) {
          const tank = seen.tanks.find(({ id }) => id === strike.id);
          if (!tank || isWreck(gone.tanks.get(tank.id), now)) continue;
          const look = shieldLook(tank);
          const ring = tank.shield > 0 && look.shape === "ring" ? shieldRing(tank, look, field.terrain) : null;
          drawStruck(context, { tank, type: typeOf(tank.id), ring }, strike, now - strike.at, 1 / layout.scale, soft);
        }
        drawAction(
          context,
          action,
          now,
          minDot,
          field.bombIcon,
          field.scale,
          field.width,
          1 / layout.scale,
          soft,
          !smoky,
          field.scenery?.sky,
          {
            flights: flights.current,
            tanks: field.tanks,
            cssPixel: ratio / layout.scale,
            light: !!light
          }
        );
      }
      // A tank that goes up in sparks: the sparks over the tanks and what flies, and the edges of the holes they burnt
      if (action?.sparks?.length) {
        action.sparks = followSparks(action.sparks, SPARK_LOOK, now, soft);
        drawSparks(context, action.sparks, field.terrain, now, SPARK_LOOK, 1 / layout.scale, soft);
      }
      if (mark) drawMark(context, mark, now, minDot);
      const framed = scene.current.frame?.();
      if (framed) drawPartFrame(context, framed, ratio / layout.scale);
      drawBubbles(context, seen, said, growth);
      context.restore();
      // The wind is written in a corner of the field, which a close-up does not show
      if (!layout.near) drawWind(context, field, layout, wind ?? field.wind, ratio);
      if (edgeShown(walls ?? field.walls, cast)) drawEdge(context, field, layout, walls ?? field.walls);
      const under = litCanvas.current;
      if (light && under && canvas.current) {
        const scale = field.scale ?? "normal";
        const balls = fireballs(action?.explosions ?? [], scale, now);
        const others = (action?.explosions ?? []).filter((explosion) => !isLit(explosion, scale));
        const fires = { explosions: others, burns: action?.burns ?? [] };
        const flash = flashNow(flashed.current, now, soft);
        const glows = glowLights(fires, burningWrecks(), field.terrain, now, scale, null, soft);
        const drawn = light.draw({
          field,
          layout,
          things: canvas.current,
          balls,
          lights: lightsOf(balls, glows, flash, soft),
          flash,
          drift: blown.clouds,
          time: now / 1000,
          soft
        });
        // It lies on the canvas, which is on it
        const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = canvas.current;
        const at = `left:${offsetLeft}px;top:${offsetTop}px;width:${offsetWidth}px;height:${offsetHeight}px`;
        if (under.dataset.at !== at) [under.dataset.at, under.style.cssText] = [at, at];
        under.hidden = !drawn;
      }
      // Auto follows how fast this device draws, from frame to frame: once a frame, by the field and not its close-up
      if (scene.current.choice === "auto" && !layout.near) auto.frame(performance.now());
      frame = window.requestAnimationFrame(draw);
    };
    draw();
    return () => {
      window.cancelAnimationFrame(frame);
      // The time until a field is drawn again (the shop, another page) is not slowness
      if (!scene.current.closeUp) auto.pause();
    };
  }, [boxed, known]);

  return (
    <>
      <canvas
        ref={canvas}
        className={`${boxed ? "field field--boxed" : "field"}${onPoint ? " field--pointing" : ""}${onLook ? " field--looking" : ""}${closeUp ? " field--near" : ""}`}
        width={width}
        height={height}
        role="img"
        aria-label={closeUp ? "A close-up of the playing field" : "The playing field"}
        onClick={onPoint ? point : undefined}
        {...(onLook
          ? {
              onPointerDown: look,
              onPointerMove: look,
              onPointerUp: lift,
              onPointerCancel: lift
            }
          : {})}
      />
      {lightOn && (
        <canvas ref={litCanvas} className={`field__light${boxed ? "" : " field__light--window"}`} hidden aria-hidden />
      )}
    </>
  );
}
