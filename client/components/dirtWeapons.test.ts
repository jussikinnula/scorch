import { describe, expect, it } from "vitest";

import type { FieldState } from "../../shared/protocol";
import { groundAt } from "../../shared/sim/terrain";
import type { Explosion } from "./blasts";
import { dustPuffs, flyingDirt, followDirt } from "./dirtSpray";
import {
  BALL_LOOKS,
  DIGGER_LOOKS,
  DIRT_LOOK,
  dirtOfWeapon,
  DISRUPTER_LOOKS,
  drawnAsDirt,
  Fall,
  followHoles,
  followPulses,
  Hole,
  HOLE_REACH,
  outOfGround,
  PULSE,
  shakeOf
} from "./dirtWeapons";
import { showsExplosion } from "./Field";

/** A field 1280 wide with flat ground from y 500 down, and a slope rising to the right from x 900. */
function makeField(): Pick<FieldState, "terrain" | "height" | "width" | "scenery"> {
  const terrain = Array.from({ length: 1280 }, (_, x) => [x < 900 ? 500 : 500 - (x - 900) / 2, 720]);
  return { terrain, height: 720, width: 1280, scenery: { sky: "plain", ground: "earth", seed: 3, form: "classic" } };
}
const at = 1000;
const explosion = (weapon: string, radius = 4, x = 400): Explosion & { dirt?: boolean } => ({
  x,
  y: 500,
  radius,
  weapon,
  at
});
const looks = { digger: 1, disrupter: 1, ball: 1 };
const now = { digger: 0, disrupter: 0, ball: 0 };

