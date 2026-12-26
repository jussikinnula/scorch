import howToPlay from "../../site/src/content/pages/how-to-play.md?text";
import history from "../../site/src/content/pages/history.md?text";
import privacy from "../../site/src/content/pages/privacy.md?text";
import hotseatPhone from "../../docs/screenshots/hotseat-phone.jpg";
import hotseatRound from "../../docs/screenshots/hotseat-round.jpg";
import onlinePhone from "../../docs/screenshots/online-phone.jpg";
import singlePlayer from "../../docs/screenshots/single-player.jpg";
import { siteUrl, TextView, toHash } from "../routes";
import type { TextSource } from "./plugin";

/**
 * The pages of text of the site as views of the application for Windows and Mac, which has no other pages than its
 * own: the text is read from the page itself, so that it is written once.
 */

const SOURCES: Record<TextView, TextSource> = { "how-to-play": howToPlay, history, privacy };

/** The pictures of the pages, by the names of their files. */
const PICTURES: Record<string, string> = {
  "hotseat-phone.jpg": hotseatPhone,
  "hotseat-round.jpg": hotseatRound,
  "online-phone.jpg": onlinePhone,
  "single-player.jpg": singlePlayer
};

/** The views of the game that the pages of the site lead to, by their paths. */
const VIEWS: Record<string, string> = {
  "../play/": toHash({ view: "home" }),
  "../how-to-play/": toHash({ view: "how-to-play" }),
  "../history/": toHash({ view: "history" }),
  "../privacy/": toHash({ view: "privacy" }),
  "../weapons/": toHash({ view: "reference" }),
  "../whats-new/": toHash({ view: "changelog" })
};

export interface TextPage {
  title: string;
  /** The text of the page as HTML, without its name. It is our own, from the build. */
  html: string;
}

/** A page of the site as a view: its links lead to the views of the game, and every other address to the browser. */
export function textPage(view: TextView): TextPage {
  const { title, html } = SOURCES[view];
  const main = new DOMParser().parseFromString(html, "text/html").body;

  for (const link of main.querySelectorAll("a[href]")) {
    const href = link.getAttribute("href")!;
    // A page links to a view of the game by its hash, e.g. ../play/#/solo
    const own = VIEWS[href] ?? (href.startsWith("../play/#") ? href.slice("../play/".length) : undefined);
    link.setAttribute("href", own ?? (href.startsWith("../") ? siteUrl(href.slice(3)) : href));
    if (!own) {
      link.setAttribute("target", "_blank");
      link.setAttribute("rel", "noreferrer");
    }
  }
  for (const picture of main.querySelectorAll("img")) {
    const name = picture.getAttribute("src")!.split("/").pop()!;
    if (!PICTURES[name]) throw new Error(`The page ${view} has a picture that the application does not have: ${name}`);
    picture.setAttribute("src", PICTURES[name]);
  }
  // The name of the page is a heading of the second level in the game, so those under it are one level lower
  for (const level of [3, 2]) {
    for (const old of main.querySelectorAll(`h${level}`)) {
      const lower = old.ownerDocument.createElement(`h${level + 1}`);
      lower.append(...old.childNodes);
      old.replaceWith(lower);
    }
  }
  return { title, html: main.innerHTML };
}
