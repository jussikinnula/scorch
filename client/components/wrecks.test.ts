import { describe, expect, it, vi } from "vitest";

import { FieldState, TankState } from "../../shared/protocol";
import { TANK_HEIGHT } from "../../shared/sim/field";
import { DEATH_DELAY, STEPS_PER_SECOND } from "../../shared/sim/shots";
import { explosionsUntil, noAction } from "./Field";
import {
  BIT_STEP,
  bitsOf,
  Dead,
  drawDead,
  End,
  endOf,
  flameLevel,
  followDead,
  isBuried,
  isWreck,
  moveBits,
  smokeLevel
} from "./wrecks";

const drawWreck = vi.hoisted(() => vi.fn());
vi.mock("../wreckPaint", async (original) => ({ ...(await original<object>()), drawWreck }));

const second = 1 / BIT_STEP;
const DELAY = (DEATH_DELAY / STEPS_PER_SECOND) * 1000;

const tankAt = (x: number, energy = 0): TankState => ({
  id: 1,
  x,
  y: 100,
  angle: 50,
  power: 500,
  energy,
  shield: 0,
  shieldMax: 0,
  width: 28
});
const fieldOf = (tank: TankState, top = 100): FieldState => ({
  width: 200,
  height: 150,
  terrain: Array.from({ length: 200 }, () => [top, 150]),
  tanks: [tank],
  wind: 0,
  walls: "none",
  scenery: { sky: "plain", ground: "earth", seed: 5 }
});
const follow = (
  dead: Map<number, Dead>,
  tank: TankState,
  now: number,
  action = noAction(),
  fresh = false,
  soft = false,
  seed = 5,
  pace = 1
) => {
  const field = fieldOf(tank);
  followDead(
    dead,
    () => "tank",
    action,
    { ...field, scenery: { ...field.scenery!, seed } },
    now,
    fresh,
    soft,
    undefined,
    pace
  );
};
/** A round in which the tank of the tests blows up in a way. */
const seedOf = (blow: End["blow"]) => {
  for (let seed = 0; ; seed++) if (endOf(seed, 1).blow === blow) return seed;
};

describe("how a tank ends", () => {
  const ends = Array.from({ length: 300 }, (_, seed) =>
    Array.from({ length: 10 }, (_, id) => endOf(seed * 7919, id))
  ).flat();

  it("is drawn from the round and the tank alone, so that every screen shows the same", () => {
    expect(endOf(123456789, 4)).toEqual(endOf(123456789, 4));
    expect(new Set(Array.from({ length: 10 }, (_, id) => JSON.stringify(endOf(5, id)))).size).toBeGreaterThan(3);
    expect(new Set(Array.from({ length: 10 }, (_, seed) => JSON.stringify(endOf(seed, 1)))).size).toBeGreaterThan(3);
  });

  it("is each way to blow up with each wreck, about as often", () => {
    const counts = new Map<string, number>();
    for (const { blow, wreck } of ends) counts.set(`${blow} ${wreck}`, (counts.get(`${blow} ${wreck}`) ?? 0) + 1);
    expect(counts.size).toBe(9);
    for (const count of counts.values()) {
      expect(count).toBeGreaterThan((ends.length / 9) * 0.75);
      expect(count).toBeLessThan((ends.length / 9) * 1.25);
    }
  });
});

