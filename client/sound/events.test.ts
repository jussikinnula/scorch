// @vitest-environment node
import { describe, expect, it } from "vitest";

import { FieldState, SHOTS_INTERVAL, TankState } from "../../shared/protocol";
import {
  funkyFlight,
  funkyRise,
  funkyUp,
  ORIGINAL_SCALE,
  Shot,
  SPEED_PER_POWER,
  stepShots
} from "../../shared/sim/shots";
import { TANK_HEIGHT } from "../../shared/sim/field";
import { SCORCH_REACH } from "../../shared/sim/terrain";
import { WEAPONS } from "../../shared/weapons";
import {
  absorbed,
  blastHits,
  explosionSound,
  fallTime,
  chirp,
  DIGGING,
  FLIGHT_LEAST,
  FLIGHT_MOST,
  FLIGHT_PER_PIXEL,
  FLIGHT_START,
  FLIGHT_PER_SPEED,
  flightPitch,
  heaviness,
  landed,
  launched,
  launchSound,
  leftFrom,
  ROLLING,
  settleDirt,
  speedPitch,
  tankSounds,
  thrown,
  working
} from "./events";

const shot = (id: number, x: number, y: number, part?: number) => ({ id, owner: 0, weapon: "missile", x, y, part });
const tank = (id: number, changed: Partial<TankState> = {}): TankState => ({
  id,
  x: 300,
  y: 400,
  angle: 90,
  power: 500,
  energy: 100,
  shield: 0,
  shieldMax: 0,
  ...changed
});

