import React from "react";

import { ACCESSORIES } from "../../shared/accessories";
import { isForSale, Item, mostOf, priceNow, sellCount, sellPrice } from "../../shared/economy";
import { WEAPONS } from "../../shared/weapons";
import { formatMoney } from "../money";
import WeaponIcon from "./WeaponIcon";

interface Props {
  money: number;
  /** How many the player has of each weapon, by its id. */
  counts: Record<string, number>;
  /** Whether the player has said it is ready. */
  ready: boolean;
  /** How long the shop is still open, as it is shown, or null when that is not known. */
  time: number | null;
  /** The arms level of the room: the weapons of a higher level are not sold. */
  armsLevel: number;
  /** Whether the tank moves: a fixed emplacement is not sold fuel. */
  mobile?: boolean;
  /** How many rounds of the game are left, and the interest of the room: Auto Defense costs by them. */
  roundsLeft?: number;
  interest?: number;
  /** With Auto Defense: the shield that goes up by itself at the start of a round, or null for none. */
  defense?: string | null;
  onBuy: (weapon: string) => void;
  onSell: (weapon: string) => void;
  onReady: () => void;
  onDefense?: (shield: string | null) => void;
}

/** The two pages of the shop of the original, under their headings there. */
const PAGES: { heading: string; items: readonly Item[] }[] = [
  { heading: "Weapons", items: WEAPONS },
  { heading: "Miscellaneous", items: ACCESSORIES }
];

/** The shields, which Auto Defense can put up. */
const SHIELDS = ACCESSORIES.filter((accessory) => accessory.kind === "shield");

/**
 * The shop between two rounds, on the phone: what there is to buy, and a button for being done. With Auto
 * Defense also the shield that goes up by itself at the start of each round.
 */
export default function Shop({
  money,
  counts,
  ready,
  time,
  armsLevel,
  mobile = true,
  roundsLeft = 1,
  interest = 0,
  defense = null,
  onBuy,
  onSell,
  onReady,
  onDefense = () => {}
}: Props) {
  return (
    <div className="shop">
      <p className="shop__money" aria-label="Money">
        {formatMoney(money)}
        {time !== null && time > 0 && <span aria-label="Time left">{time}</span>}
      </p>
      <div className="shop__pages">
        {PAGES.map((page) => {
          const items = page.items.filter(
            (item) => (isForSale(item, armsLevel) && (mobile || item.id !== "fuel")) || (counts[item.id] ?? 0) > 0
          );
          if (items.length === 0) return null;
          return (
            <section key={page.heading} className="shop__page" aria-label={page.heading}>
              <h3 className="shop__heading">{page.heading}</h3>
              <ul className="shop__items">
                {items.map((weapon) => {
                  const owned = counts[weapon.id] ?? 0;
                  const full = owned + weapon.bundle > mostOf(weapon);
                  const price = priceNow(weapon, roundsLeft, interest);
                  return (
                    // A row as in the original: how many the player has, the icon, the name, and the price of a bundle
                    <li key={weapon.id}>
                      <span className="shop__own" aria-label={`Own ${owned}`}>
                        {owned}
                      </span>
                      <WeaponIcon id={weapon.id} />
                      <span className="shop__name">{weapon.name}</span>
                      <span className="shop__price" aria-label={`${weapon.bundle} for ${formatMoney(price)}`}>
                        {formatMoney(price).replace(/,/g, "")}/{weapon.bundle}
                      </span>
                      <button
                        className="button button--small"
                        aria-label={`Sell ${weapon.name}`}
                        title={
                          owned > 0
                            ? `${sellCount(weapon, owned)} for ${formatMoney(sellPrice(weapon, sellCount(weapon, owned), price))}`
                            : undefined
                        }
                        onClick={() => onSell(weapon.id)}
                        disabled={ready || owned <= 0}
                      >
                        Sell
                      </button>
                      <button
                        className="button button--small"
                        aria-label={`Buy ${weapon.name}`}
                        onClick={() => onBuy(weapon.id)}
                        disabled={ready || full || money < price || !isForSale(weapon, armsLevel)}
                      >
                        Buy
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
      {(counts["auto-defense"] ?? 0) > 0 && (
        <label className="weapon shop__defense">
          <span className="weapon__label">Auto Defense raises</span>
          <select
            className="weapon__select"
            value={defense ?? ""}
            disabled={ready}
            onChange={(event) => onDefense(event.target.value || null)}
          >
            <option value="">No shield</option>
            {SHIELDS.map((shield) => (
              <option key={shield.id} value={shield.id}>
                {shield.name} × {counts[shield.id] ?? 0}
              </option>
            ))}
          </select>
        </label>
      )}
      <button className="button button--primary shop__ready" onClick={onReady} disabled={ready}>
        {ready ? "Waiting for the others…" : "Ready"}
      </button>
    </div>
  );
}
