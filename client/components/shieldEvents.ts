/**
 * What happens to the shields that is seen on them (issue 475): a hit sends a crackle round the bubble from where it
 * struck, and a Force Shield that throws a projectile back dents where it was struck and wobbles like jelly.
 *
 * The server does not tell either, only where the projectiles are, a few times a second, and the explosions. So they
 * are told from those, as the sounds of the shields are (`tankSounds` and `absorbed` in client/sound/events.ts):
 * - a projectile that came at a Force Shield and leaves it again, turned sharply near its ring, was thrown back there;
 * - an explosion that reaches into the ring of a shield hit it there;
 * - a projectile that flew into a plain shield and is gone with no explosion was stopped there.
 * Where it struck is a point of the field; how the bubble shows it is in shieldBubble.ts.
 *
 * A shield also grows out of its tank as it goes up and bursts as it comes down: when is seen in the shields of the
 * tanks from one frame to the next (`followLives`).
 */

import { ShotState, TankState } from "../../shared/protocol";
import { SHIELD_RADIUS, shieldMiddle } from "../../shared/sim/field";
import { BOUNCE_PRESS, FALL_TIME, GROW_TIME, HIT_TIME, ShieldMoment } from "./shieldBubble";

/** Something that happened to the shield of a tank: where on the field, and when, on the clock of the field. */
export interface ShieldEvent {
  id: number;
  kind: "hit" | "bounce";
  x: number;
  y: number;
  at: number;
  /** A number of its own, from which what is random in how it looks is drawn: the same on every screen. */
  key: number;
}

/** What is followed from one frame to the next. */
export interface ShieldFollow {
  /** The action that was followed: a new one is a new round. */
  of: object | null;
  /** When the projectiles were last told, so that each telling is looked at once. */
  told: number;
  /** Where each projectile was told to be, the last three times. */
  ways: Map<number, { x: number; y: number }[]>;
  /** The explosions that were looked at. */
  seen: WeakSet<object>;
  events: ShieldEvent[];
}

export const newShieldFollow = (): ShieldFollow => ({
  of: null,
  told: -1,
  ways: new Map(),
  seen: new WeakSet(),
  events: []
});

/** How long the wobble of a Force Shield that threw a projectile back is seen, in milliseconds. */
const BOUNCE_TIME = 1800;
/** How near the ring a projectile must turn to have been thrown back by it, in pixels: about one telling of a fast one. */
const BOUNCE_REACH = 24;
/** How sharply a projectile must turn between two tellings to have been thrown back: the cosine of the turn. */
const SHARP_TURN = 0.3;
/** How much further than it last flew between two tellings a projectile that is gone may have been from the shield. */
const ABSORB_REACH = 1.5;

const alive = (tank: TankState) => tank.energy > 0 && tank.shield > 0;

/** The point of a ring nearest to another point. */
function onRing(tank: TankState, point: { x: number; y: number }) {
  const middle = shieldMiddle(tank);
  const angle = Math.atan2(point.y - middle.y, point.x - middle.x);
  return { x: middle.x + Math.cos(angle) * SHIELD_RADIUS, y: middle.y + Math.sin(angle) * SHIELD_RADIUS };
}

/**
 * Follows the projectiles, the explosions and the shields, and keeps what happened to the shields for as long as it
 * is seen. The follow is changed. Returns the events that are seen now.
 */
export function followShields(
  follow: ShieldFollow,
  action: {
    shots: ShotState[];
    at: number;
    explosions: { x: number; y: number; radius: number; at: number }[];
  },
  tanks: TankState[],
  now: number
) {
  if (follow.of !== action) {
    Object.assign(follow, newShieldFollow(), { of: action });
  }
  const { events } = follow;
  const add = (event: ShieldEvent) => {
    // One of each kind at a time on a shield: a new one takes the place of one just like it
    const same = events.findIndex((other) => other.id === event.id && other.kind === event.kind);
    if (same >= 0) events.splice(same, 1);
    events.push(event);
  };

  // An explosion that reaches into a shield hits it where it reaches in
  for (const explosion of action.explosions) {
    if (follow.seen.has(explosion)) continue;
    follow.seen.add(explosion);
    for (const tank of tanks) {
      // The Mag Deflector has no bubble to show it on
      if (!alive(tank) || (tank.repels && !tank.laserproof)) continue;
      const middle = shieldMiddle(tank);
      if (Math.hypot(explosion.x - middle.x, explosion.y - middle.y) > SHIELD_RADIUS + explosion.radius) continue;
      const { x, y } = onRing(tank, explosion);
      add({ id: tank.id, kind: "hit", x, y, at: explosion.at, key: Math.round(explosion.x * 7 + explosion.y * 13) });
    }
  }

  // The projectiles, once for each telling of them
  if (action.at !== follow.told) {
    follow.told = action.at;
    const flying = new Set(action.shots.map(({ id }) => id));
    for (const [id, way] of follow.ways) {
      if (flying.has(id)) continue;
      // Gone, with no explosion: stopped by a plain shield it was flying into
      follow.ways.delete(id);
      const [from, last] = way.slice(-2);
      const owner = (way as { owner?: number }).owner;
      if (!from || !last) continue;
      const go = { x: (last.x - from.x) * ABSORB_REACH, y: (last.y - from.y) * ABSORB_REACH };
      const length = go.x * go.x + go.y * go.y || 1;
      for (const tank of tanks) {
        if (!alive(tank) || tank.deflects || tank.repels || tank.id === owner) continue;
        const middle = shieldMiddle(tank);
        const along = Math.max(0, Math.min(1, ((middle.x - last.x) * go.x + (middle.y - last.y) * go.y) / length));
        const near = { x: last.x + go.x * along, y: last.y + go.y * along };
        if (Math.hypot(near.x - middle.x, near.y - middle.y) > SHIELD_RADIUS + 1) continue;
        add({ id: tank.id, kind: "hit", ...onRing(tank, last), at: action.at, key: id });
        break;
      }
    }
    for (const shot of action.shots) {
      if (shot.landed) {
        follow.ways.delete(shot.id);
        continue;
      }
      const way = follow.ways.get(shot.id) ?? Object.assign([], { owner: shot.owner });
      way.push({ x: shot.x, y: shot.y });
      if (way.length > 3) way.shift();
      follow.ways.set(shot.id, way);
      if (way.length < 3) continue;
      // It came in and went out again, turning sharply where it was told in between: off the ring of a Force Shield
      const [a, b, c] = way;
      const [inX, inY, outX, outY] = [b.x - a.x, b.y - a.y, c.x - b.x, c.y - b.y];
      const turn = (inX * outX + inY * outY) / (Math.hypot(inX, inY) * Math.hypot(outX, outY) || 1);
      if (turn > SHARP_TURN) continue;
      for (const tank of tanks) {
        if (!alive(tank) || !tank.deflects || tank.id === shot.owner) continue;
        const middle = shieldMiddle(tank);
        const distance = Math.hypot(b.x - middle.x, b.y - middle.y);
        if (distance > SHIELD_RADIUS + BOUNCE_REACH) continue;
        const coming = inX * (b.x - middle.x) + inY * (b.y - middle.y) < 0;
        const going = outX * (c.x - middle.x) + outY * (c.y - middle.y) > 0;
        if (!coming || !going) continue;
        // The projectile is drawn at the place in between as this telling comes: it turns there now
        add({ id: tank.id, kind: "bounce", ...onRing(tank, b), at: action.at, key: shot.id });
        break;
      }
    }
  }

  follow.events = events.filter(
    (event) => now - event.at < (event.kind === "bounce" ? BOUNCE_TIME : HIT_TIME) && now >= event.at - 1000
  );
  return follow.events;
}

