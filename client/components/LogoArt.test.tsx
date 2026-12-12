import { cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import LogoArt from "./LogoArt";

describe("the logo", () => {
  afterEach(cleanup);

  it("is a picture with the name of the game, for a reader of the screen", () => {
    render(<LogoArt />);
    const logo = screen.getByRole("img", { name: "Scorch" });
    // The letters are paths: the name is in the label only, and is not read twice
    expect(logo.querySelector("text")).toBeNull();
    expect(logo.querySelectorAll("path").length).toBeGreaterThan(0);
  });

  it("gives each drawing ids of its own, so that two on a page do not take each other's filters", () => {
    render(
      <>
        <LogoArt />
        <LogoArt small />
      </>
    );
    const [first, second] = screen.getAllByRole("img", { name: "Scorch" });
    const ids = (svg: Element) => [...svg.querySelectorAll("[id]")].map((element) => element.id);
    expect(ids(first).length).toBeGreaterThan(0);
    expect(ids(first).filter((id) => ids(second).includes(id))).toEqual([]);
    // Every reference points to a part of the same drawing
    for (const svg of [first, second]) {
      const own = new Set(ids(svg));
      const html = svg.outerHTML;
      for (const [, id] of html.matchAll(/url\(#([^)]+)\)/g)) expect(own.has(id)).toBe(true);
    }
  });

  it("is drawn small without the marks of battle, which would be mud at that size", () => {
    render(
      <>
        <LogoArt />
        <LogoArt small />
      </>
    );
    const [large, small] = screen.getAllByRole("img", { name: "Scorch" });
    expect(large.querySelectorAll("line").length).toBeGreaterThan(0);
    expect(small.querySelectorAll("line")).toHaveLength(0);
  });

  it("has a mark of the first letter for the icons, with corners or filling its square", () => {
    render(
      <>
        <LogoArt kind="mark" />
        <LogoArt kind="mark" plain bleed />
      </>
    );
    const [plate, bled] = screen.getAllByRole("img", { name: "Scorch" });
    expect(plate.getAttribute("viewBox")).toBe("0 0 256 256");
    expect(plate.querySelector("rect")?.getAttribute("rx")).toBe("44");
    expect(bled.querySelector("rect")?.getAttribute("rx")).toBe("0");
    expect(bled.querySelectorAll("circle[r]").length).toBeLessThan(plate.querySelectorAll("circle[r]").length);
  });
});
