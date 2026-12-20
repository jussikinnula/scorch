import { describe, expect, it } from "vitest";

import { EXPLOSION_GROWTH } from "../../shared/sim/shots";
import { dirtColor, DIRT_COLORS } from "./Scenery";
import {
  DIRT,
  dustColor,
  dustPuffs,
  flyingDirt,
  followDirt,
  groundColors,
  lightAt,
  Spray,
  sprayOf,
  spraysDirt
} from "./dirtSpray";
import { ballTime } from "./blasts";
import { SKY_LIGHT } from "./skyLight";

const bomb: Spray = { x: 300, y: 300, size: 30, direction: -Math.PI / 2, spread: 1.25, strength: 1 };
const row = 1;
const air = () => false;
/** Flat ground: dirt from y 330 down. */
const flat = (_: number, y: number) => y >= 330;
const seedOf = (color: string) => [...Array(200).keys()].find((seed) => dirtColor({ seed }) === color)!;

describe("flyingDirt", () => {
  it("is the same for the same spray at the same time, as on every screen", () => {
    const a = flyingDirt(bomb, 0.4, row, air, new Map());
    const b = flyingDirt(bomb, 0.4, row, air, new Map());
    expect(a.length).toBeGreaterThan(10);
    expect(a).toEqual(b);
  });

  it("throws within the spread of its direction", () => {
    const wedge: Spray = { ...bomb, direction: 0, spread: 0.3 };
    for (const piece of flyingDirt(wedge, 0.15, row, air, new Map())) {
      const angle = Math.atan2(piece.y - wedge.y, piece.x - wedge.x);
      // Gravity bends it down a little over a short time
      expect(Math.abs(angle)).toBeLessThan(0.3 + 0.25);
      expect(piece.x).toBeGreaterThan(wedge.x);
    }
  });

  it("throws more and further for a stronger spray, and none at strength 0 or with less motion", () => {
    const weak = flyingDirt({ ...bomb, strength: 0.3 }, 0.3, row, air, new Map());
    const strong = flyingDirt({ ...bomb, strength: 1.5 }, 0.3, row, air, new Map());
    expect(strong.length).toBeGreaterThan(weak.length);
    const highest = (pieces: { y: number }[]) => Math.min(...pieces.map((piece) => piece.y));
    expect(highest(strong)).toBeLessThan(highest(weak));
    expect(flyingDirt({ ...bomb, strength: 0 }, 0.3, row, air, new Map())).toEqual([]);
    expect(flyingDirt(bomb, 0.3, row, air, new Map(), { soft: true })).toEqual([]);
  });

  it("draws a share of the dirt at a lower quality", () => {
    const all = flyingDirt(bomb, 0.3, row, air, new Map()).length;
    const half = flyingDirt(bomb, 0.3, row, air, new Map(), { particles: 0.5 }).length;
    expect(half).toBeLessThan(all * 0.6);
    expect(half).toBeGreaterThan(all * 0.4);
  });

  it("throws only a share of its dirt when asked to, and the same dust", () => {
    const all = flyingDirt(bomb, 0.3, row, air, new Map()).length;
    const few = flyingDirt({ ...bomb, pieces: 0.25 }, 0.3, row, air, new Map()).length;
    expect(few).toBeLessThan(all * 0.35);
    expect(few).toBeGreaterThan(all * 0.15);
    expect(flyingDirt({ ...bomb, pieces: 0 }, 0.3, row, air, new Map())).toEqual([]);
    expect(dustPuffs({ ...bomb, pieces: 0 }, 0.5, 0, row)).toEqual(dustPuffs(bomb, 0.5, 0, row));
  });

  it("waits for the hole to open", () => {
    expect(flyingDirt({ ...bomb, lag: 0.2 }, 0.15, row, air, new Map())).toEqual([]);
  });

  it("lands on the ground, lies there and settles into it", () => {
    const landed = new Map<number, number>();
    // Follow it frame by frame, as the field does
    let pieces = flyingDirt(bomb, 0, row, flat, landed);
    for (let t = 0; t <= 1.6; t += 1 / 30) {
      pieces = flyingDirt(bomb, t, row, flat, landed);
      // Found to within a unit or two of the ground
      for (const piece of pieces) expect(piece.y).toBeLessThanOrEqual(332);
    }
    expect(landed.size).toBeGreaterThan(5);
    // What lies on the ground stays where it came down, and grows smaller as it settles
    const [first] = [...landed.values()].sort((a, b) => a - b);
    const lying = flyingDirt(bomb, first + 0.1, row, flat, landed);
    const later = new Map(flyingDirt(bomb, first + 0.2, row, flat, landed).map((piece) => [piece.shape, piece]));
    const still = lying.filter((piece) => piece.y > 325 && later.has(piece.shape));
    expect(still.length).toBeGreaterThan(0);
    for (const piece of still) {
      const after = later.get(piece.shape)!;
      expect(after.x).toBeCloseTo(piece.x);
      expect(after.y).toBeCloseTo(piece.y);
      expect(after.size).toBeLessThan(piece.size);
    }
    // Long after, all of it has settled
    expect(flyingDirt(bomb, DIRT.flight + 0.1, row, flat, landed)).toEqual([]);
  });

  it("takes nothing that falls out of the bottom of the field", () => {
    const pieces = flyingDirt({ ...bomb, direction: Math.PI / 2 }, 1.5, row, air, new Map(), { bottom: 400 });
    for (const piece of pieces) expect(piece.y).toBeLessThanOrEqual(400);
  });

  it("throws green tufts with the dirt only under grass", () => {
    const tufts = (on: boolean) =>
      flyingDirt(bomb, 0.3, row, air, new Map(), { tufts: on }).filter((piece) => piece.color === -1).length;
    expect(tufts(false)).toBe(0);
    expect(tufts(true)).toBeGreaterThan(0);
  });
});

