import { cleanup, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PLAYER_TANK_TYPES } from "../../shared/protocol";
import TankPicker from "./TankPicker";

// The page has no styles in the tests: the ones of the game are put on it
const css = readFileSync(resolve(process.cwd(), "client", "index.css"), "utf8");

afterEach(() => {
  cleanup();
  document.head.querySelectorAll("style[data-test]").forEach((style) => style.remove());
  vi.unstubAllGlobals();
});

describe("The choice of one's tank", () => {
  it.each([1, 2, 3])("shows its pictures as large on a screen of %i pixels to a pixel of the page (#320)", (ratio) => {
    vi.stubGlobal("devicePixelRatio", ratio);
    const style = document.createElement("style");
    style.dataset.test = "";
    style.textContent = css;
    document.head.append(style);
    render(<TankPicker value="tank" onChange={() => {}} />);

    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const keys = screen.getAllByRole("button");
    expect(keys).toHaveLength(PLAYER_TANK_TYPES.length);
    for (const key of keys) {
      const canvas = key.querySelector("canvas")!;
      const { width, height } = getComputedStyle(canvas);
      // 84x64 on a phone, where the text of the page is 16 pixels: a key of three in a row has room for it
      expect([parseFloat(width) / rem, parseFloat(height) / rem]).toEqual([84 / 16, 64 / 16]);
      // And sharp: a pixel of the canvas for each of the screen
      expect([canvas.width, canvas.height]).toEqual([84 * ratio, 64 * ratio]);
    }
  });
});
