import React from "react";

import { ACCESSORIES } from "../../shared/accessories";
import { WEAPONS } from "../../shared/weapons";
import WeaponIcon from "../components/WeaponIcon";
import { FINE_ICONS } from "../fineIcons";

/** How large the icons are shown, as many times the height of a line of text as they are in the shop at 1. */
const SIZES = [1, 2, 4];

const NAMES: Record<string, string> = Object.fromEntries(
  [...WEAPONS, ...ACCESSORIES].map((item) => [item.id, item.name])
);

/**
 * The trial of the icons without pixels (issue 145): each of the icons drawn so far beside the pixels of the
 * original, at the size of the shop and larger, on the grey of the shop. Not linked from anywhere: it is for
 * deciding whether the look is wanted.
 */
export default function Symbols() {
  return (
    <section className="view symbols">
      <h2>Symbols</h2>
      <p>
        A trial: the icons of a few weapons and accessories drawn without pixels, beside the pixels of the original.
      </p>
      <table className="symbols__table">
        <thead>
          <tr>
            <th />
            {SIZES.map((size) => (
              <th key={size} colSpan={2}>
                {size === 1 ? "As in the shop" : `${size} times`}
              </th>
            ))}
          </tr>
          <tr>
            <th />
            {SIZES.map((size) => (
              <React.Fragment key={size}>
                <th>Pixels</th>
                <th>Without</th>
              </React.Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {Object.keys(FINE_ICONS).map((id) => (
            <tr key={id}>
              <th scope="row">{NAMES[id] ?? id}</th>
              {SIZES.map((size) =>
                [false, true].map((fine) => (
                  <td key={`${size}${fine}`} style={{ fontSize: `${size}rem` }}>
                    <WeaponIcon id={id} fine={fine} />
                  </td>
                ))
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
