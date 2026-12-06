import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import Shop from "./Shop";

describe("Shop", () => {
  afterEach(cleanup);

  it("breaks what an item costs and how many the player owns only between the two", () => {
    render(
      <Shop
        money={490000}
        counts={{ fuel: 100 }}
        ready={false}
        time={null}
        armsLevel={4}
        onBuy={() => {}}
        onSell={() => {}}
        onReady={() => {}}
      />
    );
    const line = screen.getByText(/for \$10,000 · own 100/).textContent!;
    // Only the space before the dot breaks: a narrow row puts "own 100" on a line of its own, not under the buttons
    expect(line.split(" ")).toEqual(["100 for $10,000", "· own 100"]);
  });

  it("asks for Auto Defense by the rounds left, and lets its owner choose the shield it raises", () => {
    const onDefense = vi.fn();
    render(
      <Shop
        money={490000}
        counts={{ "auto-defense": 1, shield: 3 }}
        ready={false}
        time={null}
        armsLevel={4}
        roundsLeft={10}
        interest={5}
        defense="shield"
        onBuy={() => {}}
        onSell={() => {}}
        onReady={() => {}}
        onDefense={onDefense}
      />
    );
    expect(screen.getByText(/1 for \$12,161 \u00b7 own 1/)).toBeInTheDocument();
    const list = screen.getByLabelText("Auto Defense raises");
    expect(list).toHaveValue("shield");
    expect(screen.getByRole("option", { name: "Shield × 3" })).toBeInTheDocument();
    fireEvent.change(list, { target: { value: "" } });
    expect(onDefense).toHaveBeenCalledWith(null);
  });
});
