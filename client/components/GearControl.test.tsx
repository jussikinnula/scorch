import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import GearControl from "./GearControl";

describe("GearControl", () => {
  afterEach(cleanup);
  const counts = { battery: 3, shield: 1, parachute: 8, "force-shield": 2 };

  it("shows nothing for a tank that has no accessories and no shield", () => {
    const { container } = render(<GearControl counts={{}} energy={100} shield={0} onUse={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("has a button for each accessory that is used, and tells of those that are worn", () => {
    const onUse = vi.fn();
    render(<GearControl counts={counts} energy={80} shield={50} onUse={onUse} />);
    expect(screen.getByLabelText("Shield")).toHaveTextContent("Shield 50");
    expect(screen.getByLabelText("Parachutes")).toHaveTextContent("Parachute × 8");
    fireEvent.click(screen.getByRole("button", { name: "Use Force Shield" }));
    expect(onUse).toHaveBeenCalledWith("force-shield");
    expect(screen.queryByRole("button", { name: "Inventory" })).toBeNull();
  });

  it("sets the parachutes deployed or passive, and their safety threshold within its range", () => {
    const onParachutes = vi.fn();
    const gear = (parachutes: { deployed: boolean; threshold: number }, disabled = false) => (
      <GearControl
        counts={counts}
        energy={80}
        shield={0}
        onUse={() => {}}
        parachutes={parachutes}
        onParachutes={onParachutes}
        disabled={disabled}
      />
    );
    const { rerender } = render(gear({ deployed: true, threshold: 5 }));
    const deployed = screen.getByRole("button", { name: "Parachutes deployed" });
    expect(deployed).toHaveAttribute("aria-pressed", "true");
    expect(deployed).toHaveTextContent("Deployed");
    fireEvent.click(deployed);
    expect(onParachutes).toHaveBeenLastCalledWith({ deployed: false });
    expect(screen.getByLabelText("Safety threshold")).toHaveTextContent("Opens above 5");
    fireEvent.click(screen.getByRole("button", { name: "Higher safety threshold" }));
    expect(onParachutes).toHaveBeenLastCalledWith({ threshold: 6 });
    fireEvent.click(screen.getByRole("button", { name: "Lower safety threshold" }));
    expect(onParachutes).toHaveBeenLastCalledWith({ threshold: 4 });

    rerender(gear({ deployed: false, threshold: 1 }));
    expect(screen.getByRole("button", { name: "Parachutes deployed" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Parachutes deployed" })).toHaveTextContent("Passive");
    expect(screen.getByRole("button", { name: "Lower safety threshold" })).toBeDisabled();
    rerender(gear({ deployed: true, threshold: 100 }));
    expect(screen.getByRole("button", { name: "Higher safety threshold" })).toBeDisabled();
    // Not on someone else's turn
    rerender(gear({ deployed: true, threshold: 5 }, true));
    expect(screen.getByRole("button", { name: "Parachutes deployed" })).toBeDisabled();
  });

  it("lets a shield that is up be taken down, and only then", () => {
    const onLower = vi.fn();
    const { rerender } = render(
      <GearControl counts={counts} energy={80} shield={50} onUse={() => {}} onLower={onLower} />
    );
    fireEvent.click(screen.getByRole("button", { name: "Lower the shield" }));
    expect(onLower).toHaveBeenCalledTimes(1);
    rerender(<GearControl counts={counts} energy={80} shield={0} onUse={() => {}} onLower={onLower} />);
    expect(screen.queryByRole("button", { name: "Lower the shield" })).toBeNull();
    // Not on someone else's turn
    rerender(<GearControl counts={counts} energy={80} shield={50} onUse={() => {}} onLower={onLower} disabled />);
    expect(screen.getByRole("button", { name: "Lower the shield" })).toBeDisabled();
  });

  it("opens the list for a shield to take down also when the player has nothing else", () => {
    const onLower = vi.fn();
    render(<GearControl compact counts={{}} energy={100} shield={50} onUse={() => {}} onLower={onLower} />);
    fireEvent.click(screen.getByRole("button", { name: "Inventory" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Inventory" })).getByRole("button", { name: "Lower the shield" })
    );
    expect(onLower).toHaveBeenCalledTimes(1);
  });

  it("does not offer a battery to a tank that has all of its energy", () => {
    render(<GearControl counts={counts} energy={100} shield={0} onUse={() => {}} />);
    expect(screen.getByRole("button", { name: "Use Battery" })).toBeDisabled();
  });

  it("keeps the accessories behind one button where there is little room: they open as a list", () => {
    const onUse = vi.fn();
    const game = vi.fn();
    window.addEventListener("keydown", game);
    render(<GearControl compact counts={counts} energy={80} shield={50} onUse={onUse} />);
    // The shield that is up is told beside the button, in a window as the angle and the power; the rest is in the list
    expect(screen.getByLabelText("Shield")).toHaveTextContent("Shield 50");
    expect(screen.getByLabelText("Shield")).toHaveClass("bar__value");
    // The word, or on a wide window the icon of the status bar of the original in its place (index.css, #471)
    expect(screen.getByLabelText("Shield").querySelector(".bar__word")).toHaveTextContent("Shield");
    expect(screen.getByLabelText("Shield").querySelector('.icon[data-icon="shield"]')).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Use Battery" })).toBeNull();

    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    fireEvent.click(screen.getByRole("button", { name: "Inventory" }));
    const list = screen.getByRole("dialog", { name: "Inventory" });
    // It opens at its top also where it is higher than the screen: Close, at its foot, has the focus without scrolling
    expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    focus.mockRestore();
    expect(within(list).getByLabelText("Parachutes")).toBeInTheDocument();
    // Using something leaves the list open: a tank may take several batteries
    fireEvent.click(within(list).getByRole("button", { name: "Use Battery" }));
    fireEvent.click(within(list).getByRole("button", { name: "Use Battery" }));
    expect(onUse.mock.calls).toEqual([["battery"], ["battery"]]);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    // The keys of the game do nothing while it is open, and Escape closes it
    fireEvent.keyDown(document.body, { key: " " });
    expect(game).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Inventory" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    window.removeEventListener("keydown", game);
  });
});