describe("what flew from a tank", () => {
  /** What the wreck is drawn with after a tank was seen to blow up, or was a wreck when it was first seen. */
  const wreckOf = (blow: End["blow"], fresh: boolean, soft: boolean) => {
    const dead = new Map<number, Dead>();
    const seed = seedOf(blow);
    for (const now of [1000, 1300 + DELAY, 5000]) follow(dead, tankAt(100), now, noAction(), fresh, soft, seed);
    drawWreck.mockClear();
    drawDead({} as CanvasRenderingContext2D, tankAt(100), "tank", "#f00", dead.get(1)!);
    return { wreck: drawWreck.mock.calls[0][6], bits: dead.get(1)!.bits };
  };

  it.each(["drop", "plates", "turret"] as const)("is missing from its wreck, and nothing else (%s)", (blow) => {
    for (const fresh of [false, true])
      for (const soft of [false, true]) {
        const { wreck, bits } = wreckOf(blow, fresh, soft);
        const turrets = bits.filter((bit) => bit.turret).length;
        // The turret is in one place: on the wreck or on the ground
        expect(turrets + (wreck.turret ? 1 : 0)).toBe(1);
        expect(turrets).toBe(blow === "turret" && !soft ? 1 : 0);
        expect(wreck.plates).toBe(bits.length - turrets);
        expect(wreck.plates > 0).toBe(!soft);
      }
  });

  it("lies in the same place when the page is loaded again", () => {
    const places = [false, true].map((fresh) =>
      wreckOf("turret", fresh, false).bits.map(({ x, y, turned }) => [x, y, turned].map((value) => value.toFixed(1)))
    );
    expect(places[1]).toEqual(places[0]);
  });
});

describe("what is heard of a tank that blows up", () => {
  /** Follows a tank from its end until everything lies, at so many frames a second, and tells what was heard and when. */
  const listen = (blow: End["blow"], { soft = false, fresh = false, hidden = false, own = false } = {}) => {
    const dead = new Map<number, Dead>();
    const heard: { at: number; what: unknown }[] = [];
    let now = 1000;
    const sounds = {
      tankBlows: vi.fn((what: unknown) => void heard.push({ at: now, what })),
      partLands: vi.fn((...told: unknown[]) => void heard.push({ at: now, what: told[0] }))
    };
    const field = { ...fieldOf(tankAt(100)), scenery: { sky: "plain", ground: "earth", seed: seedOf(blow) } as const };
    const action = noAction();
    const at = 1000 + DELAY;
    for (; now < 6000; now += 16) {
      if (own && now >= at && action.explosions.length === 0)
        action.explosions.push({ x: 100, y: 94, radius: 30, weapon: "missile", at });
      // A hidden tab draws nothing from before the tank blows up until all that flew from it lies
      if (hidden && now > 1100 && now < 5000) continue;
      followDead(dead, () => "tank", action, field, now, fresh && now === 1000, soft, sounds);
    }
    return { ...sounds, heard, field };
  };

  it.each(["drop", "plates", "turret"] as const)(
    "is told once as it is seen, and then each part that lands (%s)",
    (blow) => {
      const { tankBlows, partLands, heard, field } = listen(blow, { own: true });
      expect(tankBlows).toHaveBeenCalledTimes(1);
      const plates = { drop: 2, plates: 6, turret: 3 }[blow];
      // Heard where the tank is on the field, and what flew from it where that lands (issue 411)
      const where = 100 / field.width;
      expect(tankBlows).toHaveBeenCalledWith({ ball: false, plates, turret: blow === "turret", seen: true, at: where });
      for (const [, at] of partLands.mock.calls) {
        expect(at).toBeGreaterThanOrEqual(0);
        expect(at).toBeLessThanOrEqual(1);
      }
      expect(heard[0].at).toBeGreaterThanOrEqual(1000 + DELAY);
      expect(heard[0].at).toBeLessThan(1000 + DELAY + 32);
      expect(partLands.mock.calls.length).toBeGreaterThanOrEqual(plates);
      const turrets = partLands.mock.calls.filter(([landing]) => (landing as { turret: boolean }).turret).length;
      expect(turrets > 0).toBe(blow === "turret");
      // They fly for a moment before they land
      expect(heard[1].at).toBeGreaterThan(heard[0].at + 100);
    }
  );

  it("has a bang of its own when nothing else goes off", () => {
    expect(listen("drop").tankBlows).toHaveBeenCalledWith(expect.objectContaining({ ball: true }));
  });

  it("tells until when its own bang is seen, also before it comes (#317)", () => {
    const dead = new Map<number, Dead>();
    const action = noAction();
    const seen = (now: number) => {
      follow(dead, tankAt(100), now, action);
      return explosionsUntil(action);
    };
    const first = seen(1000);
    // It still has to spin, and then its fire has to burn
    expect(first).toBeGreaterThan(1000 + DELAY + 400);
    let last = 0;
    for (let now = 1016; now < 3000; now += 16) last = seen(now);
    expect(dead.get(1)).toMatchObject({ ball: true });
    expect(Math.abs(last - first)).toBeLessThan(40);
  });

  it("is only the blow-up when less motion is asked for, as nothing is seen to land", () => {
    const { tankBlows, partLands } = listen("plates", { soft: true });
    expect(tankBlows).toHaveBeenCalledWith({
      ball: true,
      plates: 6,
      turret: false,
      seen: false,
      at: expect.any(Number)
    });
    expect(partLands).not.toHaveBeenCalled();
  });

  it("is nothing for a wreck that was there when the page was opened, nor long after it in a tab that was hidden", () => {
    for (const how of [{ fresh: true }, { hidden: true, own: true }]) {
      const { tankBlows, partLands } = listen("turret", how);
      expect(tankBlows).not.toHaveBeenCalled();
      expect(partLands).not.toHaveBeenCalled();
    }
  });
});

