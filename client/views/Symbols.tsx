import React from "react";

import { ACCESSORIES } from "../../shared/accessories";
import { WEAPONS } from "../../shared/weapons";
import WeaponIcon from "../components/WeaponIcon";
import { ICON_HEIGHT, ICONS } from "../icons";

/**
 * How large the icons are shown: as in the original, a pixel of the screen for each of its pixels (the cell of 15
 * by 13 pixels is 1.3em high), as in the shop, and two and four times that.
 */
const SIZES = [
  { name: "As in the original", font: `${ICON_HEIGHT / 1.3}px` },
  { name: "As in the shop", font: "1rem" },
  { name: "2 times", font: "2rem" },
  { name: "4 times", font: "4rem" }
];

const NAMES: Record<string, string> = Object.fromEntries(
  [...WEAPONS, ...ACCESSORIES].map((item) => [item.id, item.name])
);

/**
 * The icons without pixels (issue 145): each icon beside the pixels of the original, as large as there, as in the
 * shop and larger, on the grey of the shop. Not linked from anywhere: it is for
 * deciding whether the look is wanted.
 */
export default function Symbols() {
  return (
    <section className="view symbols">
      <h2>Symbols</h2>
      <p>
        The icons of the weapons and the accessories drawn without pixels, beside the pixels of the original. As large
        as in the original they look the same; larger, the drawings stay sharp.
      </p>
      <table className="symbols__table">
        <thead>
          <tr>
            <th />
            {SIZES.map((size) => (
              <th key={size.name} colSpan={2}>
                {size.name}
              </th>
            ))}
          </tr>
          <tr>
            <th />
            {SIZES.map((size) => (
              <React.Fragment key={size.name}>
                <th>Pixels</th>
                <th>Without</th>
              </React.Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {Object.keys(ICONS).map((id) => (
            <tr key={id}>
              <th scope="row">{NAMES[id] ?? id}</th>
              {SIZES.map((size) =>
                [false, true].map((fine) => (
                  <td key={`${size.name}${fine}`} style={{ fontSize: size.font }}>
                    <WeaponIcon id={id} pixels={!fine} />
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
