import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { forgetDone, markDone } from "../tutorial/progress";
import Tutorial from "./Tutorial";

describe("the tutorial", () => {
  beforeEach(forgetDone);
  afterEach(() => {
    cleanup();
    forgetDone();
  });

  it("lists the missions, briefs one and starts it with its objective and shots over the field", async () => {
    render(<Tutorial />);
    expect(screen.getByRole("button", { name: "First shot" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "First battle" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Start the tutorial" }));

    expect(screen.getByRole("heading", { name: "Mission 1: First shot" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Start the mission" }));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    const panel = screen.getByText("Mission 1: First shot").closest(".mission")!;
    expect(panel).toHaveTextContent("Hit the target.");
    expect(panel).toHaveTextContent("Shots left: 8/8");

    // Back to the list, which ends the round
    fireEvent.click(screen.getByRole("button", { name: "Missions" }));
    expect(screen.getByRole("heading", { name: "Tutorial" })).toBeInTheDocument();
  });

  it("goes on where the device left it, and can be started over", () => {
    markDone("first-shot");
    render(<Tutorial />);
    expect(screen.getByText("Done")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    expect(screen.queryByText("Done")).toBeNull();
    expect(screen.getByRole("button", { name: "Start the tutorial" })).toBeInTheDocument();
    markDone("first-shot");
    cleanup();
    render(<Tutorial />);
    fireEvent.click(screen.getByRole("button", { name: "Continue: Over the hill" }));
    expect(screen.getByRole("heading", { name: "Mission 2: Over the hill" })).toBeInTheDocument();
  });
});
