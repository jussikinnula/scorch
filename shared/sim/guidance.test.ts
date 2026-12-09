// @vitest-environment node
import { describe, expect, it } from "vitest";

import { FieldState, TankState } from "../protocol";
import { findWeapon } from "../weapons";
import { ballisticPower } from "./ballistic";
import { FIELD_HEIGHT, FIELD_WIDTH, TANK_HEIGHT } from "./field";
import { canGuide, Guide, HEAT_RANGE, launch, Shot, ShotEvent, stepShots } from "./shots";
import { fill } from "./terrain";

/** A field of level ground at the given y, with the given tanks on it. */
const flatField = (ground: number, tanks: Partial<TankState>[] = []): FieldState => ({
  width: FIELD_WIDTH,
  height: FIELD_HEIGHT,
  terrain: Array.from({ length: FIELD_WIDTH }, () => [ground, FIELD_HEIGHT]),
  tanks: tanks.map((tank, id) => ({
    id,
    x: 100,
    y: ground,
    angle: 45,
    power: 500,
    energy: 100,
    shield: 0,
    shieldMax: 0,
    ...tank
  })),
  wind: 0,
  walls: "none"
});

/** Flies a projectile until it and what it does are over: where it went, and what happened. */
const fly = (field: FieldState, shot: Shot) => {
  let shots = [shot];
  const path: { x: number; y: number; guide?: Guide }[] = [];
  const events: ShotEvent[] = [];
  for (let steps = 0; shots.length > 0 && steps < 10000; steps++) {
    const result = stepShots(field, shots);
    events.push(...result.events);
    shots = result.shots;
    const exploded = events.some(({ event }) => event === "explode");
    if (shots[0] && !exploded) path.push({ x: shots[0].x, y: shots[0].y, guide: shots[0].guide });
  }
  const explosion = events.find((event) => event.event === "explode") as Extract<ShotEvent, { event: "explode" }>;
  return { path, events, explosion };
};

/** A Baby Missile of player 0 that is let fall from a point. */
const dropped = (x: number, y: number, guide?: Guide, speed = { vx: 0, vy: 0 }): Shot => ({
  id: 1,
  owner: 0,
  weapon: "baby-missile",
  x,
  y,
  ...speed,
  ...(guide ? { guide } : {})
});

describe("Heat Guidance", () => {
  // Ann (0) fires; Bob (1) stands at 700 on level ground at 600
  const field = () => flatField(600, [{ x: 100 }, { x: 700 }]);

  it("sends a projectile that comes near a tank of another player straight to it", () => {
    const free = fly(field(), dropped(620, 300));
    expect(free.explosion.x).toBe(620);
    const guided = fly(field(), dropped(620, 300, { kind: "heat" }));
    expect(Math.abs(guided.explosion.x - 700)).toBeLessThanOrEqual(14);
    expect(guided.events).toContainEqual(expect.objectContaining({ event: "damage", id: 1 }));
    // It turned where it came near enough, and flew on to the tank in a straight line
    const turn = guided.path.findIndex((point) => point.guide?.target === 1);
    const at = guided.path[turn - 1];
    expect(Math.hypot(at.x - 700, at.y - (600 - TANK_HEIGHT / 2))).toBeLessThanOrEqual(HEAT_RANGE + 10);
    expect(Math.hypot(at.x - 700, at.y - (600 - TANK_HEIGHT / 2))).toBeGreaterThan(HEAT_RANGE - 20);
  });

  it("does not find a tank further away, nor the tank of the player who fired it", () => {
    expect(fly(field(), dropped(560, 300, { kind: "heat" })).explosion.x).toBe(560);
    const own = flatField(600, [{ x: 700 }, { x: 100 }]);
    expect(fly(own, dropped(620, 300, { kind: "heat" })).explosion.x).toBe(620);
  });
});

