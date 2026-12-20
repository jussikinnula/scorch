import { describe, expect, it } from "vitest";

import { Scenery, SKIES } from "../../shared/protocol";
import { DIRT_COLORS } from "./Scenery";
import { FAR_LOOK, FAR_LOOKS, farLayers, footAlpha, FOOT_FADE, hasFarLayers, layerColor } from "./farLayers";

/** How far apart two colours are, as red, green and blue. */
const distance = (a: number[], b: number[]) => Math.hypot(...a.map((value, c) => value - b[c]));
const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

const round = (seed: number, sky: Scenery["sky"] = "plain", more: Partial<Scenery> = {}): Scenery => ({
  sky,
  ground: "earth",
  seed,
  ...more
});

describe("the distant layers behind the field (issue 464)", () => {
  it("are the same for the same round, and differ from round to round", () => {
    expect(farLayers(round(7), 1.6)).toEqual(farLayers(round(7), 1.6));
    expect(farLayers(round(7), 1.6)).not.toEqual(farLayers(round(8), 1.6));
  });

  it("have as many layers as the look, from the farthest, each nearer one lower and less hazy", () => {
    for (const look of FAR_LOOKS) {
      for (let seed = 0; seed < 40; seed++) {
        const layers = farLayers(round(seed), 1.6, look);
        expect(layers).toHaveLength(look.layers);
        for (let i = 1; i < layers.length; i++) {
          expect(layers[i].peak).toBeGreaterThan(layers[i - 1].peak);
          expect(layers[i].haze).toBeLessThan(layers[i - 1].haze);
        }
      }
    }
  });

  it("stay in the sky above the foot, which fades into the sky before the bottom of the field", () => {
    for (const sky of SKIES) {
      for (let seed = 0; seed < 60; seed++) {
        for (const layer of farLayers(round(seed, sky), 1.6)) {
          for (const [x, y] of layer.ridge) {
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThanOrEqual(1);
            // Never higher than the look lets them, and always above where their foot fades
            expect(y).toBeGreaterThanOrEqual(1 - FAR_LOOK.tall - 0.04);
            expect(y).toBeLessThanOrEqual(FOOT_FADE[0]);
          }
        }
      }
    }
    // A hole blown to the bottom of the field shows the sky, not land
    expect(footAlpha(FOOT_FADE[0])).toBe(1);
    expect(footAlpha(FOOT_FADE[1])).toBe(0);
    expect(footAlpha(1)).toBe(0);
  });

  it("are not in the Cavern, whose cave is of the dirt, nor under the Black sky of the original", () => {
    expect(hasFarLayers("cavern")).toBe(false);
    expect(hasFarLayers("black")).toBe(false);
    expect(farLayers(round(3, "cavern"), 1.6)).toEqual([]);
    expect(farLayers(round(3, "black"), 1.6)).toEqual([]);
  });

  it("are never in the colours of the dirt", () => {
    for (const sky of SKIES) {
      for (let seed = 0; seed < 30; seed++) {
        const scenery = round(seed, sky);
        for (const layer of farLayers(scenery, 1.6)) {
          for (const at of [layer.peak, layer.low]) {
            const color = layerColor(scenery, layer, at);
            for (const dirt of DIRT_COLORS) expect(distance(color, rgb(dirt))).toBeGreaterThan(60);
          }
        }
      }
    }
  });

  it("are rocky ridges behind a mountain, and snowy in snow", () => {
    const rocks = farLayers(round(11, "plain", { mountain: "rock" }), 1.6);
    expect(rocks.every((layer) => layer.form === "mountains" && layer.snowLine === null)).toBe(true);
    // The farthest, tallest peaks have snow in snow, and only mountains have it
    const snow = farLayers(round(11, "plain", { mountain: "snow", ground: "snow" }), 1.6);
    expect(snow[0].snowLine).not.toBeNull();
    for (let seed = 0; seed < 30; seed++) {
      const layers = farLayers(round(seed, "plain", { ground: "snow" }), 1.6);
      for (const layer of layers) if (layer.form !== "mountains") expect(layer.snowLine).toBeNull();
      expect(farLayers(round(seed), 1.6).every((layer) => layer.snowLine === null)).toBe(true);
    }
  });

  it("are dark against a clear night, and faint in a storm", () => {
    const night = round(5, "stars");
    for (const layer of farLayers(night, 1.6)) {
      const color = layerColor(night, layer, layer.peak);
      expect(Math.max(...color)).toBeLessThan(Math.max(...rgb("#141428")));
    }
    const [stormy, clear] = [farLayers(round(5, "storm"), 1.6), farLayers(round(5, "plain"), 1.6)];
    stormy.forEach((layer, i) => expect(layer.haze).toBeGreaterThan(clear[i].haze));
  });
});
