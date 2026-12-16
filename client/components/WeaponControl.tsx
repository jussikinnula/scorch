import React, { useEffect, useId, useRef, useState } from "react";

import { WEAPONS } from "../../shared/weapons";
import TurnClock from "./TurnClock";
import WeaponIcon from "./WeaponIcon";

interface Props {
  /** The id of the weapon the tank fires next. */
  selected: string;
  /** How many the player has of each weapon, by its id. The weapons there is no end of are not among them. */
  counts: Record<string, number>;
  onSelect: (weapon: string) => void;
  /** The seconds left of the player's own turn, shown at the top of the open list, which covers where they are told. */
  time?: number | null;
  /** Whether no weapon can be chosen now, e.g. without a connection: an open list closes. */
  disabled?: boolean;
}

/**
 * The choice of the weapon the tank fires next, from those the player has: a button that tells the
 * weapon with its icon, as the status bar of the original does, and opens a list of them. The list is
 * a group of radio buttons, so the arrows move in it as in any such group.
 */
export default function WeaponControl({ selected, counts, onSelect, time = null, disabled = false }: Props) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const name = useId();
  const owned = WEAPONS.filter((weapon) => !Number.isFinite(weapon.bundle) || counts[weapon.id] > 0);
  const left = (id: string, bundle: number) => (Number.isFinite(bundle) ? `× ${counts[id]}` : "∞");
  const current = owned.find((weapon) => weapon.id === selected) ?? owned[0];

  // The list opens with the chosen weapon in hand, so that the arrows go on from it
  useEffect(() => {
    if (open) list.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
  }, [open]);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  /** Closes the list. With the keyboard the button has the focus again; with the mouse nothing has, so the arrows aim. */
  const close = (keyboard: boolean) => {
    setOpen(false);
    if (keyboard) button.current?.focus();
    else (document.activeElement as HTMLElement | null)?.blur();
  };

  return (
    <div className={`weapon arms${open ? " arms--open" : ""}`} inert={disabled}>
      <span className="weapon__label" aria-hidden="true">
        Weapon
      </span>
      <button
        ref={button}
        type="button"
        className="arms__button"
        aria-label="Weapon"
        aria-haspopup="true"
        aria-expanded={open}
        data-value={current?.id}
        onClick={() => setOpen(!open)}
      >
        {current && <WeaponIcon id={current.id} />}
        <span className="arms__name">{current?.name}</span>
        <span className={`arms__left${current && !Number.isFinite(current.bundle) ? " arms__left--endless" : ""}`}>
          {current && left(current.id, current.bundle)}
        </span>
        <span className="arms__arrow" aria-hidden="true" />
      </button>
      {open && (
        <>
          {/* A click anywhere else closes the list */}
          <div className="arms__away" onClick={() => close(false)} />
          <div
            ref={list}
            className="arms__list"
            role="radiogroup"
            aria-label="Weapons"
            onKeyDown={(event) => {
              if (event.key !== "Escape" && event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              event.stopPropagation();
              close(true);
            }}
          >
            {/* The name and Close are only on a phone held sideways, where the list has the whole screen (index.css) and
                there is nothing beside it to tap */}
            <div className="arms__head">
              <h2>Weapons</h2>
              <TurnClock seconds={time} />
              <button type="button" className="button button--small" onClick={() => close(false)}>
                Close
              </button>
            </div>
            {owned.map((weapon) => (
              <label
                key={weapon.id}
                className={`arms__option${weapon.id === current?.id ? " arms__option--chosen" : ""}`}
                // A click of the mouse or a tap chooses and closes; the arrows of the keyboard only choose. The
                // choice is made here: once the list is closed the radio button is gone before it is changed
                onClick={(event) => {
                  if (event.detail === 0) return;
                  event.preventDefault();
                  if (weapon.id !== current?.id) onSelect(weapon.id);
                  close(false);
                }}
              >
                <input
                  type="radio"
                  name={name}
                  value={weapon.id}
                  aria-label={`${weapon.name} ${left(weapon.id, weapon.bundle)}`}
                  checked={weapon.id === current?.id}
                  onChange={() => onSelect(weapon.id)}
                />
                <WeaponIcon id={weapon.id} />
                <span className="arms__name">{weapon.name}</span>
                <span className={`arms__left${Number.isFinite(weapon.bundle) ? "" : " arms__left--endless"}`}>
                  {left(weapon.id, weapon.bundle)}
                </span>
              </label>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