describe("Horz Guidance", () => {
  it("sends a projectile level with its target sideways to it, the way to the target", () => {
    const field = () => flatField(600, [{ x: 100 }, { x: 900 }, { x: 1200 }]);
    // Let fall at 300, far to the left of Bob
    const free = fly(field(), dropped(300, 200));
    expect(free.explosion.x).toBe(300);
    const guided = fly(field(), dropped(300, 200, { kind: "horizontal", target: 1 }));
    expect(Math.abs(guided.explosion.x - 900)).toBeLessThanOrEqual(14);
    // From where it turned it went level, at the height of the middle of the tank
    const level = guided.path.filter((point) => point.guide?.speed !== undefined);
    expect(level.length).toBeGreaterThan(5);
    for (const point of level) expect(Math.abs(point.y - (600 - TANK_HEIGHT / 2))).toBeLessThan(TANK_HEIGHT / 2);
    // One that is past its target comes back to it: let fall at 1250, to the right of Cid (2) at 1200
    const back = fly(field(), dropped(1250, 200, { kind: "horizontal", target: 2 }));
    expect(Math.abs(back.explosion.x - 1200)).toBeLessThanOrEqual(14);
    expect(back.events).toContainEqual(expect.objectContaining({ event: "damage", id: 2 }));
  });
});

describe("Vert Guidance", () => {
  it("sends a projectile that is over its target straight down to it", () => {
    const field = () => flatField(600, [{ x: 100 }, { x: 500 }]);
    const speed = { vx: 300, vy: 0 };
    const free = fly(field(), dropped(100, 100, undefined, speed));
    expect(free.explosion.x).toBeGreaterThan(600);
    const guided = fly(field(), dropped(100, 100, { kind: "vertical", target: 1 }, speed));
    expect(Math.abs(guided.explosion.x - 500)).toBeLessThanOrEqual(1);
    expect(guided.events).toContainEqual(expect.objectContaining({ event: "damage", id: 1 }));
  });

  it("does not send up one that passes under its target", () => {
    // Bob floats high above the ground: what flies under him flies on
    const field = () => flatField(600, [{ x: 100 }, { x: 500, y: 200 }]);
    const speed = { vx: 300, vy: 0 };
    const guided = fly(field(), dropped(100, 400, { kind: "vertical", target: 1 }, speed));
    expect(guided.explosion.x).toBe(fly(field(), dropped(100, 400, undefined, speed)).explosion.x);
  });
});

describe("the Lazy Boy", () => {
  it("flies straight to its target, and over a hill that is in the way", () => {
    const field = flatField(600, [{ x: 100 }, { x: 900 }]);
    // A hill between the tanks, up to 300
    for (let x = 500; x < 560; x++) field.terrain[x] = [300, FIELD_HEIGHT];
    const shot = { ...launch(field.tanks[0], 1, "baby-missile"), guide: { kind: "lazy", target: 1 } as Guide };
    const { path, explosion, events } = fly(field, shot);
    expect(Math.abs(explosion.x - 900)).toBeLessThanOrEqual(14);
    expect(events).toContainEqual(expect.objectContaining({ event: "damage", id: 1 }));
    // It went up the side of the hill and over its top, and never through it
    expect(Math.min(...path.map((point) => point.y))).toBeLessThanOrEqual(300);
    expect(Math.min(...path.map((point) => point.y))).toBeGreaterThan(280);
  });

  it("explodes on another tank in its way", () => {
    const field = flatField(600, [{ x: 100 }, { x: 900 }, { x: 500 }]);
    const shot = { ...dropped(150, 594), guide: { kind: "lazy", target: 1 } as Guide };
    const { explosion, events } = fly(field, shot);
    expect(Math.abs(explosion.x - 500)).toBeLessThanOrEqual(14);
    expect(events).toContainEqual(expect.objectContaining({ event: "damage", id: 2 }));
  });

  it("flies on as any other projectile when its target is gone", () => {
    const field = flatField(600, [{ x: 100 }, { x: 900, energy: 0 }]);
    const guided = fly(field, dropped(300, 200, { kind: "lazy", target: 1 }));
    expect(guided.explosion.x).toBe(300);
  });

  it("loses its guidance when a shield throws it back", () => {
    const field = flatField(600, [{ x: 100 }, { x: 900, shield: 150, shieldMax: 150, deflects: true }]);
    const { path } = fly(field, { ...dropped(700, 594), guide: { kind: "lazy", target: 1 } });
    const thrown = path.findIndex((point, i) => i > 0 && point.x < path[i - 1].x);
    expect(thrown).toBeGreaterThan(0);
    expect(path[thrown].guide).toBeUndefined();
  });
});

