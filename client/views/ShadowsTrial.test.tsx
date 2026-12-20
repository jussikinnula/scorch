import { render, screen } from "@testing-library/react";
import React from "react";
import { describe, expect, it } from "vitest";

import { SHADOW_LOOKS } from "../components/contactShadows";
import ShadowsTrial from "./ShadowsTrial";

describe("ShadowsTrial", () => {
  it("shows the same field with each look of the shadows beside none (issue 465)", () => {
    const { container } = render(<ShadowsTrial />);
    expect(container.querySelectorAll(".shadows__pane")).toHaveLength(SHADOW_LOOKS.length);
    expect(screen.getByText("0 · Now")).toBeTruthy();
    expect(screen.getByText(/· in the game$/).textContent).toMatch(/42 % dark, 6 px soft/);
  });
});