/**
 * What the events of a tank are to its bubble now: from which angle round its middle each struck, and how long ago.
 * The projectile that a Force Shield throws back is drawn by the field, which turns it at once: so the dent is at its
 * deepest as it turns, and springs out from there.
 */
export function eventsOn(
  events: readonly ShieldEvent[],
  id: number,
  middle: { x: number; y: number },
  now: number
): Pick<ShieldMoment, "hits" | "bounce"> {
  const angle = (event: ShieldEvent) => Math.atan2(event.y - middle.y, event.x - middle.x);
  const mine = events.filter((event) => event.id === id);
  const bounce = mine.find((event) => event.kind === "bounce");
  return {
    hits: mine
      .filter((event) => event.kind === "hit")
      .map((event) => ({ angle: angle(event), age: now - event.at, key: event.key })),
    bounce: bounce ? { angle: angle(bounce), age: now - bounce.at + BOUNCE_PRESS, key: bounce.key } : null
  };
}

/** The shield of a tank as it was while it was up: what it looked like, for when it comes down. */
type ShieldKind = Pick<TankState, "shield" | "shieldMax" | "deflects" | "repels" | "laserproof">;

/** When the shield of a tank went up and came down, on the clock of the field. */
export interface ShieldLife {
  up: number;
  down: number | null;
  was: ShieldKind;
}

export interface ShieldLives {
  /** The seed of the round that is followed: a new one is a new round. */
  seed: number | null;
  /** When the shields were last looked at. */
  at: number;
  tanks: Map<number, ShieldLife>;
}

export const newShieldLives = (): ShieldLives => ({ seed: null, at: -Infinity, tanks: new Map() });

/** How long the field may not have been drawn before what changed meanwhile is taken as done long ago. */
const UNSEEN = 1000;

/**
 * Follows the shields of the tanks from one frame to the next: when each went up, and when it came down, with what it
 * was, as a shield that is used up is gone from the tank with its kind. A shield that was up or down before the field
 * was seen, or while its tab was hidden, does not grow or burst. The lives are changed.
 */
export function followLives(lives: ShieldLives, tanks: readonly TankState[], seed: number, now: number) {
  if (lives.seed !== seed) lives.tanks.clear();
  const fresh = lives.seed !== seed || now - lives.at > UNSEEN;
  [lives.seed, lives.at] = [seed, now];
  for (const tank of tanks) {
    const life = lives.tanks.get(tank.id);
    if (tank.energy <= 0) {
      // A tank that is destroyed is drawn as its wreck
      lives.tanks.delete(tank.id);
    } else if (tank.shield > 0) {
      const was = {
        shield: tank.shield,
        shieldMax: tank.shieldMax,
        deflects: tank.deflects,
        repels: tank.repels,
        laserproof: tank.laserproof
      };
      if (!life || life.down !== null) lives.tanks.set(tank.id, { up: fresh ? -Infinity : now, down: null, was });
      else life.was = was;
    } else if (life && life.down === null) {
      life.down = fresh ? -Infinity : now;
    }
  }
  for (const [id, life] of lives.tanks) if (life.down !== null && now - life.down >= FALL_TIME) lives.tanks.delete(id);
}

/**
 * The shield of a tank to draw now, with how far it has gone up and come down: the tank as it is, or with the shield
 * it had while that bursts. None for a tank with no shield.
 */
export function lifeOf(lives: ShieldLives, tank: TankState, now: number) {
  const life = lives.tanks.get(tank.id);
  if (tank.shield > 0) return { tank, grow: life ? Math.min(1, (now - life.up) / GROW_TIME) : 1, fall: 0 };
  if (!life || life.down === null) return null;
  return { tank: { ...tank, ...life.was }, grow: 1, fall: Math.max(0, (now - life.down) / FALL_TIME) };
}
