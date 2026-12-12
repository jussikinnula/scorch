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
    // The two pages of the shop of the original are tabs, and the weapons are shown first
    expect(screen.getByRole("tab", { name: "Weapons" })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByText("Fuel Tank")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Miscellaneous" }));
    expect(screen.getByRole("tab", { name: "Miscellaneous" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "Miscellaneous" })).toBeInTheDocument();
    expect(within(screen.getByText("Fuel Tank").closest("li")!).getByLabelText("Own 100")).toBeInTheDocument();
    expect(screen.queryByText("Missile")).toBeNull();
  });

  it("sells the part of a bundle that still fits under 99, at its own price, and tells the interest earned", () => {
    const onBuy = vi.fn();
    const shop = (money: number, missile: number) => (
      <Shop
        money={money}
        counts={{ missile }}
        ready={false}
        time={null}
        armsLevel={4}
        roundsLeft={3}
        earned={1250}
        onBuy={onBuy}
        onSell={() => {}}
        onReady={() => {}}
      />
    );
    const { rerender } = render(shop(1000, 97));
    // Two of the five for $1,875 still fit: $375 each and a fifth more
    expect(screen.getByLabelText("2 for $900")).toHaveTextContent("$900/2");
    fireEvent.click(screen.getByRole("button", { name: "Buy Missile" }));
    expect(onBuy).toHaveBeenCalledWith("missile");
    rerender(shop(899, 97));
    expect(screen.getByRole("button", { name: "Buy Missile" })).toBeDisabled();
    rerender(shop(100000, 99));
    expect(screen.getByRole("button", { name: "Buy Missile" })).toBeDisabled();
    expect(screen.getByLabelText("Rounds left")).toHaveTextContent("3 rounds left");
    expect(screen.getByLabelText("Interest earned")).toHaveTextContent("Interest earned $1,250");
  });

  it("shows the prices of the day with Free Market: above or below the list price, and what an item sells for", () => {
    const onBuy = vi.fn();
    const shop = (money: number, prices?: Record<string, number>) => (
      <Shop
        money={money}
        counts={{ missile: 7, "baby-nuke": 97 }}
        ready={false}
        time={null}
        armsLevel={4}
        prices={prices}
        onBuy={onBuy}
        onSell={() => {}}
        onReady={() => {}}
      />
    );
    const { rerender } = render(shop(2000, { missile: 2156, "baby-nuke": 9000, nuke: 12000 }));
    const missile = screen.getByText("Missile").closest("li")!;
    expect(within(missile).getByLabelText("5 for $2,156")).toHaveTextContent("$2156/5");
    expect(within(missile).getByLabelText("Above the list price $1,875")).toHaveTextContent("▲");
    // A bundle is sold back at four fifths of the price of the day
    expect(within(missile).getByLabelText("Sells 5 for $1,724")).toHaveTextContent("sells $1724/5");
    expect(within(missile).getByRole("button", { name: "Buy Missile" })).toBeDisabled();
    // The part of a bundle that still fits goes by the price of the day too: two of three for $9,000, and a fifth more
    const babyNuke = screen.getByText("Baby Nuke").closest("li")!;
    expect(within(babyNuke).getByLabelText("2 for $7,200")).toBeInTheDocument();
    expect(within(babyNuke).getByLabelText("Below the list price $10,000")).toHaveTextContent("▼");
    expect(within(babyNuke).getByLabelText("Sells 3 for $7,200")).toBeInTheDocument();
    // At its list price an item has no sign, and one the player has none of tells no selling price
    const nuke = screen.getByText("Nuke").closest("li")!;
    expect(within(nuke).getByLabelText("1 for $12,000")).toBeInTheDocument();
    expect(nuke.querySelector(".shop__trend")).toBeNull();
    expect(nuke.querySelector(".shop__sells")).toBeNull();

    rerender(shop(2156, { missile: 2156 }));
    fireEvent.click(screen.getByRole("button", { name: "Buy Missile" }));
    expect(onBuy).toHaveBeenCalledWith("missile");

    // Without Free Market the rows are as they were: the list price, and no signs
    rerender(shop(2000));
    expect(screen.getByLabelText("5 for $1,875")).toHaveTextContent("$1875/5");
    expect(document.querySelector(".shop__trend")).toBeNull();
    expect(document.querySelector(".shop__sells")).toBeNull();
  });

  it("hides what the settings make useless unless Useless Items is on, but not what the player has of it", () => {
    const settings = { traces: true, suspendDirt: 0, tunnelling: true, uselessItems: false };
    const shop = (more: Partial<typeof settings>, counts: Record<string, number> = {}) =>
      render(
        <Shop
          money={490000}
          counts={counts}
          ready={false}
          time={null}
          armsLevel={4}
          settings={{ ...settings, ...more }}
          onBuy={() => {}}
          onSell={() => {}}
          onReady={() => {}}
        />
      );
    shop({});
    expect(screen.queryByText("Smoke Tracer")).toBeNull();
    expect(screen.queryByText("Earth Disrupter")).toBeNull();
    expect(screen.getByText("Tracer")).toBeInTheDocument();
    cleanup();
    shop({ uselessItems: true });
    expect(screen.getByText("Smoke Tracer")).toBeInTheDocument();
    expect(screen.getByText("Earth Disrupter")).toBeInTheDocument();
    cleanup();
    // What was bought under other settings can still be sold, but no more of it bought
    shop({}, { "smoke-tracer": 10 });
    expect(screen.getByRole("button", { name: "Sell Smoke Tracer" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Buy Smoke Tracer" })).toBeDisabled();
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
    // The choice is in the bottom row beside Ready, whichever page is shown: buttons on the row, not a menu
    // that would open over the list
    const choice = screen.getByRole("radiogroup", { name: "Auto Defense raises" });
    expect(choice.closest(".shop__foot")).toContainElement(screen.getByRole("button", { name: "Ready" }));
    expect(screen.queryByRole("combobox")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Miscellaneous" }));
    expect(screen.getByLabelText("1 for $12,161")).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Auto Defense raises" })).toBe(choice);
    // The shields the player has, and none
    expect(screen.getByRole("radio", { name: "Shield × 3" })).toBeChecked();
    expect(screen.queryByRole("radio", { name: /Mag Deflector/ })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "No shield" }));
    expect(onDefense).toHaveBeenCalledWith(null);
  });
});
