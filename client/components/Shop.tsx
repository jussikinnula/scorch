import React, { useId, useState } from "react";

import { ACCESSORIES } from "../../shared/accessories";
import { buyOffer, isForSale, isUseless, Item, priceNow, sellCount, sellPrice } from "../../shared/economy";
import { RoomSettings } from "../../shared/protocol";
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
  /**
   * The settings that make an item useless, and whether such items are sold all the same: when they
   * are not, the shop hides them, as that of the original does. Nothing is hidden when this is not given.
   */
  settings?: Pick<RoomSettings, "traces" | "suspendDirt" | "tunnelling" | "uselessItems">;
  /** How many rounds of the game are left, and the interest of the room: Auto Defense costs by them. */
  roundsLeft?: number;
  interest?: number;
  /** The interest the money of the player has earned since the start of the game: shown when it is given. */
  earned?: number;
  /**
   * With Free Market: the prices of the day, of a bundle of each item the market moves, by its id. The
   * shop then also shows whether a price is above or below the list price, and what the item sells for.
   */
  prices?: Record<string, number>;
  /** With Auto Defense: the shield that goes up by itself at the start of a round, or null for none. */
  defense?: string | null;
  onBuy: (weapon: string) => void;
  onSell: (weapon: string) => void;
  onReady: () => void;
  onDefense?: (shield: string | null) => void;
}

/** The two pages of the shop of the original, under their headings there: one is shown at a time, as there. */
const PAGES: { heading: string; items: readonly Item[] }[] = [
  { heading: "Weapons", items: WEAPONS },
  { heading: "Miscellaneous", items: ACCESSORIES }
];