describe("the dirt weapons (issues 456 to 458)", () => {
  it("offers the look as it was first in each group, and the game draws a look of each", () => {
    for (const list of [DIGGER_LOOKS, DISRUPTER_LOOKS, BALL_LOOKS]) {
      expect(list[0]).toEqual({ name: "0 · Now", look: null });
      expect(list.length).toBeGreaterThanOrEqual(3);
    }
    expect(DIGGER_LOOKS[DIRT_LOOK.digger].look).not.toBeNull();
    expect(DISRUPTER_LOOKS[DIRT_LOOK.disrupter].look).not.toBeNull();
    expect(BALL_LOOKS[DIRT_LOOK.ball].look).not.toBeNull();
  });

  /** The dust of a digger or a sandhog that went in at an explosion, once dirt has fallen over it at a time. */
  const dustOf = (one: Explosion & { dirt?: boolean }, field = makeField(), when = at + 500) => {
    const made = dirtOfWeapon(one, field, looks);
    return followHoles([made.hole!], [{ at: when, columns: [one.x + 30, one.x + 31] }], field).sources;
  };

  it("draws a digger and a sandhog as the dust of the dirt that falls over their tunnels, when it falls, not as a ball", () => {
    const field = makeField();
    for (const weapon of ["heavy-digger", "sandhog"]) {
      const one = explosion(weapon, 2);
      const made = dirtOfWeapon(one, field, looks);
      expect(one.dirt).toBe(true);
      expect(made.pulse).toBeNull();
      // Nothing when it digs
      expect(made.sources).toEqual([]);
      expect(made.hole).toMatchObject({ x: one.x, y: one.y, weapon });
      // Nor when dirt falls elsewhere, or fell before it came
      const far: Fall = { at: at + 500, columns: [one.x + HOLE_REACH + 1] };
      const before: Fall = { at: at - 1, columns: [one.x] };
      expect(followHoles([made.hole!], [far, before], field)).toEqual({ holes: [made.hole], sources: [] });
      // But when it falls over its tunnels, from then on, along where it fell, and the hole is done
      const columns = [...Array.from({ length: 81 }, (_, i) => one.x - 40 + i), one.x + 150, one.x + 151, one.x + 400];
      const opened = followHoles([made.hole!], [{ at: at + 500, columns }], field);
      expect(opened.holes).toEqual([]);
      const xs = opened.sources.map(({ spray }) => spray.x);
      // Two puffs over the 81 columns, one over the two, none over the column too far away
      expect(xs).toEqual([one.x - 20, one.x + 20, one.x + 150.5]);
      expect(Math.min(...opened.sources.map(({ start }) => start))).toBe(at + 500);
      for (const { spray, start } of opened.sources) {
        // Up out of flat ground, from its top
        expect(spray.direction).toBeCloseTo(-Math.PI / 2, 5);
        expect(spray.y).toBe(500);
        expect(start).toBeGreaterThanOrEqual(at + 500);
        expect(start).toBeLessThanOrEqual(at + 600);
      }
      const pieces = flyingDirt(opened.sources[0].spray, 0.2, 1, () => false, new Map());
      for (const piece of pieces) expect(piece.y).toBeLessThan(500);
    }
  });

  it("raises the dust of a fall over several tunnels once, and not too much of it over a wide fall", () => {
    const field = makeField();
    const holes = [explosion("digger", 4, 400), explosion("baby-digger", 4, 450)].map(
      (one) => dirtOfWeapon(one, field, looks).hole!
    );
    const columns = Array.from({ length: 81 }, (_, i) => 380 + i);
    const both = followHoles(holes, [{ at: at + 300, columns }], field);
    expect(both.holes).toEqual([]);
    expect(both.sources).toHaveLength(
      followHoles(holes.slice(0, 1), [{ at: at + 300, columns }], field).sources.length
    );
    const wide = followHoles(
      holes.slice(0, 1),
      [{ at: at + 300, columns: Array.from({ length: 641 }, (_, i) => 80 + i) }],
      field
    );
    expect(wide.sources.length).toBeLessThanOrEqual(16);
    expect(wide.sources.length).toBeGreaterThan(10);
  });

  it("raises the dust from the ground as it is after the dirt fell", () => {
    const field = makeField();
    const one = explosion("digger");
    const made = dirtOfWeapon(one, field, looks);
    field.terrain[one.x] = [540, 720];
    const [first] = followHoles([made.hole!], [{ at: at + 300, columns: [one.x] }], field).sources;
    expect(first.spray.y).toBe(540);
    // Also when the field that is drawn is still as it was before the fall, and the fall tells how it is after
    const after = field.terrain.map((column) => column);
    after[one.x] = [560, 720];
    const told = followHoles(
      [dirtOfWeapon(explosion("digger"), field, looks).hole!],
      [{ at: at + 300, columns: [one.x], terrain: after }],
      field
    );
    expect(told.sources[0].spray.y).toBe(560);
  });

  it("draws the charges of a sandhog as before: only where it goes in is its hole", () => {
    const field = makeField();
    const charge = explosion("sandhog", 24);
    expect(dirtOfWeapon(charge, field, looks)).toEqual({ sources: [], pulse: null });
    expect("dirt" in charge).toBe(false);
    expect(drawnAsDirt("sandhog", looks)).toBe(false);
  });

  it("raises more dust for a Heavy Digger than for a Baby Digger", () => {
    const size = (weapon: string) => dustOf(explosion(weapon))[0].spray.size;
    expect(size("heavy-digger")).toBeGreaterThan(size("digger"));
    expect(size("digger")).toBeGreaterThan(size("baby-digger"));
  });

  it("leans the dust of a digger out of a slope, from the ground every screen is told", () => {
    const field = makeField();
    // The ground rises to the right: out of it is up and to the left
    expect(outOfGround(field, 1000)).toBeLessThan(-Math.PI / 2);
    expect(outOfGround(field, 400)).toBeCloseTo(-Math.PI / 2, 5);
  });

  it("keeps the ball of a digger and of the Disrupter with the look as it was", () => {
    const field = makeField();
    for (const weapon of ["digger", "earth-disrupter", "sandhog"]) {
      const one = explosion(weapon, 2);
      expect(dirtOfWeapon(one, field, now)).toEqual({ sources: [], pulse: null });
      expect("dirt" in one).toBe(false);
      expect(drawnAsDirt(weapon, now)).toBe(false);
      expect(drawnAsDirt(weapon, looks)).toBe(weapon !== "sandhog");
    }
  });

  it("leaves the ball of a dirt weapon to the terrain: it comes at once and as large, only what flies around it is new", () => {
    const field = makeField();
    for (const weapon of ["dirt-clod", "dirt-ball", "ton-of-dirt"]) {
      const one = explosion(weapon, 40);
      const made = dirtOfWeapon(one, field, looks);
      // No ball of an explosion is drawn for it, now as before, and the dirt is not marked as drawn by the splash
      expect(showsExplosion(weapon)).toBe(false);
      expect(drawnAsDirt(weapon, looks)).toBe(false);
      expect("dirt" in one).toBe(false);
      expect(made.sources).toHaveLength(1);
      const [{ spray, start }] = made.sources;
      // From the edge of the ball, at once
      expect(start).toBe(at);
      expect(spray.lag ?? 0).toBe(0);
      expect(spray.rim).toBeGreaterThan(0.8);
      expect(spray.size).toBe(one.radius);
      expect(dirtOfWeapon(explosion(weapon, 40), field, now).sources).toEqual([]);
    }
    // A Ton of Dirt throws more than a Dirt Clod
    const of = (radius: number) => dirtOfWeapon(explosion("ton-of-dirt", radius), field, looks).sources[0].spray;
    expect(of(70).strength * of(70).size).toBeGreaterThan(of(20).strength * of(20).size);
  });

  it("changes nothing of the field it is drawn from", () => {
    const field = makeField();
    const before = structuredClone(field);
    for (const weapon of ["heavy-digger", "earth-disrupter", "ton-of-dirt"]) {
      const made = dirtOfWeapon(explosion(weapon, 60), field, looks);
      if (made.pulse) followPulses([made.pulse], field, at + 5000);
    }
    expect(field).toEqual(before);
  });

  it("runs the pulse of the Disrupter out to both ends of the field, raising dust from the ground as it is then", () => {
    const field = makeField();
    const one = explosion("earth-disrupter", 16, 400);
    const made = dirtOfWeapon(one, field, looks);
    expect(one.dirt).toBe(true);
    expect(made.pulse).not.toBeNull();
    // Not yet anywhere a moment after it lands
    const early = followPulses([made.pulse!], field, at + 10);
    expect(early.raised).toHaveLength(0);
    // The dirt that hung has come down by the time the pulse gets there: the dust is where the ground is then
    field.terrain[400 + PULSE.step] = [560, 720];
    const later = followPulses(early.pulses, field, at + 2000);
    const xs = later.raised.map(({ spray }) => spray.x).sort((a, b) => a - b);
    expect(xs[0]).toBeLessThan(PULSE.step);
    expect(xs[xs.length - 1]).toBeGreaterThan(field.width - PULSE.step);
    expect(later.raised.length).toBeLessThan(field.width / PULSE.step + 1);
    const there = later.raised.find(({ spray }) => spray.x === 400 + PULSE.step)!;
    expect(there.spray.y).toBe(560);
    for (const { spray, start } of later.raised) {
      expect(spray.y).toBe(groundAt(field.terrain, spray.x, field.height));
      // Each when the pulse reaches it
      expect(start).toBeCloseTo(at + (Math.abs(spray.x - 400) / PULSE.speed) * 1000, 5);
    }
    // Raised once, and let go of when it is over
    expect(followPulses(later.pulses, field, at + 2100).raised).toHaveLength(0);
    expect(followPulses(later.pulses, field, at + 10000).pulses).toHaveLength(0);
  });

  it("shudders the field for a moment with the look that has it, and never with less motion asked for", () => {
    const field = makeField();
    const shaking = DISRUPTER_LOOKS.findIndex(({ look }) => look?.shake);
    const pulse = dirtOfWeapon(explosion("earth-disrupter", 16), field, { ...looks, disrupter: shaking }).pulse!;
    const moved = [20, 40, 60, 80, 100].map((time) => shakeOf([pulse], at + time, false));
    expect(moved.some((offset) => offset !== 0)).toBe(true);
    for (const offset of moved) expect(Math.abs(offset)).toBeLessThanOrEqual(PULSE.shudder);
    for (const time of [0, 20, 40, 60, 80, 100, 300]) expect(shakeOf([pulse], at + time, true)).toBe(0);
    expect(shakeOf([pulse], at + PULSE.shake + 1, false)).toBe(0);
    const calm = dirtOfWeapon(explosion("earth-disrupter", 16), field, { ...looks, disrupter: 1 }).pulse!;
    expect(calm.look.shake).toBe(false);
    expect(shakeOf([calm], at + 40, false)).toBe(0);
  });

  it("throws no dirt and fewer, still puffs with less motion asked for", () => {
    const field = makeField();
    const sprays = [
      ...dustOf(explosion("heavy-digger")),
      ...["ton-of-dirt", "earth-disrupter"].flatMap(
        (weapon) => dirtOfWeapon(explosion(weapon, 60), field, looks).sources
      )
    ];
    expect(sprays.length).toBeGreaterThan(2);
    {
      for (const { spray } of sprays) {
        expect(flyingDirt(spray, 0.3, 1, () => false, new Map(), { soft: true })).toEqual([]);
        const soft = dustPuffs(spray, 0.5, 0, 1, true);
        expect(soft.length).toBeLessThanOrEqual(dustPuffs(spray, 0.5, 0, 1, false).length);
      }
    }
  });

  it("is followed with the dust of the riot bombs, and the same on every screen", () => {
    const field = makeField();
    const explosions = [explosion("digger"), explosion("dirt-ball", 35, 700)];
    const follow = (look: typeof looks) => {
      const holes: Hole[] = [];
      const followed = followDirt([], new WeakSet(), structuredClone(explosions), "normal", { blown: 0 }, at, (one) => {
        const made = dirtOfWeapon(one, field, look);
        if (made.hole) holes.push(made.hole);
        return made.sources;
      });
      return [...followed, ...followHoles(holes, [{ at: at + 200, columns: [400] }], field).sources];
    };
    const a = follow(looks);
    expect(a.map(({ spray }) => spray)).toEqual(follow(looks).map(({ spray }) => spray));
    expect(a.length).toBeGreaterThan(1);
    expect(follow(now)).toEqual([]);
  });
});
