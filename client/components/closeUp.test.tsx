import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { createField, TANK_HEIGHT, TURRET_LENGTH } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import Field, { AIM_LINE, aimLine, CLOSE_UP_LOW, closeUpLayout, partShown } from "./Field";
import { CLOSE_UP_LEAST, CLOSE_UP_SCALE, SHOT_HOLD, shotFollowed, subjectOf } from "./CloseUp";
import { readStyle, RECOMMENDED } from "./closeUpTrial";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const FIELD = { width: 1280, height: 720 };

describe("closeUpLayout", () => {
  it("has the point in the middle across and a little low, a pixel of the field at the scale", () => {
    const layout = closeUpLayout(FIELD, 400, 200, { x: 600, y: 400 }, 4);
    expect(layout.scale).toBe(4);
    expect(layout.near).toBe(true);
    // The point is drawn at the middle across and CLOSE_UP_LOW down
    expect(layout.left + 600 * 4).toBe(200);
    expect(layout.top + 400 * 4).toBe(Math.round(200 * CLOSE_UP_LOW));
  });

  it("shows nothing beside the field at its edges and corners", () => {
    for (const point of [
      { x: 0, y: 0 },
      { x: 1280, y: 0 },
      { x: 0, y: 720 },
      { x: 1280, y: 720 }
    ]) {
      const { left, top, scale } = closeUpLayout(FIELD, 400, 200, point, 4);
      expect(left).toBeLessThanOrEqual(0);
      expect(top).toBeLessThanOrEqual(0);
      expect(left + FIELD.width * scale).toBeGreaterThanOrEqual(400);
      expect(top + FIELD.height * scale).toBeGreaterThanOrEqual(200);
    }
    // The corner is at the corner of the canvas
    expect(closeUpLayout(FIELD, 400, 200, { x: 0, y: 0 }, 4)).toMatchObject({ left: 0, top: 0 });
    expect(closeUpLayout(FIELD, 400, 200, { x: 1280, y: 720 }, 4)).toMatchObject({ left: 400 - 5120, top: 200 - 2880 });
  });

  it("puts a field smaller than the canvas in its middle", () => {
    expect(closeUpLayout({ width: 80, height: 40 }, 400, 200, { x: 0, y: 0 }, 2)).toMatchObject({ left: 120, top: 60 });
  });

  it("is in whole pixels of the canvas", () => {
    const { left, top } = closeUpLayout(FIELD, 401, 199, { x: 600.3, y: 400.7 }, 4.3);
    expect(Number.isInteger(left) && Number.isInteger(top)).toBe(true);
  });
});

describe("partShown", () => {
  it("is the part of the field that a layout shows on its canvas", () => {
    const layout = closeUpLayout(FIELD, 400, 200, { x: 600, y: 400 }, 4);
    const part = partShown(layout, 400, 200);
    expect(part).toEqual({ x: 550, y: (400 * 4 - Math.round(200 * CLOSE_UP_LOW)) / 4, width: 100, height: 50 });
    expect(part.x + part.width / 2).toBe(600);
  });
});

describe("aimLine", () => {
  it("goes on from the tip of the barrel the way it points", () => {
    const tank = { id: 0, x: 100, y: 300, angle: 90, power: 500, energy: 100, shield: 0, shieldMax: 0 };
    const { from, to } = aimLine(tank);
    expect(from.x).toBeCloseTo(100);
    expect(from.y).toBeCloseTo(300 - TANK_HEIGHT - TURRET_LENGTH);
    expect(to.x).toBeCloseTo(100);
    expect(to.y).toBeCloseTo(from.y - AIM_LINE);
    const left = aimLine({ ...tank, angle: 180 });
    expect(left.to.x).toBeCloseTo(left.from.x - AIM_LINE);
  });
});

describe("The close-up", () => {
  it("shows a tank about 40 pixels of the page wide, as issue 379 asks (35 to 45)", () => {
    expect(28 * CLOSE_UP_SCALE).toBeGreaterThanOrEqual(35);
    expect(28 * CLOSE_UP_SCALE).toBeLessThanOrEqual(45);
  });

  it("shows the place under a finger first, then a shot if it follows shots, then the own tank", () => {
    const finger = { x: 1, y: 1 };
    const shot = { x: 2, y: 2 };
    const tank = { x: 3, y: 3 };
    const style = (flight: "stay" | "follow" | "away") => ({ flight });
    expect(subjectOf(style("follow"), finger, shot, tank)).toEqual({ subject: "finger", at: finger });
    expect(subjectOf(style("away"), finger, shot, tank)).toEqual({ subject: "finger", at: finger });
    expect(subjectOf(style("follow"), null, shot, tank)).toEqual({ subject: "shot", at: shot });
    expect(subjectOf(style("stay"), null, shot, tank)).toEqual({ subject: "tank", at: tank });
    expect(subjectOf(style("away"), null, shot, tank)).toEqual({ subject: "none", at: null });
    expect(subjectOf(style("away"), null, null, tank)).toEqual({ subject: "tank", at: tank });
    expect(subjectOf(style("stay"), null, null, null)).toEqual({ subject: "none", at: null });
  });

  it("follows the first shot in the air, and stays where it was last seen for a while, if that is on the field", () => {
    const flying = [
      { x: 10, y: 20 },
      { x: 30, y: 40 }
    ];
    const seen = shotFollowed(null, flying, 1000, FIELD);
    expect(seen).toEqual({ at: { x: 10, y: 20 }, seen: 1000 });
    expect(shotFollowed(seen, [], 1000 + SHOT_HOLD, FIELD)).toBe(seen);
    expect(shotFollowed(seen, [], 1001 + SHOT_HOLD, FIELD)).toBeNull();
    // A shot that left the field is not waited for where it left it
    const out = shotFollowed(null, [{ x: 400, y: -50 }], 1000, FIELD);
    expect(shotFollowed(out, [], 1100, FIELD)).toBeNull();
    expect(shotFollowed(null, [], 1000, FIELD)).toBeNull();
  });

  it("is drawn only where it has room for it", () => {
    expect(CLOSE_UP_LEAST).toBe(100);
  });
});

