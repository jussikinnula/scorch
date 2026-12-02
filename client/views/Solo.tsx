import React, { useEffect, useRef, useState } from "react";

import { defaultSettings, RoomSettings } from "../../shared/protocol";
import LobbySettings from "../components/LobbySettings";
import { toHash } from "../routes";
import { useMusic } from "../sound/sound";
import { Difficulty } from "../solo/aim";
import { createSoloMatch } from "../solo/match";
import Play from "./Play";

export default function Solo() {
  const [settings, setSettings] = useState<RoomSettings>(() => ({ ...defaultSettings(), maxPlayers: 4, rounds: 3 }));
  const wanted = useRef(settings);
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [match, setMatch] = useState<ReturnType<typeof createSoloMatch> | null>(null);
  const current = useRef(match);
  useEffect(() => () => current.current?.close(), []);
  useMusic("title", !match);

  const changeSettings = () => {
    current.current?.close();
    current.current = null;
    setMatch(null);
  };
  if (match)
    return (
      <Play
        key={match.room}
        api={match.api}
        room={match.room}
        localPlayerKey={match.playerKey}
        onSettings={changeSettings}
      />
    );

  return (
    <section className="view lobby">
      <h2>Single player</h2>
      <form
        className="home__online"
        onSubmit={(event) => {
          event.preventDefault();
          if (current.current) return;
          current.current = createSoloMatch(wanted.current, difficulty);
          setMatch(current.current);
        }}
      >
        <label htmlFor="solo-difficulty">Difficulty</label>
        <select
          id="solo-difficulty"
          value={difficulty}
          onChange={(event) => setDifficulty(event.target.value as Difficulty)}
        >
          <option value="easy">Easy</option>
          <option value="normal">Normal</option>
          <option value="hard">Hard</option>
        </select>
        <div className="screen__controls">
          <LobbySettings
            settings={settings}
            players={1}
            solo
            current={() => wanted.current}
            change={(change) => {
              wanted.current = { ...wanted.current, ...change };
              setSettings(wanted.current);
            }}
          />
        </div>
        <button className="button button--primary">Start single player</button>
      </form>
      <p>
        <a href={toHash({ view: "home" })}>Back to the front page</a>
      </p>
    </section>
  );
}
