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
  WallMode
} from "../../shared/protocol";
import { findAccessory } from "../../shared/accessories";
import { FIELD_WIDTH, TANK_HEIGHT, TURRET_LENGTH, widthOf } from "../../shared/sim/field";
import {
  BURN_TIME,
  DEATH_BEAM,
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
import { groundAt, groundBelow, hasCeiling, isDirt, standBelow, Terrain } from "../../shared/sim/terrain";
import { EMBLEM_SIZE, powerScale, Team, TEAM_LIST, teamPower } from "../../shared/teams";
import { Layer, metalLayers, Paint, shade } from "../emblemMetal";
import { findWeapon, WeaponKind } from "../../shared/weapons";
import { playerColor } from "../colors";
import { drawBarrels, drawTankBody } from "../tanks";
import { drawFlash, Flash, followFlash } from "./nukeFlash";
import { dirtColor, dirtPicture, drawScenery } from "./Scenery";
import { boltLines, BoltLook, drawBolt, drawStorm, STORM_NOW, StormLook } from "./storm";
import { windText } from "./Wind";
import { Bubbles } from "../hooks/useBubbles";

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
  explosions: { x: number; y: number; radius: number; weapon: string; part?: number; at: number }[];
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
}

export interface Trace {
  owner: number;
  /** The thick trace of a Smoke Tracer. */
  smoke?: boolean;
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

/** Takes away the traces of the bombs that weapons threw, all of them at once. */
export function dropPartTraces(traces: Map<number, Trace>) {
  for (const [id, trace] of traces) if (trace.part !== undefined) traces.delete(id);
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
  /** The point of the field that the player has chosen as the target of a guidance system: it is marked. */
  mark?: FieldPoint | null;
  /**
   * Told the point of the field that was clicked or tapped, while the player chooses the target of a guidance
   * system: the field is then something to point at.
   */
  onPoint?: (point: FieldPoint) => void;
  /**
   * How the Stormy sky is drawn (issue 243), while its looks are tried on the page #/storm: the game draws the
   * present cloud and bolt, with no rain and no flashes, until they are chosen.
   */
  storm?: StormLook;
}

/** Where the playing field is on a canvas: how large a pixel of the field is, and where its top left corner is. */
export interface Layout {
  scale: number;
  left: number;
  top: number;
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
const skies = new Map<string, { picture: HTMLCanvasElement; dirt: string }>();

/**
 * The sky of a round on a canvas of its own, drawn once for the round and the size of the canvas: the terrain changes
 * with each explosion, and the background with it, but the sky does not, and its soft cloud is not cheap to draw.
 */
function skyLayer(field: FieldState, width: number, height: number, layout: Layout, cloud: StormLook["cloud"]) {
  const { scale, left, top } = layout;
  const key = `${JSON.stringify(field.scenery ?? null)} ${cloud} ${field.width} ${field.height} ${width} ${height} ${scale} ${left} ${top}`;
  const made = skies.get(key);
  if (made) return made;
  const picture = document.createElement("canvas");
  picture.width = width;
  picture.height = height;
  const context = picture.getContext("2d");
  const fieldWidth = field.width * scale;
  const fieldHeight = field.height * scale;
  if (context) {
    context.beginPath();
    context.rect(left, top, fieldWidth, fieldHeight);
    context.clip();
  }
  const dirt = context
    ? drawScenery(context, left, top, fieldWidth, fieldHeight, field.scenery, cloud)
    : dirtColor(field.scenery ?? { seed: 0 });
  if (skies.size > 3) skies.delete(skies.keys().next().value!);
  const layer = { picture, dirt };
  skies.set(key, layer);
  return layer;
}

/** Draws the sky and the terrain, which change rarely, to a canvas of their own to be copied on each redraw. */
function drawBackground(field: FieldState, width: number, height: number, layout: Layout, cloud: StormLook["cloud"]) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return canvas;

  const { scale, left, top } = layout;
  const right = left + field.width * scale;
  const bottom = top + field.height * scale;
  context.beginPath();
  context.rect(left, top, right - left, bottom - top);
  context.clip();
  const sky = skyLayer(field, width, height, layout, cloud);
  context.drawImage(sky.picture, 0, 0);
  const dirt = sky.dirt;

  // The dirt is the picture of the round where there is dirt: its scanned mountain or the texture of its colour
  const picture = field.scenery ? dirtPicture(field.scenery, field.width, field.height) : null;
  context.save();
  context.beginPath();
  dirtOutline(context, field.terrain, layout);
  if (picture) {
    context.clip();
    context.imageSmoothingEnabled = false;
    context.drawImage(picture, left, top, picture.width * 2 * scale, picture.height * 2 * scale);
  } else {
    context.fillStyle = dirt;
    context.fill();
  }
  context.restore();

