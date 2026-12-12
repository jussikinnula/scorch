import { cleanup, render } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import FrontPicture, { staysStill } from "./FrontPicture";

/** Answers the media queries as a device that asks, or does not ask, for less motion. */
function reducedMotion(reduced: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduced && query === "(prefers-reduced-motion: reduce)",
    addEventListener: () => undefined,
    removeEventListener: () => undefined
  }));
}

/** Tells, as Chrome does, whether data is to be saved. */
function saveData(save: boolean) {
  Object.defineProperty(navigator, "connection", { configurable: true, value: { saveData: save } });
}

describe("the picture of the front page", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "connection");
  });

  it("is drawn on a canvas over the still picture, under the dark gradient", () => {
    reducedMotion(false);
    const { container } = render(<FrontPicture />);
    const back = container.querySelector(".front-picture")!;
    expect(back).toHaveAttribute("aria-hidden", "true");
    const canvas = back.querySelector("canvas.front-picture__scene")!;
    // Not shown before its first picture is drawn: a canvas is black until then
    expect(canvas).not.toHaveClass("front-picture__scene--shown");
    expect(canvas.nextElementSibling).toHaveClass("front-picture__shade");
  });

  it("stays still when less motion is asked for", () => {
    reducedMotion(true);
    expect(staysStill()).toBe(true);
    const { container } = render(<FrontPicture />);
    expect(container.querySelector("canvas")).toBeNull();
    expect(container.querySelector(".front-picture__shade")).not.toBeNull();
  });

  it("stays still when data is to be saved", () => {
    reducedMotion(false);
    saveData(true);
    expect(staysStill()).toBe(true);
    expect(render(<FrontPicture />).container.querySelector("canvas")).toBeNull();
    saveData(false);
    expect(staysStill()).toBe(false);
  });
});
