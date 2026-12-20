import { describe, expect, it } from "vitest";

import type { FieldState, TankState } from "../../shared/protocol";
import { FIELD_HEIGHT, FIELD_WIDTH } from "../../shared/sim/field";
import {
  DEATH_KINDS,
  deathShot,
  Shot,
  ShotEvent,
  SPARK_HOLE,
  SPARK_RAYS,
  SPARK_REACH,
  SPARK_STEP,
  STEPS_PER_SECOND,
  stepShots
} from "../../shared/sim/shots";
import type { TerrainOp } from "../../shared/sim/terrain";
import { burstTime, followSparks, raysFrom, SPARK_LOOK, SPARK_LOOKS, sparkAt } from "./deathSparks";

/** A tank at x 600 in a hollow, so that its rays have dirt to go through on both sides, and one more beside it. */
function hollow(): FieldState {
  const tank = (id: number, x: number, energy: number): TankState => ({
    id,
    x,
    y: 600,
    angle: 45,
    power: 500,
    energy,
    shield: 0,
    shieldMax: 0
  });
  return {
    width: FIELD_WIDTH,
    height: FIELD_HEIGHT,
    terrain: Array.from({ length: FIELD_WIDTH }, (_, x) => [Math.min(600, 300 + Math.abs(x - 600)), FIELD_HEIGHT]),
    tanks: [tank(0, 640, 100), tank(1, 600, 0)],
    wind: 0,
    walls: "none"
  };
}

const SPARKS = DEATH_KINDS.find(({ death }) => death === "sparks")!;

/** A tank goes up as the game makes it: what is told of it, and the changes of the terrain told after it. */
function goesUp(field: FieldState, id = 1, kind: (typeof DEATH_KINDS)[number] = SPARKS) {
  let shots: Shot[] = [deathShot(field.tanks[1], 0, id, kind)];
  const events: ShotEvent[] = [];
  for (let step = 0; shots.length > 0 && step < STEPS_PER_SECOND * 10; step++) {
    const result = stepShots(field, shots);
    events.push(...result.events);
    shots = result.shots;
  }
  const explosion = events.find((event) => event.event === "explode") as Extract<ShotEvent, { event: "explode" }>;
  const changes = events.flatMap((event) => (event.event === "terrain" ? event.ops : [])) as TerrainOp[];
  return { explosion, changes, events };
}