describe("a destroyed tank", () => {
  it("blows up with its own explosion, and needs no other fire when that is one", () => {
    const dead = new Map<number, Dead>();
    const tank = tankAt(100);
    const action = noAction();
    // What destroyed it is not its own explosion
    action.explosions.push({ x: 100, y: 94, radius: 40, weapon: "missile", at: 1000 });
    follow(dead, tank, 1000, action);
    expect(dead.get(1)).toMatchObject({ blew: null, bits: [] });
    expect(isWreck(dead.get(1), 1000)).toBe(false);
    const at = 1000 + DELAY;
    action.explosions.push({ x: 100, y: 100 - TANK_HEIGHT / 2, radius: 30, weapon: "missile", at });
    follow(dead, tank, at + 10, action);
    expect(dead.get(1)).toMatchObject({ blew: at, ball: false });
    expect(dead.get(1)!.bits.length).toBeGreaterThan(1);
    expect(isWreck(dead.get(1), at + 200)).toBe(true);
  });

  it("goes up in sparks with no ball of fire drawn, and is heard and waited for as before (issue 461)", () => {
    for (const sparks of [true, false]) {
      const dead = new Map<number, Dead>();
      const tank = tankAt(100);
      const action = noAction();
      follow(dead, tank, 1000, action);
      const at = 1000 + DELAY;
      // The small Riot Blast that a death in sparks is told as; marked when the rays of the sparks were read
      action.explosions.push({ x: 100, y: 100 - TANK_HEIGHT / 2, radius: 8, weapon: "riot-blast", at, sparks });
      follow(dead, tank, at + 10, action);
      // The ball is still heard and waited for: only it is not drawn
      expect(dead.get(1)).toMatchObject({ blew: at, ball: true, sparks });
    }
  });

  /** A tank is followed at 60 frames a second, with the paces of the round since it was destroyed at 1000. */
  const hurried = (paceAt: (since: number) => number, blasts: number[], until: number) => {
    const dead = new Map<number, Dead>();
    const action = noAction();
    for (let now = 1000; now <= 1000 + until; now += 16) {
      for (const since of blasts)
        if (now >= 1000 + since && !action.explosions.some(({ at }) => at === 1000 + since))
          action.explosions.push({ x: 100, y: 94, radius: 30, weapon: "missile", at: 1000 + since });
      follow(dead, tankAt(100), now, action, false, false, 5, paceAt(now - 1000));
    }
    return dead.get(1)!;
  };

  it("blows up with its own explosion in a round that is hurried too, and not with what destroyed it", () => {
    // Its own comes after a fourth of the time, give or take a tick of the server
    for (const own of [DELAY / 4 - 50, DELAY / 4, DELAY / 4 + 50])
      expect(hurried(() => 4, [-60, own], 600)).toMatchObject({ blew: 1000 + own, ball: false });
    // Nor with another that hits it just after the one that destroyed it
    expect(hurried(() => 4, [60, DELAY / 4], 600)).toMatchObject({ blew: 1000 + DELAY / 4, ball: false });
    // At the usual pace an explosion that soon is not its own
    expect(hurried(() => 1, [DELAY / 4], 600).blew).toBeNull();
  });

  it("blows up with its own explosion when the round is hurried no longer, or only then", () => {
    // One tank is left 100 ms after it was destroyed: the rest goes at the usual pace
    const slower = 100 + (DELAY - 400);
    expect(hurried((since) => (since <= 100 ? 4 : 1), [slower], 1600)).toMatchObject({
      blew: 1000 + slower,
      ball: false
    });
    // The player is destroyed 400 ms after it
    const sooner = 400 + (DELAY - 400) / 4;
    expect(hurried((since) => (since <= 400 ? 1 : 4), [sooner], 1600)).toMatchObject({
      blew: 1000 + sooner,
      ball: false
    });
  });

  it("does not wait longer for an explosion that never comes than the pace of the round asks for", () => {
    const { blew, ball } = hurried(() => 4, [], 600);
    expect(ball).toBe(true);
    expect(blew).toBeGreaterThan(1000 + DELAY / 4 + 100);
    expect(blew).toBeLessThan(1000 + DELAY / 4 + 200);
  });

  it("has a fire of its own when its end has none, or when nothing is seen of it", () => {
    const beamed = new Map<number, Dead>();
    const action = noAction();
    follow(beamed, tankAt(100), 1000, action);
    action.beams.push({ x1: 100, y1: 94, x2: 100, y2: 0, at: 1000 + DELAY, death: true });
    follow(beamed, tankAt(100), 1010 + DELAY, action);
    expect(beamed.get(1)).toMatchObject({ blew: 1000 + DELAY, ball: true });

    const gone = new Map<number, Dead>();
    follow(gone, tankAt(100), 1000);
    follow(gone, tankAt(100), 1000 + DELAY);
    expect(gone.get(1)!.blew).toBeNull();
    follow(gone, tankAt(100), 1300 + DELAY);
    expect(gone.get(1)).toMatchObject({ blew: 1300 + DELAY, ball: true });
  });

  it("is an old wreck with everything at rest when it was one before the field was seen", () => {
    const dead = new Map<number, Dead>();
    follow(dead, tankAt(100), 1000, noAction(), true);
    expect(dead.get(1)).toMatchObject({ cold: true, ball: false });
    expect(dead.get(1)!.bits.every((bit) => bit.lies)).toBe(true);
    expect(isWreck(dead.get(1), 1000)).toBe(true);
  });

  it("is forgotten when it has energy again, in the next round", () => {
    const dead = new Map<number, Dead>();
    follow(dead, tankAt(100), 1000);
    follow(dead, tankAt(100, 100), 1100);
    expect(dead.size).toBe(0);
  });

  it("stops burning for good when dirt lies over it", () => {
    const tank = tankAt(100);
    expect(isBuried(tank, fieldOf(tank))).toBe(false);
    expect(isBuried(tank, fieldOf(tank, 80))).toBe(true);
  });
});

