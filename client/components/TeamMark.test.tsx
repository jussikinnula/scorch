// @vitest-environment jsdom
import { render } from "@testing-library/react";
import React from "react";
import { describe, expect, it } from "vitest";

import { TEAM_LIST } from "../../shared/teams";
import { FineEmblem } from "./TeamMark";

describe("the fine emblem of a team", () => {
  it("fills each shape with a gradient of its colour and gives it a bevel inside its own outline", () => {
    const { container } = render(<FineEmblem team={1} />);
    const svg = container.querySelector('svg[data-fine-emblem="Aegis"]')!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    const { emblem } = TEAM_LIST[1];
    expect(svg.querySelectorAll("linearGradient")).toHaveLength(3);
    expect(svg.querySelectorAll("clipPath")).toHaveLength(emblem.length);
    const fills = [...svg.querySelectorAll("path[fill^='url(']")].map((path) => path.getAttribute("fill"));
    expect(fills).toHaveLength(emblem.length);
    for (const fill of fills) expect(svg.querySelector(`linearGradient[id="${fill!.slice(5, -1)}"]`)).not.toBeNull();
    expect(svg.querySelectorAll("g[clip-path] > path")).toHaveLength(emblem.length * 2);
  });

  it("gives each picture on a page gradients and clips of its own", () => {
    const { container } = render(
      <>
        <FineEmblem team={0} />
        <FineEmblem team={0} />
      </>
    );
    const ids = [...container.querySelectorAll("linearGradient, clipPath")].map((element) => element.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
