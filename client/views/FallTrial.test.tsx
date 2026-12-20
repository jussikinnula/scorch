import { render, screen } from "@testing-library/react";
import React from "react";
import { describe, expect, it } from "vitest";

import { FALL_LOOKS } from "../components/fallDust";
import FallTrial from "./FallTrial";

describe("FallTrial", () => {
  it("shows the same round with each look of the dust where dirt lands beside the look as it is (issue 455)", () => {
    const { container, unmount } = render(<FallTrial />);
    expect(container.querySelectorAll(".fall-trial__pane")).toHaveLength(FALL_LOOKS.length);
    expect(screen.getByText("0 · Now")).toBeTruthy();
    expect(screen.getAllByText(/· in the game$/)).toHaveLength(1);
    unmount();
  });
});
