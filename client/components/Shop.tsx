import React from "react";

import { isForSale, ITEMS, mostOf, sellCount, sellPrice } from "../../shared/economy";
import { formatMoney } from "../money";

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
  onBuy: (weapon: string) => void;
  onSell: (weapon: string) => void;
  onReady: () => void;
}

/** The shop between two rounds, on the phone: what there is to buy, and a button for being done. */
export default function Shop({ money, counts, ready, time, armsLevel, mobile = true, onBuy, onSell, onReady }: Props) {
  return (
    <div className="shop">
      <p className="shop__money" aria-label="Money">
        {formatMoney(money)}
        {time !== null && time > 0 && <span aria-label="Time left">{time}</span>}
      </p>
      <ul className="shop__items">
        {ITEMS.filter(
          (weapon) => (isForSale(weapon, armsLevel) && (mobile || weapon.id !== "fuel")) || (counts[weapon.id] ?? 0) > 0
        ).map((weapon) => {
          const owned = counts[weapon.id] ?? 0;
          const full = owned + weapon.bundle > mostOf(weapon);
          return (
            <li key={weapon.id}>
              <span className="shop__name">
                {weapon.name}
                <small>
                  {/* Broken, when the row is too narrow, only before how many the player owns, not under the buttons */}
                  {`${weapon.bundle}\u00a0for\u00a0${formatMoney(weapon.price)} ·\u00a0own\u00a0${owned}`}
                </small>
              </span>
              <button
                className="button button--small"
                aria-label={`Sell ${weapon.name}`}
                title={
                  owned > 0
                    ? `${sellCount(weapon, owned)} for ${formatMoney(sellPrice(weapon, sellCount(weapon, owned)))}`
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
                disabled={ready || full || money < weapon.price || !isForSale(weapon, armsLevel)}
              >
                Buy
              </button>
            </li>
          );
        })}
      </ul>
      <button className="button button--primary shop__ready" onClick={onReady} disabled={ready}>
        {ready ? "Waiting for the others…" : "Ready"}
      </button>
    </div>
  );
}
