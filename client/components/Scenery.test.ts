import { describe, expect, it } from "vitest";

import { Scenery, SKIES } from "../../shared/protocol";
import { createRandom } from "../../shared/sim/random";
import { DIRT_COLORS, dirtColor, drawScenery, stormEdge } from "./Scenery";
import { windText } from "./Wind";

/** A canvas that only remembers what was filled, and with what. */
function recorder() {
  const rects: { style: string; x: number; y: number; width: number; height: number }[] = [];
  const fills: string[] = [];
  const context = {
    fillStyle: "",
    fillRect(x: number, y: number, width: number, height: number) {
      rects.push({ style: String(this.fillStyle), x, y, width, height });
    },
    fill() {
      fills.push(String(this.fillStyle));
    },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    arc() {}
  };
  return { context: context as unknown as CanvasRenderingContext2D, rects, fills };
}

const draw = (sky: Scenery["sky"], ground: Scenery["ground"] = "earth") => {
  const canvas = recorder();
  const dirt = drawScenery(canvas.context, 0, 0, 635, 440, { sky, ground, seed: 3 });
  return { ...canvas, dirt };
};

describe("the scenery of a round", () => {
  it("colours the dirt with one of the six flat colours of the original, drawn from the seed", () => {
    const colors = Array.from({ length: 120 }, (_, seed) => {
      const canvas = recorder();
      return drawScenery(canvas.context, 0, 0, 635, 440, { sky: "plain", ground: "earth", seed });
    });
    expect(new Set(colors)).toEqual(new Set(DIRT_COLORS));
    // The same round has the same colour on every screen, whatever its sky
    for (const sky of SKIES) expect(draw(sky).dirt).toBe(dirtColor({ seed: 3 }));
  });

  it("draws each sky with the colours measured from the original", () => {
    expect(draw("plain").rects[0]).toMatchObject({ style: "#24247d", width: 635, height: 440 });
    // Shaded goes from pure blue at the top to a light blue at the bottom
    const shaded = draw("shaded").rects;
    expect(shaded[0].style).toBe("rgb(0, 0, 255)");
    expect(shaded.at(-1)!.style).toBe("rgb(112, 112, 255)");
    // Sunset is in bands from dark blue through red to yellow
    const sunset = draw("sunset");
    expect(sunset.rects[0].style).toBe("#2c2c8a");
    expect(sunset.rects.find((rect) => rect.y >= 282)?.style).toBe("#ff5151");
    expect(sunset.rects.at(-1)!.style).toBe("#ffe304");
    // A storm has a black band of cloud at the top of a blue that darkens downwards
    const storm = draw("storm");
    expect(storm.rects[0].style).toBe("rgb(32, 32, 154)");
    expect(storm.fills[0]).toBe("rgb(0, 0, 0)");
  });

  it("has a yellow sun in some of the sunsets only, as the original", () => {
    const suns = Array.from({ length: 40 }, (_, seed) => {
      const canvas = recorder();
      drawScenery(canvas.context, 0, 0, 635, 440, { sky: "sunset", ground: "earth", seed });
      return canvas.fills.includes("#ffff00");
    });
    expect(suns.filter(Boolean).length).toBeGreaterThan(5);
    expect(suns.filter((sun) => !sun).length).toBeGreaterThan(5);
  });

  it("scatters stars thicker at the top of the sky than at the bottom", () => {
    const stars = draw("stars").rects.slice(1);
    const top = stars.filter((star) => star.y < 110).length;
    const bottom = stars.filter((star) => star.y >= 330).length;
    expect(top).toBeGreaterThan(2 * bottom);
    // About 35 in a thousand pixels at the top, as in the original
    expect(top / (635 * 110)).toBeGreaterThan(0.025);
    expect(top / (635 * 110)).toBeLessThan(0.04);
  });

  it("draws the same sky from the same seed on every screen", () => {
    for (const sky of SKIES) expect(draw(sky).rects).toEqual(draw(sky).rects);
  });
});

describe("the wind", () => {
  it("is written as the original writes it in the corner of the field", () => {
    expect(windText(0)).toBe("No Wind");
    expect(windText(88)).toBe("Wind: 88 ▶");
    expect(windText(-45)).toBe("◀ Wind: 45");
  });
});

describe("stormEdge", () => {
  it("is a gentle wave as that of the original: 17 to 28 rows deep, and never a step of more than a row", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const edge = stormEdge(createRandom(seed));
      expect(edge).toHaveLength(635);
      expect(Math.min(...edge)).toBeGreaterThanOrEqual(17);
      expect(Math.max(...edge)).toBeLessThanOrEqual(28);
      edge.forEach((depth, i) => {
        if (i > 0) expect(Math.abs(depth - edge[i - 1])).toBeLessThanOrEqual(1);
      });
      // It does wave: not one level line
      expect(Math.max(...edge) - Math.min(...edge)).toBeGreaterThanOrEqual(4);
    }
  });

  it("is the same for the same round", () => {
    expect(stormEdge(createRandom(7))).toEqual(stormEdge(createRandom(7)));
  });
});
