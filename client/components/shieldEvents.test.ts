import { describe, expect, it } from "vitest";

import { ShotState, TankState } from "../../shared/protocol";
import { SHIELD_RADIUS } from "../../shared/sim/field";
import { FALL_TIME, GROW_TIME } from "./shieldBubble";
import { eventsOn, followLives, followShields, lifeOf, newShieldFollow, newShieldLives } from "./shieldEvents";

const tank = (id: number, x: number, more: Partial<TankState> = {}) =>
  ({ id, x, y: 300, energy: 100, shield: 50, deflects: false, repels: false, laserproof: false, ...more }) as TankState;
const shot = (id: number, x: number, y: number, owner = 9) =>
  ({ id, x, y, owner, weapon: "missile" }) as unknown as ShotState;

/** Tells the projectiles one after another, 50 ms apart, as the field gets them. */
function follow(
  tanks: TankState[],
  tellings: ShotState[][],
  explosions: { x: number; y: number; radius: number; at: number }[] = []
) {
  const followed = newShieldFollow();
  const action = { shots: [] as ShotState[], at: 0, explosions };
  let events = followShields(followed, action, tanks, 0);
  tellings.forEach((shots, place) => {
    action.shots = shots;
    action.at = (place + 1) * 50;
    events = followShields(followed, action, tanks, action.at);
  });
  return events;
}

describe("what is seen on the shields", () => {
  it("sees a hit where an explosion reaches into a shield", () => {
    const events = follow([tank(1, 200), tank(2, 600)], [], [{ x: 250, y: 300, radius: 30, at: 0 }]);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ id: 1, kind: "hit", y: 300 });
    expect(events[0].x).toBeCloseTo(200 + SHIELD_RADIUS);
  });

  it("sees a projectile thrown back by a Force Shield, and the dent at its deepest as it turns", () => {
    const events = follow(
      [tank(1, 200, { deflects: true })],
      [[shot(5, 290, 260)], [shot(5, 240, 290)], [shot(5, 290, 270)]]
    );
    expect(events).toMatchObject([{ id: 1, kind: "bounce", at: 150 }]);
    const { bounce } = eventsOn(events, 1, { x: 200, y: 300 }, 150);
    expect(bounce?.age).toBeGreaterThan(0);
    expect(bounce?.angle).toBeCloseTo(Math.atan2(-10, 40));
  });

  it("sees no bounce in a projectile that only arcs over", () => {
    const events = follow(
      [tank(1, 200, { deflects: true })],
      [[shot(5, 120, 240)], [shot(5, 200, 220)], [shot(5, 280, 240)]]
    );
    expect(events).toEqual([]);
  });

  it("sees a hit where a projectile flew into a plain shield and is gone with no explosion", () => {
    const events = follow([tank(1, 200)], [[shot(5, 280, 300)], [shot(5, 240, 300)], []]);
    expect(events).toMatchObject([{ id: 1, kind: "hit", at: 150 }]);
    expect(events[0].x).toBeCloseTo(200 + SHIELD_RADIUS);
  });

  it("does not take a projectile leaving the shield of its own tank for a hit", () => {
    const events = follow([tank(1, 200)], [[shot(5, 200, 300, 1)], [shot(5, 210, 290, 1)], []]);
    expect(events).toEqual([]);
  });
});

describe("a shield going up and coming down", () => {
  it("grows as it goes up, and bursts with what it was as it comes down", () => {
    const lives = newShieldLives();
    const bare = tank(1, 200, { shield: 0, shieldMax: 0 });
    followLives(lives, [bare], 7, 0);
    expect(lifeOf(lives, bare, 0)).toBeNull();
    const force = tank(1, 200, { shield: 150, shieldMax: 150, deflects: true });
    followLives(lives, [force], 7, 16);
    expect(lifeOf(lives, force, 16 + GROW_TIME / 2)).toMatchObject({ grow: 0.5, fall: 0 });
    followLives(lives, [force], 7, 16 + GROW_TIME);
    expect(lifeOf(lives, force, 16 + GROW_TIME)?.grow).toBe(1);
    // Used up: the tank has no shield left, nor its kind, but the bubble that bursts is still that of a Force Shield
    const used = tank(1, 200, { shield: 0, shieldMax: 0 });
    followLives(lives, [used], 7, 1500);
    const life = lifeOf(lives, used, 1500 + FALL_TIME / 4);
    expect(life).toMatchObject({ grow: 1, fall: 0.25, tank: { shield: 150, shieldMax: 150, deflects: true, x: 200 } });
    followLives(lives, [used], 7, 1500 + FALL_TIME);
    expect(lifeOf(lives, used, 1500 + FALL_TIME)).toBeNull();
  });

  it("does not grow a shield that was up before the field was seen, nor in a new round", () => {
    const lives = newShieldLives();
    const shielded = tank(1, 200);
    followLives(lives, [shielded], 7, 5000);
    expect(lifeOf(lives, shielded, 5000)?.grow).toBe(1);
    // A new round with its shield up from the start
    followLives(lives, [shielded], 8, 5016);
    expect(lifeOf(lives, shielded, 5016)?.grow).toBe(1);
  });

  it("does not burst the shield of a tank that is destroyed: its wreck is drawn", () => {
    const lives = newShieldLives();
    followLives(lives, [tank(1, 200)], 7, 0);
    const wreck = tank(1, 200, { energy: 0, shield: 0, shieldMax: 0 });
    followLives(lives, [wreck], 7, 16);
    expect(lifeOf(lives, wreck, 16)).toBeNull();
  });
});
