import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import PauseButton from "./PauseButton";

function Game() {
  const [paused, setPaused] = useState(false);
  return <PauseButton paused={paused} onPause={setPaused} />;
}

describe("PauseButton", () => {
  afterEach(cleanup);

  it("pauses the game, and goes on with Continue", () => {
    render(<Game />);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Pause the game" }));
    expect(screen.getByRole("dialog", { name: "Paused" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does the same with the Pause key, and Escape goes on", () => {
    render(<Game />);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.keyDown(document.body, { key: "Pause" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: "Pause" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.keyDown(document.body, { key: "Pause" });
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps the keys from the game during the pause", () => {
    const heard = vi.fn();
    window.addEventListener("keydown", heard);
    render(<Game />);
    fireEvent.keyDown(document.body, { key: "Pause" });
    heard.mockClear();
    fireEvent.keyDown(screen.getByRole("button", { name: "Continue" }), { key: " " });
    expect(heard).not.toHaveBeenCalled();
    window.removeEventListener("keydown", heard);
  });
});
