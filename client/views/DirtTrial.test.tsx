import { render, screen } from "@testing-library/react";
import React from "react";
import { describe, expect, it } from "vitest";

import { DIG_TIME, DIG_TIMES } from "../../shared/sim/shots";
import { DIGGER_LOOKS } from "../components/dirtWeapons";
import DirtTrial from "./DirtTrial";

describe("DirtTrial", () => {
  it("shows the same round with each look of the diggers beside the look as it was (issues 456 to 458)", () => {
    const { container, unmount } = render(<DirtTrial />);
    expect(container.querySelectorAll(".dirt-trial__pane")).toHaveLength(DIGGER_LOOKS.length);
    expect(screen.getByText("0 · Now")).toBeTruthy();
    // The look and the time of digging that the game has
    expect(screen.getAllByText(/· in the game$/)).toHaveLength(2);
    expect(screen.getByRole("button", { name: `${DIG_TIME} s · in the game` })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Digging" }).querySelectorAll("button")).toHaveLength(
      DIG_TIMES.length + 1
    );
    unmount();
  });
});
