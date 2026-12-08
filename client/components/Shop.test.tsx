import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import Shop from "./Shop";

describe("Shop", () => {
  afterEach(cleanup);

  it("has a row for each item as the original: how many the player has, the icon, the name and the price of a bundle", () => {
    render(
      <Shop
        money={490000}
        counts={{ fuel: 100, missile: 5 }}
        ready={false}
        time={null}
        armsLevel={4}
        onBuy={() => {}}
        onSell={() => {}}
        onReady={() => {}}
      />
    );
    const row = screen.getByText("Missile").closest("li")!;
    expect(within(row).getByLabelText("Own 5")).toHaveTextContent("5");
    // The price as the original writes it, with no comma, over the size of the bundle
    expect(within(row).getByLabelText("5 for $1,875")).toHaveTextContent("$1875/5");
    expect(row.querySelector('svg[data-icon="missile"]')).not.toBeNull();
    expect(within(screen.getByText("Fuel Tank").closest("li")!).getByLabelText("Own 100")).toBeInTheDocument();
    // The two pages of the shop of the original, each under its heading
    expect(within(screen.getByRole("region", { name: "Weapons" })).getByText("Missile")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Miscellaneous" })).getByText("Fuel Tank")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Weapons" })).queryByText("Fuel Tank")).toBeNull();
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
    expect(screen.getByLabelText("1 for $12,161")).toBeInTheDocument();
    const list = screen.getByLabelText("Auto Defense raises");
    expect(list).toHaveValue("shield");
    expect(screen.getByRole("option", { name: "Shield × 3" })).toBeInTheDocument();
    fireEvent.change(list, { target: { value: "" } });
    expect(onDefense).toHaveBeenCalledWith(null);
  });
});