  // The dirt that Napalm has blackened: speckled pixels of the dirt in five darker shades of it
  const shades = Array.from({ length: BURNT_SHADES }, (_, k) => `rgba(0, 0, 0, ${1 - (k + 1) / (BURNT_SHADES + 1)})`);
  field.burnt?.forEach((marks, x) => {
    const from = Math.floor(left + x * scale);
    const columnWidth = Math.ceil(left + (x + 1) * scale) - from;
    for (let i = 0; i + 1 < marks.length; i += 2) {
      for (let y = marks[i]; y < marks[i + 1]; y++) {
        const shade = burntShade(x, y);
        if (shade === 0) continue;
        context.fillStyle = shades[shade - 1];
        const at = Math.round(top + y * scale);
        context.fillRect(from, at, columnWidth, Math.round(top + (y + 1) * scale) - at);
      }
    }
  });
  return canvas;
}

/**
 * How many shades of blackened dirt there are: the original darkens the colour of its dirt to five sixths of it,
 * four sixths and so on down to a sixth (docs/ORIGINAL.md, "Napalm").
 */
const BURNT_SHADES = 5;
/** How many of the pixels of burnt dirt are darkened, the others being left as they were: our own value. */
const BURNT_SPECKLE = 0.75;

/**
 * The shade of a pixel of burnt dirt, from 1, the darkest, to 5, the lightest, or 0 when it is left as it was. It
 * is the same for the same pixel every time it is drawn, and on every device, but looks random, as the speckles
 * of the original do. The speckles are as large as the pixels of the original.
 */
export function burntShade(x: number, y: number) {
  const [column, row] = [Math.floor(x / ORIGINAL_SCALE), Math.floor(y / ORIGINAL_SCALE)];
  let hash = Math.imul(column, 0x27d4eb2d) ^ Math.imul(row, 0x165667b1);
  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b);
  hash ^= hash >>> 13;
  const value = (hash >>> 0) / 0x100000000;
  if (value >= BURNT_SPECKLE) return 0;
  return 1 + Math.floor((value / BURNT_SPECKLE) * BURNT_SHADES);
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
 * Adds the outline of all the dirt to the path of the canvas, a shape for each piece of dirt of each column. The sides
 * and the bottom of a piece are at whole pixels of the canvas: an edge between two pixels would be drawn half
 * see-through, which shows as stripes between the columns. Only the top is smoothed (smoothedTop): it slopes from one
 * column to the next, and the canvas softens it where it goes between pixels. The shapes go round the same way, so
 * that where they touch the dirt is filled without a seam.
 */
export function dirtOutline(context: CanvasRenderingContext2D, terrain: Terrain, layout: Layout) {
  const { scale, left, top } = layout;
  terrain.forEach((column, x) => {
    const from = Math.floor(left + x * scale);
    const to = Math.ceil(left + (x + 1) * scale);
    for (let i = 0; i + 1 < column.length; i += 2) {
      const [atLeft, atRight] = smoothedTop(terrain, x, column[i], column[i + 1]);
      // A top that is not smoothed stays at a whole pixel, as the sides do
      const y = (at: number) => (at === column[i] ? Math.round(top + at * scale) : top + at * scale);
      const bottom = Math.round(top + column[i + 1] * scale);
      context.moveTo(from, y(atLeft));
      context.lineTo(to, y(atRight));
      context.lineTo(to, bottom);
      context.lineTo(from, bottom);
      context.closePath();
    }
  });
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
 * turn), in pixels of the field: over the turret, as clear of it as the energy bar is. A tank that comes down under
 * a parachute has the parachute where its turret would be, as in the original, and it is lifted over that; a tank
 * with the ring of a shield up is lifted over the ring.
 */
export function labelLift(
  tank: Pick<TankState, "shield" | "shieldMax" | "deflects" | "repels" | "laserproof">,
  hangs: boolean
) {
  const over = TANK_HEIGHT + Math.max(TURRET_LENGTH, hangs ? PARACHUTE_HEIGHT : 0);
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

/**
 * How wide the parachute of a tank is and how high it stands over the body, in pixels of the field: the
 * 17 by 10 pixels of the original, as measured (docs/ORIGINAL.md, "Parachutes"), at the two pixels of the
 * field for one of the original, as the shields are. A tank of SCORCH is larger than that scale makes
 * it, so the parachute is smaller against the tank than in the original, and as large on the field.
 */
const PARACHUTE_WIDTH = 34;
export const PARACHUTE_HEIGHT = 20;
/** How much of that height is the canopy at its tips: the lines hang from there. */
const CANOPY_HEIGHT = 8;

/**
 * The parachute of a tank that comes down under one: of the shape of that of the original, a white
 * canopy with three lines to the top of the tank, but drawn smooth as the tanks of SCORCH are, not in
 * the pixels of the original.
 */
function drawParachute(context: CanvasRenderingContext2D, tank: TankState) {
  const half = PARACHUTE_WIDTH / 2;
  const bottom = tank.y - TANK_HEIGHT;
  const top = bottom - PARACHUTE_HEIGHT;
  const edge = top + CANOPY_HEIGHT;
  // The lines, from the tips and the middle of the canopy to the top of the tank
  context.strokeStyle = "rgba(255, 255, 255, 0.85)";
  context.lineWidth = 1.25;
  context.lineCap = "round";
  context.beginPath();
  for (const x of [-half + 1.5, 0, half - 1.5]) {
    context.moveTo(tank.x + x, edge - (x === 0 ? 2 : 0));
    context.lineTo(tank.x, bottom);
  }
  context.stroke();
  // The canopy: a dome whose lower edge rises in the middle
  context.fillStyle = "#fff";
  context.beginPath();
  context.moveTo(tank.x - half, edge);
  context.bezierCurveTo(tank.x - half, top - 2, tank.x + half, top - 2, tank.x + half, edge);
  context.quadraticCurveTo(tank.x, edge - 5, tank.x - half, edge);
  context.fill();
}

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

/**
 * Writes the name of a player over its tank. In a game of teams the name is in the colour of its team, and the
 * emblem of the team is before it in the same colour. The colours of the tanks stay those of the players.
 *
 * @param y The baseline of the name.
 * @param wreck Whether the tank is destroyed: the name and the emblem are faint, and the name has no outline.
 */
function drawLabel(
  context: CanvasRenderingContext2D,
  player: Pick<PlayerInfo, "name" | "team">,
  teams: boolean,
  x: number,
  y: number,
  wreck: boolean
) {
  const team = teams ? TEAM_LIST[player.team] : undefined;
  context.font = '16px "IBM VGA", ui-monospace, monospace';
  context.textAlign = "center";
  // The emblem and the name are centred over the tank together: the emblem first
  const middle = x + (team ? (EMBLEM_GAP + EMBLEM_LABEL) / 2 : 0);
  const alpha = context.globalAlpha;
  if (wreck) {
    context.globalAlpha = alpha * 0.45;
  } else {
    context.lineWidth = 3;
    context.strokeStyle = "rgba(0, 0, 0, 0.6)";
    context.strokeText(player.name, middle, y);
  }
  context.fillStyle = team ? team.colours.main : "#fff";
  context.fillText(player.name, middle, y);
  if (team) {
    const left = Math.round(middle - context.measureText(player.name).width / 2 - EMBLEM_GAP - EMBLEM_LABEL);
    drawEmblem(context, team, left, Math.round(y - EMBLEM_LABEL + 2), EMBLEM_LABEL);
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
  bites: ReadonlyMap<number, number>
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
  context.font = `${POWER_FONT}px "IBM VGA", ui-monospace, monospace`;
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
  bites?: ReadonlyMap<number, number>
) {
  for (const tank of field.tanks) {
    const player = players.find((candidate) => candidate.id === tank.id);
    if (tank.energy <= 0) {
      // A destroyed tank is a wreck: a dark heap with no turret, as wide as the tank was
      const width = widthOf(tank);
      context.fillStyle = "#2a2a30";
      context.beginPath();
      context.moveTo(tank.x - width / 2, tank.y);
      context.lineTo(tank.x - width / 3, tank.y - TANK_HEIGHT / 2);
      context.lineTo(tank.x - 2, tank.y - TANK_HEIGHT / 3);
      context.lineTo(tank.x + width / 4, tank.y - TANK_HEIGHT * 0.7);
      context.lineTo(tank.x + width / 2, tank.y);
      context.fill();
      if (player) drawLabel(context, player, teams, tank.x, tank.y - TANK_HEIGHT - 6, true);
      continue;
    }
    const color = playerColor(tank.id);
    // The tank of a player whose device is not connected is faded
    context.globalAlpha = player?.connected === false ? 0.4 : 1;

    const hangs = parachutes?.has(tank.id) ?? false;
    const over = labelLift(tank, hangs);

    const type = player?.tank ?? DEFAULT_TANK;
    // The barrels, as tubes: a tank that hangs under its parachute has them stowed
    if (!hangs) drawBarrels(context, type, tank.x, tank.y, tank.angle, color);

    if (tank.shield > 0) {
      // White when whole, and the darker the less of it is left, as in the original
      const look = shieldLook(tank);
      const shade = shieldShade(tank.shield, tank.shieldMax) / 255;
      // A smooth line, as the tanks are drawn, and not in the pixels of the original
      context.save();
      context.strokeStyle = `rgb(${look.color.map((part) => Math.round(part * shade)).join(", ")})`;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.beginPath();
      if (look.shape === "bars") {
        context.lineWidth = SHIELD_PIXEL;
        for (const bar of deflectorBars(tank)) {
          bar.forEach(([x, y], at) => (at === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
        }
      } else {
        const ring = shieldRing(tank, look, field.terrain);
        context.lineWidth = ring.width;
        context.lineCap = "butt";
        for (const { from, to } of ring.arcs) {
          context.moveTo(ring.middle.x + Math.cos(from) * ring.radius, ring.middle.y + Math.sin(from) * ring.radius);
          context.arc(ring.middle.x, ring.middle.y, ring.radius, from, to);
        }
      }
      context.stroke();
      context.restore();
    }

    drawTankBody(context, type, tank.x, tank.y, color, tank.angle);
    if (hangs) drawParachute(context, tank);

    // The name of the player over the tank: the original has none, but on a shared screen it tells
    // whose tank is whose
    if (player) {
      drawLabel(context, player, teams, tank.x, tank.y - over - 11, false);
    }
    if (tank.id === turn) {
      // An arrow that bobs above the tank whose turn it is
      const top = tank.y - over - 44 + Math.sin(now / 200) * 3;
      context.fillStyle = "#fff";
      context.beginPath();
      context.moveTo(tank.x - 8, top);
      context.lineTo(tank.x + 8, top);
      context.lineTo(tank.x, top + 12);
      context.fill();
    }
    if (ready?.includes(tank.id)) {
      // A tick above a tank whose shot is set, where the arrow of a turn would be: it stays still
      const top = tank.y - over - 44;
      context.lineCap = "round";
      context.lineJoin = "round";
      for (const [colour, width] of [
        ["rgba(0, 0, 0, 0.6)", 7],
        ["#3ddc84", 3]
      ] as const) {
        context.strokeStyle = colour;
        context.lineWidth = width;
        context.beginPath();
        context.moveTo(tank.x - 8, top + 6);
        context.lineTo(tank.x - 2, top + 12);
        context.lineTo(tank.x + 9, top);
        context.stroke();
      }
      context.lineCap = "butt";
      context.lineJoin = "miter";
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

/** The colour of the wind that the original writes in the corner of the field. */
const WIND_COLOR = "#a2a2ff";

/** Writes the wind in the top right corner of the field, as the original does, in pixels of the canvas. */
function drawWind(context: CanvasRenderingContext2D, field: FieldState, layout: Layout, wind: number) {
  // The original writes it 8 pixels high in its 440 rows, 20 from the right edge and 11 from the top
  const unit = (layout.scale * field.height) / 440;
  const size = Math.max(12, Math.round(11 * unit));
  context.font = `${size}px "IBM VGA", ui-monospace, monospace`;
  context.textAlign = "right";
  context.textBaseline = "top";
  context.fillStyle = WIND_COLOR;
  context.fillText(windText(wind), layout.left + field.width * layout.scale - 20 * unit, layout.top + 10 * unit);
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

function drawBubbles(context: CanvasRenderingContext2D, field: FieldState, bubbles: Bubbles) {
  context.font = '16px "IBM VGA", ui-monospace, monospace';
  context.textAlign = "center";
  context.textBaseline = "middle";

  for (const tank of field.tanks) {
    const text = bubbles[tank.id];
    if (text === undefined) continue;

    const lines = wrapText(text, (line) => context.measureText(line).width <= BUBBLE_WIDTH);
    const width = Math.max(...lines.map((line) => context.measureText(line).width)) + 2 * BUBBLE_PADDING;
    const height = lines.length * BUBBLE_LINE + 2 * BUBBLE_PADDING;
    // The bubble is above the name of the tank, and stays inside the field
    const tip = { x: tank.x, y: tank.y - TANK_HEIGHT - TURRET_LENGTH - 26 };
    const left = Math.min(field.width - width - 4, Math.max(4, tank.x - width / 2));
    const top = Math.max(4, tip.y - 8 - height);

    context.fillStyle = "#fff";
    context.beginPath();
    context.roundRect(left, top, width, height, 8);
    context.fill();
    // The tail points at the tank
    context.beginPath();
    context.moveTo(tip.x - 6, top + height - 1);
    context.lineTo(tip.x, tip.y);
    context.lineTo(tip.x + 6, top + height - 1);
    context.fill();

    context.fillStyle = "#101018";
    lines.forEach((line, index) => {
      context.fillText(line, left + width / 2, top + BUBBLE_PADDING + BUBBLE_LINE * (index + 0.5));
    });
  }
  context.textBaseline = "alphabetic";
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

/** How a ball of an explosion is drawn. */
export type BallLook = "plasma" | "shaded" | "funky" | "fire";

/**
 * How the ball of a weapon is drawn at a Scale of the explosions. As measured in the original
 * (docs/ORIGINAL.md, "The sizes of the explosions"), a Baby Nuke and a Nuke are a ball of plasma, clouds
 * whose colours run, only at Normal: at Medium and Large they are a ball of bands that shade from red
 * to black. The Plasma Blast was not measured at Medium and Large, and stays plasma. The last, large ball of
 * a Funky Bomb is a ball of plasma too ("The Funky Bomb"): it was measured at Normal only, and at Medium and
 * Large it is drawn as the nukes are there.
 *
 * @param last Whether it is the last ball of a Funky Bomb.
 */
export function ballLook(weapon: string, scale: ExplosionScale = "normal", last = false): BallLook {
  if (weapon === "plasma-blast") return "plasma";
  if (weapon === "baby-nuke" || weapon === "nuke" || last) return scale === "normal" ? "plasma" : "shaded";
  return findWeapon(weapon)?.kind === "funky" ? "funky" : "fire";
}

/** The side of the picture a ball of plasma is drawn from, in its own large pixels. */
export const PLASMA_SIZE = 96;
/** How fast the colours of the plasma run through their round, in steps of the palette a millisecond. */
const PLASMA_PACE = 0.1;

/**
 * The clouds of a ball of plasma: a value from 0 to 255 for each pixel of the picture, row by row.
 * Clouds of four sizes on top of each other, the same every time. As in the original, the picture
 * itself never changes: the plasma moves because its colours do.
 */
export function plasmaClouds() {
  const clouds = new Uint8Array(PLASMA_SIZE * PLASMA_SIZE);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  /** A value that is by chance at the corners of squares of a size, and changes smoothly between them. */
  const cloud = (x: number, y: number, size: number, seed: number) => {
    const [column, row] = [Math.floor(x / size), Math.floor(y / size)];
    const [u, v] = [smooth(x / size - column), smooth(y / size - row)];
    const corner = (dx: number, dy: number) => chance((column + dx) * 37.3 + (row + dy) * 91.7 + seed);
    const top = corner(0, 0) + (corner(1, 0) - corner(0, 0)) * u;
    const bottom = corner(0, 1) + (corner(1, 1) - corner(0, 1)) * u;
    return top + (bottom - top) * v;
  };
  for (let y = 0; y < PLASMA_SIZE; y++) {
    for (let x = 0; x < PLASMA_SIZE; x++) {
      const value =
        (cloud(x, y, 32, 1) * 4 + cloud(x, y, 16, 2) * 2 + cloud(x, y, 8, 3) + cloud(x, y, 4, 4) * 0.5) / 7.5;
      clouds[y * PLASMA_SIZE + x] = Math.round(value * 255);
    }
  }
  return clouds;
}

/**
 * The colour of a value of the clouds at a moment: the palette of the plasma, which goes from black
 * through dark red to a bright red and back, three times over the values. The palette turns as the
 * time passes, so black veins and bright patches wander through the clouds.
 */
export function plasmaColor(value: number, now: number): [number, number, number] {
  const place = (((value + now * PLASMA_PACE) % 256) + 256) % 256;
  const heat = 0.5 - 0.5 * Math.cos((place / 256) * 3 * 2 * Math.PI);
  return [
    Math.round(255 * Math.pow(heat, 0.55)),
    Math.round(28 * heat * heat * heat),
    Math.round(18 * heat * heat * heat)
  ];
}

/**
 * The colours that run through the explosions of a Funky Bomb, as measured in the original: waves of
 * one hue after another, each rising from black to the full colour in steps of a fifth and falling
 * back, with the full colour and the black two bands wide. The hues are the four that one ball went
 * through in the measurement, in their order there; the list starts from the one that comes last.
 */
const FUNKY_HUES = ["#ff8228", "#ff00ff", "#ff3030", "#ff0079"];
export const FUNKY_COLORS = [...FUNKY_HUES].reverse().flatMap((hue) => {
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(hue.slice(at, at + 2), 16));
  return [0, 0.2, 0.4, 0.6, 0.8, 1, 1, 0.8, 0.6, 0.4, 0.2, 0].map(
    (light) => `rgb(${Math.round(red * light)}, ${Math.round(green * light)}, ${Math.round(blue * light)})`
  );
});

/**
 * The reds of a nuke at Medium and Large, as measured in the original: twenty shades from black to pure
 * red, which rise through the bands of the ball and fall back, with the black and the red two bands wide.
 */
const RED_SHADES = [
  0x00, 0x0c, 0x18, 0x24, 0x34, 0x41, 0x4d, 0x5d, 0x69, 0x75, 0x86, 0x92, 0x9e, 0xae, 0xba, 0xc7, 0xd7, 0xe3, 0xef, 0xff
];
export const SHADED_COLORS = [...RED_SHADES, ...[...RED_SHADES].reverse()].map((red) => `rgb(${red}, 0, 0)`);
/** How many bands such a ball has from its middle to its edge when it is full: one for each shade, as measured. */
export const SHADED_BANDS = RED_SHADES.length;
/**
 * How long a shade stays in one band of such a ball, in milliseconds: in the recording the shades went
 * their whole round of 40 bands in about 0.6 seconds.
 */
export const SHADED_PACE = 15;

/**
 * How wide a band of a ball that pulses is, in pixels (4 on the 640 of the original), and how long a
 * colour stays in one band, in milliseconds: the pace is our own.
 */
const PULSE_BAND = 8;
const PULSE_PACE = 60;

/**
 * The bands of a ball whose colours run outwards through it, so that it seems to pulse, as the
 * explosions of a Funky Bomb do in the original: the outer radius of each band and its colour, from
 * the outermost in.
 *
 * @param first Which of the colours is in the middle at the start: balls that go off together differ.
 * @param width How wide a band is, in pixels.
 * @param pace How long a colour stays in one band, in milliseconds.
 */
export function pulseBands(
  radius: number,
  now: number,
  colors: string[],
  first = 0,
  width = PULSE_BAND,
  pace = PULSE_PACE
) {
  const bands: { radius: number; color: string }[] = [];
  const shift = Math.floor(now / pace) - first;
  for (let band = Math.ceil(radius / width); band >= 1; band--) {
    const index = (((band - shift) % colors.length) + colors.length) % colors.length;
    bands.push({ radius: Math.min(radius, band * width), color: colors[index] });
  }
  return bands;
}

let cloudsOfPlasma: Uint8Array | null = null;
let plasmaPicture: HTMLCanvasElement | null = null;

/** Draws a ball of plasma: the clouds in the colours of this moment, in large pixels, cut to a circle. */
function drawPlasma(context: CanvasRenderingContext2D, x: number, y: number, radius: number, now: number) {
  cloudsOfPlasma ??= plasmaClouds();
  plasmaPicture ??= Object.assign(document.createElement("canvas"), { width: PLASMA_SIZE, height: PLASMA_SIZE });
  const picture = plasmaPicture.getContext("2d");
  if (!picture) return;
  // The colour of each of the 256 values right now, and then the picture from them
  const colors = Array.from({ length: 256 }, (_, value) => plasmaColor(value, now));
  const image = picture.createImageData(PLASMA_SIZE, PLASMA_SIZE);
  for (let i = 0; i < cloudsOfPlasma.length; i++) {
    const [red, green, blue] = colors[cloudsOfPlasma[i]];
    image.data.set([red, green, blue, 255], i * 4);
  }
  picture.putImageData(image, 0, 0);
  context.save();
  context.beginPath();
  context.arc(x, y, radius, 0, 2 * Math.PI);
  context.clip();
  context.imageSmoothingEnabled = false;
  // The picture is as large as the largest ball, and the ball shows the middle of it: it does not stretch as the ball grows
  const side = Math.max(2 * radius, 320);
  context.drawImage(plasmaPicture, x - side / 2, y - side / 2, side, side);
  context.restore();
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
/** How many of the latest places of a projectile make its tail. */
const TAIL_LENGTH = 14;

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

/** The colours of the bombs that a Funky Bomb throws, of their traces and of their explosions. */
export const PART_COLORS = ["#ff3030", "#ff8a1f", "#ff2fd0", "#ff5a9a", "#ffd23f", "#c040ff"];
const partColor = (part: number) => PART_COLORS[part % PART_COLORS.length];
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
 * How a trace is drawn: its colour, its width in pixels of the field and how much shows through it.
 * Smoke is thick and thin at once: easy to see, and what is behind it shows through. The trace of a
 * thrown bomb is a thin pale line. Any other trace is a thin line in the colour of the one who fired:
 * in the original it is a dot for each step of the flight, which make a line a pixel wide.
 */
export function traceLook(trace: Pick<Trace, "owner" | "smoke" | "part">, minDot: number) {
  if (trace.smoke) return { color: playerColor(trace.owner), width: 5, alpha: 0.55 };
  if (trace.part !== undefined) return { color: PART_TRACE_COLOR, width: 2, alpha: 1 };
  return { color: playerColor(trace.owner), width: Math.max(2, minDot), alpha: 1 };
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

export function tracePoints(trace: Pick<Trace, "points" | "told">, flying: { x: number; y: number } | undefined) {
  if (!flying) return trace.points;
  const told = trace.told;
  if (told && trace.points.length > told.length) {
    // The arc of a thrown bomb: as much of it as the bomb has behind it
    const way = Math.sign(told[told.length - 1].x - told[0].x);
    return [...trace.points.filter((point) => (flying.x - point.x) * way >= 0), { x: flying.x, y: flying.y }];
  }
  return [...trace.points.slice(0, -1), { x: flying.x, y: flying.y }];
}

/** How long a beam is shown, in milliseconds. */
export const BEAM_TIME = 450;
/** The stripes of that beam, from the edge to the middle, as it flickers in the original: light blue and white. */
const DEATH_BEAM_LOOKS = [
  ["#5050e8", "#a0a0ff", "#ffffff"],
  ["#7878ff", "#d0d0ff", "#a0a0ff"],
  ["#a0a0ff", "#ffffff", "#e8e8ff"]
];

function drawDeathBeam(context: CanvasRenderingContext2D, beam: Action["beams"][number], now: number) {
  const look = DEATH_BEAM_LOOKS[Math.floor((now - beam.at) / 60) % DEATH_BEAM_LOOKS.length];
  const top = Math.min(beam.y1, beam.y2);
  const height = Math.abs(beam.y2 - beam.y1);
  look.forEach((color, stripe) => {
    const half = DEATH_BEAM * (1 - stripe / look.length);
    context.fillStyle = color;
    context.fillRect(beam.x1 - half, top, 2 * half, height);
  });
}

/**
 * How long a strike of lightning is shown, in milliseconds. Our own value: in the original it was on
 * the screen for well under a tenth of a second, which is too short to see where it struck.
 */
export const LIGHTNING_TIME = 450;
/** The yellow of a strike of lightning, as measured in the original. */
export const LIGHTNING_COLOR = "#ffff28";
/**
 * How far down one step of a strike goes, at least and at most, in pixels, and how far to a side it
 * goes for each pixel down, at most. In the original a bolt keeps to one side for 10 to 45 rows, a pixel
 * aside every 2 to 7 rows.
 */
export const LIGHTNING_STEP = [20, 80] as const;
export const LIGHTNING_SLANT = 0.4;
/** How far down a bolt its other strands leave it, as a share of its height: about 0.4 in the original. */
export const LIGHTNING_SPLIT = 0.4;
/** How many other strands a bolt has, and how far to a side of it they go at most, in pixels: our own values. */
const LIGHTNING_STRANDS = 3;
const LIGHTNING_SPREAD = 16;

/**
 * The points a strike of lightning is drawn through, from the top of the field down to where it
 * strikes: a step to either side for each step down, by chance, so that the bolt wanders a little but
 * goes mainly straight down. The chance is that of the place of the strike: a bolt is the same on
 * every frame and on every screen.
 */
export function lightningPath(beam: { x1: number; y1: number; x2: number; y2: number }) {
  const height = beam.y2 - beam.y1;
  const seed = beam.x2 * 0.37 + beam.y2 * 0.11;
  const [least, most] = LIGHTNING_STEP;
  // How far down each step ends. A last step that would be shorter than any other is left out: the one
  // before it goes all the way.
  const downs: number[] = [];
  for (let step = 0, down = 0; down < height; step++) {
    down += least + chance(seed + step * 7.3) * (most - least);
    if (height - down < least) down = height;
    downs.push(down);
  }
  if (downs.length === 0) downs.push(height);
  const asides: number[] = [];
  downs.forEach((down, step) => {
    const slant = (chance(seed + step * 3.1 + 0.5) * 2 - 1) * LIGHTNING_SLANT;
    asides.push((asides[step - 1] ?? 0) + slant * (down - (downs[step - 1] ?? 0)));
  });
  // What the steps drift to a side in all is taken evenly from the way down: the bolt ends where it strikes
  const drift = asides[asides.length - 1];
  return [
    { x: beam.x1, y: beam.y1 },
    ...downs.map((down, step) => {
      const share = height > 0 ? down / height : 1;
      return {
        x: beam.x1 + (beam.x2 - beam.x1) * share + (step === downs.length - 1 ? 0 : asides[step] - drift * share),
        y: beam.y1 + down
      };
    })
  ];
}

/**
 * The lines a strike of lightning is drawn as. The first is the bolt itself (lightningPath). As in the
 * original, the bolt is one line at the top and frays lower down: other strands leave it there, run
 * beside it and across it, and meet it again where it strikes.
 */
export function lightningStrands(beam: { x1: number; y1: number; x2: number; y2: number }) {
  const bolt = lightningPath(beam);
  const height = beam.y2 - beam.y1;
  const seed = beam.x2 * 0.53 + beam.y2 * 0.29;
  const strands = [bolt];
  for (let strand = 0; strand < LIGHTNING_STRANDS; strand++) {
    // Each strand leaves the bolt at a corner of its own, none above where the bolt frays
    const from = bolt.findIndex(
      (point) => point.y - beam.y1 >= height * (LIGHTNING_SPLIT + 0.12 * strand * chance(seed + strand))
    );
    // A strand needs corners of its own between where it leaves the bolt and where it strikes
    if (from < 1 || bolt.length - 1 - from < 2) continue;
    strands.push(
      bolt
        .slice(from)
        .map((point, index, points) =>
          index === 0 || index === points.length - 1
            ? point
            : { x: point.x + (chance(seed + strand * 17.7 + index * 5.9) * 2 - 1) * LIGHTNING_SPREAD, y: point.y }
        )
    );
  }
  return strands;
}

/**
 * How much of a strike of lightning is shown at an age from 0 to 1, as the shares of its height from
 * and to which it is drawn. As in the original, it grows from the top down and goes the same way: it
 * is whole in between. How long each takes is our own.
 */
export function lightningShown(age: number): [number, number] {
  const part = Math.min(1, Math.max(0, age));
  return [Math.min(1, Math.max(0, (part - 0.7) / 0.3)), Math.min(1, part / 0.15)];
}

function drawBeams(
  context: CanvasRenderingContext2D,
  action: Action,
  now: number,
  minDot: number,
  fieldWidth = FIELD_WIDTH,
  bolt?: { look: BoltLook; soft: boolean; pixel: number; field: { width: number; height: number } }
) {
  action.beams = action.beams.filter(
    (beam) => now - beam.at < (beam.death ? DEATH_BEAM_TIME : beam.lightning ? LIGHTNING_TIME : BEAM_TIME)
  );
  for (const beam of action.beams) {
    if (beam.death) {
      drawDeathBeam(context, beam, now);
      continue;
    }
    if (beam.lightning && bolt && bolt.look !== "now") {
      const lines =
        bolt.look === "yellow"
          ? lightningStrands(beam).map((points, strand) => ({ points, level: strand === 0 ? 0 : 1, width: 0.7 }))
          : boltLines(beam, bolt.look);
      drawBolt(context, beam, now - beam.at, LIGHTNING_TIME, bolt.look, lines, bolt.pixel, bolt.field, bolt.soft);
      continue;
    }
    if (beam.lightning) {
      // Thin yellow lines with no glow, as in the original: as thin as a trace, and as easy to see on a
      // small screen
      const width = Math.max(2, minDot);
      const [from, to] = lightningShown((now - beam.at) / LIGHTNING_TIME);
      const height = beam.y2 - beam.y1;
      context.save();
      context.beginPath();
      context.rect(0, beam.y1 + height * from, fieldWidth, height * (to - from) + width / 2);
      context.clip();
      context.strokeStyle = LIGHTNING_COLOR;
      context.lineWidth = width;
      context.lineCap = "butt";
      context.lineJoin = "miter";
      context.beginPath();
      for (const strand of lightningStrands(beam)) {
        strand.forEach((point, index) =>
          index === 0 ? context.moveTo(point.x, point.y) : context.lineTo(point.x, point.y)
        );
      }
      context.stroke();
      context.restore();
      continue;
    }
    // A red glow that fades around a white line that thins
    const left = 1 - (now - beam.at) / BEAM_TIME;
    context.lineCap = "round";
    context.shadowColor = "#ff2a2a";
    context.shadowBlur = 16;
    for (const [color, width] of [
      ["#ff3b3b", 7],
      ["#fff", 2.5]
    ] as const) {
      context.globalAlpha = left;
      context.strokeStyle = color;
      context.lineWidth = Math.max(1, width * left);
      context.beginPath();
      context.moveTo(beam.x1, beam.y1);
      context.lineTo(beam.x2, beam.y2);
      context.stroke();
    }
    context.shadowBlur = 0;
    context.globalAlpha = 1;
  }
}

/** How long the flames take to rise to their full height, in milliseconds: about 0.2 s in the original. */
export const FLAME_GROWTH = 200;

/** A number from 0 up to 1 that looks like chance but is always the same for the same number. */
const chance = (seed: number) => {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/**
 * How much of a tongue of flame there is over a column right now, from 0 to 1. The fire is a row of
 * tongues of a given width side by side; each of them rises and falls at a pace and a moment of its
 * own, with a quick flicker on top, so that no two move together.
 */
function tongueAt(column: number, now: number, width: number, shift: number) {
  const place = (column + shift) / width;
  const tongue = Math.floor(place);
  const shape = Math.sin(Math.PI * (place - tongue)) ** 2;
  const pace = 0.004 + 0.011 * chance(tongue * 7.3 + width);
  const moment = 2 * Math.PI * chance(tongue * 3.1 + width * 2);
  const flicker = 0.12 * Math.sin(now * (0.025 + 0.02 * chance(tongue + width * 5)) + moment * 3);
  return shape * Math.min(1, Math.max(0, 0.5 + 0.5 * Math.sin(now * pace + moment) + flicker));
}

/**
 * How high the flame of something that burns stands on a column, in pixels: by how deep it lies
 * there, rising at the start and going out quickly at the end, as in the original. The height changes smoothly from a column to the next and from
 * a moment to the next, but each tongue of the fire moves in its own time.
 *
 * @param age How much of its time it has burned, from 0 to 1.
 */
export function flameHeight(depth: number, column: number, now: number, age: number) {
  if (depth <= 0 || age >= 1) return 0;
  // Narrow tongues in front of wider ones that are out of step with them
  const tongue = Math.max(tongueAt(column, now, 13, 0), 0.8 * tongueAt(column, now, 21, 7));
  const rise = Math.min(1, (age * BURN_TIME) / FLAME_GROWTH);
  return (7 + depth * 2.6) * (0.4 + 1.1 * tongue) * Math.min(rise, (1 - age) * 10);
}

/** A wisp of smoke rises from every this many columns of a fire. */
const SMOKE_EVERY = 26;
/** How many times a wisp of smoke is drawn along its way. */
const SMOKE_TRAIL = 6;
/** How high a wisp of smoke rises before it is gone, in pixels. */
const SMOKE_RISE = 70;

/**
 * The wisps of smoke over a fire right now: where each is, how large and how thick. A wisp rises
 * from the fire, curls and thins out, and then a new one starts from the same place: each at a pace
 * of its own. Nothing is remembered from one moment to the next: it all follows from the time.
 */
export function smokeWisps(from: number, columns: number, now: number) {
  const wisps: { x: number; rise: number; radius: number; thickness: number }[] = [];
  for (let wisp = Math.floor(from / SMOKE_EVERY); wisp * SMOKE_EVERY < from + columns; wisp++) {
    const start = wisp * SMOKE_EVERY + chance(wisp * 1.7) * SMOKE_EVERY;
    if (start < from || start >= from + columns) continue;
    const time = 1300 + 1400 * chance(wisp * 5.9);
    const life = ((now + time * chance(wisp * 9.1)) % time) / time;
    const curl = Math.sin(life * (4 + 4 * chance(wisp * 2.3)) + wisp) * (4 + 10 * life);
    wisps.push({ x: start + curl, rise: life * SMOKE_RISE, radius: 2.5 + 6 * life, thickness: 0.3 * (1 - life) });
  }
  return wisps;
}

/**
 * How a fire looks: its layers from the outside in (how high each stands as a part of the flame, and
 * its colour), the colour of its glow and how far that reaches, and how high it stands as a multiple
 * of an ordinary fire.
 */
interface Fire {
  layers: [number, string][];
  glow: string;
  blur: number;
  tall: number;
}
const FIRE: Fire = {
  layers: [
    [1, "#e0401f"],
    [0.62, "#ff9a3c"],
    [0.3, "#ffe9a0"]
  ],
  glow: "#ff6a1f",
  blur: 14,
  tall: 1
};
/** What burns hotter is whiter and brighter, and only a little taller: yellow where an ordinary fire is red, with a white heart. */
const HOT_FIRE: Fire = {
  layers: [
    [1, "#ff8a1f"],
    [0.7, "#ffe24a"],
    [0.42, "#ffffff"]
  ],
  glow: "#ffd98a",
  blur: 26,
  tall: 1.1
};
const fireOf = (weapon: string) => (weapon === "hot-napalm" ? HOT_FIRE : FIRE);
/** Over how many columns to each side the depth of what burns is evened out, so that the fire has no steps. */
const FLAME_SMOOTH = 4;

function drawBurns(
  context: CanvasRenderingContext2D,
  action: Action,
  terrain: Terrain,
  height: number,
  now: number,
  ceiling: boolean
) {
  action.burns = action.burns.filter((burn) => now - burn.at < BURN_TIME);
  for (const burn of action.burns) {
    const age = (now - burn.at) / BURN_TIME;
    // The top of the fire over each column, and the ground under it
    const flames = burn.depths.map((_, index) => {
      let sum = 0;
      for (let k = -FLAME_SMOOTH; k <= FLAME_SMOOTH; k++) sum += burn.depths[index + k] ?? 0;
      const x = burn.x + index;
      return {
        x,
        ground: groundAt(terrain, x, height, ceiling),
        flame: flameHeight(sum / (2 * FLAME_SMOOTH + 1), x, now, age)
      };
    });
    if (flames.length === 0) continue;
    const fire = fireOf(burn.weapon);
    // One shape for each layer: red outside with a glow, yellow inside
    fire.layers.forEach(([part, color], layer) => {
      context.fillStyle = color;
      context.shadowColor = fire.glow;
      context.shadowBlur = layer === 0 ? fire.blur : 0;
      context.globalAlpha = 0.92;
      context.beginPath();
      context.moveTo(flames[0].x, flames[0].ground + 1);
      for (const { x, ground, flame } of flames) context.lineTo(x + 0.5, ground - flame * part * fire.tall);
      for (let index = flames.length - 1; index >= 0; index--)
        context.lineTo(flames[index].x + 1, flames[index].ground + 1);
      context.closePath();
      context.fill();
    });
    context.shadowBlur = 0;
    // Smoke rises from the tops of the flames, and goes with the fire
    context.fillStyle = "#b9b2ad";
    // Each wisp is drawn where it is and where it was a moment ago, a few times over: a curl, not a ball
    for (let trail = 0; trail < SMOKE_TRAIL; trail++) {
      const wisps = smokeWisps(burn.x, burn.depths.length, now - trail * 90);
      const heads = trail === 0 ? wisps : smokeWisps(burn.x, burn.depths.length, now);
      wisps.forEach((wisp, index) => {
        const under = flames[Math.min(flames.length - 1, Math.max(0, Math.round(wisp.x) - burn.x))];
        // Not what is left of the wisp before this one, which has just gone
        if (under.flame <= 0 || wisp.rise > heads[index].rise) return;
        context.globalAlpha = wisp.thickness * Math.min(1, (1 - age) * 3);
        context.beginPath();
        context.arc(wisp.x, under.ground - under.flame * fire.tall - wisp.rise, wisp.radius, 0, 2 * Math.PI);
        context.fill();
      });
    }
    context.globalAlpha = 1;
  }
}

/**
 * How large the dot of a projectile in flight is, as a radius in pixels of the field, or null when it
 * is not drawn at all (the Bomb Icon of the original: Invisible, Small or Big). The sizes are our
 * own: big is the dot the game has always had, and small is half of it. A tracer is only a light,
 * smaller than what does harm.
 */
export function shotDot(icon: BombIcon, tracer: boolean, minDot: number) {
  if (icon === "invisible") return null;
  const radius = (tracer ? 1.5 : 3) * (icon === "small" ? 0.5 : 1);
  return Math.max(minDot * (icon === "small" ? 0.5 : 1), radius);
}

function drawAction(
  context: CanvasRenderingContext2D,
  action: Action,
  tails: Map<number, { x: number; y: number }[]>,
  now: number,
  minDot: number,
  bombIcon: BombIcon = "big",
  scale?: ExplosionScale,
  fieldWidth = FIELD_WIDTH
) {
  const shots = placeShots(action, now);
  sweepPartTraces(action, shots, now);
  for (const [id, trace] of action.traces) {
    const flying = shots.find((shot) => shot.id === id);
    const points = tracePoints(trace, flying);
    const look = traceLook(trace, minDot);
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

  for (const id of tails.keys()) if (!shots.some((shot) => shot.id === id)) tails.delete(id);

  for (const shot of shots) {
    const dot = shotDot(bombIcon, findWeapon(shot.weapon)?.kind === "tracer", minDot);
    // An invisible projectile shows nothing of itself: no dot, no tail and no mark at the edge
    if (dot === null) {
      tails.delete(shot.id);
      continue;
    }
    const radius = Math.max(2, minDot);
    const edge = atEdge(shot, radius, fieldWidth);
    if (edge) {
      // Outside the field, above it or past a side: a white dot on the edge shows where it is going, as in the original
      tails.delete(shot.id);
      context.fillStyle = "#fff";
      context.fillRect(edge.x - radius, edge.y - radius, 2 * radius, 2 * radius);
      continue;
    }
    const tail = tails.get(shot.id) ?? [];
    tail.push({ x: shot.x, y: shot.y });
    if (tail.length > TAIL_LENGTH) tail.shift();
    tails.set(shot.id, tail);

    const color = playerColor(shot.owner);
    tail.forEach((point, index) => {
      context.globalAlpha = (0.5 * (index + 1)) / tail.length;
      context.fillStyle = color;
      context.beginPath();
      context.arc(point.x, point.y, 2, 0, 2 * Math.PI);
      context.fill();
    });
    context.globalAlpha = 1;
    context.fillStyle = "#fff";
    context.beginPath();
    context.arc(shot.x, shot.y, dot, 0, 2 * Math.PI);
    context.fill();
  }

  // The last ball of a Funky Bomb is plasma, and lingers as plasma does
  const lasts = (explosion: Action["explosions"][number]) =>
    explosionTime(explosion.radius, explosion.weapon, isFunkyLast(explosion, scale));
  action.explosions = action.explosions.filter((explosion) => now - explosion.at < lasts(explosion));
  for (const explosion of action.explosions) {
    if (!showsExplosion(explosion.weapon)) continue;
    // The ball of fire grows fast to its full size and then fades
    const last = isFunkyLast(explosion, scale);
    const age = (now - explosion.at) / lasts(explosion);
    const radius = Math.max(1, explosion.radius * Math.min(1, age / EXPLOSION_GROWTH));
    const look = ballLook(explosion.weapon, scale, last);
    if (look === "plasma") {
      // A ball of plasma, as in the original: red clouds whose colours run. It fades only at the very end.
      context.globalAlpha = Math.min(1, (1 - age) * 3);
      drawPlasma(context, explosion.x, explosion.y, radius, now);
      context.globalAlpha = 1;
      continue;
    }
    if (look === "shaded" || look === "funky") {
      // A nuke at Medium and Large, and the explosions of a Funky Bomb, pulse as in the original: waves of
      // colour run outwards through the ball, which is solid for as long as it is shown. The bands of a
      // nuke are as wide as they are in the full ball while it grows, and each ball of a Funky Bomb is at
      // a place of its own in the waves.
      const bands =
        look === "shaded"
          ? pulseBands(radius, now, SHADED_COLORS, 0, explosion.radius / SHADED_BANDS, SHADED_PACE)
          : pulseBands(radius, now, FUNKY_COLORS, explosion.part === undefined ? 0 : (explosion.part + 1) * 7);
      for (const band of bands) {
        context.fillStyle = band.color;
        context.beginPath();
        context.arc(explosion.x, explosion.y, band.radius, 0, 2 * Math.PI);
        context.fill();
      }
      continue;
    }
    const colors =
      explosion.part === undefined
        ? EXPLOSION_COLORS[findWeapon(explosion.weapon)?.kind ?? "blast"]
        : ["#fff", partColor(explosion.part), partColor(explosion.part)];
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
 */
function useCanvasSize(canvas: React.RefObject<HTMLCanvasElement | null>, boxed: boolean) {
  const measure = () => {
    const ratio = window.devicePixelRatio || 1;
    const box = boxed ? canvas.current : null;
    // Before the canvas has a place on the page, the shape of the field itself
    const width = box ? box.clientWidth || 640 : window.innerWidth;
    const height = box ? box.clientHeight || 360 : window.innerHeight;
    return { width: Math.round(width * ratio), height: Math.round(height * ratio) };
  };
  const [size, setSize] = useState(measure);

  useEffect(() => {
    const onResize = () =>
      setSize((current) => {
        const next = measure();
        return next.width === current.width && next.height === current.height ? current : next;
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
    // The place of the canvas can change without the window changing, e.g. when the phone is turned
    const observer = boxed && typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
    if (observer && canvas.current) observer.observe(canvas.current);
    return () => {
      window.removeEventListener("resize", onResize);
      density?.removeEventListener?.("change", onDensity);
      observer?.disconnect();
    };
  }, [boxed]);

  return size;
}

/**
 * The window in which a field that is a part of the page is drawn from the left edge: a phone held sideways, where
 * the controls are a panel at the right of the field.
 */
const PHONE_SIDEWAYS = "(orientation: landscape) and (max-height: 500px) and (min-width: 520px)";

/** The playing field: the terrain, the tanks and what flies, drawn on a canvas that covers the whole window. */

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
  mark = null,
  onPoint,
  storm = STORM_NOW
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const background = useRef<{
    of: number[][];
    width: number;
    height: number;
    cloud: StormLook["cloud"];
    picture: HTMLCanvasElement;
  } | null>(null);
  const tails = useRef(new Map<number, { x: number; y: number }[]>());
  const shown = useRef(new Map<number, Shown>());
  // The energy that is shown for each tank, while its bar runs down
  const drained = useRef(new Map<number, number>());
  // How long ago each bar that is being bitten was bitten, in seconds
  const bites = useRef(new Map<number, number>());
  const drawnAt = useRef(performance.now());
  // The flash of a nuke that is shown, or was last shown
  const flashed = useRef<Flash | null>(null);
  const { width, height } = useCanvasSize(canvas, boxed);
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
    storm
  });
  scene.current = { field, players, bubbles, action, turn, ready, wind, walls, width, height, mark, teams, storm };

  /** A click or a tap on the canvas chooses the point of the field under it. */
  const point = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (!onPoint || box.width === 0 || box.height === 0) return;
    // Where the field is on the canvas, as it is drawn
    const layout = layoutField(field, width, height, boxed && window.matchMedia?.(PHONE_SIDEWAYS)?.matches);
    // The canvas has more pixels than the page gives it on a dense screen
    const x = ((event.clientX - box.left) * width) / box.width;
    const y = ((event.clientY - box.top) * height) / box.height;
    const chosen = pointOnField(field, layout, x, y);
    if (chosen) onPoint(chosen);
  };

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;

    const landscape = window.matchMedia?.(PHONE_SIDEWAYS);
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let lastAction: Action | undefined;
    const draw = () => {
      const { field, players, bubbles, action, turn, ready, wind, walls, width, height, mark, teams, storm } =
        scene.current;
      const layout = layoutField(field, width, height, boxed && landscape?.matches);
      if (action !== lastAction) {
        tails.current.clear();
        shown.current.clear();
        flashed.current = null;
        lastAction = action;
      }

      // The background is drawn again only when the terrain or the size of the window has changed
      const drawn = background.current;
      if (
        !drawn ||
        drawn.of !== field.terrain ||
        drawn.width !== width ||
        drawn.height !== height ||
        drawn.cloud !== storm.cloud
      ) {
        background.current = {
          of: field.terrain,
          width,
          height,
          cloud: storm.cloud,
          picture: drawBackground(field, width, height, layout, storm.cloud)
        };
      }

      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, width, height);
      context.drawImage(background.current!.picture, 0, 0);
      context.save();
      context.setTransform(layout.scale, 0, 0, layout.scale, layout.left, layout.top);
      context.beginPath();
      context.rect(0, 0, field.width, field.height);
      context.clip();
      const now = performance.now();
      const soft = !!storm.soft || !!still?.matches;
      // The storm's flashes, the light of its strikes and its rain, under everything that is on the field
      drawStorm(
        context,
        field,
        storm,
        Date.now(),
        now,
        action?.beams ?? [],
        LIGHTNING_TIME,
        wind ?? field.wind,
        layout.scale,
        soft
      );
      // The flash of a nuke lights the sky and the ground under what is on them, much softer when less motion is asked for
      flashed.current = followFlash(flashed.current, action?.explosions ?? [], now);
      drawFlash(context, flashed.current, now, field, !!still?.matches);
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
      drawTanks(context, seen, players, turn, now, hanging, ready, teams, actual, bites.current);
      if (teams) drawTeamPower(context, seen, players, actual, bites.current);
      const minDot = boxed ? (window.devicePixelRatio || 1) / layout.scale : 0;
      if (action) {
        drawBurns(context, action, field.terrain, field.height, now, hasCeiling(field));
        drawBeams(context, action, now, minDot, field.width, {
          look: storm.bolt,
          soft,
          pixel: 1 / layout.scale,
          field
        });
        drawAction(context, action, tails.current, now, minDot, field.bombIcon, field.scale, field.width);
      }
      if (mark) drawMark(context, mark, now, minDot);
      if (bubbles) drawBubbles(context, seen, bubbles);
      context.restore();
      drawWind(context, field, layout, wind ?? field.wind);
      drawEdge(context, field, layout, walls ?? field.walls);
      frame = window.requestAnimationFrame(draw);
    };
    draw();
    return () => window.cancelAnimationFrame(frame);
  }, [boxed]);

  return (
    <canvas
      ref={canvas}
      className={`${boxed ? "field field--boxed" : "field"}${onPoint ? " field--pointing" : ""}`}
      width={width}
      height={height}
      role="img"
      aria-label="The playing field"
      onClick={onPoint ? point : undefined}
    />
  );
}
