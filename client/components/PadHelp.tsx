import React, { useEffect, useState } from "react";

import { BUTTON_NAMES, PAD_HELP, PadKind, padKind } from "../gamepad";

/** The kind of the controller that is connected, the last one first, or null when none is. */
function connectedKind(): PadKind | null {
  if (typeof navigator.getGamepads !== "function") return null;
  const pads = Array.from(navigator.getGamepads() ?? []).filter((pad): pad is Gamepad => pad !== null);
  return pads.length > 0 ? padKind(pads[pads.length - 1].id) : null;
}

/**
 * What the buttons of a game controller do (issue 428), named as on the controller that is connected: an Xbox
 * controller's names until one is, which most controllers on a computer follow.
 */
export default function PadHelp() {
  const [kind, setKind] = useState<PadKind | null>(connectedKind);
  useEffect(() => {
    const update = () => setKind(connectedKind());
    window.addEventListener("gamepadconnected", update);
    window.addEventListener("gamepaddisconnected", update);
    return () => {
      window.removeEventListener("gamepadconnected", update);
      window.removeEventListener("gamepaddisconnected", update);
    };
  }, []);
  const names = BUTTON_NAMES[kind ?? "xbox"];
  const name = (button: (typeof PAD_HELP)[number]["buttons"][number]) =>
    button === "dpad"
      ? "D-pad"
      : button === "left stick"
        ? "Left stick"
        : button === "right stick"
          ? "Right stick"
          : names[button];
  return (
    <section className="pad-help" aria-label="Game controller">
      <h3>Game controller</h3>
      <p>
        {kind === null
          ? "An Xbox or PlayStation controller plays single player and online games, and goes through the menus. Press a button on it to begin."
          : `A${kind === "xbox" ? "n Xbox" : " PlayStation"} controller is connected.`}
      </p>
      <dl className="pad-help__list">
        {PAD_HELP.map((row) => (
          <React.Fragment key={row.buttons.join()}>
            <dt>{row.buttons.map(name).join(", ")}</dt>
            <dd>{typeof row.what === "string" ? row.what : row.what(names)}</dd>
          </React.Fragment>
        ))}
      </dl>
    </section>
  );
}
