import { render, screen } from "@testing-library/react";
import React from "react";
import { describe, expect, it } from "vitest";

import MoveControl from "./MoveControl";

describe("MoveControl", () => {
  it("tells the fuel with its word and the fuel can of the status bar of the original, of which a page shows one (#471)", () => {
    const { container } = render(<MoveControl fuel={250} onMove={() => {}} />);
    expect(screen.getByLabelText("Fuel")).toHaveTextContent("250");
    const value = container.querySelector(".move__fuel")!;
    expect(value.querySelector(".bar__word")).toHaveTextContent("Fuel");
    expect(value.querySelector('.icon[data-icon="fuel"]')).not.toBeNull();
  });
});
