import React, { useEffect, useRef, useState } from "react";

import { ACCESSORIES } from "../../shared/accessories";
import { MAX_PARACHUTE_THRESHOLD, MIN_PARACHUTE_THRESHOLD } from "../../shared/protocol";
import TurnClock from "./TurnClock";
import WeaponIcon from "./WeaponIcon";

interface Props {
  /** How many the player has of each item, by its id. */
  counts: Record<string, number>;
  /** The energy of the tank: a battery is of no use to a tank that has all of it. */
  energy: number;
  /** What is left of the shield of the tank, 0 when it has none. */
  shield: number;
  onUse: (item: string) => void;
  /** Takes down the shield that is up, as engaging no shield does in the original. Without it there is no button for that. */
  onLower?: () => void;
  /**
   * How the parachutes are set, and what sets them: deployed or passive, and the safety threshold, the damage
   * of a fall from which one opens. Without these the parachutes are only shown.
   */
  parachutes?: { deployed: boolean; threshold: number };
  onParachutes?: (change: { deployed?: boolean; threshold?: number }) => void;
  /** Whether the accessories cannot be used now: in the classic mode on someone else's turn. They are still shown. */
  disabled?: boolean;
  /**
   * Whether the accessories are behind one button, which opens them as a list, as the inventory of
   * the original: for where there is no room for a button of each.
   */
  compact?: boolean;
  /** Set to what opens the list, for a key to open it with (the I of the original). */
  opener?: React.MutableRefObject<(() => void) | null>;
  /** Set to what closes the list, e.g. when the Auto Defense turn that opened it is over. */
  closer?: React.MutableRefObject<(() => void) | null>;
  /** Shown at the top of the list when it is open, e.g. the prompt of the Auto Defense turn. */
  notice?: React.ReactNode;
  /** Whether the shields come first in the open list: in the Auto Defense turn, which is short and is for them. */
  shieldsFirst?: boolean;
  /** The seconds left of the player's own turn, shown at the top of the open list, which covers where they are told. */
  time?: number | null;
  /**
   * The Contact Trigger, for the list of a phone held sideways: there it is in the list and not a button of its own
   * (index.css). An armed one is told on the button that opens the list.
   */
  contact?: React.ReactNode;
  contactArmed?: boolean;
  /** Told whether the list is open. */
  onOpenChange?: (open: boolean) => void;
}

/**
 * The accessories of the tank that the player uses during a round: a battery for energy, a shield to
 * put up. Only those the player has are shown. The parachutes are shown too, but not as something to
 * use: one opens by itself when the tank falls, if they are deployed and the fall would hurt more than
 * their safety threshold, which are set here as in the Tank Control Panel of the original. The fuel is not here: it is used with the buttons that move
 * the tank (MoveControl). Nor are the guidance systems, which are chosen for a shot (GuidanceControl), the Contact
 * Trigger, which is armed for a shot (ContactControl), or Auto Defense, which gives its owner a turn at the start of
 * a round to use these in.
 */