describe("the sparks of a tank that goes up in them (issue 461)", () => {
  it("are read from the holes the simulation burns: every ray of it, and every hole on the ray it is of", () => {
    for (const id of [1, 2, 3, 17, 40]) {
      const { explosion, changes } = goesUp(hollow(), id);
      const rays = raysFrom(explosion, changes);
      expect(rays).toHaveLength(SPARK_RAYS);
      const holes = changes.filter((change) => change.op === "carve" && change.r === SPARK_HOLE);
      expect(rays.flatMap((ray) => ray.holes)).toHaveLength(holes.length);
      for (const ray of rays) {
        // Up and to the sides, never down
        expect(ray.angle).toBeGreaterThan(0);
        expect(ray.angle).toBeLessThan(Math.PI);
        expect(ray.reach).toBeLessThanOrEqual(SPARK_REACH + SPARK_HOLE);
        for (const hole of ray.holes) {
          // How far the hole is from the line of its ray: no more than the rounding of its place
          const across = Math.abs(
            (hole.x - explosion.x) * Math.sin(ray.angle) + (hole.y - explosion.y) * Math.cos(ray.angle)
          );
          expect(across).toBeLessThan(1);
        }
      }
    }
  });

  it("fly along their rays: through each hole, to the far edge of the last", () => {
    const { explosion, changes } = goesUp(hollow(), 5);
    for (const ray of raysFrom(explosion, changes)) {
      let reached = 0;
      for (let ms = 0; ms < 2000; ms += 4) {
        const spark = sparkAt(explosion, ray, 0, ms / 1000, SPARK_LOOK);
        if (!spark) continue;
        const distance = Math.hypot(spark.x - explosion.x, spark.y - explosion.y);
        // On the line of the ray until it has reached its end; it falls after that
        if (reached < ray.reach - 0.5) {
          const across = Math.abs(
            (spark.x - explosion.x) * Math.sin(ray.angle) + (spark.y - explosion.y) * Math.cos(ray.angle)
          );
          expect(across).toBeLessThan(0.01);
        }
        reached = Math.max(reached, distance);
      }
      expect(reached).toBeGreaterThanOrEqual(ray.reach - 0.5);
    }
  });

  it("are not taken from a real Riot Blast, nor from another death", () => {
    const field = hollow();
    // A Riot Blast fired from the tank: its explosion is told as that of the sparks, but it carves a wedge of larger circles
    let shots: Shot[] = [{ id: 1, owner: 0, weapon: "riot-blast", x: 640, y: 590, vx: 100, vy: -100 }];
    const events: ShotEvent[] = [];
    for (let step = 0; shots.length > 0 && step < STEPS_PER_SECOND * 5; step++) {
      const result = stepShots(field, shots);
      events.push(...result.events);
      shots = result.shots;
    }
    const explosion = events.find((event) => event.event === "explode") as Extract<ShotEvent, { event: "explode" }>;
    expect(explosion.weapon).toBe("riot-blast");
    const changes = events.flatMap((event) => (event.event === "terrain" ? event.ops : [])) as TerrainOp[];
    expect(changes.some((change) => change.op === "carve")).toBe(true);
    expect(raysFrom(explosion, changes)).toEqual([]);
    const nuke = goesUp(
      hollow(),
      1,
      DEATH_KINDS.find(({ death }) => death === "baby-nuke")!
    );
    expect(raysFrom(nuke.explosion, nuke.changes)).toEqual([]);
  });

  it("change nothing in the simulation: the same holes as before they were drawn", () => {
    // Pinned from the simulation as it was before the sparks were drawn: the holes of the rays of the shot 1
    const { changes, events } = goesUp(hollow(), 1);
    const holes = changes.filter((change) => change.op === "carve");
    expect(holes.every((hole) => hole.op === "carve" && hole.r === SPARK_HOLE)).toBe(true);
    expect(SPARK_HOLE).toBe(4);
    expect(SPARK_STEP).toBe(8);
    expect(holes.slice(0, 3)).toEqual([
      { op: "carve", x: 607, y: 591, r: 4 },
      { op: "carve", x: 615, y: 588, r: 4 },
      { op: "carve", x: 622, y: 585, r: 4 }
    ]);
    expect(holes).toHaveLength(99);
    expect(events.some((event) => event.event === "damage")).toBe(false);
  });

  it("are gone when their last spark has fallen and the edges have cooled, later with less motion", () => {
    const burst = { x: 0, y: 0, at: 1000, rays: [] };
    const time = burstTime(SPARK_LOOK) * 1000;
    expect(time).toBeLessThan(2500);
    expect(followSparks([burst], SPARK_LOOK, 1000 + time - 1)).toHaveLength(1);
    expect(followSparks([burst], SPARK_LOOK, 1000 + time + 1)).toHaveLength(0);
    expect(burstTime(SPARK_LOOK, true)).toBeGreaterThan(burstTime(SPARK_LOOK));
  });

  it("fly with no tail and go out at the end of their ray when less motion is asked for", () => {
    const ray = { angle: Math.PI / 2, reach: 100 };
    for (let ms = 0; ms < 3000; ms += 10) {
      const spark = sparkAt({ x: 0, y: 0 }, ray, 0, ms / 1000, SPARK_LOOK, true);
      if (!spark) continue;
      expect([spark.tx, spark.ty]).toEqual([spark.x, spark.y]);
      expect(Math.hypot(spark.x, spark.y)).toBeLessThan(ray.reach + 10);
    }
  });

  it("are tried in looks beside the Riot Blast ball of before, and the game has one of them", () => {
    expect(SPARK_LOOKS[0]).toEqual({ name: "0 · Now", look: null });
    expect(SPARK_LOOKS.some(({ look }) => look === SPARK_LOOK)).toBe(true);
  });
});
