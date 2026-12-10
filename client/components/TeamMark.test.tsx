// @vitest-environment jsdom
import { render } from "@testing-library/react";
import React from "react";
import { describe, expect, it } from "vitest";

import { TEAM_LIST } from "../../shared/teams";
import { metalLayers } from "../emblemMetal";
import { FineEmblem } from "./TeamMark";

describe("the fine emblem of a team", () => {
  it("draws every layer of the metal of the emblem, each paint and clip with an id of its own", () => {
    const { container } = render(<FineEmblem team={1} />);
    const svg = container.querySelector('svg[data-fine-emblem="Aegis"]')!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    const layers = metalLayers(TEAM_LIST[1]);
    expect(svg.querySelectorAll("svg > path, svg > g")).toHaveLength(layers.length);
    expect(svg.querySelectorAll("linearGradient, radialGradient")).toHaveLength(
      layers.filter((layer) => typeof layer.paint !== "string").length
    );
    expect(svg.querySelectorAll("clipPath")).toHaveLength(
      layers.reduce((sum, layer) => sum + (layer.clips?.length ?? 0), 0)
    );
    for (const element of svg.querySelectorAll("[fill^='url('], [stroke^='url('], [clip-path]")) {
      const url = element.getAttribute("fill") ?? element.getAttribute("stroke") ?? element.getAttribute("clip-path");
      expect(svg.querySelector(`[id="${url!.slice(5, -1)}"]`)).not.toBeNull();
    }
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