describe("The trial of the close-up", () => {
  it("reads what was kept, with the recommended look for what is missing or not known", () => {
    expect(readStyle(null)).toEqual(RECOMMENDED);
    expect(readStyle({ place: "under", flight: "away", lift: false, line: true })).toEqual({
      place: "under",
      flight: "away",
      lift: false,
      line: true
    });
    expect(readStyle({ place: "sideways", flight: 3, lift: "yes" })).toEqual(RECOMMENDED);
  });
});

/** A field on the page whose box is 390 by 219 pixels at its top left corner, as on a phone held upright. */
function phoneField(props: Partial<React.ComponentProps<typeof Field>>) {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(390);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(219);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 0,
    right: 390,
    bottom: 219,
    width: 390,
    height: 219,
    x: 0,
    y: 0,
    toJSON: () => ({})
  });
  onTestFinished(() => void vi.restoreAllMocks());
  vi.stubGlobal("devicePixelRatio", 1);
  render(<Field boxed field={createField([1, 2], createRandom(1))} players={[]} {...props} />);
  return screen.getByRole("img", { name: "The playing field" });
}

const touch = (type: string, x: number, y: number) =>
  Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }), { pointerType: "touch" });

describe("A finger on the field of a tall phone (issue 380)", () => {
  it("tells the place under it as it moves, nearest to the field beside it, and nothing once lifted", () => {
    const onLook = vi.fn();
    const canvas = phoneField({ onLook });
    act(() => void canvas.dispatchEvent(touch("pointerdown", 195, 109.5)));
    expect(onLook).toHaveBeenLastCalledWith({ x: 640, y: 360 });
    act(() => void canvas.dispatchEvent(touch("pointermove", -20, 300)));
    expect(onLook).toHaveBeenLastCalledWith({ x: 0, y: 720 });
    act(() => void canvas.dispatchEvent(touch("pointerup", 0, 0)));
    expect(onLook).toHaveBeenLastCalledWith(null);
    expect(canvas.classList.contains("field--looking")).toBe(true);
  });

  it("chooses the target of a guidance system where it is lifted, once, when it is to", () => {
    const onPoint = vi.fn();
    const canvas = phoneField({ onLook: () => {}, onPoint, chooseOnLift: true });
    act(() => void canvas.dispatchEvent(touch("pointerdown", 10, 10)));
    act(() => void canvas.dispatchEvent(touch("pointermove", 195, 109.5)));
    expect(onPoint).not.toHaveBeenCalled();
    act(() => void canvas.dispatchEvent(touch("pointerup", 195, 109.5)));
    expect(onPoint).toHaveBeenCalledWith({ x: 640, y: 360 });
    // The click the browser makes of the same touch does not choose again
    fireEvent.click(canvas, { clientX: 195, clientY: 109.5 });
    expect(onPoint).toHaveBeenCalledTimes(1);
  });

  it("chooses only with a tap, as before, when the lifted finger is not to", () => {
    const onPoint = vi.fn();
    const canvas = phoneField({ onLook: () => {}, onPoint });
    act(() => void canvas.dispatchEvent(touch("pointerdown", 195, 109.5)));
    act(() => void canvas.dispatchEvent(touch("pointerup", 195, 109.5)));
    expect(onPoint).not.toHaveBeenCalled();
    fireEvent.click(canvas, { clientX: 195, clientY: 109.5 });
    expect(onPoint).toHaveBeenCalledWith({ x: 640, y: 360 });
  });

  it("is not followed for a mouse, and not at all on a field that has no close-up", () => {
    const onLook = vi.fn();
    const canvas = phoneField({ onLook });
    act(
      () =>
        void canvas.dispatchEvent(
          Object.assign(new MouseEvent("pointerdown", { bubbles: true, clientX: 9, clientY: 9 }), {
            pointerType: "mouse"
          })
        )
    );
    expect(onLook).not.toHaveBeenCalled();
    cleanup();
    expect(phoneField({}).classList.contains("field--looking")).toBe(false);
  });
});
