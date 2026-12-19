import { afterEach, describe, expect, it } from "vitest";

import { setStickOn, STICK, STICK_KEY, StickMotion, useStickOn } from "./thumbStick";
import { act, renderHook } from "@testing-library/react";

/** Holds the stick for so long, in frames of 16 ms, and adds up the steps. */
const hold = (motion: StickMotion, ms: number) => {
  const total = { angle: 0, power: 0 };
  for (let left = ms; left > 0; left -= 16) {
    const steps = motion.tick(Math.min(16, left));
    total.angle += steps.angle ?? 0;
    total.power += steps.power ?? 0;
  }
  return total;
};

describe("the thumb stick (#378)", () => {
  it("does nothing near the middle", () => {
    const motion = new StickMotion();
    expect(motion.move(0.1, -0.1)).toEqual({});
    expect(hold(motion, 2000)).toEqual({ angle: 0, power: 0 });
  });

  it("turns the turret left when pushed left, as the button does, and right when pushed right", () => {
    const left = new StickMotion();
    expect(left.move(-0.5, 0)).toEqual({ angle: 1 });
    expect(hold(left, 1000).angle).toBeGreaterThan(0);
    const right = new StickMotion();
    expect(right.move(0.5, 0)).toEqual({ angle: -1 });
    expect(hold(right, 1000).angle).toBeLessThan(0);
  });

  it("gives more power when pushed up and less when pushed down", () => {
    const up = new StickMotion();
    expect(up.move(0, -0.5)).toEqual({ power: 1 });
    expect(hold(up, 1000).power).toBeGreaterThan(0);
    const down = new StickMotion();
    expect(down.move(0, 0.5)).toEqual({ power: -1 });
    expect(hold(down, 1000).power).toBeLessThan(0);
  });

  it("locks to the way it is pushed first, until it comes back to the middle", () => {
    const motion = new StickMotion();
    motion.move(-0.5, 0);
    // The thumb slides up while it turns the turret: the power stays
    expect(motion.move(-0.4, -0.9)).toEqual({});
    expect(hold(motion, 1000).power).toBe(0);
    motion.move(0, 0);
    expect(motion.move(0, -0.9)).toEqual({ power: 1 });
    expect(hold(motion, 500).angle).toBe(0);
  });

  it("goes a single step on a short push, and sweeps when pushed all the way for a while", () => {
    const little = new StickMotion();
    expect(little.move(-0.3, 0)).toEqual({ angle: 1 });
    expect(hold(little, 100).angle).toBe(0);
    const far = new StickMotion();
    far.move(-1, 0);
    // The whole of the turret's turn, 180 degrees, within four seconds
    expect(hold(far, 4000).angle).toBeGreaterThanOrEqual(180);
  });

  it("goes faster the further it is pushed", () => {
    const near = new StickMotion();
    near.move(0, -0.4);
    const far = new StickMotion();
    far.move(0, -1);
    expect(hold(far, 1500).power).toBeGreaterThan(3 * hold(near, 1500).power);
  });

  it("goes faster the longer it is held, and a light push stays slow", () => {
    const motion = new StickMotion();
    motion.move(0, -1);
    const first = hold(motion, 300).power;
    hold(motion, STICK.ramp);
    expect(hold(motion, 300).power).toBeGreaterThan(5 * first);
    const light = new StickMotion();
    light.move(0, -0.3);
    hold(light, 5000);
    // Under 60 a second however long it is held, of the 500 of a full push
    expect(hold(light, 1000).power).toBeLessThan(60);
  });

  it("springs back when let go, and starts slowly again", () => {
    const motion = new StickMotion();
    motion.move(-1, 0);
    hold(motion, 3000);
    motion.release();
    expect(hold(motion, 500)).toEqual({ angle: 0, power: 0 });
    motion.move(-1, 0);
    expect(hold(motion, 200).angle).toBeLessThan(5);
  });
});

describe("the setting of the thumb stick", () => {
  afterEach(() => window.localStorage.clear());

  it("is on at first, and stays off once turned off, also when the page is loaded again", () => {
    const { result } = renderHook(() => useStickOn());
    expect(result.current).toBe(true);
    act(() => setStickOn(false));
    expect(result.current).toBe(false);
    expect(window.localStorage.getItem(STICK_KEY)).toBe("off");
    expect(renderHook(() => useStickOn()).result.current).toBe(false);
    act(() => setStickOn(true));
    expect(result.current).toBe(true);
    expect(window.localStorage.getItem(STICK_KEY)).toBeNull();
  });
});
