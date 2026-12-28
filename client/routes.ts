import { isDesktop } from "./desktop";
import { GAME_PATH, SITE, siteOf } from "./site";

/** The pages of text that the application for Windows and Mac shows as views of its own (client/pages/inApp.ts). */
export const TEXT_VIEWS = ["how-to-play", "history", "privacy"] as const;
export type TextView = (typeof TEXT_VIEWS)[number];

/** Whether a view is a page of text. */
export const isTextView = (view: string): view is TextView => (TEXT_VIEWS as readonly string[]).includes(view);

/**
 * The views of the app. The frontend is a static site in GitHub Pages, which cannot serve the same
 * page for every path, so the view is in the hash of the address, e.g. https://.../#/join/abc123.
 */
export type Route =
  /** The front page: the name of the game, and its menu. */
  | { view: "home" }
  /** A game against computer tanks on this device. */
  | { view: "solo" }
  /** The tutorial: missions against a practice target on this device, which teach the game. */
  | { view: "tutorial" }
  /** What is new in each version of the game. */
  | { view: "changelog" }
  /** The weapons and the accessories, and what each does (issue 415). The item is the one opened, by its id. */
  | { view: "reference"; item?: string }
  /** The settings of this device, from the front page: the same as in the System menu of a game (issue 427). */
  | { view: "settings" }
  /** The pages of text of the site: views of the application only. In a browser they lead to the pages themselves. */
  | { view: TextView }
  /** A trial of the icons of the weapons without pixels, beside the pixels (issue 145). Not linked from anywhere. */
  | { view: "symbols" }
  /** The lobby of the online games: the public games that wait for players, and the way to a new one. */
  | { view: "online" }
  /** Setting up a new online game. */
  | { view: "new" }
  /** Setting up a new hotseat game, before its room and QR code are made. */
  | { view: "hotseat" }
  /** The big screen of a hotseat game: the playing field and the QR code. */
  | { view: "screen"; room: string }
  /** Joining a game, opened by the QR code, a link or a code typed on the front page. The token is the code of the room. */
  | { view: "join"; token: string }
  /**
   * Watching a game without playing in it, e.g. on a TV (issue 419): the playing field as the big screen of a hotseat
   * game shows it, with nothing to press in the game. The token is the code of the room, as for joining.
   */
  | { view: "watch"; token: string }
  /** A controller of a hotseat game, after joining. */
  | { view: "controller"; room: string }
  /** An online player: the playing field and the controls on the same device. */
  | { view: "play"; room: string };

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The route of a hash, e.g. "#/screen/abc". An unknown one is the front page. */
export function parseRoute(hash: string): Route {
  const [view, id, ...rest] = hash.replace(/^#\/?/, "").split("/");
  if (view === "solo" && !id && rest.length === 0) return { view: "solo" };
  if (view === "tutorial" && !id && rest.length === 0) return { view: "tutorial" };
  if (view === "changelog" && !id && rest.length === 0) return { view: "changelog" };
  if (view === "settings" && !id && rest.length === 0) return { view: "settings" };
  if (isTextView(view) && !id && rest.length === 0) return { view };
  if (view === "reference" && rest.length === 0) {
    if (!id) return { view: "reference" };
    if (ID.test(id)) return { view: "reference", item: id };
  }
  if (view === "symbols" && !id && rest.length === 0) return { view: "symbols" };
  if (view === "hotseat" && !id && rest.length === 0) return { view: "hotseat" };
  if (view === "online" && rest.length === 0) {
    if (id === undefined || id === "") return { view: "online" };
    if (id === "new") return { view: "new" };
    return { view: "home" };
  }
  if (rest.length === 0 && id !== undefined && ID.test(id)) {
    if (view === "screen" || view === "controller" || view === "play") return { view, room: id };
    if (view === "join" || view === "watch") return { view, token: id };
  }
  return { view: "home" };
}

/** Whether a view is a page of the main menu, which opens over it where the window has room (client/components/PageOver.tsx). */
export const isMenuPage = (view: Route["view"]) =>
  view === "settings" || view === "changelog" || view === "reference" || isTextView(view);

/** The hash of a route, the opposite of parseRoute. */
export function toHash(route: Route): string {
  if (route.view === "home") return "#/";
  if (route.view === "solo") return "#/solo";
  if (route.view === "tutorial") return "#/tutorial";
  if (route.view === "changelog") return "#/changelog";
  if (route.view === "settings") return "#/settings";
  if (route.view === "reference") return route.item ? `#/reference/${route.item}` : "#/reference";
  if (route.view === "symbols") return "#/symbols";
  if (route.view === "online") return "#/online";
  if (route.view === "new") return "#/online/new";
  if (route.view === "hotseat") return "#/hotseat";
  if (!("room" in route || "token" in route)) return `#/${route.view}`;
  return `#/${route.view}/${route.view === "join" || route.view === "watch" ? route.token : route.room}`;
}

/**
 * The address of the game, for what leads to it from outside the page: a QR code, the link of a game. In the
 * application (client/desktop.ts) the page has an address that nobody else can open, so it is that of production.
 */
const gameBase = () => (isDesktop() ? SITE + GAME_PATH : document.baseURI);

/** The address of the site that the game is a part of (client/site.ts). */
const siteBase = () => siteOf(new URL(".", gameBase()).toString());

/** The whole address of a path of the site, e.g. "privacy/". */
export const siteUrl = (path: string) => new URL(path, siteBase()).toString();

/** The name of the site, as a player types it to join with a code, e.g. scorch.mobile. */
export const siteHost = () => new URL(siteBase()).host;

/** The whole address of a route of the game, e.g. for a QR code. */
export function toUrl(route: Route): string {
  const url = new URL(gameBase());
  url.search = "";
  url.hash = toHash(route);
  return url.toString();
}

/** The address of the privacy policy, a page of the site beside the game. */
export function privacyUrl(): string {
  return siteUrl("privacy/");
}

/**
 * The address of a page of text beside the game, e.g. "how-to-play": a page of the site (site/src/content/pages).
 */
export function pageUrl(path: string): string {
  return siteUrl(`${path}/`);
}

/** Where a link to a page of text leads: to the page of the site, or in the application to its own view of it. */
export const textHref = (view: TextView) => (isDesktop() ? toHash({ view }) : pageUrl(view));

/** Goes to a route. With replace, the new address takes the place of the current one in the history of the browser. */
export function navigate(route: Route, replace = false) {
  const url = new URL(window.location.href);
  url.hash = toHash(route);
  if (replace) window.location.replace(url);
  else window.location.assign(url);
}
