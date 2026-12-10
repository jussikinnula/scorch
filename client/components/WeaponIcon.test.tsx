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

  it("draws every icon as shapes, in the same cell, when asked", () => {
    for (const id of Object.keys(FINE_ICONS)) {
      cleanup();
      const { container } = render(<WeaponIcon id={id} fine />);
      const svg = container.querySelector("svg")!;
      expect(svg).not.toHaveAttribute("shape-rendering");
      expect(svg).toHaveAttribute("viewBox", "0 0 15 13");
      expect(svg.querySelectorAll("g > path")).toHaveLength(FINE_ICONS[id].filter((shape) => !shape.cut).length);
    }
  });

  it("cuts the tunnels out of a block of dirt with a mask of its own", () => {
    const { container } = render(
      <>
        <WeaponIcon id="digger" fine />
        <WeaponIcon id="sandhog" fine />
      </>
    );
    const masks = [...container.querySelectorAll("mask")].map((mask) => mask.id);
    expect(masks).toHaveLength(2);
    expect(new Set(masks).size).toBe(2);
    for (const id of masks) expect(container.querySelector(`g[mask="url(#${id})"]`)).not.toBeNull();
  });

  it("has a drawing without pixels of every icon of the original", () => {
    expect(Object.keys(FINE_ICONS).sort()).toEqual(Object.keys(ICONS).sort());
  });

  it("keeps the room of an icon for what has none, with or without pixels", () => {
    const { container } = render(<WeaponIcon id="no-such-thing" fine />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("viewBox", "0 0 15 13");
    expect(svg.children).toHaveLength(0);
  });

  it("has only drawings of icons that exist, in their colours", () => {
    for (const [id, shapes] of Object.entries(FINE_ICONS)) {
      expect(ICONS[id]).toBeDefined();
      for (const shape of shapes) if (!shape.cut) expect(ICONS[id].colors).toContain(shape.fill ?? shape.stroke);
    }
  });
});
