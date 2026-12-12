import React, { lazy, Suspense, useEffect, useRef } from "react";

import { trackPage } from "./analytics";
import { VERSION, versionLabel } from "./changelog";
import { useButtonTouch } from "./hooks/useButtonTouch";
import { useApiConnection } from "./hooks/useApiConnection";
import FullScreenButton from "./components/FullScreenButton";
import SoundControls from "./components/SoundControls";
import { useFullScreenChoice } from "./fullScreen";
import { useRoute } from "./hooks/useRoute";
import { privacyUrl } from "./routes";
import { useMusic } from "./sound/sound";
import Controller from "./views/Controller";
import Home from "./views/Home";
import Join from "./views/Join";
import NewGame from "./views/NewGame";
import HotseatSetup from "./views/HotseatSetup";
import Changelog from "./views/Changelog";
import Symbols from "./views/Symbols";
import Online from "./views/Online";
import Play from "./views/Play";
import Screen from "./views/Screen";

const Solo = lazy(() => import("./views/Solo"));
// The comparison of fonts brings many font files with it: they are loaded only when its page is opened
const Fonts = lazy(() => import("./views/Fonts"));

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
  useFullScreenChoice();
  const route = useRoute();
  // The privacy policy is a page of its own (client/privacy): an old link to it in the hash leads there
  useEffect(() => {
    if (route.view === "privacy") window.location.replace(privacyUrl());
  }, [route.view]);
  // A page view for each view, without the code of a room (client/analytics.ts)
  useEffect(() => trackPage(route), [route.view]);
  // Single player and the comparison of fonts need no server
  const local = route.view === "solo" || route.view === "fonts";
  const api = useApiConnection(local ? "" : apiUrl);
  // The pages before a game play the title music. A game chooses its own music (Screen and Controller),
  // and a phone that is the controller of a hotseat game is silent: the big screen plays for everyone.
  const outside =
    route.view === "home" ||
    route.view === "online" ||
    route.view === "new" ||
    route.view === "hotseat" ||
    route.view === "changelog";
  useMusic(outside ? "title" : null, outside || route.view === "join");

  return (
    <div ref={root} className={`app app--${route.view}`}>
      <header className="app__header">
        <h1 className="app__title">
          <a href="#/">Scorch</a>
        </h1>
        <div className="app__tools">
          {route.view !== "join" && route.view !== "controller" && <SoundControls className="app__sound" />}
          <FullScreenButton className="app__full" labelled />
        </div>
        {!local && (
          <div
            className="connection"
            role="status"
            aria-label={api.connected ? "Connected to the server" : "No connection to the server"}
          >
            {/* A preview of a pull request also tells its commit: many builds can have the same version there */}
            <span>{versionLabel(VERSION, __COMMIT__)}</span>
            <span className={`connection__light${api.connected ? " connection__light--on" : ""}`} />
          </div>
        )}
      </header>
      {!local && api.mismatch === "backend-older" && (
        <p className="app__mismatch" role="alert">
          The server is being updated. The game continues by itself in a moment.
        </p>
      )}
      {!local && api.mismatch === "backend-newer" && (
        <p className="app__mismatch" role="alert">
          The game has been updated. Reload the page to continue.{" "}
          <button className="button button--small" onClick={() => window.location.reload()}>
            Reload
          </button>
        </p>
      )}
      <main>
        {route.view === "fonts" && (
          <Suspense fallback={<p role="status">Loading the fonts…</p>}>
            <Fonts sample={route.sample} />
          </Suspense>
        )}
        {route.view === "solo" && (
          <Suspense fallback={<p role="status">Loading single player…</p>}>
            <Solo />
          </Suspense>
        )}
        {route.view === "home" && <Home api={api} />}
        {route.view === "changelog" && <Changelog />}
        {route.view === "symbols" && <Symbols />}
        {route.view === "online" && <Online api={api} />}
        {route.view === "new" && <NewGame api={api} />}
        {route.view === "hotseat" && <HotseatSetup api={api} />}
        {route.view === "screen" && (
          <Screen key={route.room} api={api} room={route.room} playerTesting={playerTesting} />
        )}
        {route.view === "join" && <Join key={route.token} api={api} token={route.token} />}
        {route.view === "controller" && <Controller key={route.room} api={api} room={route.room} />}
        {route.view === "play" && <Play key={route.room} api={api} room={route.room} />}
      </main>
    </div>
  );
}
