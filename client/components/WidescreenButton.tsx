import React from "react";

import { setWidescreen, useWidescreen } from "../widescreen";
import { WidescreenIcon } from "./Icons";

/** The same setting in the menu and beside the fullscreen button in a round. */
export default function WidescreenButton({ shortcut = false }: { shortcut?: boolean }) {
  const on = useWidescreen();
  const style = shortcut ? "button--small button--icon widescreen-shortcut" : "button--pictured";
  return (
    <button
      type="button"
      className={`button ${style}${on ? " button--chosen" : ""}`}
      aria-pressed={on}
      aria-label="Extend to widescreen"
      data-tip={shortcut ? "Extend to widescreen" : undefined}
      onClick={() => setWidescreen(!on)}
    >
      <WidescreenIcon />
      {!shortcut && "Extend to widescreen"}
    </button>
  );
}
