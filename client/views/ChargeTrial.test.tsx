import { render, screen } from "@testing-library/react";
import React from "react";
import { describe, expect, it } from "vitest";

import { CHARGE_LOOKS } from "../components/chargeJets";
import ChargeTrial from "./ChargeTrial";

describe("ChargeTrial", () => {
  it("shows the same round with each look of the charges beside the look as it is now (issue 454)", () => {
    const { container, unmount } = render(<ChargeTrial />);
    expect(container.querySelectorAll(".charge-trial__pane")).toHaveLength(CHARGE_LOOKS.length);
    expect(screen.getByText("0 · Now")).toBeTruthy();
    expect(screen.getByText(/· in the game$/)).toBeTruthy();
    unmount();
  });
});
