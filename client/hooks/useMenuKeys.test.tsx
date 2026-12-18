// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React, { useRef } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { useMenuKeys } from "./useMenuKeys";

function Menu() {
  const menu = useRef<HTMLElement>(null);
  useMenuKeys(menu);
  return (
    <>
      <nav ref={menu}>
        <a href="#/one" data-menu-entry>
          One
        </a>
        <button type="button" disabled data-menu-entry>
          Soon
        </button>
        <button type="button" data-menu-entry>
          Two
        </button>
        <a href="#/three" data-menu-entry>
          Three
        </a>
      </nav>
      <input aria-label="Code" />
    </>
  );
}

describe("the arrows in a menu", () => {
  afterEach(cleanup);

  it("go from nothing to the first entry, then from entry to entry past what cannot be chosen, and stay at the ends", () => {
    render(<Menu />);
    expect(document.activeElement).toBe(document.body);
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(screen.getByRole("link", { name: "One" })).toHaveFocus();
    fireEvent.keyDown(window, { key: "ArrowUp" });
    expect(screen.getByRole("link", { name: "One" })).toHaveFocus();
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(screen.getByRole("button", { name: "Two" })).toHaveFocus();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByRole("link", { name: "Three" })).toHaveFocus();
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(screen.getByRole("link", { name: "Three" })).toHaveFocus();
    fireEvent.keyDown(window, { key: "Home" });
    expect(screen.getByRole("link", { name: "One" })).toHaveFocus();
    fireEvent.keyDown(window, { key: "End" });
    expect(screen.getByRole("link", { name: "Three" })).toHaveFocus();
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(screen.getByRole("button", { name: "Two" })).toHaveFocus();
  });

  it("leave alone what is outside the menu, such as the boxes of a code", () => {
    render(<Menu />);
    const code = screen.getByRole("textbox", { name: "Code" });
    code.focus();
    const event = fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(event).toBe(true);
    expect(code).toHaveFocus();
  });
});