describe("dustPuffs", () => {
  it("is thick at once, to hide the hole as it opens, and thins to nothing", () => {
    const at = (t: number) => dustPuffs(bomb, t, 0, row);
    expect(at(0)).toEqual([]);
    const early = Math.max(...at(0.15).map((puff) => puff.alpha));
    expect(early).toBeGreaterThan(DIRT.alpha * 0.8);
    const late = Math.max(0, ...at(DIRT.linger).map((puff) => puff.alpha));
    expect(late).toBeLessThan(early / 2);
    expect(at(DIRT.linger * 2)).toEqual([]);
  });

  it("swells", () => {
    const size = (t: number) => Math.max(...dustPuffs(bomb, t, 0, row).map((puff) => puff.high));
    expect(size(1)).toBeGreaterThan(size(0.1));
  });

  it("is blown by the wind as far as it has blown", () => {
    const still = dustPuffs(bomb, 1, 0, row);
    const blown = dustPuffs(bomb, 1, 1, row);
    blown.forEach((puff, i) => expect(puff.x).toBeGreaterThan(still[i].x + DIRT.drift * 0.5));
  });

  it("is less for a little dust, and calm with less motion", () => {
    expect(dustPuffs({ ...bomb, strength: 0.1 }, 0.5, 0, row).length).toBeLessThan(dustPuffs(bomb, 0.5, 0, row).length);
    const calm = dustPuffs(bomb, 1.5, 0, row, true);
    expect(calm.length).toBeLessThan(dustPuffs(bomb, 1.5, 0, row).length);
    for (const puff of calm) expect(puff.x === bomb.x && puff.y === bomb.y).toBe(true);
  });
});

