import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import PauseButton, { ResultPause } from "./PauseButton";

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

describe("the pause on the result of a round", () => {
  afterEach(cleanup);

  /** The bar of the round and the result over the field, as the page has them. */
  function Round({ result = true }: { result?: boolean }) {
    const [paused, setPaused] = useState(false);
    const pause = { paused, onPause: setPaused };
    return (
      <>
        <PauseButton {...pause} onResult={result} />
        {result && <ResultPause {...pause} />}
      </>
    );
  }

  it("pauses and goes on in its place, with no plate over the standings", () => {
    render(<Round />);
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
  });

  it("does the same with the Pause key, once for each press, and with the button of the bar", () => {
    render(<Round />);
    fireEvent.keyDown(document.body, { key: "Pause" });
    expect(screen.getByRole("button", { name: "Continue" })).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: "Pause" });
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Pause the game" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue the game" }));
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
  });

  it("takes over a pause that began before the result came", () => {
    const { rerender } = render(<Round result={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Pause the game" }));
    expect(screen.getByRole("dialog", { name: "Paused" })).toBeInTheDocument();
    rerender(<Round />);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Continue" })).toHaveFocus();
  });
});
