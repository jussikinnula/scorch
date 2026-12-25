import { globSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { flamePicture } from "./components/flameFilm";
import { followPicturesLost, picturesLost } from "./lostPictures";

/** What a browser does when it has lost the memory of the graphics chip and has it again. */
function lose() {
  const canvas = document.body.appendChild(document.createElement("canvas"));
  // It does not bubble
  canvas.dispatchEvent(new Event("contextrestored"));
  canvas.remove();
}

/** What makes a canvas and keeps none that has to be let go, and why. */
const KEEPS_NONE: Record<string, string> = {
  "components/Halo.tsx": "keeps the address of its picture, not the canvas",
  "components/plasmaCloud.ts": "paints its canvas anew each time it is drawn",
  "components/skyBodies.ts": "draws the moon on the sky and lets it go",
  "components/snowCloud.ts": "is kept by the field",
  "components/snowLayer.ts": "is kept by the field",
  "components/stars.ts": "draws the stars on the sky and lets them go",
  "components/stormCloud.ts": "is kept by Scenery.ts",
  "components/wetGround.ts": "is kept by the field",
  "front/effects.ts": "is kept by FrontPicture.tsx"
};

describe("the pictures that the browser lost", () => {
  it("are made anew when they are next asked for", () => {
    const before = flamePicture(0, 0);
    expect(flamePicture(0, 0)).toBe(before);
    lose();
    expect(flamePicture(0, 0)).not.toBe(before);
  });

  it("are counted, and told to those who follow it", () => {
    const listener = vi.fn();
    const stop = followPicturesLost(listener);
    const before = picturesLost();
    lose();
    expect(picturesLost()).toBe(before + 1);
    expect(listener).toHaveBeenCalledOnce();
    stop();
    lose();
    expect(listener).toHaveBeenCalledOnce();
  });

  it("are let go by everything that keeps one", () => {
    const client = resolve(process.cwd(), "client");
    const makers = globSync("**/*.{ts,tsx}", { cwd: client, exclude: (name) => String(name).includes("node_modules") })
      .map((name) => name.replaceAll("\\", "/"))
      .filter((name) => !/\.test\.tsx?$/.test(name))
      .filter((name) => {
        const code = readFileSync(resolve(client, name), "utf8");
        return code.includes('createElement("canvas")') && !code.includes("onPicturesLost(");
      });
    // A new one tells how it lets its pictures go (lostPictures.ts), or here why it does not have to
    expect(makers.sort()).toEqual(Object.keys(KEEPS_NONE).sort());
  });
});
