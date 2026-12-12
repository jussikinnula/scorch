import React from "react";

import { nextThemeChoice, setThemeChoice, ThemeChoice, useTheme } from "../theme";
import { ThemeIcon } from "./Icons";

/** What each choice is called, on the switch and in its tip. */
const NAMES: Record<ThemeChoice, string> = { auto: "Day or night as the device", day: "Day", night: "Night" };

/**
 * The switch of the day and the night look (issue 220), beside the switches of the sound: it steps from the look
 * of the device to the day, to the night and back. With labelled it has its word beside the picture.
 */
export default function ThemeButton({ className, labelled = false }: { className?: string; labelled?: boolean }) {
  const { choice } = useTheme();
  const next = nextThemeChoice(choice);
  return (
    <button
      type="button"
      className={`button button--small ${labelled ? "button--pictured" : "button--icon"}${className ? ` ${className}` : ""}`}
      aria-label={`Look: ${NAMES[choice]}`}
      data-tip={`${NAMES[choice]}. Next: ${NAMES[next]}`}
      onClick={() => setThemeChoice(next)}
    >
      <ThemeIcon choice={choice} />
      {labelled && <span>{choice === "auto" ? "Auto" : NAMES[choice]}</span>}
    </button>
  );
}