describe("what flies from a tank", () => {
  it("is the same on every screen, and another for another round", () => {
    const tank = tankAt(100);
    expect(bitsOf("plates", tank, "tank", 5, false, fieldOf(tank))).toEqual(
      bitsOf("plates", tank, "tank", 5, false, fieldOf(tank))
    );
    expect(bitsOf("plates", tank, "tank", 5, false, fieldOf(tank))).not.toEqual(
      bitsOf("plates", tank, "tank", 6, false, fieldOf(tank))
    );
  });

  it("is nothing with less motion", () => {
    expect(bitsOf("turret", tankAt(100), "tank", 5, true, fieldOf(tankAt(100)))).toEqual([]);
  });

  it("lands near the tank and lies on the ground, also when that goes down", () => {
    const tank = tankAt(100);
    const field = fieldOf(tank);
    for (let seed = 0; seed < 20; seed++) {
      const bits = bitsOf("turret", tank, "tank", seed, false, fieldOf(tank));
      moveBits(bits, 4 * second, field);
      for (const bit of bits) {
        expect(bit.lies).toBe(true);
        expect(Math.abs(bit.x - tank.x)).toBeLessThan(90);
        expect(bit.y).toBeLessThanOrEqual(100);
        expect(bit.y).toBeGreaterThan(95);
      }
      moveBits(bits, second, fieldOf(tank, 130));
      for (const bit of bits) expect(bit.y).toBeGreaterThan(125);
    }
  });
});