describe("the sounds of the field", () => {
  const tanks = [
    { x: 100, y: 400 },
    { x: 900, y: 300 }
  ];

  it("hear a shot when a new projectile appears at a tank", () => {
    expect(launched([], [shot(1, 130, 370)], tanks)).toEqual(["missile"]);
    // The same one a moment later is not new
    expect(launched([shot(1, 130, 370)], [shot(1, 180, 320)], tanks)).toEqual([]);
    // Two tanks fire at the same moment, each its own weapon
    expect(launched([], [shot(1, 130, 370), { ...shot(2, 880, 280), weapon: "nuke" }], tanks)).toEqual([
      "missile",
      "nuke"
    ]);
  });

  it("do not hear a shot when a weapon splits in the air or throws its bombs", () => {
    const before = [shot(1, 500, 80)];
    expect(launched(before, [shot(1, 505, 80), shot(2, 505, 80), shot(3, 505, 80)], tanks)).toEqual([]);
    expect(launched([], [shot(5, 110, 395, 0), shot(6, 110, 395, 1)], tanks)).toEqual([]);
  });

  it("fire each sort of weapon with a sound of its own", () => {
    // The missiles by their size: a Baby Missile is a pop, a Nuke is not
    expect(launchSound("baby-missile")).toBe("pop");
    expect(launchSound("missile")).toBe("shot");
    expect(launchSound("baby-nuke")).toBe("heavy");
    expect(launchSound("nuke")).toBe("heavy");
    for (const weapon of ["mirv", "deaths-head", "leap-frog", "funky-bomb"])
      expect(launchSound(weapon)).toBe("cluster");
    for (const weapon of ["baby-roller", "roller", "heavy-roller"]) expect(launchSound(weapon)).toBe("roller");
    for (const weapon of ["dirt-clod", "ton-of-dirt", "liquid-dirt", "riot-bomb", "baby-digger", "heavy-sandhog"]) {
      expect(launchSound(weapon)).toBe("earth");
    }
    expect(launchSound("earth-disrupter")).toBe("earth");
    expect(launchSound("napalm")).toBe("napalm");
    expect(launchSound("hot-napalm")).toBe("napalm");
    expect(launchSound("tracer")).toBe("tracer");
    expect(launchSound("smoke-tracer")).toBe("tracer");
    // What is not thrown has the sound of what it does, and none of being fired
    for (const weapon of ["laser", "plasma-blast", "riot-charge", "dirt-charge"])
      expect(launchSound(weapon)).toBe("none");
    // A weapon this client does not know is still heard
    expect(launchSound("no-such")).toBe("shot");
    // Every weapon there is has a sound, or is one of those that are not thrown
    const sounds = new Set(WEAPONS.map((weapon) => launchSound(weapon.id)));
    expect([...sounds].sort()).toEqual([
      "cluster",
      "earth",
      "heavy",
      "napalm",
      "none",
      "pop",
      "roller",
      "shot",
      "tracer"
    ]);
  });

  it("count what ended on the field, and not what flew out of it", () => {
    const field = { width: 1280, height: 720 };
    expect(landed([shot(1, 500, 400)], [], field)).toBe(1);
    expect(landed([shot(1, 500, 400)], [shot(1, 510, 410)], field)).toBe(0);
    expect(landed([shot(1, -60, 400), shot(2, 1400, 300), shot(3, 500, 719)], [], field)).toBe(0);
    // What is gone from above the field went off there, on something: it counts
    expect(landed([shot(1, 500, -200)], [], field)).toBe(1);
  });

  it("rumble for what explodes and click for what does not", () => {
    expect(explosionSound("missile", 40)).toBe("explosion");
    // The nuclear weapons and the Plasma Blast have sounds of their own
    expect(explosionSound("nuke", 150)).toBe("nuke");
    expect(explosionSound("baby-nuke", 80)).toBe("nuke");
    expect(explosionSound("plasma-blast", 150)).toBe("plasma");
    expect(explosionSound("heavy-roller", 90)).toBe("explosion");
    // The balls of a Funky Bomb have the sound of the original, and its last ball that of a Baby Nuke
    expect(explosionSound("funky-bomb", 40)).toBe("funky");
    expect(explosionSound("funky-bomb", 80, true)).toBe("nuke");
    expect(explosionSound("missile", 40, true)).toBe("explosion");
    expect(explosionSound("sandhog", 24)).toBe("explosion");
    // Dirt that lands is a thud: the dirt weapons, Liquid Dirt and a Dirt Charge
    expect(explosionSound("dirt-ball", 70)).toBe("dirt");
    expect(explosionSound("liquid-dirt", 10)).toBe("dirt");
    expect(explosionSound("dirt-charge", 6)).toBe("dirt");
    // The flash where a sandhog starts to dig, riot weapons and diggers
    expect(explosionSound("sandhog", 6)).toBe("click");
    expect(explosionSound("riot-charge", 6)).toBe("click");
    expect(explosionSound("riot-bomb", 60)).toBe("click");
    expect(explosionSound("baby-digger", 6)).toBe("click");
    expect(explosionSound("earth-disrupter", 16)).toBe("click");
    expect(explosionSound("no-such", 40)).toBe("click");
  });

  it("tell each bomb that a weapon has just thrown, once", () => {
    const bomb = shot(1, 500, 300);
    // One bomb at a time is in the air: each is heard when it is first told
    const first = [shot(2, 505, 290, 0)];
    expect(thrown([bomb], first).map((found) => found.id)).toEqual([2]);
    // After that it is not new any more
    expect(thrown(first, [shot(2, 515, 275, 0)])).toEqual([]);
    // The next one is, also when the one before it is still told
    expect(thrown(first, [shot(2, 515, 275, 0), shot(3, 480, 290, 1)]).map((found) => found.id)).toEqual([3]);
    // A shot that is not a thrown bomb has no chirp, nor one that has landed and digs
    expect(thrown([], [shot(1, 520, 310)])).toEqual([]);
    expect(thrown([], [{ ...shot(4, 520, 310, 2), landed: true as const }])).toEqual([]);
  });

  it("chirp for as long as a thrown bomb flies, with a sweep for each 30 pixels of the original it rises", () => {
    const field = { height: 720, gravity: 0.2 };
    const low = chirp(field, 720);
    const high = chirp(field, 100);
    // As long as the simulation flies the bomb over level ground
    expect(low.time).toBeCloseTo(funkyFlight(field, funkyUp(field, 720)));
    expect(high.time).toBeLessThan(low.time);
    // A Funky Bomb that goes off low throws its bombs higher: more sweeps. Measured in the original: 5 for a rise of 150
    const rise = (y: number) => funkyRise(field, funkyUp(field, y)) / ORIGINAL_SCALE;
    expect(low.sweeps).toBe(Math.round(rise(720) / 30));
    expect(low.sweeps).toBeGreaterThan(high.sweeps);
    expect(high.sweeps).toBeGreaterThanOrEqual(1);
  });

  it("tell the height a shot left from: the top of the tank it was fired from", () => {
    expect(leftFrom([], [shot(1, 130, 370)], tanks)).toBe(400);
    expect(leftFrom([], [shot(1, 880, 280)], tanks)).toBe(300);
    // Not for a shot that was already in the air, one that is far from the tanks, or a thrown bomb
    expect(leftFrom([shot(1, 130, 370)], [shot(1, 180, 320)], tanks)).toBeNull();
    expect(leftFrom([], [shot(1, 500, 100)], tanks)).toBeNull();
    expect(leftFrom([], [shot(1, 130, 370, 0)], tanks)).toBeNull();
  });

  it("tell what an explosion hits as the simulation reckons it when the explosion has faded (issue 290)", () => {
    const ground = 600;
    const shields = [0, 20, 300];
    for (const weapon of ["baby-missile", "missile", "baby-nuke"]) {
      for (const shield of shields) {
        for (const away of [0, 12, 30, 60, 400]) {
          for (const owner of [0, 1]) {
            const target = tank(1, { x: 600, y: ground, shield, shieldMax: shield });
            const field: FieldState = {
              width: 1280,
              height: 720,
              terrain: Array.from({ length: 1280 }, () => [ground, 720]),
              tanks: [tank(0, { x: 60, y: ground }), target],
              wind: 0,
              walls: "none"
            };
            let shots: Shot[] = [{ id: 1, owner, weapon, x: 600 + away, y: ground - 2, vx: 0, vy: 200 }];
            let told: ReturnType<typeof blastHits> | undefined;
            let damage = 0;
            let zapped = false;
            for (let step = 0; step < 1000 && shots.length > 0; step++) {
              const before = field.tanks.map((each) => ({ ...each }));
              const next = stepShots(field, shots);
              // The tank that goes up afterwards, and the fall into the crater, are not of this explosion
              shots = next.shots.filter((shot) => !shot.death && !shot.landing);
              for (const event of next.events) {
                if (event.event === "explode") told = blastHits(event, before, owner);
                if (event.event === "damage") damage = Math.max(damage, event.amount);
                if (event.event === "shield") zapped = true;
              }
            }
            expect(told, `${weapon}, ${shield}, ${away}, ${owner}`).toBeDefined();
            expect({ damage: Math.min(100, told!.damage), shield: told!.shield }).toEqual({ damage, shield: zapped });
            // Heard where the tank is that it hits (issue 411)
            if (damage > 0 || zapped) expect(told!.x).toBe(target.x);
          }
        }
      }
    }
  });

  it("tell a tank that the projectile struck from one that the blast only reaches, as the simulation has it (issue 474)", () => {
    const slopes = [0, 0.6, -1.2];
    const tops = { x: 600, ground: 500 };
    let struck = 0;
    let beside = 0;
    for (const weapon of ["missile", "nuke"]) {
      for (const slope of slopes) {
        for (const shield of [{}, { shield: 20, shieldMax: 100, repels: 1.6 }]) {
          // From above at and beside the tank, and level at its side
          const drops = [-40, -15, -14, -8, 0, 9, 14, 15, 20, 40].map((dx) => ({ dx, up: 200, vx: 0, vy: 300 }));
          const level = [0, 5, 11].map((up) => ({ dx: -80, up, vx: 900, vy: 0 }));
          for (const { dx, up, vx, vy } of [...drops, ...level]) {
            const ground = (x: number) => Math.round(tops.ground - slope * (x - tops.x));
            const field: FieldState = {
              width: 1280,
              height: 720,
              // A hill under the tank, so that a shot from the side meets it and not the ground on the way
              terrain: Array.from({ length: 1280 }, (_, x) => [Math.abs(x - tops.x) < 40 ? ground(x) : 700, 720]),
              tanks: [tank(0, { x: 100, y: 700 }), tank(1, { x: tops.x, y: ground(tops.x), width: 28, ...shield })],
              wind: 0,
              walls: "none"
            };
            let shots: Shot[] = [{ id: 1, owner: 0, weapon, x: tops.x + dx, y: ground(tops.x) - up, vx, vy }];
            for (let step = 0; step < 1000 && shots.length > 0; step++) {
              const before = field.tanks.map((each) => ({ ...each }));
              // The same step with tanks that nothing can strike, their shields as they are: an explosion that is not
              // there too was where a tank stopped the shot
              const without = {
                ...field,
                terrain: field.terrain.map((column) => [...column]),
                tanks: before.map((each) => ({ ...each, width: -1 }))
              };
              const alone = stepShots(without, structuredClone(shots));
              const next = stepShots(field, shots);
              shots = next.shots.filter((shot) => !shot.death && !shot.landing);
              for (const event of next.events) {
                if (event.event !== "explode") continue;
                // On a slope there is dirt on the tank too, where the uphill side of the tank is in the ground: there
                // the simulation stops the shot at the tank, before the dirt (hitsTank), and both go off there
                const target = before[1];
                const onBody =
                  Math.abs(event.x - target.x) <= 14 && event.y <= target.y && event.y >= target.y - TANK_HEIGHT;
                const truth =
                  onBody ||
                  !alone.events.some(
                    (other) => other.event === "explode" && other.x === event.x && other.y === event.y
                  );
                const told = blastHits(event, before, 0);
                expect(told.direct !== undefined, `${weapon}, ${slope}, ${dx}, ${up}`).toBe(truth);
                if (truth) {
                  struck++;
                  // As loud as the energy it takes from the tank
                  expect(told.direct).toEqual({ damage: told.damage, x: tops.x });
                } else beside++;
              }
            }
          }
        }
      }
    }
    expect(struck).toBeGreaterThan(20);
    expect(beside).toBeGreaterThan(20);
  });

  it("tell no struck tank by the charges of a Sandhog, which dig their way to it (issue 474)", () => {
    const at = { x: 300, y: 395, radius: 30 };
    expect(blastHits({ ...at, weapon: "missile" }, [tank(0)]).direct).toEqual({ damage: expect.any(Number), x: 300 });
    expect(blastHits({ ...at, weapon: "sandhog" }, [tank(0)]).damage).toBeGreaterThan(0);
    expect(blastHits({ ...at, weapon: "sandhog" }, [tank(0)]).direct).toBeUndefined();
    // A roller goes off on the ground under a tank that it reaches, which on a slope is lower than the tank
    expect(blastHits({ ...at, y: 408, weapon: "roller" }, [tank(0)]).direct).toBeDefined();
    expect(blastHits({ ...at, y: 408, weapon: "missile" }, [tank(0)]).direct).toBeUndefined();
  });

  it("tell of no hit by what only digs, throws dirt or burns, nor of a tank that is a wreck", () => {
    const at = { x: 300, y: 395, radius: 40 };
    expect(blastHits({ ...at, weapon: "missile" }, [tank(0)]).damage).toBeGreaterThan(50);
    for (const weapon of ["riot-bomb", "dirt-ball", "digger", "tracer", "napalm", "unknown"]) {
      expect(blastHits({ ...at, weapon }, [tank(0)])).toEqual({ damage: 0, shield: false });
    }
    expect(blastHits({ ...at, weapon: "missile" }, [tank(0, { energy: 0 })])).toEqual({ damage: 0, shield: false });
  });

  it("hear a tank that falls, and one that is destroyed", () => {
    expect(tankSounds([tank(0)], [tank(0, { y: 460 })], false)).toEqual([{ sound: "fall", drop: 60, id: 0 }]);
    // A tank that sinks a little with the ground, or stays, or is lifted to a new place, does not fall
    expect(tankSounds([tank(0)], [tank(0, { y: 405 })], true)).toEqual([]);
    expect(tankSounds([tank(0)], [tank(0)], true)).toEqual([]);
    expect(tankSounds([tank(0)], [tank(0, { y: 300 })], false)).toEqual([]);
    expect(tankSounds([tank(0)], [tank(0, { energy: 0 })], true)).toEqual([{ sound: "destroyed", id: 0 }]);
    // Damage that leaves it standing has the sound of the explosion only, and a wreck is destroyed only once
    expect(tankSounds([tank(0)], [tank(0, { energy: 40 })], true)).toEqual([]);
    expect(tankSounds([tank(0, { energy: 0 })], [tank(0, { energy: 0 })], true)).toEqual([]);
    // Each tank by its own id, and one that is new is not heard
    expect(tankSounds([tank(1)], [tank(0, { y: 500 }), tank(1, { energy: 0, y: 500 })], true)).toEqual([
      { sound: "destroyed", id: 1 },
      { sound: "fall", drop: 100, id: 1 }
    ]);
  });

  it("hear a shield that an explosion hits, and one that is gone", () => {
    const up = { shield: 100, shieldMax: 100 };
    expect(tankSounds([tank(0, up)], [tank(0, { ...up, shield: 70 })], true)).toEqual([{ sound: "shield-hit", id: 0 }]);
    expect(tankSounds([tank(0, up)], [tank(0)], true)).toEqual([{ sound: "shield-down", strength: 100, id: 0 }]);
    // A shield that is put up, or as it was, is not hit
    expect(tankSounds([tank(0)], [tank(0, up)], true)).toEqual([{ sound: "shield-up", strength: 100, id: 0 }]);
    expect(tankSounds([tank(0, up)], [tank(0, up)], true)).toEqual([]);
    // A weaker shield put up in place of a stronger one is not a hit either
    expect(tankSounds([tank(0, up)], [tank(0, { shield: 60, shieldMax: 60 })], true)).toEqual([
      { sound: "shield-up", strength: 60, id: 0 }
    ]);
    // With nothing going off, a plain shield that is weaker stopped a projectile earlier, or was taken down: not now
    expect(tankSounds([tank(0, up)], [tank(0, { ...up, shield: 90 })], false)).toEqual([]);
    expect(tankSounds([tank(0, up)], [tank(0)], false)).toEqual([]);
  });

  it("hear a tank drive, put up a shield and use a battery (issue 300)", () => {
    const up = { shield: 100, shieldMax: 100 };
    // A step with fuel moves a tank sideways, also up and down a little, and a slip takes it further
    expect(tankSounds([tank(0)], [tank(0, { x: 302, y: 398 })], false)).toEqual([{ sound: "drive", id: 0 }]);
    expect(tankSounds([tank(0)], [tank(0, { x: 260, y: 440 })], false)).toEqual([
      { sound: "fall", drop: 40, id: 0 },
      { sound: "drive", id: 0 }
    ]);
    // Ground that goes from under it does not
    expect(tankSounds([tank(0)], [tank(0, { y: 404 })], false)).toEqual([]);
    // A battery, and a whole shield in place of one that was hit
    expect(tankSounds([tank(0, { energy: 40 })], [tank(0, { energy: 50 })], false)).toEqual([
      { sound: "battery", id: 0 }
    ]);
    expect(tankSounds([tank(0, { ...up, shield: 20 })], [tank(0, up)], false)).toEqual([
      { sound: "shield-up", strength: 100, id: 0 }
    ]);
    // Nothing of a wreck
    expect(tankSounds([tank(0, { energy: 0 })], [tank(0, { energy: 0, x: 310 })], false)).toEqual([]);
  });

  it("hear a Force Shield throw a projectile back and a Mag Deflector push one away", () => {
    const force = { shield: 100, shieldMax: 100, deflects: true };
    const mag = { shield: 100, shieldMax: 100, repels: 3 };
    expect(tankSounds([tank(0, force)], [tank(0, { ...force, shield: 90 })], false)).toEqual([
      { sound: "bounce", id: 0 }
    ]);
    expect(tankSounds([tank(0, mag)], [tank(0, { ...mag, shield: 95 })], false)).toEqual([{ sound: "push", id: 0 }]);
    // The last of the shield went with it
    expect(tankSounds([tank(0, { ...force, shield: 5 })], [tank(0)], false)).toEqual([
      { sound: "bounce", id: 0 },
      { sound: "shield-down", strength: 100, id: 0 }
    ]);
    // In an explosion such a shield is hit as any other
    expect(tankSounds([tank(0, force)], [tank(0, { ...force, shield: 60 })], true)).toEqual([
      { sound: "shield-hit", id: 0 }
    ]);
  });

  it("tell how long a tank falls, as the field shows it", () => {
    expect(fallTime(0)).toBe(0);
    // At 900 pixels a second faster each second: 450 pixels in a second
    expect(fallTime(450)).toBeCloseTo(1);
    expect(fallTime(112.5)).toBeCloseTo(0.5);
  });

  it("hear a projectile that a plain shield stopped", () => {
    const shielded = [tank(0), tank(1, { x: 600, y: 400, shield: 50, shieldMax: 50 })];
    const coming = [shot(1, 540, 340)];
    const near = [shot(1, 560, 360)];
    // It was flying at the shield, and is gone
    expect(absorbed(coming, near, [], shielded)).toBe(1);
    // It is still there, or it flew another way, or nothing tells where it was going
    expect(absorbed(coming, near, [shot(1, 580, 380)], shielded)).toBe(0);
    expect(absorbed([shot(1, 580, 340)], near, [], shielded)).toBe(0);
    expect(absorbed([], near, [], shielded)).toBe(0);
    // No shield, the shield of the one who fired, a wreck, and the shields that turn a projectile away
    expect(absorbed(coming, near, [], [tank(0), tank(1, { x: 600 })])).toBe(0);
    expect(absorbed(coming, near, [], [tank(0, { x: 600, shield: 50, shieldMax: 50 })])).toBe(0);
    expect(absorbed(coming, near, [], [tank(1, { x: 600, shield: 50, shieldMax: 50, energy: 0 })])).toBe(0);
    expect(absorbed(coming, near, [], [tank(1, { x: 600, shield: 50, shieldMax: 50, deflects: true })])).toBe(0);
    expect(absorbed(coming, near, [], [tank(1, { x: 600, shield: 50, shieldMax: 50, repels: 3 })])).toBe(0);
    // What has landed and digs is not flying into anything
    expect(absorbed(coming, [{ ...near[0], landed: true as const }], [], shielded)).toBe(0);
  });

  it("burn the marks of Napalm into the dirt with the terrain, and let them fall with it", () => {
    const terrain = [
      [60, 100],
      [60, 100],
      [60, 100]
    ];
    const burnt: number[][] = [[], [], []];
    settleDirt(terrain, [{ op: "scorch", x: 1, depths: [2] }], 100, burnt);
    expect(burnt[1]).toEqual([60, 60 + SCORCH_REACH]);
    // A hole under the marks: they fall with the dirt they are in
    settleDirt(terrain, [{ op: "carve", x: 1, y: 80, r: 1 }, { op: "settle" }], 100, burnt);
    expect(burnt[1]).toEqual([63, 63 + SCORCH_REACH]);
  });

  it("hear the dirt that falls when the terrain settles", () => {
    const height = 100;
    const ground = () => [
      [60, 100],
      [60, 100],
      [60, 100],
      [60, 100]
    ];
    // A hole at the surface leaves nothing in the air
    const open = ground();
    expect(settleDirt(open, [{ op: "carve", x: 1, y: 60, r: 1 }, { op: "settle" }], height)).toBe(0);
    // A hole under the surface does: the dirt over it falls, in each column of the hole
    const cave = ground();
    const fallen: number[] = [];
    expect(
      settleDirt(cave, [{ op: "carve", x: 1, y: 80, r: 1 }, { op: "settle" }], height, undefined, false, fallen)
    ).toBe(3);
    expect(cave[1]).toEqual([63, 100]);
    // Which columns it fell in, for the dust of the diggers
    expect(fallen).toEqual([0, 1, 2]);
    // Without settling nothing falls, and the changes are still made
    const hanging = ground();
    expect(settleDirt(hanging, [{ op: "carve", x: 1, y: 80, r: 1 }], height)).toBe(0);
    expect(hanging[1]).toEqual([60, 79, 82, 100]);
    expect(settleDirt(hanging, [{ op: "settle" }], height)).toBe(3);
    expect(settleDirt(hanging, [{ op: "settle" }], height)).toBe(0);
  });

  it("raise the flight tone with how high the highest projectile is above where it left, as measured", () => {
    const from = 500;
    const pixel = FLIGHT_PER_PIXEL / ORIGINAL_SCALE;
    expect(flightPitch([], from)).toBeNull();
    // 1,010 Hz as it leaves, whatever the height it leaves from, and 7.94 Hz more for each pixel of the original
    expect(FLIGHT_START).toBe(1010);
    expect(FLIGHT_PER_PIXEL).toBe(7.94);
    expect(flightPitch([shot(1, 100, 500)], from)).toBeCloseTo(1010);
    expect(flightPitch([shot(1, 100, 200)], 200)).toBeCloseTo(1010);
    expect(flightPitch([shot(1, 100, 400)], from)).toBeCloseTo(1010 + 100 * pixel);
    // As much lower below where it left
    expect(flightPitch([shot(1, 100, 540)], from)).toBeCloseTo(1010 - 40 * pixel);
    // Where it is sideways does not matter, and of many the highest is heard
    expect(flightPitch([shot(1, 900, 400)], from)).toBeCloseTo(1010 + 100 * pixel);
    expect(flightPitch([shot(1, 100, 700), shot(2, 100, 240)], from)).toBeCloseTo(1010 + 260 * pixel);
    // Far above and far below it stays within what can be listened to
    expect(flightPitch([shot(1, 100, -9000)], from)).toBe(FLIGHT_MOST);
    expect(flightPitch([shot(1, 100, 5000)], from)).toBe(FLIGHT_LEAST);
    // What digs or rolls after it has landed has no tone, nor do the bombs a weapon threw
    expect(flightPitch([{ ...shot(1, 100, 300), landed: true as const }, shot(2, 100, 300, 0)], from)).toBeNull();
  });

  it("follows the speed of what flies with Flight Sounds at Vel, as measured", () => {
    // A move in a telling of 50 ms at the speed of a power: 0.02 pixels of the original a step for each unit of it
    const at = (power: number) => (SPEED_PER_POWER * power * SHOTS_INTERVAL) / 1000;
    const pixels = (power: number) => power * 0.02;
    // 1,010 Hz standing still, as at the top of a shot fired straight up, and 74 Hz more for each pixel a step
    expect(FLIGHT_PER_SPEED).toBe(74);
    expect(speedPitch([shot(1, 100, 300)], [shot(1, 100, 300)])).toBeCloseTo(1010);
    expect(speedPitch([shot(1, 100, 300)], [shot(1, 100, 300 - at(300))])).toBeCloseTo(1010 + 74 * pixels(300));
    // By its whole speed: sideways counts as much as up or down
    const side = at(500) * Math.cos(Math.PI / 3);
    const up = at(500) * Math.sin(Math.PI / 3);
    expect(speedPitch([shot(1, 100, 300)], [shot(1, 100 + side, 300 - up)])).toBeCloseTo(1010 + 74 * pixels(500));
    expect(speedPitch([shot(1, 100, 300)], [shot(1, 100 + side, 300)])).toBeCloseTo(1010 + 74 * pixels(250));
    // Of several the fastest is heard
    expect(speedPitch([shot(1, 0, 0), shot(2, 0, 0)], [shot(1, at(200), 0), shot(2, at(700), 0)])).toBeCloseTo(
      1010 + 74 * pixels(700)
    );
    // Nothing flies: no tone; a shot just fired has no speed yet; a jump through a wall is not a speed
    expect(speedPitch([shot(1, 0, 0)], [])).toBeNull();
    expect(speedPitch([], [shot(1, 100, 300)])).toBeUndefined();
    expect(speedPitch([shot(1, 0, 300)], [shot(1, 1200, 300)])).toBeUndefined();
    // What has landed and the bombs a weapon threw have no tone
    expect(speedPitch([shot(1, 0, 0)], [{ ...shot(1, 5, 0), landed: true as const }, shot(2, 5, 0, 0)])).toBeNull();
  });

  it("hear a roller roll and the heads of a digger or a sandhog dig while they are on the ground, by the heaviest", () => {
    const on = (weapon: string, landed = true) => ({
      ...shot(1, 0, 0),
      weapon,
      ...(landed ? { landed: true as const } : {})
    });
    expect(heaviness("baby-roller")).toBe(0);
    expect(heaviness("roller")).toBe(0.5);
    expect(heaviness("heavy-digger")).toBe(1);
    // In the air it is only flying; on the ground it rolls
    expect(working([on("roller", false)], ROLLING)).toBeNull();
    expect(working([on("baby-roller"), on("heavy-roller")], ROLLING)).toBe(1);
    expect(working([on("roller")], DIGGING)).toBeNull();
    expect(working([on("baby-digger")], DIGGING)).toBe(0);
    expect(working([on("sandhog")], DIGGING)).toBe(0.5);
    // What else is on the ground (napalm that spills, liquid dirt) neither rolls nor digs
    expect(working([on("napalm"), on("liquid-dirt")], [...ROLLING, ...DIGGING])).toBeNull();
    expect(working([], ROLLING)).toBeNull();
  });
});