describe("a point of the field as the target", () => {
  // Ann (0) fires from 100; Bob (1) stands far away at 1200, on level ground at 600
  const field = () => flatField(600, [{ x: 100 }, { x: 1200 }]);
  const explosions = (events: ShotEvent[]) => events.filter(({ event }) => event === "explode");

  it("makes a Lazy Boy explode exactly at the point, also in the air", () => {
    const shot = { ...launch(field().tanks[0], 1, "baby-missile"), guide: { kind: "lazy", point: { x: 640, y: 200 } } };
    const { explosion, events } = fly(field(), shot as Shot);
    expect(explosion).toMatchObject({ x: 640, y: 200 });
    expect(explosions(events)).toHaveLength(1);
  });

  it("takes a Lazy Boy over a hill that is in the way of the point", () => {
    const hilly = field();
    for (let x = 500; x < 560; x++) hilly.terrain[x] = [300, FIELD_HEIGHT];
    const shot = { ...launch(hilly.tanks[0], 1, "baby-missile"), guide: { kind: "lazy", point: { x: 800, y: 500 } } };
    const { path, explosion } = fly(hilly, shot as Shot);
    expect(explosion).toMatchObject({ x: 800, y: 500 });
    expect(Math.min(...path.map((point) => point.y))).toBeLessThanOrEqual(300);
  });

  it("makes a Lazy Boy go off on the ground over a point that is under it", () => {
    const { explosion } = fly(field(), { ...dropped(300, 400), guide: { kind: "lazy", point: { x: 700, y: 680 } } });
    // It comes along the ground, and digs in when the point is nearly straight under it
    expect(Math.abs(explosion.x - 700)).toBeLessThanOrEqual(14);
    expect(Math.abs(explosion.y - 600)).toBeLessThanOrEqual(2);
  });

  it("sends a projectile with Horz Guidance level to the point from its height, and it goes off there", () => {
    const guided = fly(field(), dropped(300, 100, { kind: "horizontal", point: { x: 800, y: 350 } }));
    expect(guided.explosion).toMatchObject({ x: 800, y: 350 });
    const level = guided.path.filter((point) => point.guide?.speed !== undefined);
    expect(level.length).toBeGreaterThan(5);
    for (const point of level) expect(Math.abs(point.y - 350)).toBeLessThan(TANK_HEIGHT / 2);
  });

  it("sends a projectile with Vert Guidance straight down to the point from over it, and not up to it", () => {
    const speed = { vx: 300, vy: 0 };
    const guided = fly(field(), dropped(100, 100, { kind: "vertical", point: { x: 500, y: 400 } }, speed));
    expect(guided.explosion).toMatchObject({ x: 500, y: 400 });
    // One that passes under the point flies on
    const under = fly(field(), dropped(100, 450, { kind: "vertical", point: { x: 500, y: 400 } }, speed));
    expect(under.explosion.x).toBe(fly(field(), dropped(100, 450, undefined, speed)).explosion.x);
  });

  it("lets go of what works on the ground at a point in the air: it comes down from there", () => {
    const roller = { ...dropped(300, 300), weapon: "roller", guide: { kind: "lazy", point: { x: 640, y: 200 } } };
    const { path, events } = fly(field(), roller as Shot);
    const there = path.findIndex((point) => point.x === 640 && point.y === 200);
    expect(there).toBeGreaterThan(0);
    expect(path[there].guide).toBeUndefined();
    // It went off on the ground, not in the air
    for (const explosion of explosions(events)) expect((explosion as { y: number }).y).toBeGreaterThan(550);
    expect(path.some((point) => point.y > 590)).toBe(true);
  });

  it("steers to the point even when every other tank is gone, and the same way every time", () => {
    const alone = () => flatField(600, [{ x: 100 }, { x: 1200, energy: 0 }]);
    const shot = (): Shot => ({ ...dropped(300, 400), guide: { kind: "lazy", point: { x: 900, y: 250 } } });
    const first = fly(alone(), shot());
    expect(first.explosion).toMatchObject({ x: 900, y: 250 });
    expect(fly(alone(), shot())).toEqual(first);
  });

  it("is what Ballistic Guidance chooses the power for", () => {
    const aimed = flatField(600, [{ x: 200, angle: 45 }, { x: 1200 }]);
    const point = { x: 800, y: 594 };
    const power = ballisticPower(aimed, aimed.tanks[0], point);
    expect(power).not.toBeNull();
    const { explosion } = fly(aimed, launch({ ...aimed.tanks[0], power: power! }, 1, "baby-missile"));
    expect(Math.abs(explosion.x - 800)).toBeLessThanOrEqual(14);
    // A point that no power reaches at this angle
    expect(ballisticPower(aimed, { ...aimed.tanks[0], angle: 89 }, point)).toBeNull();
  });
});

