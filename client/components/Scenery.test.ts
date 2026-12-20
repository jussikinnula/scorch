import { describe, expect, it } from "vitest";

import { LAND_FORMS, Scenery, SKIES } from "../../shared/protocol";
import {
  bandStops,
  CAVE_DARKEST,
  caveBands,
  caveStops,
  DIRT_COLORS,
  dirtColor,
  FORM_DIRTS,
  drawScenery,
  smoothStops
} from "./Scenery";
import { windText } from "./Wind";

/** A canvas that only remembers what was filled, and with what. */
function recorder() {
  const rects: { style: string; x: number; y: number; width: number; height: number }[] = [];
  const fills: string[] = [];
  const gradients: [number, string][][] = [];
  const radials: [number, string][][] = [];
  const context = {
    fillStyle: "",
    globalCompositeOperation: "source-over",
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
    createRadialGradient() {
      const stops: [number, string][] = [];
      radials.push(stops);
      return { addColorStop: (at: number, color: string) => stops.push([at, color]) };
    },
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    arc() {}
  };
  return { context: context as unknown as CanvasRenderingContext2D, rects, fills, gradients, radials };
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

  it("draws the dirt among those of the original that suit the form of the land (issue 467)", () => {
    for (const form of LAND_FORMS) {
      const colors = new Set(Array.from({ length: 200 }, (_, seed) => dirtColor({ seed, form })));
      expect(colors, form).toEqual(new Set(FORM_DIRTS[form]));
      for (const color of FORM_DIRTS[form]) expect(DIRT_COLORS).toContain(color);
    }
    // Classic is drawn as the dirt always was
    for (let seed = 0; seed < 50; seed++) expect(dirtColor({ seed, form: "classic" })).toBe(dirtColor({ seed }));
  });

  it("draws each sky with the colours measured from the original, at the middles of their bands", () => {
    expect(draw("plain").rects[0]).toMatchObject({ style: "#24247d", width: 635, height: 440 });
    /** The colour of the gradient of a sky at a row of the original. */
    const at = (gradient: [number, string][], row: number) =>
      gradient.find(([place]) => Math.abs(place - row / 440) < 1e-9)?.[1];
    // Shaded goes from pure blue at the top to a light blue at the bottom
    const shaded = draw("shaded").gradients[0];
    expect(shaded[0][1]).toBe("rgb(0, 0, 255)");
    expect(at(shaded, 15.5 * 1.5)).toBe("rgb(4, 4, 255)");
    expect(shaded.at(-1)![1]).toBe("rgb(112, 112, 255)");
    // Sunset goes from dark blue through red to yellow
    const sunset = draw("sunset").gradients[0];
    expect(sunset[0][1]).toBe("rgb(44, 44, 138)");
    expect(at(sunset, (126 + 141) / 2)).toBe("rgb(117, 117, 255)");
    expect(at(sunset, (282 + 298) / 2)).toBe("rgb(255, 81, 81)");
    expect(at(sunset, (345 + 360) / 2)).toBe("rgb(255, 150, 44)");
    expect(sunset.at(-1)![1]).toBe("rgb(255, 227, 4)");
    // A storm has a blue that darkens downwards; its cloud is our own (stormCloud.test.ts)
    const storm = draw("storm");
    expect(storm.gradients[0][0][1]).toBe("rgb(32, 32, 154)");
    expect(at(storm.gradients[0], 49 * 1.5)).toBe("rgb(28, 28, 150)");
    expect(storm.gradients[0].at(-1)![1]).toBe("rgb(0, 0, 122)");
    // The cave in the colour of the dirt, darkest in the middle
    const cave = draw("cavern").gradients[0];
    const bands = caveBands(dirtColor({ seed: 3 }));
    expect(at(cave, 220)).toBe(bands[28][1]);
    expect(at(cave, bands[0][0] + 220 / 57)).toBe(bands[0][1]);
  });

  it("has a sun in some of the sunsets only, as the original, but one that looks real (issue 276)", () => {
    const suns = Array.from({ length: 40 }, (_, seed) => {
      const canvas = recorder();
      drawScenery(canvas.context, 0, 0, 635, 440, { sky: "sunset", ground: "earth", seed });
      return canvas;
    });
    const drawn = suns.filter((canvas) => canvas.fills.length > 0);
    expect(drawn.length).toBeGreaterThan(5);
    expect(suns.length - drawn.length).toBeGreaterThan(5);
    // Its disc is white in the middle and darkens to orange at its edge, not the flat yellow of the original
    const face = drawn[0].radials.at(-1)!;
    expect(face[0][1]).toBe("#ffffff");
    expect(face.at(-1)![1]).toBe("#ff9e30");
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
  });

  it("go through the stops smoothly, straight where they are and with no corner where the colours turn", () => {
    const smooth = smoothStops([
      [0, "#000000"],
      [0.25, "#404040"],
      [0.5, "#808080"],
      [0.75, "#404040"],
      [1, "#000000"]
    ]);
    // Through every stop, with the colour of the stop
    for (const [place, grey] of [
      [0, 0],
      [0.25, 64],
      [0.5, 128],
      [0.75, 64],
      [1, 0]
    ]) {
      expect(smooth.find(([at]) => at === place)![1]).toEqual([grey, grey, grey]);
    }
    // Straight between stops in a line, and level at the top of the turn, where a straight gradient has a corner
    expect(smooth.find(([at]) => at === 0.125)![1][0]).toBeCloseTo(32);
    const top = smooth.findIndex(([at]) => at === 0.5);
    // (a straight gradient changes by 8 in a step of the curve there)
    expect(128 - smooth[top - 1][1][0]).toBeLessThan(2);
    expect(128 - smooth[top + 1][1][0]).toBe(128 - smooth[top - 1][1][0]);
    // And never past a stop
    for (const [, [grey]] of smooth) expect(grey).toBeLessThanOrEqual(128);
  });

  it("have no seam in the darkest middle of the cave", () => {
    const smooth = smoothStops(caveStops("#9a6545"));
    const middle = smooth.findIndex(([at]) => Math.abs(at - 0.5) < 1e-9);
    // How fast the red changes from a stop of the curve to the next
    const change = (i: number) => (smooth[i + 1][1][0] - smooth[i][1][0]) / (smooth[i + 1][0] - smooth[i][0]);
    // The colour turns gradually: the steps on either side of the middle are as small as each other, and far smaller
    // than those of the straight part beyond the band of the middle, where a straight gradient would turn at once
    expect(Math.abs(change(middle) + change(middle - 1))).toBeLessThan(1);
    expect(change(middle)).toBeLessThan(change(middle + 24) / 3);
    // The colours of the two bands beside the middle, which the curve is left to, stay within 2 levels of the measured
    const bands = bandStops(caveBands("#9a6545"));
    for (const i of [28, 30]) {
      const [place, color] = bands[i];
      const drawn = smooth.find(([at]) => Math.abs(at - place) < 1e-9)![1];
      color.match(/\d+/g)!.forEach((value, k) => expect(Math.abs(drawn[k] - Number(value))).toBeLessThan(2));
    }
    expect(smooth[middle][1][0]).toBeLessThanOrEqual(Math.min(...smooth.map(([, [red]]) => red)));
  });
});
