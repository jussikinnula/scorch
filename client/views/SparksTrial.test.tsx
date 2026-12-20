import { render, screen } from "@testing-library/react";
import React from "react";
import { describe, expect, it } from "vitest";

import { SPARK_LOOKS } from "../components/deathSparks";
import SparksTrial from "./SparksTrial";

describe("SparksTrial", () => {
  it("shows the same tank with each look of the sparks beside the ball of before, and blows it up (issue 461)", () => {
    const { container } = render(<SparksTrial />);
    expect(container.querySelectorAll(".sparks__pane")).toHaveLength(SPARK_LOOKS.length);
    expect(screen.getByText("0 · Now")).toBeTruthy();
    expect(screen.getByText("· in the game")).toBeTruthy();
    screen.getByText("Blow up").click();
  });
});
