import type { RoomMode, RoomPhase } from "../shared/protocol";
import { parseRoute, Route } from "./routes";

/**
 * Counting how the game is played, with Umami (https://umami.is): how many open which page, and a few
 * events of a game. Umami sets no cookies and stores nothing on the device, so no consent is asked for it,
 * and it does not wait for the consent of the ads either. Nothing personal is sent: no names, no codes of
 * rooms, no texts, only the view and the kind of the game.
 */

/** How a game is played, as the events tell it. Single player runs an online room of its own in the browser. */
export type GameMode = "solo" | RoomMode;

/** What is counted. */
export type AnalyticsEvent =
  | { name: "game-started"; data: { mode: GameMode } }
  | { name: "round-played"; data: { mode: GameMode } }
  | { name: "game-finished"; data: { mode: GameMode; rounds: number } }
  | { name: "shop-used"; data: { mode: GameMode } }
  | { name: "phone-joined" };

/** What Umami's script adds to the page. */
interface Umami {
  track(payload: (props: Record<string, unknown>) => Record<string, unknown>): void;
}

declare global {
  interface Window {
    umami?: Umami;
  }
}

const SCRIPT = "https://cloud.umami.is/script.js";

/** Whether this build counts at all (see analyticsWebsiteId), and the page the events are told on. */
let enabled = false;
let page = "/";
/** What is counted before the script has loaded. It is sent when the script is there. */
let waiting: ((umami: Umami) => void)[] = [];

/**
 * Starts counting, when the build has a website id. The script tracks nothing by itself: the pages are
 * told by the app (trackPage), as the view is in the hash of the address, which the script would not follow
 * and which can have the code of a room in it.
 */
export function startAnalytics(websiteId: string = __UMAMI_WEBSITE_ID__) {
  if (!websiteId || enabled) return;
  enabled = true;
  const script = document.createElement("script");
  script.defer = true;
  script.src = SCRIPT;
  script.dataset.websiteId = websiteId;
  script.dataset.autoTrack = "false";
  script.dataset.excludeSearch = "true";
  script.dataset.excludeHash = "true";
  script.addEventListener("load", () => {
    const umami = window.umami;
    if (!umami) return;
    for (const send of waiting) send(umami);
    waiting = [];
  });
  document.head.appendChild(script);
}

/** Stops counting and forgets what waits: for the tests. */
export function stopAnalytics() {
  enabled = false;
  page = "/";
  waiting = [];
  shopVisit = "";
}

function send(payload: Record<string, unknown>) {
  if (!enabled) return;
  // The url and the title are always ours, so that nothing of the real address goes with it
  const call = (umami: Umami) => umami.track((props) => ({ ...props, url: page, ...payload }));
  if (window.umami) call(window.umami);
  else waiting.push(call);
}

/** The path a view is counted as. The code of a room is left out: it is the view that matters. */
export function pagePath(route: Route): string {
  if (route.view === "home") return "/";
  if (route.view === "new") return "/online/new";
  return `/${route.view}`;
}

/** Counts a page view. Called when the view of the app changes. */
export function trackPage(route: Route) {
  page = pagePath(route);
  send({ url: page, title: "SCORCH" });
}

/** Counts an event. */
export function track(event: AnalyticsEvent) {
  send("data" in event ? { name: event.name, data: event.data } : { name: event.name });
}

/** The shop of the room and round that was last counted as used. */
let shopVisit = "";

/**
 * Counts that a player bought or sold in the shop: once for each time the shop opens, however much is
 * bought. Each player counts it for themselves, so it tells how many use the shop, not how much.
 */
export function trackShop(room: string, round: number, mode: GameMode) {
  const visit = `${room}/${round}`;
  if (visit === shopVisit) return;
  shopVisit = visit;
  track({ name: "shop-used", data: { mode } });
}

/** How the game of a room is played: a room of single player is an online room run on this page. */
export function gameMode(mode: RoomMode): GameMode {
  return parseRoute(window.location.hash).view === "solo" ? "solo" : mode;
}

/** What of a room the events of a game are told from. */
export interface GameMoment {
  phase: RoomPhase;
  round: number;
}

/**
 * The events between two states of a room that follow each other: a game starts when the lobby turns to
 * a round, a round has been played when the next one begins or the round gives way to the shop or the end,
 * and the game is finished when its standings are shown.
 */
export function gameEvents(before: GameMoment, after: GameMoment, mode: GameMode): AnalyticsEvent[] {
  const events: AnalyticsEvent[] = [];
  if (before.phase === "lobby" && after.phase === "playing") events.push({ name: "game-started", data: { mode } });
  if (
    before.phase === "playing" &&
    before.round > 0 &&
    (after.phase === "shop" || after.phase === "finished" || (after.phase === "playing" && after.round > before.round))
  ) {
    events.push({ name: "round-played", data: { mode } });
  }
  if (before.phase !== "finished" && after.phase === "finished") {
    events.push({ name: "game-finished", data: { mode, rounds: after.round } });
  }
  return events;
}
