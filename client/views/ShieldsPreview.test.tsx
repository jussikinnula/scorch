import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TankState } from "../../shared/protocol";
import App from "../App";
import { shieldLook, shieldRing } from "../components/Field";
import { drawShieldDraft, ShieldMoment, ShieldStage } from "../components/shieldTrial";
import ShieldsPreview from "./ShieldsPreview";

vi.mock("../sound/sound", async (original) => ({
  ...(await original<typeof import("../sound/sound")>()),
  useMusic: () => {}
}));

/** A context of a canvas that only keeps the rectangles it is given, and does nothing else. */
function recorder() {
  const rects: [number, number, number, number][] = [];
  const context = new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, name) => {
      if (name === "rect") return (...box: [number, number, number, number]) => rects.push(box);
      if (name in target) return target[name];
      return () => ({ addColorStop: () => {} });
    },
    set: (target, name, value) => {
      target[name] = value;
      return true;
    }
  });
  return { context: context as unknown as CanvasRenderingContext2D, rects };
}

describe("the trial of the shields", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.location.hash = "";
  });

  it("is the page of its address, though nothing links to it", async () => {
    window.location.hash = "#/shields";
    render(<App apiUrl="" />);
    expect(await screen.findByRole("heading", { name: "Shields as bubbles" })).toBeTruthy();
    cleanup();
    window.location.hash = "#/";
    const { container } = render(<App apiUrl="" />);
    expect(container.querySelector('a[href^="#/shields"]')).toBeNull();
  });

  it("shows how it is now first, and every draft of what is compared beside it", () => {
    render(<ShieldsPreview />);
    const panes = () => screen.getAllByRole("img", { name: "The playing field" });
    const titles = () => [...document.querySelectorAll("figcaption")].map((caption) => caption.firstChild?.textContent);
    expect(panes()).toHaveLength(5);
    expect(titles()[0]).toBe("0 · Now");
    for (const [compare, count] of [
      ["A hit", 5],
      ["Force Shield bounce", 4],
      ["Weak, up and down", 4],
      ["The chosen ones beside now", 2]
    ] as const) {
      fireEvent.click(screen.getByRole("button", { name: compare }));
      expect(panes()).toHaveLength(count);
      expect(titles()[0]).toBe("0 · Now");
    }
  });

  it("draws a bubble only where the sky is, never over the dirt beside the tank", () => {
    vi.stubGlobal(
      "Path2D",
      class {
        moveTo() {}
        lineTo() {}
        closePath() {}
        arc() {}
      }
    );
    // Flat ground at 300, and a bank of dirt from 260 down to the right of the tank
    const terrain = Array.from({ length: 400 }, (_, x) => [x > 215 ? 260 : 300, 400]);
    const tank = {
      id: 1,
      x: 200,
      y: 300,
      angle: 90,
      power: 500,
      energy: 100,
      shield: 100,
      shieldMax: 100
    } as TankState;
    const look = shieldLook(tank);
    const stage: ShieldStage = {
      tank,
      look,
      ring: shieldRing(tank, look, terrain),
      bars: null,
      terrain,
      height: 400,
      sky: "plain",
      pixel: 1,
      soft: false
    };
    const moment: ShieldMoment = { time: 0, left: 1, grow: 1, fall: 0, hits: [], bounce: null };
    const { context, rects } = recorder();
    drawShieldDraft(context, stage, { bubble: "glass", hit: "ripple", bounce: "membrane", life: "flicker" }, moment);
    expect(rects.length).toBeGreaterThan(0);
    for (const [x, y, , height] of rects) expect(y + height).toBeLessThanOrEqual(x > 215 ? 260 : 300);
    expect(rects.some(([x]) => x > 215)).toBe(true);
  });
});
