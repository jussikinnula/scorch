import { render, screen } from "@testing-library/react";
import React from "react";
import { describe, expect, it } from "vitest";

import { MUD_LOOKS } from "../components/mud";
import MudTrial from "./MudTrial";

describe("MudTrial", () => {
  it("shows the same field with each look of the mud beside none (issue 459)", () => {
    const { container } = render(<MudTrial />);
    expect(container.querySelectorAll(".mud__pane")).toHaveLength(MUD_LOOKS.length);
    expect(screen.getByText("0 · Now")).toBeTruthy();
    expect(screen.getByText(/· in the game$/)).toBeTruthy();
  });
});