export default function GearControl({
  counts,
  energy,
  shield,
  onUse,
  onLower,
  parachutes,
  onParachutes,
  disabled = false,
  compact = false,
  opener,
  closer,
  notice,
  shieldsFirst = false,
  time = null,
  contact,
  contactArmed = false,
  onOpenChange
}: Props) {
  const owned = ACCESSORIES.filter(
    (accessory) => !["fuel", "guidance", "auto", "trigger"].includes(accessory.kind) && counts[accessory.id] > 0
  );
  const [open, setOpen] = useState(false);
  const close = useRef<HTMLButtonElement>(null);
  const lowers = shield > 0 && onLower !== undefined;
  const openable = compact && (owned.length > 0 || lowers);
  useEffect(() => {
    if (!opener) return;
    opener.current = openable ? () => setOpen(true) : null;
    return () => {
      opener.current = null;
    };
  }, [opener, openable]);
  useEffect(() => onOpenChange?.(open), [open]);
  useEffect(() => {
    if (!closer) return;
    closer.current = () => setOpen(false);
    return () => {
      closer.current = null;
    };
  }, [closer]);

  // While the list is open the keys of the game do nothing, and Escape closes it
  useEffect(() => {
    if (!open) return;
    // On a small phone the list can be higher than the screen: it opens at its top, where the clock of the turn is
    close.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      event.stopPropagation();
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  if (owned.length === 0 && shield === 0) return null;

  const worn = shield > 0 && (
    <span className="gear__shield" aria-label="Shield">
      Shield {shield}
    </span>
  );
  // In the bar the shield is a window as the angle and the power are, which takes less room. On a wide window it has
  // the icon of the status bar of the original in place of the word, as the fuel has (index.css, #471)
  const wornInBar = shield > 0 && (
    <span className="bar__value" aria-label="Shield">
      <small className="bar__word">Shield</small>
      <WeaponIcon id="shield" /> <span className="bar__digits bar__digits--3">{shield}</span>
    </span>
  );
  const item = (accessory: (typeof ACCESSORIES)[number]) =>
    accessory.kind === "parachute" ? (
      <React.Fragment key={accessory.id}>
        <span className="gear__worn" aria-label="Parachutes">
          Parachute × {counts[accessory.id]}
        </span>
        {parachutes && onParachutes && (
          <span className="gear__chutes" role="group" aria-label="Parachute settings">
            <button
              type="button"
              className="button button--small"
              aria-pressed={parachutes.deployed}
              aria-label="Parachutes deployed"
              onClick={() => onParachutes({ deployed: !parachutes.deployed })}
              disabled={disabled}
            >
              {parachutes.deployed ? "Deployed" : "Passive"}
            </button>
            <span className="gear__threshold">
              <button
                type="button"
                className="button button--small"
                aria-label="Lower safety threshold"
                onClick={() => onParachutes({ threshold: parachutes.threshold - 1 })}
                disabled={disabled || parachutes.threshold <= MIN_PARACHUTE_THRESHOLD}
              >
                −
              </button>
              <output
                aria-label="Safety threshold"
                title="A parachute opens when the fall would do more damage than this"
              >
                <small>Opens above</small> <span className="bar__digits bar__digits--2">{parachutes.threshold}</span>
              </output>
              <button
                type="button"
                className="button button--small"
                aria-label="Higher safety threshold"
                onClick={() => onParachutes({ threshold: parachutes.threshold + 1 })}
                disabled={disabled || parachutes.threshold >= MAX_PARACHUTE_THRESHOLD}
              >
                +
              </button>
            </span>
          </span>
        )}
      </React.Fragment>
    ) : (
      <button
        key={accessory.id}
        className="button button--small"
        aria-label={`Use ${accessory.name}`}
        onClick={() => onUse(accessory.id)}
        disabled={disabled || (accessory.kind === "battery" && energy >= 100)}
      >
        {accessory.name} × {counts[accessory.id]}
      </button>
    );
  const first = shieldsFirst ? owned.filter((accessory) => accessory.kind === "shield") : [];
  const items = owned.filter((accessory) => !first.includes(accessory)).map(item);

  // A shield that is up can be taken down: it is not got back
  const lower = lowers && (
    <button
      key="lower"
      type="button"
      className="button button--small"
      aria-label="Lower the shield"
      onClick={onLower}
      disabled={disabled}
    >
      Lower shield
    </button>
  );

  if (!compact) {
    return (
      <div className="gear" role="group" aria-label="Accessories">
        {worn}
        {lower}
        {items}
      </div>
    );
  }

  return (
    <div className="gear" role="group" aria-label="Accessories">
      {wornInBar}
      {openable && (
        <button type="button" className="button button--small" onClick={() => setOpen(true)}>
          Inventory
          {contactArmed && (
            <span className="gear__armed bar__armed" role="img" aria-label="A Contact Trigger is armed" />
          )}
        </button>
      )}
      {open && (
        <div className="ask" onClick={() => setOpen(false)}>
          <div
            className="ask__plate"
            role="dialog"
            aria-modal="true"
            aria-labelledby="inventory-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="inventory-title">Inventory</h2>
            <TurnClock seconds={time} />
            {notice}
            <div className="gear__list">
              {first.map(item)}
              {contact && <div className="gear__contact">{contact}</div>}
              {worn}
              {lower}
              {items}
            </div>
            <div className="ask__answers">
              <button type="button" className="button" ref={close} onClick={() => setOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
