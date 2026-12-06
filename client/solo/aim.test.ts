import { describe, expect, it } from "vitest";

import { createField } from "../../shared/sim/field";
import { launch, stepShots } from "../../shared/sim/shots";
import { DEFAULT_WEAPON } from "../../shared/weapons";
import { Aim, chooseAim } from "./aim";

function battlefield(wind: number, x: number) {
  const field = createField([0, 1], () => 0.5, 0, "none");
  field.wind = wind;
  field.terrain = field.terrain.map(() => [500, field.height]);
  Object.assign(field.tanks[0], { x: 180, y: 500 });
  Object.assign(field.tanks[1], { x, y: 500 });
  return field;
}

function impact(field: ReturnType<typeof battlefield>, aim: Aim) {
  let shots = [launch({ ...field.tanks[0], ...aim }, 1)];
  let x = shots[0].x;
  for (let i = 0; i < 540 && shots.length; i++) {
    const next = stepShots(field, shots);
    x = next.events.find((event) => event.event === "explode")?.x ?? next.shots[0]?.x ?? x;
    shots = next.shots;
  }
  return x;
}

describe("computer tank aiming", () => {
  it("uses the last miss to adjust power and respects the tank's energy", () => {
    const field = battlefield(0, 650);
    const request = { field, shooter: 0, difficulty: "normal" as const, seed: 1, weapon: DEFAULT_WEAPON };
    const previous = { target: 1, angle: 52, power: 350 };
    const short = chooseAim({ ...request, attempt: { ...previous, impactX: 450 } });
    const long = chooseAim({ ...request, attempt: { ...previous, impactX: 850 } });
    expect(short?.power).toBeGreaterThan(previous.power);
    expect(long?.power).toBeLessThan(previous.power);
    field.tanks[0].energy = 15;
    expect(chooseAim(request)?.power).toBeLessThanOrEqual(150);
    field.tanks[0].energy = 0;
    expect(chooseAim(request)).toBeNull();
  });

  it("aims harder the heavier the gravity of the field is", () => {
    const field = battlefield(0, 650);
    const request = { shooter: 0, difficulty: "normal" as const, seed: 1, weapon: DEFAULT_WEAPON };
    const usual = chooseAim({ ...request, field })!.power;
    expect(chooseAim({ ...request, field: { ...field, gravity: 0.5 } })!.power).toBeGreaterThan(usual * 1.3);
    expect(chooseAim({ ...request, field: { ...field, gravity: 0.05 } })!.power).toBeLessThan(usual * 0.7);
    // On Hard the shot is tried out with the gravity of the field, and lands near
    const heavy = { ...field, gravity: 0.5 };
    const aim = chooseAim({ ...request, difficulty: "hard", field: heavy })!;
    expect(Math.abs(650 - impact(heavy, aim))).toBeLessThan(60);
  });

  it("lands closer on Hard across fixed distances and winds without mutating the real field", () => {
    const cases = [
      { wind: 0, x: 520 },
      { wind: 160, x: 750 },
      { wind: -160, x: 1000 }
    ];
    const errors = (difficulty: "easy" | "normal" | "hard") =>
      cases
        .map(({ wind, x }, seed) => {
          const field = battlefield(wind, x);
          const before = battlefield(wind, x);
          const aim = chooseAim({ field, shooter: 0, difficulty, weapon: DEFAULT_WEAPON, seed });
          expect(field).toEqual(before);
          return Math.abs(x - impact(field, aim!));
        })
        .reduce((sum, distance) => sum + distance, 0);

    const easy = errors("easy");
    const normal = errors("normal");
    const hard = errors("hard");
    expect(normal).toBeLessThan(easy);
    expect(hard).toBeLessThan(normal);
  });
});