describe("the weapons a guidance system steers", () => {
  it("are not those that are not thrown or split, as in the original", () => {
    const steered = (id: string) => canGuide(findWeapon(id)!);
    expect(["mirv", "deaths-head", "riot-charge", "riot-blast", "plasma-blast", "laser"].map(steered)).toEqual(
      Array(6).fill(false)
    );
    expect(["baby-missile", "nuke", "funky-bomb", "roller", "napalm", "dirt-ball", "digger"].map(steered)).toEqual(
      Array(7).fill(true)
    );
  });
});

describe("Ballistic Guidance", () => {
  it("chooses the power that hits the target at the angle of the turret, also against the wind", () => {
    for (const wind of [0, -150, 150]) {
      const field = { ...flatField(600, [{ x: 200, angle: 45 }, { x: 900 }]), wind };
      const power = ballisticPower(field, field.tanks[0], field.tanks[1]);
      expect(power).not.toBeNull();
      const { explosion, events } = fly(field, launch({ ...field.tanks[0], power: power! }, 1, "baby-missile"));
      expect(Math.abs(explosion.x - 900)).toBeLessThanOrEqual(14);
      expect(events).toContainEqual(expect.objectContaining({ event: "damage", id: 1 }));
    }
  });

  it("counts with the gravity of the field", () => {
    const usual = flatField(600, [{ x: 200, angle: 45 }, { x: 600 }]);
    const field = { ...usual, gravity: 0.5 };
    const power = ballisticPower(field, field.tanks[0], field.tanks[1]);
    expect(power).toBeGreaterThan(ballisticPower(usual, usual.tanks[0], usual.tanks[1])! * 1.4);
    const { events } = fly(field, launch({ ...field.tanks[0], power: power! }, 1, "baby-missile"));
    expect(events).toContainEqual(expect.objectContaining({ event: "damage", id: 1 }));
  });

  it("does not mind what is in the way, as in the original", () => {
    const field = flatField(600, [{ x: 200, angle: 45 }, { x: 900 }]);
    const open = ballisticPower(field, field.tanks[0], field.tanks[1]);
    fill(field.terrain, 550, 250, 80, FIELD_HEIGHT);
    expect(ballisticPower(field, field.tanks[0], field.tanks[1])).toBe(open);
  });

  it("finds no power when the angle or the energy of the tank does not let the shot reach", () => {
    const field = flatField(600, [{ x: 200, angle: 89 }, { x: 900 }]);
    expect(ballisticPower(field, field.tanks[0], field.tanks[1])).toBeNull();
    const weak = flatField(600, [{ x: 200, angle: 45, energy: 10 }, { x: 900 }]);
    expect(ballisticPower(weak, weak.tanks[0], weak.tanks[1])).toBeNull();
  });
});
