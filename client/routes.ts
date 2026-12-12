/**
 * The views of the app. The frontend is a static site in GitHub Pages, which cannot serve the same
 * page for every path, so the view is in the hash of the address, e.g. https://.../#/join/abc123.
 */
export type Route =
  /** The front page: the name of the game, and the two ways to play. */
  | { view: "home" }
  /** A game against computer tanks on this device. */
  | { view: "solo" }
  /** What is new in each version of the game. */
  | { view: "changelog" }
  /** Leads to the privacy policy, which is a page of its own (privacyUrl). */
  | { view: "privacy" }
  /** A trial of the icons of the weapons without pixels, beside the pixels (issue 145). Not linked from anywhere. */
  | { view: "symbols" }
  /**
   * A trial of the look of the user interface (issue 220): every part as it is now, beside alternatives. Not linked
   * from anywhere. With a frame it is one panel alone in one look, for showing it as wide as a phone.
   */
  | { view: "ui"; frame?: UiFrame }
  /** A trial of tanks in the look of the original (issue 229): the current pictures beside alternatives. Not linked from anywhere. */
  | { view: "tanks" }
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
  /** A controller of a hotseat game, after joining. */
  | { view: "controller"; room: string }
  /** An online player: the playing field and the controls on the same device. */
  | { view: "play"; room: string };

/**
 * The panels the trial of the look shows alone, each in one look: "bar-b" is the bar of a round in look B, and
 * "bar-auto" in the day or the night look as the switch of the look says.
 */
export const UI_FRAMES = ["bar-current", "bar-b", "bar-c", "bar-auto"] as const;
export type UiFrame = (typeof UI_FRAMES)[number];

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The route of a hash, e.g. "#/screen/abc". An unknown one is the front page. */
export function parseRoute(hash: string): Route {
  const [view, id, ...rest] = hash.replace(/^#\/?/, "").split("/");
  if (view === "solo" && !id && rest.length === 0) return { view: "solo" };
  if (view === "changelog" && !id && rest.length === 0) return { view: "changelog" };
  if (view === "privacy" && !id && rest.length === 0) return { view: "privacy" };
  if (view === "symbols" && !id && rest.length === 0) return { view: "symbols" };
  if (view === "tanks" && !id && rest.length === 0) return { view: "tanks" };
  if (view === "ui" && rest.length === 0) {
    if (id === undefined || id === "") return { view: "ui" };
    const frame = UI_FRAMES.find((each) => each === id);
    return frame ? { view: "ui", frame } : { view: "home" };
  }
  if (view === "hotseat" && !id && rest.length === 0) return { view: "hotseat" };
  if (view === "online" && rest.length === 0) {
    if (id === undefined || id === "") return { view: "online" };
    if (id === "new") return { view: "new" };
    return { view: "home" };
  }
  if (rest.length === 0 && id !== undefined && ID.test(id)) {
    if (view === "screen" || view === "controller" || view === "play") return { view, room: id };
    if (view === "join") return { view, token: id };
  }
  return { view: "home" };
}

/** The hash of a route, the opposite of parseRoute. */
export function toHash(route: Route): string {
  if (route.view === "home") return "#/";
  if (route.view === "solo") return "#/solo";
  if (route.view === "changelog") return "#/changelog";
  if (route.view === "privacy") return "#/privacy";
  if (route.view === "symbols") return "#/symbols";
  if (route.view === "tanks") return "#/tanks";
  if (route.view === "ui") return route.frame ? `#/ui/${route.frame}` : "#/ui";
  if (route.view === "online") return "#/online";
  if (route.view === "new") return "#/online/new";
  if (route.view === "hotseat") return "#/hotseat";
  return `#/${route.view}/${route.view === "join" ? route.token : route.room}`;
}

/** The whole address of a route of this site, e.g. for a QR code. */
export function toUrl(route: Route): string {
  const url = new URL(document.baseURI);
  url.search = "";
  url.hash = toHash(route);
  return url.toString();
}

/** The address of the privacy policy, a page of its own beside the game (client/privacy/index.html). */
export function privacyUrl(): string {
  return new URL("privacy/", document.baseURI).toString();
}

/** Goes to a route. With replace, the new address takes the place of the current one in the history of the browser. */
export function navigate(route: Route, replace = false) {
  const url = new URL(window.location.href);
  url.hash = toHash(route);
  if (replace) window.location.replace(url);
  else window.location.assign(url);
}
