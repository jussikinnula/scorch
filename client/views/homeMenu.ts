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
 */
export function homeMenu({ connected, create }: { connected: boolean; create: () => void }) {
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
    // The tutorial (#414) gives this its page
    { key: "tutorial", label: "Learn to play", text: "Aim, fire and shop, one step at a time.", soon: true },
    // The weapon reference (#415) gives this its page
    { key: "weapons", label: "Weapons", text: "Every weapon and accessory, and what it does.", soon: true },
    {
      key: "settings",
      label: "Settings",
      text: "Sound, look and graphics of this device.",
      href: toHash({ view: "settings" })
    },
    { key: "changelog", label: "What's new", text: "The changes of each version.", href: toHash({ view: "changelog" }) }
  ];
  return { play, more };
}

/** The layouts of the menu that are tried on the preview (issue 427): one of them stays. */
export type HomeLayout = "list" | "ways" | "plate";

export const HOME_LAYOUTS: { key: HomeLayout; name: string }[] = [
  { key: "list", name: "A: one list" },
  { key: "ways", name: "B: ways on top" },
  { key: "plate", name: "C: menu plate" }
];

/** The layout asked for in the address (?menu=ways), or the first. */
export function homeLayout(search: string): HomeLayout {
  const asked = new URLSearchParams(search).get("menu");
  return HOME_LAYOUTS.find(({ key }) => key === asked)?.key ?? "list";
}
