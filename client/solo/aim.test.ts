import { describe, expect, it } from "vitest";

import { WallMode } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { launch, stepShots } from "../../shared/sim/shots";
import { DEFAULT_WEAPON } from "../../shared/weapons";
import { Aim, Attempt, chooseAim, COMPUTER_KINDS, ComputerKind, drawKinds, hasLineOfFire } from "./aim";

/** Level ground with the tank that aims at 180 and the others at the given places. */
function battlefield(wind: number, ...xs: number[]) {
  const field = createField(xs.map((_, id) => id).concat(xs.length), () => 0.5, 0, "none");
  field.wind = wind;
  field.terrain = field.terrain.map(() => [500, field.height]);
  [180, ...xs].forEach((x, id) => Object.assign(field.tanks[id], { x, y: 500 }));
  return field;
}

/** The same with a hill between the tank that aims and the others. */
function hilly(walls: WallMode, x: number) {
  const field = battlefield(0, x);
  field.walls = walls;
  for (let column = 360; column < 440; column++) field.terrain[column] = [180, field.height];
  return field;
}

/** Fires an aim of the first tank on a copy of the field: where the shot ended, and what it took of the second tank. */
function fire(field: ReturnType<typeof battlefield>, aim: Aim) {
  const copy = structuredClone(field);
  let shots = [launch({ ...copy.tanks[0], ...aim }, 1)];
  let x = shots[0].x;
  let damage = 0;
  for (let i = 0; i < 900 && shots.length; i++) {
    const next = stepShots(copy, shots);
    x = next.events.find((event) => event.event === "explode")?.x ?? next.shots[0]?.x ?? x;
    for (const event of next.events) if (event.event === "damage" && event.id === 1) damage += event.amount;
    shots = next.shots;
  }
  return { x, damage };
}

const request = (field: ReturnType<typeof battlefield>, kind: ComputerKind, seed = 1) => ({
  field,
  shooter: 0,
  kind,
  seed,
  weapon: DEFAULT_WEAPON
});

