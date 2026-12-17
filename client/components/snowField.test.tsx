import { cleanup, render } from "@testing-library/react";
import React from "react";
import { afterEach, expect, it, vi } from "vitest";

import { Scenery } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import Field from "./Field";
import { drawFlakes, snowsIn } from "./snowfall";
import { drawStorm } from "./storm";

vi.mock("./snowfall", async (original) => ({ ...(await original<object>()), drawFlakes: vi.fn() }));
vi.mock("./storm", async (original) => ({ ...(await original<object>()), drawStorm: vi.fn(() => null) }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.mocked(drawFlakes).mockClear();
  vi.mocked(drawStorm).mockClear();
});

/** Draws the first frame of a round with a scenery, on a canvas that takes all that is drawn. */
function draw(scenery: Scenery) {
  const gradient = { addColorStop: () => {} };
  const image = (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
  const context: Record<string | symbol, unknown> = {
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    measureText: () => ({ width: 10 }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createImageData: image,
    getImageData: (_x: number, _y: number, w: number, h: number) => image(w, h)
  };
  const all = new Proxy(context, { get: (of, name) => (name in of ? of[name] : () => {}) });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(all as never);
  const field = createField([1, 2], createRandom(1), 0, "none", {}, "small", DEFAULT_LAND, scenery);
  render(<Field boxed field={field} players={[]} wind={30} />);
}

const seedOf = (snows: boolean) =>
  Array.from({ length: 100 }, (_, seed) => seed).find(
    (seed) => snowsIn({ sky: "storm", ground: "snow", mountain: "snow", seed }) === snows
  )!;

it("it snows in the rounds that have snow, in the place of the rain of a storm, and in no others", () => {
  draw({ sky: "storm", ground: "snow", mountain: "snow", seed: seedOf(true) });
  expect(drawFlakes).toHaveBeenCalled();
  expect(vi.mocked(drawStorm).mock.lastCall!.at(-1)).toEqual({ level: 0, strength: 0 });
  cleanup();
  vi.mocked(drawFlakes).mockClear();

  draw({ sky: "storm", ground: "snow", mountain: "snow", seed: seedOf(false) });
  draw({ sky: "storm", ground: "snow", seed: seedOf(true) });
  expect(drawFlakes).not.toHaveBeenCalled();
  expect(vi.mocked(drawStorm).mock.lastCall!.at(-1)).not.toEqual({ level: 0, strength: 0 });
});
