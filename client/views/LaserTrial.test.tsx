import { render, screen } from "@testing-library/react";
import React from "react";
import { describe, expect, it } from "vitest";

import { LASER_LOOKS } from "../components/laserBeam";
import LaserTrial from "./LaserTrial";

describe("LaserTrial", () => {
  it("shows the same field with each look of the beam beside the look of before (issue 460)", () => {
    const { container } = render(<LaserTrial />);
    expect(container.querySelectorAll(".laser__pane")).toHaveLength(LASER_LOOKS.length);
    expect(screen.getByText("0 · Now")).toBeTruthy();
    expect(screen.getByText(/Fire again/)).toBeTruthy();
    expect(screen.getByText(/· in the game/)).toBeTruthy();
  });
});
