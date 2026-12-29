import React, { lazy, Suspense, useEffect, useRef } from "react";

import { trackPage } from "./analytics";
import { VERSION } from "./changelog";
import { useButtonTouch } from "./hooks/useButtonTouch";
import { useGamepad } from "./hooks/useGamepad";
import { useApiConnection } from "./hooks/useApiConnection";
import { isCastReceiver } from "./cast";
import FullScreenButton from "./components/FullScreenButton";
import LogoArt from "./components/LogoArt";
import SoundControls from "./components/SoundControls";
import VersionLabel from "./components/VersionLabel";
import ThemeButton from "./components/ThemeButton";
import { isDesktop } from "./desktop";
import DesktopSettings from "./components/DesktopSettings";
import DesktopUpdate from "./components/DesktopUpdate";
import { useFullScreenChoice } from "./fullScreen";
import { usePageTop } from "./hooks/usePageTop";
import { useRoute } from "./hooks/useRoute";
import { isMenuPage, isTextView, pageUrl } from "./routes";
import PageOver from "./components/PageOver";
import { useWideWindow } from "./hooks/useWideWindow";
import { useThemeOnPage } from "./theme";
import { useMusic } from "./sound/sound";
import Controller from "./views/Controller";
import Home from "./views/Home";
import Join from "./views/Join";
import NewGame from "./views/NewGame";
import HotseatSetup from "./views/HotseatSetup";
import Changelog from "./views/Changelog";
import Reference from "./views/Reference";
import Settings from "./views/Settings";
import Symbols from "./views/Symbols";
import Online from "./views/Online";
import Play from "./views/Play";
import Screen from "./views/Screen";
import Watch from "./views/Watch";

const Solo = lazy(() => import("./views/Solo"));
const Tutorial = lazy(() => import("./views/Tutorial"));
const TextPage = lazy(() => import("./views/TextPage"));

interface Props {
  /** The address of the backend. The default is the one given in the build. */
  apiUrl?: string;
  /** Whether the screen of a hotseat game has the button that opens test phones. The default is that of the build. */
  playerTesting?: boolean;
}

/**
 * The address of the backend when the build was not given one: in development the backend on the
 * machine the page came from, so that a phone in the same network finds it too.
 */
function defaultApiUrl() {
  if (__API_URL__) return __API_URL__;
  return import.meta.env.DEV ? `http://${window.location.hostname}:4101` : "";
}

export default function App({ apiUrl = defaultApiUrl(), playerTesting = __PLAYER_TESTING_MODE__ }: Props) {
  const root = useRef<HTMLDivElement>(null);
  useButtonTouch(root);
  useGamepad();
  useFullScreenChoice();
  useThemeOnPage();
  const route = useRoute();
  const main = useRef<HTMLElement>(null);
  usePageTop(route, main);
  // The pages of text are pages of their own on the site: a link to one in the hash leads there. The application has
  // no other pages, so there they are views
  useEffect(() => {
    if (isTextView(route.view) && !isDesktop()) window.location.replace(pageUrl(route.view));
  }, [route.view]);
  // A page view for each view, without the code of a room (client/analytics.ts)
  useEffect(() => trackPage(route), [route.view]);
  // Single player and the tutorial run the rules in the page, with no server
  const solo = route.view === "solo" || route.view === "tutorial";
  const api = useApiConnection(solo ? "" : apiUrl);
  // The pages before a game play the title music. A game chooses its own music (Screen and Controller),
  // and a phone that is the controller of a hotseat game is silent: the big screen plays for everyone.
  const outside =
    route.view === "home" ||
    route.view === "online" ||
    route.view === "new" ||
    route.view === "hotseat" ||
    route.view === "changelog" ||
    route.view === "reference" ||
    route.view === "settings" ||
    isTextView(route.view);
  // Settings, What's new and the like open over the front page in the window of a computer. On a phone each is a page
  const wide = useWideWindow();
  const over =
    (wide || (isDesktop() && route.view === "settings")) &&
    isMenuPage(route.view) &&
    (!isTextView(route.view) || isDesktop());
  const menuPage = (
    <>
      {route.view === "changelog" && <Changelog />}
      {isTextView(route.view) && isDesktop() && (
        <Suspense fallback={<p role="status">Loading the page…</p>}>
          <TextPage view={route.view} />
        </Suspense>
      )}
      {route.view === "reference" && <Reference item={route.item} />}
      {route.view === "settings" && <Settings />}
    </>
  );
  useMusic(outside ? "title" : null, outside || route.view === "join");

  const app = (
    <div
      ref={root}
      className={`app app--${over ? "home" : route.view}${isDesktop() ? " app--desktop" : ""}${outside ? " app--menu" : ""}`}
    >
      <header className="app__header">
        <h1 className="app__title">
          {/* The name is a drawing: its text is the name of the drawing, which is also the name of the link */}
          <a href="#/">
            <LogoArt small className="app__logo" />
          </a>
        </h1>
        {/* Nothing can be pressed on a TV that a computer casts the big screen to: the computer has these */}
        {!isCastReceiver() && (
          <div className="app__tools">
            {(isDesktop() || (route.view !== "join" && route.view !== "controller")) && (
              <SoundControls className="app__sound" />
            )}
            <ThemeButton className="app__theme" labelled />
            <FullScreenButton className="app__full" labelled />
          </div>
        )}
        {!solo && (
          <div
            className="connection"
            role="status"
            aria-label={api.connected ? "Connected to the server" : "No connection to the server"}
          >
            <VersionLabel version={VERSION} commit={__COMMIT__} />
            <span className={`connection__light${api.connected ? " connection__light--on" : ""}`} />
          </div>
        )}
      </header>
      {!solo && api.mismatch === "backend-older" && (
        <p className="app__mismatch" role="alert">
          The server is being updated. The game continues by itself in a moment.
        </p>
      )}
      {isDesktop() && (
        <DesktopUpdate needed={!solo && api.mismatch === "backend-newer"} offered={route.view === "home"} />
      )}
      {!solo && api.mismatch === "backend-newer" && !isDesktop() && (
        <p className="app__mismatch" role="alert">
          The game has been updated. Reload the page to continue.{" "}
          <button className="button button--small" onClick={() => window.location.reload()}>
            Reload
          </button>
        </p>
      )}
      <main ref={main}>
        {route.view === "solo" && (
          <Suspense fallback={<p role="status">Loading single player…</p>}>
            <Solo />
          </Suspense>
        )}
        {route.view === "tutorial" && (
          <Suspense fallback={<p role="status">Loading the tutorial…</p>}>
            <Tutorial />
          </Suspense>
        )}
        {(route.view === "home" || over) && (
          <div className="under" inert={over} aria-hidden={over || undefined}>
            <Home api={api} />
          </div>
        )}
        {over ? <PageOver>{menuPage}</PageOver> : menuPage}
        {route.view === "symbols" && <Symbols />}
        {route.view === "online" && <Online api={api} />}
        {route.view === "new" && <NewGame api={api} />}
        {route.view === "hotseat" && <HotseatSetup api={api} />}
        {route.view === "screen" && (
          <Screen key={route.room} api={api} room={route.room} playerTesting={playerTesting} />
        )}
        {route.view === "join" && <Join key={route.token} api={api} token={route.token} />}
        {route.view === "watch" && <Watch key={route.token} api={api} token={route.token} />}
        {route.view === "controller" && <Controller key={route.room} api={api} room={route.room} />}
        {route.view === "play" && <Play key={route.room} api={api} room={route.room} />}
      </main>
    </div>
  );
  return isDesktop() ? <DesktopSettings>{app}</DesktopSettings> : app;
}
