import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import GearControl from "./GearControl";
import GuidanceControl from "./GuidanceControl";

describe("GuidanceControl", () => {
  afterEach(cleanup);
  const counts = { "heat-guidance": 6, "lazy-boy": 2, battery: 3 };
  const targets = [
    { id: 1, name: "Bob", color: "#0f0" },
    { id: 2, name: "Cid", color: "#00f" }
  ];
  const control = (props: Partial<React.ComponentProps<typeof GuidanceControl>> = {}) => (
    <GuidanceControl
      counts={counts}
      selected={null}
      target={null}
      targets={targets}
      onSelect={() => {}}
      onTarget={() => {}}
      {...props}
    />
  );

  it("shows nothing to a player who has no guidance systems", () => {
    const { container } = render(control({ counts: { battery: 3 } }));
    expect(container).toBeEmptyDOMElement();
  });

  it("offers none and the guidance systems the player has, with how many", () => {
    const onSelect = vi.fn();
    render(control({ onSelect }));
    const list = screen.getByRole("combobox");
    expect([...list.querySelectorAll("option")].map((option) => option.textContent)).toEqual([
      "None",
      "Heat Guidance × 6",
      "Lazy Boy × 2"
    ]);
    fireEvent.change(list, { target: { value: "lazy-boy" } });
    expect(onSelect).toHaveBeenCalledWith("lazy-boy");
    fireEvent.change(list, { target: { value: "" } });
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it("asks for no target for Heat Guidance, which finds its own", () => {
    render(control({ selected: "heat-guidance" }));
    expect(screen.queryByRole("group", { name: "Target" })).toBeNull();
  });

  it("has the names of the others to tap for the target of a Lazy Boy", () => {
    const onTarget = vi.fn();
    render(control({ selected: "lazy-boy", target: 2, onTarget }));
    expect(screen.getByRole("button", { name: "Cid" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Bob" }));
    expect(onTarget).toHaveBeenCalledWith(1);
  });

  it("chooses the target from a list where there is little room", () => {
    const onTarget = vi.fn();
    render(control({ compact: true, selected: "lazy-boy", onTarget }));
    const [, list] = screen.getAllByRole("combobox");
    fireEvent.change(list, { target: { value: "2" } });
    expect(onTarget).toHaveBeenCalledWith(2);
  });

  it("tells in the list that a point of the field is the target, and takes it back to a tank or to none", () => {
    const onTarget = vi.fn();
    render(control({ compact: true, pointing: true, selected: "lazy-boy", target: { x: 300, y: 120 }, onTarget }));
    const [, list] = screen.getAllByRole("combobox") as HTMLSelectElement[];
    expect(list.selectedOptions[0]).toHaveTextContent("Point 300, 120");
    expect([...list.options].map((option) => option.textContent)).toEqual(["None", "Point 300, 120", "Bob", "Cid"]);
    fireEvent.change(list, { target: { value: "1" } });
    expect(onTarget).toHaveBeenLastCalledWith(1);
    fireEvent.change(list, { target: { value: "" } });
    expect(onTarget).toHaveBeenLastCalledWith(null);
    // The point is not chosen from the list: that it is there changes nothing
    fireEvent.change(list, { target: { value: "point" } });
    expect(onTarget).toHaveBeenCalledTimes(2);
  });

  it("tells one who has the field to tap it, and offers no point before one is chosen", () => {
    render(control({ compact: true, pointing: true, selected: "lazy-boy" }));
    const [, list] = screen.getAllByRole("combobox") as HTMLSelectElement[];
    expect([...list.options].map((option) => option.textContent)).toEqual(["Tap the field…", "Bob", "Cid"]);
    expect(list.options[0]).toBeDisabled();
  });

  it("gives its menus the words of all their choices, which keep a styled menu as wide as its widest (#288)", () => {
    for (const props of [
      { compact: true, pointing: true, selected: "lazy-boy", target: { x: 300, y: 120 } },
      { compact: true, selected: "lazy-boy" }
    ]) {
      render(control(props));
      for (const select of screen.getAllByRole("combobox") as HTMLSelectElement[]) {
        expect(select.dataset.labels?.split("\n")).toEqual([...select.options].map((option) => option.textContent));
      }
      cleanup();
    }
  });

  it("is not among the accessories that are used from the inventory", () => {
    render(<GearControl counts={counts} energy={80} shield={0} onUse={() => {}} />);
    expect(screen.queryByRole("button", { name: /Guidance|Lazy Boy/ })).toBeNull();
  });
});
