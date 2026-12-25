import { toHash } from "../routes";

/** An entry of the menu of the front page. */
export interface MenuEntry {
  key: string;
  label: string;
  /** What it is, in a line. */
  text?: string;
  /** Where it leads. Without it the entry is a button that does onClick. */
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  /** One of the ways to play: larger, as the main choices of the page. */
  primary?: boolean;
  /** A place kept for what is being made: shown, but it cannot be chosen yet. */
  soon?: boolean;
}

/**
 * The menu of the front page (issue 427): first the ways to play, then what is around them. It is a list here, not
 * buttons in the page, so that it is designed as a whole and a new entry finds its place in it.
 *
 * @param connected Whether the server is there: a hotseat game cannot be set up without it.
 * @param create Sets up a hotseat game.
 * @param exit Closes the application. A browser has none, and there the menu has no such entry.
 * @param tutorial How many missions of the tutorial this device has done, of how many: it goes on where it was left.
 */
export function homeMenu({
  connected,
  create,
  exit,
  tutorial = { done: 0, of: 0 }
}: {
  connected: boolean;
  create: () => void;
  exit?: () => void;
  tutorial?: { done: number; of: number };
}) {
  const play: MenuEntry[] = [
    {
      key: "solo",
      label: "Single player",
      text: "Play against computer-controlled tanks on this device.",
      href: toHash({ view: "solo" }),
      primary: true
    },
    {
      key: "hotseat",
      label: "Start a hotseat game",
      text: "One big screen for everyone, with phones as the controllers.",
      onClick: create,
      disabled: !connected,
      primary: true
    },
    {
      key: "online",
      label: "Play online",
      text: "Everyone on a device of their own.",
      href: toHash({ view: "online" }),
      primary: true
    }
  ];
  const more: MenuEntry[] = [
    // The tutorial (#414): its missions teach the game by playing it
    {
      key: "tutorial",
      label: "Learn to play",
      text:
        tutorial.done === 0
          ? "Aim, fire and shop, one step at a time."
          : tutorial.done < tutorial.of
            ? `Go on with the missions: ${tutorial.done} of ${tutorial.of} done.`
            : `All ${tutorial.of} missions done. Play them again.`,
      href: toHash({ view: "tutorial" })
    },
    {
      key: "weapons",
      label: "Weapons",
      text: "Every weapon and accessory, and what it does.",
      href: toHash({ view: "reference" })
    },
    {
      key: "settings",
      label: "Settings",
      text: "Sound, look and graphics of this device.",
      href: toHash({ view: "settings" })
    },
    { key: "changelog", label: "What's new", text: "The changes of each version.", href: toHash({ view: "changelog" }) }
  ];
  // The last one, as in other games
  if (exit) more.push({ key: "exit", label: "Exit game", text: "Close the application.", onClick: exit });
  return { play, more };
}