describe("computer tank aiming", () => {
  it("a Tosser uses the last miss to adjust power and respects the tank's energy", () => {
    const field = battlefield(0, 650);
    const previous = { target: 1, angle: 52, power: 350 };
    const short = chooseAim({ ...request(field, "tosser"), attempt: { ...previous, impactX: 450 } });
    const long = chooseAim({ ...request(field, "tosser"), attempt: { ...previous, impactX: 850 } });
    expect(short?.power).toBeGreaterThan(previous.power);
    expect(long?.power).toBeLessThan(previous.power);
    field.tanks[0].energy = 15;
    for (const kind of COMPUTER_KINDS) expect(chooseAim(request(field, kind))?.power).toBeLessThanOrEqual(150);
    field.tanks[0].energy = 0;
    for (const kind of COMPUTER_KINDS) expect(chooseAim(request(field, kind))).toBeNull();
  });

  it("a Tosser starts as a Moron and gets closer shot by shot", () => {
    for (const [wind, seed] of [
      [0, 1],
      [120, 2],
      [-120, 3]
    ]) {
      const field = battlefield(wind, 760);
      const first = chooseAim(request(field, "tosser", seed))!;
      expect(first).toEqual(chooseAim(request(field, "moron", seed)));
      const errors: number[] = [];
      let attempt: Attempt | undefined;
      let aim = first;
      for (let shot = 0; shot < 8; shot++) {
        const { x } = fire(field, aim);
        errors.push(Math.abs(760 - x));
        attempt = { ...aim, impactX: x };
        aim = chooseAim({ ...request(field, "tosser", seed * 100 + shot), attempt })!;
      }
      expect(errors[0]).toBeGreaterThan(60);
      expect(Math.min(...errors.slice(-3))).toBeLessThan(30);
      expect(Math.max(...errors.slice(-3))).toBeLessThan(errors[0]);
    }
  });

  it("a Spoiler hits across open ground in any wind and gravity, without mutating the real field", () => {
    for (const [seed, { wind, x, gravity }] of [
      { wind: 0, x: 520, gravity: 0.2 },
      { wind: 160, x: 750, gravity: 0.2 },
      { wind: -160, x: 1000, gravity: 0.2 },
      { wind: 80, x: 650, gravity: 0.5 }
    ].entries()) {
      const field = { ...battlefield(wind, x), gravity };
      const before = structuredClone(field);
      const aim = chooseAim(request(field, "spoiler", seed))!;
      expect(field).toEqual(before);
      expect(fire(field, aim).damage).toBeGreaterThan(0);
      // A Moron is nowhere near
      expect(Math.abs(x - fire(field, chooseAim(request(field, "moron", seed))!).x)).toBeGreaterThan(
        Math.abs(x - fire(field, aim).x)
      );
    }
  });

  it("a Spoiler aims harder the heavier the gravity of the field is", () => {
    const field = battlefield(0, 650);
    const usual = chooseAim(request(field, "spoiler"))!.power;
    expect(chooseAim(request({ ...field, gravity: 0.5 }, "spoiler"))!.power).toBeGreaterThan(usual * 1.3);
    expect(chooseAim(request({ ...field, gravity: 0.05 }, "spoiler"))!.power).toBeLessThan(usual * 0.7);
  });

  it("a Spoiler does not correct for viscous air, and falls short in it", () => {
    const clear = battlefield(0, 900);
    const viscous = { ...clear, viscosity: 10 };
    const aim = chooseAim(request(viscous, "spoiler"))!;
    expect(aim).toEqual(chooseAim(request(clear, "spoiler")));
    expect(fire(clear, aim).damage).toBeGreaterThan(0);
    expect(fire(viscous, aim).damage).toBe(0);
    expect(fire(viscous, aim).x).toBeLessThan(850);
  });

  it("a Shooter hits with a low flat shot along a straight line of fire, and does not lob over a hill", () => {
    for (const x of [420, 700, 1100]) {
      const open = battlefield(0, x);
      expect(hasLineOfFire(open, open.tanks[0], open.tanks[1])).toBe(true);
      const aim = chooseAim(request(open, "shooter"))!;
      expect(aim.angle).toBeLessThanOrEqual(25);
      expect(fire(open, aim).damage).toBeGreaterThan(0);
    }
    // To the left as well
    const left = battlefield(0, 900);
    left.tanks[0].x = 1000;
    left.tanks[1].x = 300;
    expect(chooseAim(request(left, "shooter"))!.angle).toBeGreaterThanOrEqual(155);

    const hill = hilly("none", 650);
    expect(hasLineOfFire(hill, hill.tanks[0], hill.tanks[1])).toBe(false);
    // Behind a hill it is a Moron, where a Spoiler finds the way over
    for (let seed = 1; seed <= 5; seed++) {
      expect(chooseAim(request(hill, "shooter", seed))).toEqual(chooseAim(request(hill, "moron", seed)));
    }
    expect(fire(hill, chooseAim(request(hill, "spoiler"))!).damage).toBeGreaterThan(0);
  });

  it("a Shooter does not count the wind", () => {
    const calm = battlefield(0, 1100);
    const windy = battlefield(-200, 1100);
    expect(chooseAim(request(windy, "shooter"))).toEqual(chooseAim(request(calm, "shooter")));
  });

  it("a Poolshark shoots as a Shooter, and off the walls when they rebound and a hill is in the way", () => {
    const open = battlefield(0, 700);
    expect(chooseAim(request(open, "poolshark"))).toEqual(chooseAim(request(open, "shooter")));
    const rubber = hilly("rubber", 650);
    const aim = chooseAim(request(rubber, "poolshark"))!;
    expect(fire(rubber, aim).damage).toBeGreaterThan(0);
    // The same shot is lost without the walls, and then a Poolshark is no better than a Shooter
    expect(fire(hilly("none", 650), aim).damage).toBe(0);
    const none = hilly("none", 650);
    expect(chooseAim(request(none, "poolshark"))).toEqual(chooseAim(request(none, "shooter")));
  });

  it("a Chooser takes the method that fits: the straight shot, the walls, or shot by shot", () => {
    const open = battlefield(0, 700);
    expect(chooseAim(request(open, "chooser"))).toEqual(chooseAim(request(open, "shooter")));
    const rubber = hilly("rubber", 650);
    expect(chooseAim(request(rubber, "chooser"))).toEqual(chooseAim(request(rubber, "poolshark")));
    const hill = hilly("none", 650);
    const attempt = { target: 1, angle: 60, power: 400, impactX: 380 };
    expect(chooseAim({ ...request(hill, "chooser"), attempt })).toEqual(
      chooseAim({ ...request(hill, "tosser"), attempt })
    );
    expect(chooseAim({ ...request(hill, "chooser"), attempt })).not.toEqual(
      chooseAim({ ...request(hill, "shooter"), attempt })
    );
  });

  it("the kinds that try their shots out correct shot by shot when they may not", () => {
    const field = battlefield(0, 650);
    const attempt = { target: 1, angle: 52, power: 350, impactX: 450 };
    expect(chooseAim({ ...request(field, "spoiler"), attempt, simulate: false })).toEqual(
      chooseAim({ ...request(field, "tosser"), attempt })
    );
  });

  it("a Cyborg goes for the weak, the leader and those that attacked it, and the others for the nearest", () => {
    const field = battlefield(0, 400, 700, 1000);
    const target = (kind: ComputerKind, more: object = {}) =>
      chooseAim({ ...request(field, kind), simulate: false, ...more })?.target;
    for (const kind of COMPUTER_KINDS) expect(target(kind)).toBe(1);
    expect(target("cyborg", { leader: 3 })).toBe(3);
    expect(target("cyborg", { leader: 3, attackers: [2] })).toBe(2);
    expect(target("tosser", { leader: 3, attackers: [2] })).toBe(1);
    field.tanks[3].energy = 30;
    expect(target("cyborg")).toBe(3);
    expect(target("cyborg", { attackers: [2] })).toBe(3);
    expect(target("spoiler")).toBe(1);
    // It changes its mind when things change, where the others keep to the tank they shot at
    const attempt = { target: 2, angle: 50, power: 400, impactX: 600 };
    expect(target("cyborg", { attempt })).toBe(3);
    expect(target("tosser", { attempt })).toBe(2);
    field.tanks[3].energy = 0;
    expect(target("cyborg")).toBe(1);
  });

  it("an Unknown is one of the seven kinds, the same for the same seed", () => {
    const unknowns = Array.from({ length: 9 }, () => "unknown" as const);
    const seen = new Set<ComputerKind>();
    for (let seed = 1; seed <= 20; seed++) {
      const kinds = drawKinds(unknowns, createRandom(seed));
      expect(kinds).toEqual(drawKinds(unknowns, createRandom(seed)));
      for (const kind of kinds) {
        expect(COMPUTER_KINDS).toContain(kind);
        seen.add(kind);
      }
    }
    expect([...seen].sort()).toEqual([...COMPUTER_KINDS].sort());
    expect(drawKinds(["cyborg", "unknown", "moron"], createRandom(1))).toMatchObject({ 0: "cyborg", 2: "moron" });
  });
});

