import React from "react";

import { findAccessory, GUIDANCE, isTargeted } from "../../shared/accessories";
import { FieldPoint } from "../../shared/protocol";
import { menuLabels } from "./menuLabels";

interface Props {
  /** How many the player has of each item, by its id. */
  counts: Record<string, number>;
  /** The id of the guidance system the next shot is fired with, or null for none. */
  selected: string | null;
  /** The id of the player whose tank it steers to, a point of the field, or null when none has been chosen yet. */
  target: number | FieldPoint | null;
  /** The tanks of the others that are still in the round, which can be chosen as the target. */
  targets: { id: number; name: string; color: string }[];
  onSelect: (guidance: string | null) => void;
  /** A tank was chosen as the target, or with null no target: a point is chosen on the field itself. */
  onTarget: (target: number | null) => void;
  /** Whether the target is chosen from a list, which takes less room than a button for each: for the bar of an online game. */
  compact?: boolean;
  /** Whether the player has the field to point at, so that a point of it can be the target: not on the phone of a hotseat game. */
  pointing?: boolean;
}

/**
 * The guidance system of the next shot, from those the player has, and the target of one that needs it. As in the
 * original, none is chosen after each shot, so that one is not used up by mistake; the target is chosen by tapping
 * the name of an opponent, where the original asks for it after the shot is fired. A player who has the field on
 * the same page can also click or tap a point of it (Field): the list then tells that a point is chosen, and a
 * name in it takes the target back to a tank, and its first line to none.
 */
export default function GuidanceControl({
  counts,
  selected,
  target,
  targets,
  onSelect,
  onTarget,
  compact = false,
  pointing = false
}: Props) {
  const owned = GUIDANCE.filter((guidance) => counts[guidance.id] > 0);
  if (owned.length === 0) return null;
  const chosen = selected === null ? undefined : findAccessory(selected);
  const needsTarget = chosen !== undefined && isTargeted(chosen);
  // In the bar of a round the menu of the target has its room as soon as the player has a system that asks for one, so
  // that choosing the system adds nothing to the bar, and the field beside it keeps its size (index.css)
  const roomForTarget = compact && owned.some(isTargeted);
  const point = typeof target === "object" && target !== null ? target : null;

  return (
    <div className={`guidance${roomForTarget ? " guidance--targeted" : ""}`} role="group" aria-label="Guidance">
      <label className="weapon">
        <span className="weapon__label">Guidance</span>
        <select
          className="weapon__select"
          data-labels={menuLabels(["None", ...owned.map((guidance) => `${guidance.name} × ${counts[guidance.id]}`)])}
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
              data-labels={menuLabels([
                target !== null ? "None" : pointing ? "Tap the field…" : "Choose…",
                ...(point ? [`Point ${point.x}, ${point.y}`] : []),
                ...targets.map((tank) => tank.name)
              ])}
              value={typeof target === "number" ? target : point ? "point" : ""}
              onChange={(event) => {
                const { value } = event.target;
                // The point is in the list only while it is chosen: choosing it again changes nothing
                if (value !== "point") onTarget(value === "" ? null : Number(value));
                event.target.blur();
              }}
            >
              {/* Until something is chosen this only tells what to do; after that it takes the choice back */}
              <option value="" disabled={target === null}>
                {target !== null ? "None" : pointing ? "Tap the field…" : "Choose…"}
              </option>
              {point && (
                <option value="point">
                  Point {point.x}, {point.y}
                </option>
              )}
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
      {roomForTarget && !needsTarget && <span className="guidance__room" aria-hidden="true" />}
    </div>
  );
}
