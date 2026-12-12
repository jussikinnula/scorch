import React from "react";

import { nextThemeChoice, setThemeChoice, ThemeChoice, useTheme } from "../theme";
import { ThemeIcon } from "./Icons";

/** What each choice is called, on the switch and in its tip. */
const NAMES: Record<ThemeChoice, string> = { auto: "Day or night as the device", day: "Day", night: "Night" };

/** The same in a few words, for a row of a menu. */
const ROWS: Record<ThemeChoice, string> = { auto: "Look: as the device", day: "Look: day", night: "Look: night" };

interface Props {
  className?: string;
  /** Its name in words beside the picture, as a row of the System menu. Without it the switch is only a picture. */
  row?: boolean;
}

/**
 * The switch of the day and the night look (issue 220), beside the switches of the sound: it steps from the look
 * of the device to the day, to the night and back. At the top of a page and in the bar of a round it is a picture
 * with a tip; in the System menu it is a row with its name.
 */
export default function ThemeButton({ className, row = false }: Props) {
  const { choice } = useTheme();
  const next = nextThemeChoice(choice);
  return (
    <button
      type="button"
      className={`button ${row ? "button--pictured" : "button--small button--icon"}${className ? ` ${className}` : ""}`}
      aria-label={`Look: ${NAMES[choice]}`}
      data-tip={row ? undefined : `${NAMES[choice]}. Next: ${NAMES[next]}`}
      onClick={() => setThemeChoice(next)}
    >
      <ThemeIcon choice={choice} />
      {row && ROWS[choice]}
    </button>
  );
}
