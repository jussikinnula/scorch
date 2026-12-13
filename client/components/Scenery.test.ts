import { describe, expect, it } from "vitest";

import { Scenery, SKIES } from "../../shared/protocol";
import { createRandom } from "../../shared/sim/random";
import {
  bandStops,
  CAVE_DARKEST,
  caveBands,
  cloudLumps,
  colorAt,
  DIRT_COLORS,
  dirtColor,
  drawScenery,
  stormDepth,
  stormEdge
} from "./Scenery";
import { windText } from "./Wind";

/** A canvas that only remembers what was filled, and with what. */
function recorder() {
  const rects: { style: string; x: number; y: number; width: number; height: number }[] = [];
  const fills: string[] = [];
  const gradients: [number, string][][] = [];
  const context = {
    fillStyle: "",
    fillRect(x: number, y: number, width: number, height: number) {
      rects.push({ style: String(this.fillStyle), x, y, width, height });
    },
    fill() {
      fills.push(String(this.fillStyle));
    },
    createLinearGradient() {
      const stops: [number, string][] = [];
      gradients.push(stops);
      return { addColorStop: (at: number, color: string) => stops.push([at, color]) };
    },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    arc() {}
  };
  return { context: context as unknown as CanvasRenderingContext2D, rects, fills, gradients };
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

describe("the cave of the Cavern sky", () => {
  const shadeOf = (color: string) => Number(color.match(/\d+/)![0]) / 0x51;

  it("is bands of the colour of the dirt, darkest in the middle and lighter towards the top and the bottom", () => {
    const bands = caveBands("#51fb51");
    // About 7.7 rows of the original each
    expect(bands).toHaveLength(57);
    expect(bands[1][0] - bands[0][0]).toBeCloseTo(7.72, 1);
    const shades = bands.map(([, color]) => shadeOf(color));
    const middle = shades.indexOf(Math.min(...shades));
    expect(Math.abs(middle - 28)).toBeLessThanOrEqual(1);
    for (let i = 1; i <= middle; i++) expect(shades[i]).toBeLessThanOrEqual(shades[i - 1]);
    for (let i = middle + 1; i < shades.length; i++) expect(shades[i]).toBeGreaterThanOrEqual(shades[i - 1]);
    // As measured: about a sixth of the dirt in the middle and four fifths at the edges
    expect(Math.min(...shades)).toBeCloseTo(CAVE_DARKEST, 1);
    expect(shades[0]).toBeCloseTo(0.8, 1);
    expect(shades[56]).toBeCloseTo(0.8, 1);
  });

  it("is in the hue of the dirt", () => {
    const [, color] = caveBands("#db9271")[0];
    const [red, green, blue] = color.match(/\d+/g)!.map(Number);
    expect(red / 0xdb).toBeCloseTo(green / 0x92, 1);
    expect(red / 0xdb).toBeCloseTo(blue / 0x71, 1);
  });
});

describe("the skies smoothed (issue 234)", () => {
  it("go through the colour of each band at its middle, and keep the first and the last at the ends", () => {
    const stops = bandStops([
      [0, "#000000"],
      [110, "#646464"],
      [330, "#c8c8c8"]
    ]);
    expect(stops).toEqual([
      [0, "#000000"],
      [0.125, "#000000"],
      [0.5, "#646464"],
      [0.875, "#c8c8c8"],
      [1, "#c8c8c8"]
    ]);
    expect(colorAt(stops, 0.3125)).toEqual([50, 50, 50]);
    expect(colorAt(stops, 0)).toEqual([0, 0, 0]);
    expect(colorAt(stops, 1)).toEqual([200, 200, 200]);
  });

  it("keep the measured colours of a sky as the stops of its gradient", () => {
    const canvas = recorder();
    drawScenery(
      canvas.context,
      0,
      0,
      635,
      440,
      { sky: "sunset", ground: "earth", seed: 3 },
      { bands: "smooth", cloud: "steps" }
    );
    const colors = canvas.gradients[0].map(([, color]) => color);
    expect(colors[0]).toBe("#2c2c8a");
    expect(colors).toContain("#7575ff");
    expect(colors).toContain("#ff5151");
    expect(colors).toContain("#ff962c");
    expect(colors.at(-1)).toBe("#ffe304");
    // Shaded and Stormy too, and the cloud of the storm is shaded from black
    const storm = recorder();
    drawScenery(
      storm.context,
      0,
      0,
      635,
      440,
      { sky: "storm", ground: "earth", seed: 3 },
      { bands: "smooth", cloud: "hard" }
    );
    expect(storm.gradients[0][0][1]).toBe("rgb(32, 32, 154)");
    expect(storm.gradients[1][0][1]).toBe("#000");
    expect(storm.gradients[1].at(-1)![1]).toBe("rgb(97, 97, 97)");
  });

  it("draw the same wave of the storm cloud as a curve as the steps have", () => {
    // The smooth edge is the wave of the steps before it is rounded to whole rows
    const knots = Array.from({ length: 18 }, (_, i) => 17 + (i % 3) * 5);
    expect(stormDepth(knots, 0)).toBe(17);
    expect(stormDepth(knots, 42)).toBe(22);
    expect(stormDepth(knots, 21)).toBeCloseTo(19.5);
    const random = createRandom(5);
    const edge = stormEdge(createRandom(5));
    const smooth = Array.from({ length: 18 }, () => 17 + random() * 11);
    edge.forEach((depth, x) => expect(Math.abs(depth - stormDepth(smooth, x))).toBeLessThanOrEqual(0.5));
  });

  it("texture the edge of the cloud with a ripple of a row at most, the same for the same round", () => {
    const lumps = cloudLumps(3);
    expect(lumps).toHaveLength(636);
    expect(Math.max(...lumps.map(Math.abs))).toBeLessThanOrEqual(1);
    expect(cloudLumps(3)).toEqual(lumps);
  });
});
