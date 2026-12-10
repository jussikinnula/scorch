// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { FINE_ICONS } from "../fineIcons";
import { ICONS } from "../icons";
import WeaponIcon from "./WeaponIcon";

describe("WeaponIcon", () => {
  afterEach(cleanup);

  it("draws the pixels of the original unless the drawing without pixels is asked for", () => {
    const { container } = render(<WeaponIcon id="nuke" />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("shape-rendering", "crispEdges");
    expect(svg.querySelectorAll("rect").length).toBeGreaterThan(0);
    expect(svg.querySelector("path")).toBeNull();
  });

  it("draws the trial icons as shapes, in the same cell, when asked", () => {
    for (const id of ["baby-missile", "nuke", "funky-bomb", "shield", "parachute"]) {
      cleanup();
      const { container } = render(<WeaponIcon id={id} fine />);
      const svg = container.querySelector("svg")!;
      expect(svg).not.toHaveAttribute("shape-rendering");
      expect(svg).toHaveAttribute("viewBox", "0 0 15 13");
      expect(svg.querySelectorAll("path")).toHaveLength(FINE_ICONS[id].length);
      expect(svg.querySelector("rect")).toBeNull();
    }
  });

  it("falls back to the pixels for what has no drawing without pixels yet", () => {
    expect(FINE_ICONS["leap-frog"]).toBeUndefined();
    const { container } = render(<WeaponIcon id="leap-frog" fine />);
    expect(container.querySelectorAll("rect").length).toBeGreaterThan(0);
  });

  it("has only drawings of icons that exist, in their colours", () => {
    for (const [id, shapes] of Object.entries(FINE_ICONS)) {
      expect(ICONS[id]).toBeDefined();
      for (const shape of shapes) expect(ICONS[id].colors).toContain(shape.fill ?? shape.stroke);
    }
  });
});