describe("computer tanks in a game of teams", () => {
  it("do not aim at a teammate, however near or weak it is", () => {
    // The tank at 300 is the nearest, and for a Cyborg the weakest
    const field = battlefield(0, 300, 900);
    field.tanks[1].energy = 10;
    for (const kind of COMPUTER_KINDS) {
      expect(chooseAim(request(field, kind))?.target).toBe(1);
      expect(chooseAim({ ...request(field, kind), allies: [1] })?.target).toBe(2);
    }
  });

  it("do not keep to a target that has become a teammate, and do not fire when only teammates are left", () => {
    const field = battlefield(0, 300, 900);
    const attempt = { target: 1, angle: 52, power: 350, impactX: 280 };
    expect(chooseAim({ ...request(field, "tosser"), attempt })?.target).toBe(1);
    expect(chooseAim({ ...request(field, "tosser"), attempt, allies: [1] })?.target).toBe(2);
    expect(chooseAim({ ...request(field, "tosser"), allies: [1, 2] })).toBeNull();
  });

  it("try out their shots so that they do not come down on a teammate", () => {
    // A teammate stands right in front of the target: the shot that is best without it hurts it
    const field = battlefield(0, 620, 650);
    const free = chooseAim({ ...request(field, "spoiler"), seed: 3 })!;
    const careful = chooseAim({ ...request(field, "spoiler"), seed: 3, allies: [1] })!;
    expect(careful.target).toBe(2);
    const damageTo = (aim: Aim, id: number) => {
      const copy = structuredClone(field);
      let shots = [launch({ ...copy.tanks[0], ...aim }, 1)];
      let damage = 0;
      for (let i = 0; i < 900 && shots.length; i++) {
        const next = stepShots(copy, shots);
        for (const event of next.events) if (event.event === "damage" && event.id === id) damage += event.amount;
        shots = next.shots;
      }
      return damage;
    };
    expect(damageTo(careful, 1)).toBeLessThanOrEqual(damageTo(free, 1));
  });
});
