import React, { useEffect, useState } from "react";

import { PublicRoom, TURN_MODES, TurnMode } from "../../shared/protocol";
import { describeSettings } from "../components/SettingsSummary";
import { Api, useApiMessages } from "../hooks/useApiConnection";
import { takeNotice } from "../notice";
import { toHash } from "../routes";
import AdBanner from "../components/AdBanner";
import TornCorner from "../components/TornCorner";
import ViewTop from "../components/ViewTop";

interface Props {
  api: Api;
}

/** How often the list of public games is asked for again while the lobby is shown, in milliseconds. */
const LIST_INTERVAL = 5000;

/** The lobby of the online games: the public games that wait for players, and the way to a new game. */
export default function Online({ api }: Props) {
  const [games, setGames] = useState<PublicRoom[] | null>(null);
  // What the page that sent the user here had to tell, e.g. that the game it showed has ended
  const [notice] = useState(takeNotice);
  /** Which of the public games are shown: those of one way of taking turns, or all. */
  const [turns, setTurns] = useState<TurnMode | null>(null);
  const shown = (games ?? []).filter((game) => turns === null || game.settings.turns === turns);

  useApiMessages(api, (message) => {
    if (message.type === "rooms") setGames(message.rooms);
  });

  // The public games that can be joined, kept fresh while the page is shown
  useEffect(() => {
    if (!api.connected) {
      setGames(null);
      return;
    }
    const refresh = () => api.send({ type: "list" });
    refresh();
    const timer = window.setInterval(refresh, LIST_INTERVAL);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [api]);

  return (
    <section className="view lobby">
      {/* A plate of a few that is torn at a corner, with a spark now and then (issue 220) */}
      <TornCorner />
      <ViewTop title="Online games" />
      {notice && (
        <p className="lobby__notice" role="status">
          {notice}
        </p>
      )}
      <div className="stepper" role="group" aria-label="Show games">
        <span>Show</span>
        {([null, ...TURN_MODES] as const).map((choice) => (
          <button
            key={choice ?? "all"}
            className={`button button--small${turns === choice ? " button--chosen" : ""}`}
            aria-pressed={turns === choice}
            onClick={() => setTurns(choice)}
          >
            {choice === null
              ? "All games"
              : { classic: "Classic games", live: "Live games", synchronous: "Synchronous games" }[choice]}
          </button>
        ))}
      </div>
      {games === null ? (
        api.connected && <p role="status">Loading public games…</p>
      ) : shown.length === 0 ? (
        <p className="note">
          {games.length === 0
            ? "There are no public games to join right now. Create one, and others can join it from here."
            : "There are no public games of this kind to join right now."}
        </p>
      ) : (
        <ul className="home__games">
          {shown.map((game) => (
            <li key={game.room}>
              <span>
                {game.host}
                <strong>
                  {game.players} of {game.settings.maxPlayers} players
                </strong>
                <small>
                  Starts in {Math.max(1, Math.ceil(game.startsIn / 60000))} min at the latest ·{" "}
                  {describeSettings(game.settings).join(" · ")}
                </small>
              </span>
              <a
                className="button button--small"
                aria-label={`Join the game of ${game.host}`}
                href={toHash({ view: "join", token: game.token })}
              >
                Join
              </a>
            </li>
          ))}
        </ul>
      )}
      {!api.connected && (
        <p className="note" role="status">
          Connecting to the server… If it has been asleep, waking it up can take a minute.
        </p>
      )}
      {/* Where the way back was before it went to the top right corner, as on the pages of the other ways to play */}
      <p className="lobby__create">
        <a className="button button--primary" href={toHash({ view: "new" })}>
          Create a game
        </a>
      </p>
      <AdBanner />
    </section>
  );
}
