import { render, screen } from "@testing-library/react";
import React from "react";
import { describe, expect, it } from "vitest";

import { FAR_LOOKS } from "../components/farLayers";
import FarTrial from "./FarTrial";

describe("FarTrial", () => {
  it("shows the same field with each look of the distant layers beside none (issue 464)", () => {
    const { container } = render(<FarTrial />);
    expect(container.querySelectorAll(".far__pane")).toHaveLength(FAR_LOOKS.length);
    expect(screen.getByText("0 · Now")).toBeTruthy();
    expect(screen.getByText(/· in the game$/).textContent).toMatch(/3 layers, up to 52 % of/);
  });
});
