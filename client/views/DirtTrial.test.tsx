import { render, screen } from "@testing-library/react";
import React from "react";
import { describe, expect, it } from "vitest";

import { DIGGER_LOOKS } from "../components/dirtWeapons";
import DirtTrial from "./DirtTrial";

describe("DirtTrial", () => {
  it("shows the same round with each look of the diggers beside the look as it was (issues 456 to 458)", () => {
    const { container, unmount } = render(<DirtTrial />);
    expect(container.querySelectorAll(".dirt-trial__pane")).toHaveLength(DIGGER_LOOKS.length);
    expect(screen.getByText("0 · Now")).toBeTruthy();
    expect(screen.getByText(/· in the game$/)).toBeTruthy();
    unmount();
  });
});
