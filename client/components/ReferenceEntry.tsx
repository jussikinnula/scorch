import React, { lazy, Suspense } from "react";

import { findItem } from "../../shared/economy";
import { findWeapon } from "../../shared/weapons";
import { ENTRIES, groupOf } from "../arsenal/entries";
import { factsOf, reachOf } from "../arsenal/facts";
import BlastSize from "./BlastSize";
import WeaponIcon from "./WeaponIcon";

// The scenes run the rules of the game, which the page loads only when a scene is shown
const ItemDemo = lazy(() => import("./ItemDemo"));

interface Props {
  /** The id of the weapon or the accessory. */
  id: string;
  /** Whether its scene plays at once. */
  autoPlay?: boolean;
  /** The id of the heading, for a dialog that is named by it. */
  headingId?: string;
}

/** Everything the reference tells of one weapon or accessory: what it is, a scene of it, its numbers and how to use it. */
export default function ReferenceEntry({ id, autoPlay = true, headingId }: Props) {
  const item = findItem(id);
  const entry = ENTRIES[id];
  if (!item || !entry) return null;
  const weapon = findWeapon(id);
  const reach = weapon ? reachOf(weapon) : null;
  return (
    <article className="entry" aria-labelledby={headingId ?? `entry-${id}`}>
      <header className="entry__head">
        <span className="entry__icon">
          <WeaponIcon id={id} />
        </span>
        <div>
          <h3 id={headingId ?? `entry-${id}`}>{item.name}</h3>
          <p className="entry__group">{groupOf(id)?.title}</p>
        </div>
      </header>
      <p className="entry__summary">{entry.summary}</p>
      <Suspense fallback={<div className="demo demo--loading" />}>
        <ItemDemo key={id} id={id} autoPlay={autoPlay} />
      </Suspense>
      <div className="entry__text">
        <dl className="entry__facts">
          {factsOf(item).map((fact) => (
            <div key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>
                {fact.value}
                {fact.note && <small>{fact.note}</small>}
              </dd>
            </div>
          ))}
        </dl>
        {reach !== null && <BlastSize radius={reach} />}
        {entry.use.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
        {entry.compare && (
          <p className="entry__compare">
            <strong>Compared:</strong> {entry.compare}
          </p>
        )}
      </div>
    </article>
  );
}