describe("a turret that was blown off", () => {
  it("never has its barrel in the ground while it lands", () => {
    const tank = tankAt(100);
    const field = fieldOf(tank);
    for (let seed = 0; seed < 20; seed++) {
      const turret = bitsOf("turret", tank, "tank", seed, false, fieldOf(tank)).find((bit) => bit.turret)!;
      for (let i = 0; i < 4 * second; i++) {
        moveBits([turret], 1, field);
        expect(turret.y + 13 * turret.way * Math.sin(turret.turned)).toBeLessThan(101);
      }
      expect(Math.sin(turret.turned)).toBeCloseTo(0, 1);
    }
  });

  it("comes to rest beside its tank, and off the next one even in a full field", () => {
    for (let seed = 0; seed < 50; seed++) {
      const tank = { ...tankAt(100), angle: seed % 2 ? 50 : 130 };
      for (const next of [null, 28, 172]) {
        const others = next === null ? [] : [{ ...tankAt(next), id: 2 }];
        const turret = bitsOf("turret", tank, "tank", seed, false, { width: 200, tanks: [tank, ...others] }).find(
          (bit) => bit.turret
        )!;
        moveBits([turret], 5 * second, fieldOf(tank));
        const tip = turret.x + turret.way * Math.cos(turret.turned) * 17;
        expect(Math.abs(turret.x - 100)).toBeGreaterThan(14);
        for (const x of [turret.x, tip]) {
          expect(Math.abs(x - 100)).toBeLessThan(58);
          if (next !== null) expect(Math.abs(x - next)).toBeGreaterThan(14);
        }
      }
    }
  });

  it("does not fly out of the field from a tank at its edge", () => {
    for (const x of [40, 160])
      for (let seed = 0; seed < 20; seed++) {
        const tank = tankAt(x);
        const turret = bitsOf("turret", tank, "tank", seed, false, fieldOf(tank)).find((bit) => bit.turret)!;
        moveBits([turret], 5 * second, fieldOf(tank));
        expect(Math.abs(turret.x - 100)).toBeLessThan(60);
      }
  });

  it.each([0.4, 1.3])("lies along a slope of %s, with its barrel neither in the ground nor in the air", (steep) => {
    const tank = { ...tankAt(100), y: 150 };
    const height = 400;
    const terrain = Array.from({ length: 200 }, (_, x) => [150 + Math.round((x - 100) * steep), height]);
    for (let seed = 0; seed < 20; seed++) {
      const turret = bitsOf("turret", tank, "tank", seed, false, fieldOf(tank)).find((bit) => bit.turret)!;
      moveBits([turret], 5 * second, { ...fieldOf(tank), height, terrain });
      const way = turret.way * Math.cos(turret.turned) < 0 ? -1 : 1;
      const tip = { x: turret.x + way * 16, y: turret.y + 16 * steep * way };
      expect(Math.abs(Math.tan(turret.turned) - steep)).toBeLessThan(0.1);
      expect(Math.abs(150 + (tip.x - 100) * steep - tip.y - turret.size)).toBeLessThan(2);
    }
  });
});

describe("the fire of a wreck", () => {
  it("is at its height for four seconds, out after eleven, and smokes until twenty-two", () => {
    expect(flameLevel(0)).toBe(0);
    expect(flameLevel(4)).toBe(1);
    expect(flameLevel(8)).toBeLessThan(0.7);
    expect(flameLevel(10.5)).toBeGreaterThan(0);
    expect(flameLevel(11)).toBe(0);
    expect(smokeLevel(21)).toBeGreaterThan(0);
    expect(smokeLevel(22)).toBe(0);
  });
});
