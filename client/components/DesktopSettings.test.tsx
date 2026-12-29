import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import DesktopSettings from "./DesktopSettings";
import LeaveButton from "./LeaveButton";
import PauseButton from "./PauseButton";
import SoundControls from "./SoundControls";

const escape = (target: EventTarget = document.body, code = "Escape") =>
  act(() => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code, bubbles: true, cancelable: true }));
    vi.runOnlyPendingTimers();
  });

describe("desktop settings over the current view", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // jsdom has a dialog element, but does not implement its native methods.
    Object.defineProperties(HTMLDialogElement.prototype, {
      showModal: {
        configurable: true,
        value: function (this: HTMLDialogElement) {
          this.open = true;
        }
      },
      close: {
        configurable: true,
        value: function (this: HTMLDialogElement) {
          this.open = false;
        }
      }
    });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
    Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
  });

  it("opens by Esc or mouse, keeps the view mounted and isolates the keys of the game", () => {
    const pause = vi.fn();
    render(
      <DesktopSettings>
        <input aria-label="Player name" defaultValue="Ash" />
        <SoundControls compact />
        <PauseButton paused={false} onPause={pause} />
      </DesktopSettings>
    );
    const name = screen.getByRole("textbox");
    fireEvent.change(name, { target: { value: "Ember" } });
    expect(screen.queryByRole("group", { name: "Sound" })).toBeNull();

    escape();
    const settings = screen.getByRole("dialog", { name: "Settings" });
    const music = within(settings).getByRole("button", { name: /^Music / });
    const gameKey = vi.fn();
    window.addEventListener("keydown", gameKey);
    try {
      fireEvent.keyDown(music, { key: " " });
      fireEvent.keyDown(music, { key: "Pause" });
      expect(gameKey).not.toHaveBeenCalled();
      expect(pause).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("keydown", gameKey);
    }
    escape(music);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("textbox")).toBe(name);
    expect(name).toHaveValue("Ember");
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("leaves a handled Esc and a gamepad Back to the view, and closes a confirmation first", () => {
    render(
      <DesktopSettings>
        <LeaveButton onLeave={vi.fn()} />
      </DesktopSettings>
    );
    window.addEventListener("keydown", (event) => event.preventDefault(), { once: true });
    escape();
    escape(document.body, "");
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Leave/i }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    escape();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    escape();
    expect(screen.getByRole("dialog", { name: "Settings" })).toBeInTheDocument();
  });
});
