/**
 * The lights of the lit field (issue 529): how bright each fire is now and how far it is seen. What burns, for how long
 * and when a flash may come are the rules of the web game (landGlow.ts, blasts.ts, nukeFlash.ts); only how strong the
 * light of it is on this field is told here.
 */
import type { ExplosionScale } from "../../shared/protocol";
import { ballTime, blastKind, Explosion, hash } from "../components/blasts";
import { WISP_LINGER } from "../components/fire";
import type { GlowLight } from "../components/landGlow";
import { Flash, flashLevel, SOFT_FLASH } from "../components/nukeFlash";
import { linearPart, Triple } from "./palette";

/** So many lights the programs of the graphics chip count at most. */
export const MOST_LIGHTS = 8;

export interface Light {
  x: number;
  y: number;
  /** How far it reaches, in pixels of the field. */
  reach: number;
  strength: number;
  color: Triple;
}

/** A nuke as it is drawn: a ball of fire that is a solid in space. The times are in seconds. */
export interface Fireball {
  x: number;
  y: number;
  radius: number;
  age: number;
  /** From the flash to the last smoke. */
  life: number;
  /** The same on every screen, so that the ball is. */
  seed: number;
}

/** The explosions that are drawn with light: the nukes, and the last ball of a Funky Bomb, which is as theirs. */
export const isLit = (explosion: Explosion, scale: ExplosionScale) => blastKind(explosion, scale) === "nuke";

export function fireballs(explosions: readonly Explosion[], scale: ExplosionScale, now: number): Fireball[] {
  return explosions
    .filter((explosion) => isLit(explosion, scale) && explosion.at <= now)
    .map((explosion) => ({
      x: explosion.x,
      y: explosion.y,
      radius: explosion.radius,
      age: (now - explosion.at) / 1000,
      life: (ballTime(explosion, scale) + WISP_LINGER) / 1000,
      seed: hash(Math.round(explosion.x), Math.round(explosion.y), Math.round(explosion.radius)) * 10
    }))
    .filter((ball) => ball.age < ball.life);
}

const FIRE: Triple = [1, linearPart(0.45), linearPart(0.14)];

/** How bright a ball of fire is to what is around it after its flash: for as long as it burns. */
export const burning = ({ age, life }: Pick<Fireball, "age" | "life">) =>
  4.2 * Math.exp((-age * 3.4) / life) * Math.max(0, 1 - age / life);

/** How bright the flash is now, from 0 to 1: one pulse for all the nukes that go off together, as in the canvas. */
export const flashNow = (flash: Flash | null, now: number, soft: boolean) =>
  flash ? flashLevel(now - flash.at) * flash.strength * (soft ? SOFT_FLASH : 1) : 0;

/** The lights on the field now, the brightest first: the nukes, and the other fires as the canvas knows them. */
export function lightsOf(balls: readonly Fireball[], others: readonly GlowLight[], flash: number, soft: boolean) {
  const lights: Light[] = balls.map((ball) => {
    const flicker = soft ? 1 : 0.88 + 0.12 * Math.sin(ball.age * 37) * Math.sin(ball.age * 23);
    return {
      x: ball.x,
      y: ball.y,
      reach: ball.radius * 4.2 + 160,
      strength: (9 * flash + burning(ball)) * flicker,
      color: FIRE
    };
  });
  for (const { x, y, wide, ys, reach, level, color } of others)
    lights.push({
      // A line of fire shines from its middle
      x: x + wide / 2,
      y: ys ? ys[ys.length >> 1] : y,
      reach: reach * 2 + wide / 2 + 60,
      strength: level * 3,
      color: color.map((part) => linearPart(part / 255)) as Triple
    });
  return lights
    .filter(({ y, strength }) => Number.isFinite(y) && strength > 0.01)
    .sort((a, b) => b.strength * b.reach - a.strength * a.reach)
    .slice(0, MOST_LIGHTS);
}