describe("groundColors", () => {
  it("is the dirt of the round's own colour, in its shadow", () => {
    const sand = groundColors({ seed: seedOf("#db9271") });
    expect(sand.tufts).toBe(false);
    // Reddish, as the sand is
    expect(sand.dirt[0][0]).toBeGreaterThan(sand.dirt[0][2]);
    expect(sand.dirt[0][0]).toBeLessThan(0xdb);
  });

  it("is brown earth with green tufts under grass and moss", () => {
    for (const color of ["#248e24", "#51fb51"]) {
      const seed = seedOf(color);
      if (seed === undefined) continue;
      const grass = groundColors({ seed });
      expect(grass.tufts).toBe(true);
      // Brown: more red than green, more green than blue
      expect(grass.dirt[0][0]).toBeGreaterThan(grass.dirt[0][1]);
      expect(grass.dirt[0][1]).toBeGreaterThan(grass.dirt[0][2]);
      expect(grass.tuft[1]).toBeGreaterThan(grass.tuft[0]);
    }
  });

  it("has colours for every ground and every mountain", () => {
    for (const color of DIRT_COLORS) {
      const seed = seedOf(color);
      if (seed !== undefined) expect(groundColors({ seed }).dirt).toHaveLength(4);
    }
    const snow = groundColors({ seed: 1, mountain: "snow" });
    const rock = groundColors({ seed: 1, mountain: "rock" });
    // The dust of snow is nearly white, that of rock a warm brown
    expect(Math.min(...snow.dust)).toBeGreaterThan(200);
    expect(rock.dust[0]).toBeGreaterThan(rock.dust[2]);
    expect(groundColors({ seed: 1, mountain: "ice" }).tufts).toBe(false);
  });
});

describe("light", () => {
  it("is the light of the sky on the ground, from the top to the bottom", () => {
    expect(lightAt("sunset", 0)).toEqual(SKY_LIGHT.sunset[0]);
    expect(lightAt("sunset", 0.5)).toEqual(SKY_LIGHT.sunset[1]);
    expect(lightAt("sunset", 1)).toEqual(SKY_LIGHT.sunset[2]);
  });

  it("makes the dust darker at night than by day", () => {
    const seed = seedOf("#9a6545");
    const day = dustColor({ seed, sky: "shaded" });
    const night = dustColor({ seed, sky: "stars" });
    for (let c = 0; c < 3; c++) expect(night[c]).toBeLessThan(day[c]);
  });
});

describe("the riot bombs", () => {
  const riot = { x: 200, y: 350, radius: 30, weapon: "riot-bomb", at: 1000 };

  it("are dust and flying dirt, and the other weapons are not yet", () => {
    expect(spraysDirt("riot-bomb")).toBe(true);
    expect(spraysDirt("heavy-riot-bomb")).toBe(true);
    for (const weapon of ["missile", "nuke", "riot-charge", "digger", "dirt-clod"])
      expect(spraysDirt(weapon)).toBe(false);
    expect(sprayOf({ ...riot, weapon: "missile" })).toBeNull();
  });

  it("throw their dirt up out of the hole as it opens, the heavy one harder", () => {
    const spray = sprayOf(riot)!;
    expect(spray.direction).toBeCloseTo(-Math.PI / 2);
    expect(spray.size).toBe(30);
    expect(spray.lag).toBeCloseTo((ballTime(riot, "normal") * EXPLOSION_GROWTH) / 1000);
    expect(sprayOf({ ...riot, weapon: "heavy-riot-bomb", radius: 45 })!.strength).toBeGreaterThan(spray.strength);
  });

  it("are followed once each, from when they go off, and let go when they are over", () => {
    const seen = new WeakSet<object>();
    const missile = { ...riot, weapon: "missile" };
    let sources = followDirt([], seen, [riot, missile], "normal", { blown: 2 }, 1000);
    expect(sources).toHaveLength(1);
    expect(sources[0].blown).toBe(2);
    sources = followDirt(sources, seen, [riot, missile], "normal", { blown: 3 }, 1100);
    expect(sources).toHaveLength(1);
    expect(sources[0].blown).toBe(2);
    expect(followDirt(sources, seen, [riot], "normal", { blown: 9 }, 1000 + 10000)).toEqual([]);
  });
});
