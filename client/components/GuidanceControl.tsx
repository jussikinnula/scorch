import React from "react";

import { findAccessory, GUIDANCE, isTargeted } from "../../shared/accessories";

interface Props {
  /** How many the player has of each item, by its id. */
  counts: Record<string, number>;
  /** The id of the guidance system the next shot is fired with, or null for none. */
  selected: string | null;
  /** The id of the player whose tank it steers to, or null when none has been chosen yet. */
  target: number | null;
  /** The tanks of the others that are still in the round, which can be chosen as the target. */
  targets: { id: number; name: string; color: string }[];
  onSelect: (guidance: string | null) => void;
  onTarget: (target: number) => void;
  /** Whether the target is chosen from a list, which takes less room than a button for each: for the bar of an online game. */
  compact?: boolean;
}

/**
 * The guidance system of the next shot, from those the player has, and the target of one that needs it. As in the
 * original, none is chosen after each shot, so that one is not used up by mistake; the target is chosen by tapping
 * the name of an opponent, where the original asks for it after the shot is fired.
 */
export default function GuidanceControl({
  counts,
  selected,
  target,
  targets,
  onSelect,
  onTarget,
  compact = false
}: Props) {
  const owned = GUIDANCE.filter((guidance) => counts[guidance.id] > 0);
  if (owned.length === 0) return null;
  const chosen = selected === null ? undefined : findAccessory(selected);
  const needsTarget = chosen !== undefined && isTargeted(chosen);

  return (
    <div className="guidance" role="group" aria-label="Guidance">
      <label className="weapon">
        <span className="weapon__label">Guidance</span>
        <select
          className="weapon__select"
          value={selected ?? ""}
          onChange={(event) => {
            onSelect(event.target.value || null);
            // Chosen with the mouse it leaves the list: the arrows aim again
            event.target.blur();
          }}
        >
          <option value="">None</option>
          {owned.map((guidance) => (
            <option key={guidance.id} value={guidance.id}>
              {guidance.name} × {counts[guidance.id]}
            </option>
          ))}
        </select>
      </label>
      {needsTarget &&
        (compact ? (
          <label className="weapon">
            <span className="weapon__label">Target</span>
            <select
              className="weapon__select"
              value={target ?? ""}
              onChange={(event) => {
                if (event.target.value !== "") onTarget(Number(event.target.value));
                event.target.blur();
              }}
            >
              <option value="" disabled>
                Choose…
              </option>
              {targets.map((tank) => (
                <option key={tank.id} value={tank.id}>
                  {tank.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="guidance__targets" role="group" aria-label="Target">
            <span className="weapon__label">Target</span>
            {targets.map((tank) => (
              <button
                key={tank.id}
                type="button"
                className={`button button--small${target === tank.id ? " button--chosen" : ""}`}
                aria-pressed={target === tank.id}
                onClick={() => onTarget(tank.id)}
              >
                <span className="players__color" style={{ background: tank.color }} />
                {tank.name}
              </button>
            ))}
          </div>
        ))}
    </div>
  );
}
