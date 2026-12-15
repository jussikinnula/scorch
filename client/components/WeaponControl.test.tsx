import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import WeaponControl from "./WeaponControl";

describe("WeaponControl", () => {
  afterEach(cleanup);

  const counts = { missile: 5, nuke: 1, tracer: 0 };

  it("tells the chosen weapon on its button, with its icon and how many are left", () => {
    render(<WeaponControl selected="missile" counts={counts} onSelect={() => {}} />);
    const button = screen.getByRole("button", { name: "Weapon" });
    expect(button).toHaveTextContent(/Missile\s*× 5/);
    expect(button.querySelector('svg[data-icon="missile"]')).not.toBeNull();
    // The list is not there until it is opened
    expect(screen.queryByRole("radiogroup")).toBeNull();
  });

  it("writes the infinity of a weapon there is no end of in a font that has it, so that it can be read", () => {
    render(<WeaponControl selected="baby-missile" counts={counts} onSelect={() => {}} />);
    const button = screen.getByRole("button", { name: "Weapon" });
    expect(button.querySelector(".arms__left--endless")).toHaveTextContent("∞");
    fireEvent.click(button);
    expect(document.querySelectorAll(".arms__list .arms__left--endless")).toHaveLength(1);
    expect(document.querySelectorAll(".arms__list .arms__left:not(.arms__left--endless)")).toHaveLength(2);
  });

  it("lists only the weapons the player has, each with its icon, and the chosen one is checked", () => {
    render(<WeaponControl selected="missile" counts={counts} onSelect={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Weapon" }));
    const names = screen.getAllByRole("radio").map((radio) => radio.getAttribute("aria-label"));
    expect(names).toEqual(["Baby Missile ∞", "Missile × 5", "Nuke × 1"]);
    expect(screen.getByRole("radio", { name: "Missile × 5" })).toBeChecked();
    expect(screen.getByRole("radiogroup").querySelectorAll("svg[data-icon]")).toHaveLength(3);
    // The one it opens with has the focus, so that the arrows go on from it
    expect(screen.getByRole("radio", { name: "Missile × 5" })).toHaveFocus();
  });

  it("has a Close for where the list has the whole screen, which chooses nothing", () => {
    const onSelect = vi.fn();
    render(<WeaponControl selected="missile" counts={counts} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: "Weapon" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("radiogroup")).toBeNull();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("chooses with a click and closes the list, and nothing has the focus then: the arrows aim again", () => {
    const onSelect = vi.fn();
    render(<WeaponControl selected="missile" counts={counts} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: "Weapon" }));
    // A click of the mouse, not one made by the keyboard
    fireEvent.click(screen.getByText("Nuke"), { detail: 1 });
    expect(onSelect).toHaveBeenCalledWith("nuke");
    expect(screen.queryByRole("radiogroup")).toBeNull();
    expect(document.body).toHaveFocus();
  });

  it("chooses with the arrows without closing, and Enter or Escape closes with the focus back on the button", () => {
    const onSelect = vi.fn();
    render(<WeaponControl selected="missile" counts={counts} onSelect={onSelect} />);
    const button = screen.getByRole("button", { name: "Weapon" });
    fireEvent.click(button);
    // An arrow moves to the next radio button, which the browser tells as a click made by the keyboard
    fireEvent.click(screen.getByRole("radio", { name: "Nuke × 1" }));
    expect(onSelect).toHaveBeenCalledWith("nuke");
    expect(screen.getByRole("radiogroup")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("radiogroup"), { key: "Escape" });
    expect(screen.queryByRole("radiogroup")).toBeNull();
    expect(button).toHaveFocus();
  });

  it("closes without choosing when what is behind the list is clicked", () => {
    const onSelect = vi.fn();
    const { container } = render(<WeaponControl selected="missile" counts={counts} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: "Weapon" }));
    fireEvent.click(container.querySelector(".arms__away")!);
    expect(screen.queryByRole("radiogroup")).toBeNull();
    expect(onSelect).not.toHaveBeenCalled();
  });
});
