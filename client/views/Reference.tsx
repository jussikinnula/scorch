import React, { useState } from "react";

import { findItem, Item, PART_RATE, SELL_RATE } from "../../shared/economy";
import { MARKET_CEILING, MARKET_FLOOR } from "../../shared/market";
import { MAX_ARMS_LEVEL } from "../../shared/protocol";
import { SCALE_FACTORS } from "../../shared/sim/shots";
import ReferenceEntry from "../components/ReferenceEntry";
import TornCorner from "../components/TornCorner";
import ViewTop from "../components/ViewTop";
import WeaponIcon from "../components/WeaponIcon";
import { formatMoney } from "../money";
import { ENTRIES, GROUPS } from "../arsenal/entries";
import { toHash } from "../routes";

interface Props {
  /** The id of the item that is open, if any. */
  item?: string;
}

/** The price of an item as the list shows it, short. */
const shortPrice = (item: Item) =>
  Number.isFinite(item.bundle) ? `${formatMoney(item.price)}/${item.bundle}` : "Free";

/** Whether an item is found by what was searched: by its name, its group or its text. */
function matches(id: string, query: string) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const entry = ENTRIES[id];
  const group = GROUPS.find((each) => each.items.includes(id));
  const text = [findItem(id)?.name, group?.title, entry?.summary, ...(entry?.use ?? []), entry?.compare]
    .join(" ")
    .toLowerCase();
  return words.every((word) => text.includes(word));
}

/**
 * The reference of the weapons and the accessories (issue 415): all of them, grouped by what they do, with a search,
 * and the one that is open beside the list, or alone on a phone. Its numbers come from the data of the game.
 */
export default function Reference({ item }: Props) {
  const [query, setQuery] = useState("");
  const open = item && ENTRIES[item] ? item : undefined;
  const groups = GROUPS.map((group) => ({ ...group, items: group.items.filter((id) => matches(id, query)) })).filter(
    (group) => group.items.length > 0
  );
  return (
    <section className={`view reference${open ? " reference--open" : ""}`}>
      <TornCorner />
      <ViewTop title="Weapons and accessories" close />
      <div className="reference__body">
        <nav className="reference__index" aria-label="All weapons and accessories">
          <input
            type="search"
            className="reference__search"
            placeholder="Search, e.g. shield or dirt"
            aria-label="Search the weapons and accessories"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {groups.length === 0 && <p className="note">Nothing found.</p>}
          {groups.map((group) => (
            <section key={group.id} className="reference__group" aria-labelledby={`group-${group.id}`}>
              <h3 id={`group-${group.id}`}>{group.title}</h3>
              <p className="reference__about">{group.about}</p>
              <ul>
                {group.items.map((id) => {
                  const each = findItem(id)!;
                  return (
                    <li key={id}>
                      <a
                        href={toHash({ view: "reference", item: id })}
                        aria-current={id === open ? "page" : undefined}
                        className="reference__link"
                      >
                        <WeaponIcon id={id} />
                        <span className="reference__name">{each.name}</span>
                        <span className="reference__price">{shortPrice(each)}</span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>
        <div className="reference__item">
          {open ? (
            <>
              <a className="reference__back" href={toHash({ view: "reference" })}>
                All weapons and accessories
              </a>
              <ReferenceEntry id={open} />
            </>
          ) : (
            <Introduction />
          )}
        </div>
      </div>
    </section>
  );
}

/** What is to be known of the numbers of all the items, shown before one is chosen. */
function Introduction() {
  return (
    <div className="reference__intro">
      <h3>How to read this</h3>
      <p>
        Choose a weapon or an accessory to see what it does, a scene of it in the game, and its numbers. The numbers are
        those of the game itself.
      </p>
      <ul>
        <li>
          The price is for a bundle. When a whole bundle would take you past the most you can carry, the shop sells the
          part that fits, at {Math.round((PART_RATE - 1) * 100)} % more for each.
        </li>
        <li>The shop buys back at {Math.round(SELL_RATE * 100)} % of the price.</li>
        <li>
          With Free Market on, the prices move with what the players buy, between {Math.round(MARKET_FLOOR * 100)} % and{" "}
          {Math.round(MARKET_CEILING * 100)} % of those shown here.
        </li>
        <li>
          The arms level of a game, from 0 to {MAX_ARMS_LEVEL}, decides what the shop sells. With Useless Items off, it
          also hides what the other settings leave nothing to do.
        </li>
        <li>
          The sizes of explosions are in pixels of the original game, at Explosion Scale Normal: Medium makes them{" "}
          {SCALE_FACTORS.medium} times as large, Large {SCALE_FACTORS.large} times.
        </li>
        <li>The reload times are those of the Live mode, where everyone fires at once.</li>
      </ul>
    </div>
  );
}
