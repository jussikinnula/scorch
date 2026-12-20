// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TANK_TYPES } from "../../shared/protocol";
import { TANK_HEIGHT, TANK_WIDTHS } from "../../shared/sim/field";
import TankPicture, { drawTankPicture, PICTURE } from "./TankPicture";

// The page has no styles in the tests: the ones of the game are put on it
const css = readFileSync(resolve(process.cwd(), "client", "index.css"), "utf8");

afterEach(() => {
  cleanup();
  document.head.querySelectorAll("style[data-test]").forEach((style) => style.remove());
  vi.restoreAllMocks();
});

/** A canvas that keeps where each line goes and how wide it is, and where each body is: in pixels of the field. */
function recorder() {
  const strokes: { points: [number, number][]; width: number }[] = [];
  let points: [number, number][] = [];
  const context = {
    lineWidth: 1,
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    beginPath: () => (points = []),
    moveTo: (x: number, y: number) => points.push([x, y]),
    lineTo: (x: number, y: number) => points.push([x, y]),
    stroke: () => strokes.push({ points, width: context.lineWidth }),
    save() {},
    restore() {},
    setTransform() {},
    translate() {},
    rotate() {},
    drawImage() {},
    putImageData() {}
  };
  return { context, strokes };
}

describe("The picture of a tank", () => {
  it.each(TANK_TYPES)("has room for the whole barrel and body of a %s (#473)", (type) => {
    // In jsdom a canvas has no context: the bodies are drawn by images that are not made, the barrels are recorded
    const { context, strokes } = recorder();
    drawTankPicture(context as unknown as CanvasRenderingContext2D, type, "#d04040");

    expect(strokes.length).toBeGreaterThan(0);
    for (const { points, width } of strokes) {
      // The ends of a barrel are round: half its width further in each direction, and its edge is smoothed over half a
      // pixel more
      for (const [x, y] of points) {
        expect(y - width / 2).toBeGreaterThanOrEqual(0.5);
        expect(x - width / 2).toBeGreaterThanOrEqual(0);
        expect(x + width / 2).toBeLessThanOrEqual(PICTURE.width);
      }
    }
    // The body stands on the bottom row, its top under the top of the canvas and its sides within it
    const ground = PICTURE.over + PICTURE.height - 1;
    expect(ground - TANK_HEIGHT).toBeGreaterThanOrEqual(0);
    expect(TANK_WIDTHS[type]).toBeLessThanOrEqual(PICTURE.width);
  });

  it("takes as much height in the page as before, the room for the barrel over it (#473)", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const style = document.createElement("style");
    style.dataset.test = "";
    style.textContent = css;
    document.head.append(style);
    const { container } = render(
      <ol className="standings">
        <li>
          <span className="standings__tank">
            <TankPicture type="triple" color="#d04040" />
          </span>
        </li>
      </ol>
    );

    const canvas = container.querySelector("canvas")!;
    const { width, marginTop } = getComputedStyle(canvas);
    // The canvas is as wide as before and higher by the room over the picture, and the margin takes that room back:
    // what the picture takes in the row is as high as the 40x22 pixels of the field that it was before
    expect(width).toBe(`${2.4 * parseFloat(getComputedStyle(container.querySelector("ol")!).fontSize)}px`);
    const high = (parseFloat(width) * canvas.height) / canvas.width;
    expect(high + parseFloat(marginTop)).toBeCloseTo((parseFloat(width) * 22) / 40);
  });
});
