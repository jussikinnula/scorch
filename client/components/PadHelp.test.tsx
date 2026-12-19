// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import PadHelp from "./PadHelp";

describe("the list of the buttons of a game controller", () => {
  let pads: { id: string }[] = [];
  Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => pads });
  afterEach(() => {
    cleanup();
    pads = [];
  });

  it("names the buttons of an Xbox controller until one is connected", () => {
    render(<PadHelp />);
    expect(screen.getByText(/Press a button on it/)).toBeInTheDocument();
    expect(screen.getByText("A")).toBeInTheDocument();
    expect(screen.getByText("RT").nextElementSibling).toHaveTextContent("Fire");
  });

  it("names those of a PlayStation controller when one is connected", () => {
    render(<PadHelp />);
    pads = [{ id: "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)" }];
    act(() => {
      window.dispatchEvent(new Event("gamepadconnected"));
    });
    expect(screen.getByText("A PlayStation controller is connected.")).toBeInTheDocument();
    expect(screen.getByText("Cross")).toBeInTheDocument();
    expect(screen.getByText("Options")).toBeInTheDocument();
    expect(screen.getByText("R2").nextElementSibling).toHaveTextContent("Fire");
    expect(screen.getByText("Cross").nextElementSibling).toHaveTextContent("Inventory; in a menu, choose");
  });
});