/** A sum as the shop of the original writes it: with no comma. */
const plain = (money: number) => formatMoney(money).replace(/,/g, "");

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
  settings,
  roundsLeft = 1,
  interest = 0,
  earned,
  prices,
  defense = null,
  onBuy,
  onSell,
  onReady,
  onDefense = () => {}
}: Props) {
  const defenseLabel = `defense${useId().replace(/:/g, "")}`;
  // The shields that Auto Defense can raise: those the player has, and the one chosen even when none is left
  const defenseShields = SHIELDS.filter((shield) => (counts[shield.id] ?? 0) > 0 || shield.id === defense);
  const [page, setPage] = useState(0);
  const hidden = (item: Item) => settings !== undefined && !settings.uselessItems && isUseless(item, settings);
  // What is sold at this arms level and is of use, and what the player has though it is not
  const pages = PAGES.map((each) => ({
    heading: each.heading,
    items: each.items.filter(
      (item) =>
        (isForSale(item, armsLevel) && !hidden(item) && (mobile || item.id !== "fuel")) || (counts[item.id] ?? 0) > 0
    )
  })).filter((each) => each.items.length > 0);
  const shown = Math.min(page, pages.length - 1);

  return (
    <div className="shop">
      <p className="shop__money" aria-label="Money">
        {formatMoney(money)}
        {time !== null && time > 0 && <span aria-label="Time left">{time}</span>}
      </p>
      {/* What Update tells on the buying screen of the original: the rounds left and the interest earned */}
      {earned !== undefined && (
        <p className="shop__update">
          <span aria-label="Rounds left">
            {roundsLeft} {roundsLeft === 1 ? "round" : "rounds"} left
          </span>
          <span aria-label="Interest earned">Interest earned {formatMoney(earned)}</span>
        </p>
      )}
      {/* The pages are tabs: in the original the Tab key changes the page */}
      <div className="shop__tabs" role="tablist" aria-label="Pages of the shop">
        {pages.map((page, index) => (
          <button
            key={page.heading}
            type="button"
            role="tab"
            id={`shop-tab-${index}`}
            aria-selected={index === shown}
            aria-controls="shop-page"
            className={`shop__tab${index === shown ? " shop__tab--chosen" : ""}`}
            onClick={() => setPage(index)}
          >
            {page.heading}
          </button>
        ))}
      </div>
      <div className="shop__pages" role="tabpanel" id="shop-page" aria-labelledby={`shop-tab-${shown}`}>
        <ul className="shop__items">
          {pages[shown].items.map((weapon) => {
            const owned = counts[weapon.id] ?? 0;
            const price = prices?.[weapon.id] ?? priceNow(weapon, roundsLeft, interest);
            const sold = sellCount(weapon, owned);
            const paid = sellPrice(weapon, sold, price);
            // A bundle that does not fit under the most a player can have is sold in part, for more per item
            const offer = buyOffer(weapon, owned, price) ?? { count: weapon.bundle, price };
            const full = buyOffer(weapon, owned, price) === null;
            const priceCell = (
              <span className="shop__price" aria-label={`${offer.count} for ${formatMoney(offer.price)}`}>
                {plain(offer.price)}/{offer.count}
              </span>
            );
            return (
              // A row as in the original: how many the player has, the icon, the name, and the price of a bundle
              <li key={weapon.id}>
                <span className="shop__own" aria-label={`Own ${owned}`}>
                  {owned}
                </span>
                <WeaponIcon id={weapon.id} />
                <span className="shop__name">{weapon.name}</span>
                {prices === undefined ? (
                  priceCell
                ) : (
                  // With Free Market: where the price is against the list price, and what the shop pays for the item
                  <span className="shop__market">
                    <span>
                      {price !== weapon.price && (
                        <span
                          className={`shop__trend shop__trend--${price > weapon.price ? "up" : "down"}`}
                          role="img"
                          aria-label={`${price > weapon.price ? "Above" : "Below"} the list price ${formatMoney(weapon.price)}`}
                          title={`List price ${formatMoney(weapon.price)}`}
                        >
                          {price > weapon.price ? "▲" : "▼"}
                        </span>
                      )}
                      {priceCell}
                    </span>
                    {owned > 0 && (
                      <span className="shop__sells" aria-label={`Sells ${sold} for ${formatMoney(paid)}`}>
                        sells {plain(paid)}/{sold}
                      </span>
                    )}
                  </span>
                )}
                <button
                  className="button button--small"
                  aria-label={`Sell ${weapon.name}`}
                  title={owned > 0 ? `${sold} for ${formatMoney(paid)}` : undefined}
                  onClick={() => onSell(weapon.id)}
                  disabled={ready || owned <= 0}
                >
                  Sell
                </button>
                <button
                  className="button button--small"
                  aria-label={`Buy ${weapon.name}`}
                  onClick={() => onBuy(weapon.id)}
                  disabled={ready || full || money < offer.price || !isForSale(weapon, armsLevel) || hidden(weapon)}
                >
                  Buy
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {/* The bottom row stays where it is, under the list: the shield of Auto Defense beside Ready */}
      <div className="shop__foot">
        {(counts["auto-defense"] ?? 0) > 0 && (
          // Buttons on the row, not a menu: a menu would open over the list of the shop
          <div className="weapon shop__defense" role="radiogroup" aria-labelledby={defenseLabel}>
            <span className="weapon__label" id={defenseLabel}>
              Auto Defense raises
            </span>
            {/* A box of their own, so that a second row of them starts under the first, right of the words */}
            <div className="shop__choices">
              {[null, ...defenseShields].map((shield) => (
                <label
                  key={shield?.id ?? ""}
                  className={`button button--small shop__choice${(defense ?? null) === (shield?.id ?? null) ? " button--chosen" : ""}`}
                >
                  <input
                    type="radio"
                    name={defenseLabel}
                    value={shield?.id ?? ""}
                    checked={(defense ?? null) === (shield?.id ?? null)}
                    disabled={ready}
                    onChange={() => onDefense(shield?.id ?? null)}
                  />
                  {shield ? `${shield.name} × ${counts[shield.id] ?? 0}` : "No shield"}
                </label>
              ))}
            </div>
          </div>
        )}
        <button className="button button--primary shop__ready" onClick={onReady} disabled={ready}>
          {ready ? "Waiting for the others…" : "Ready"}
        </button>
      </div>
    </div>
  );
}
