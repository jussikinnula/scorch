import { fireEvent, render } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";

import { DesktopBridge } from "../desktop";
import { useStayInGame } from "./useStayInGame";

function Game() {
  useStayInGame();
  return null;
}

/** Whether the browser would do what it does when a button of the mouse is let go. */
const lets = (button: number) => fireEvent.mouseUp(document.body, { button });

describe("the back button of a mouse during a game", () => {
  afterEach(() => {
    delete window.scorchDesktop;
  });

  it("does nothing in the application, until the game is left", () => {
    window.scorchDesktop = {} as DesktopBridge;
    const { unmount } = render(<Game />);
    expect([3, 4].map(lets)).toEqual([false, false]);
    expect([0, 1, 2].map(lets)).toEqual([true, true, true]);
    unmount();
    expect(lets(3)).toBe(true);
  });

  it("goes back in a browser", () => {
    render(<Game />);
    expect(lets(3)).toBe(true);
  });
});
