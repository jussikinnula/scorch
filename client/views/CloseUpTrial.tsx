import React, { useState } from "react";

import ViewTop from "../components/ViewTop";
import { CloseUpStyle, closeUpStyle, RECOMMENDED, setCloseUpStyle } from "../components/closeUpTrial";
import { toHash } from "../routes";

/** The choices of the trial, each with its name, in the order they are shown. */
const CHOICES: {
  [K in keyof CloseUpStyle]: { key: K; name: string; values: { value: CloseUpStyle[K]; name: string }[] };
}[keyof CloseUpStyle][] = [
  {
    key: "place",
    name: "Where the window is",
    values: [
      { value: "between", name: "Between the field and the controls" },
      { value: "under", name: "Under the controls" },
      { value: "off", name: "Nowhere, as before" }
    ]
  },
  {
    key: "flight",
    name: "While a shot flies",
    values: [
      { value: "follow", name: "It follows the shot" },
      { value: "stay", name: "It stays at the own tank" },
      { value: "away", name: "It goes away" }
    ]
  },
  {
    key: "lift",
    name: "Choosing the target of a guidance system",
    values: [
      { value: true, name: "Where the finger is lifted" },
      { value: false, name: "Only with a tap, as before" }
    ]
  },
  {
    key: "line",
    name: "The way the barrel points",
    values: [
      { value: false, name: "No line" },
      { value: true, name: "A thin line from the barrel" }
    ]
  }
];

/**
 * The trial of the close-up of a tall phone held upright (issues 368, 379, 380). Not linked from anywhere: the look
 * is chosen here and kept on this device, and tried in a game of single player or online on a phone.
 */
export default function CloseUpTrial() {
  const [style, setStyle] = useState(closeUpStyle);
  const choose = (change: Partial<CloseUpStyle>) => {
    const next = { ...style, ...change };
    setCloseUpStyle(next);
    setStyle(next);
  };
  return (
    <section className="view lobby close-up-trial">
      <ViewTop title="Close-up" />
      <p>
        On a tall phone held upright, the room that the controls leave under the field shows the own tank larger. A
        finger on the field shows the place under it there instead, and a thin frame on the field tells which part it
        is. Choose how it works, then play on this phone: the choice is kept on this device.
      </p>
      {CHOICES.map((choice) => (
        <fieldset key={choice.key} className="close-up-trial__choice">
          <legend>{choice.name}</legend>
          {choice.values.map(({ value, name }) => (
            <label key={String(value)}>
              <input
                type="radio"
                name={choice.key}
                checked={style[choice.key] === value}
                onChange={() => choose({ [choice.key]: value })}
              />
              <span>
                {name}
                {RECOMMENDED[choice.key] === value && <span className="close-up-trial__tip"> (recommended)</span>}
              </span>
            </label>
          ))}
        </fieldset>
      ))}
      <p className="screen__controls">
        <a className="button button--primary" href={toHash({ view: "solo" })}>
          Play single player
        </a>
        <a className="button" href={toHash({ view: "online" })}>
          Play online
        </a>
      </p>
    </section>
  );
}
