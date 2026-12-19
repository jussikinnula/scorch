import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { setTraceStyle, SOLID, traceStyle } from "../components/traceTrial";
import Traces from "./Traces";

afterEach(() => setTraceStyle(SOLID));

describe("Traces", () => {
  it("shows the same paths at each level, and a level can be chosen for the game (issue 438)", () => {
    render(<Traces />);
    expect(screen.getAllByRole("button", { name: "Use in the game" })).toHaveLength(5);
    fireEvent.click(screen.getAllByRole("button", { name: "Use in the game" })[2]);
    expect(traceStyle()).toEqual({ alpha: 0.65, newest: true });
    fireEvent.click(screen.getByRole("button", { name: "Back to solid" }));
    expect(traceStyle()).toEqual(SOLID);
  });
});
