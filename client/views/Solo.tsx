import React, { useEffect, useRef, useState } from "react";

import { defaultSettings, MAX_PLAYERS, MAX_ROUNDS, MIN_ROUNDS } from "../../shared/protocol";
import { toHash } from "../routes";
import { useMusic } from "../sound/sound";
import { Difficulty } from "../solo/aim";
import { createSoloMatch } from "../solo/match";
import Play from "./Play";

export default function Solo() {
  const [opponents, setOpponents] = useState(3);
  const [rounds, setRounds] = useState("3");
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [match, setMatch] = useState<ReturnType<typeof createSoloMatch> | null>(null);
  const current = useRef(match);
  useEffect(() => () => current.current?.close(), []);
  useMusic(match ? null : "title");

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
          const count = Number(rounds);
          if (!Number.isInteger(count) || count < MIN_ROUNDS || count > MAX_ROUNDS) return;
          const settings = {
            ...defaultSettings(),
            maxPlayers: opponents + 1,
            rounds: count,
            turns: "classic" as const
          };
          current.current = createSoloMatch(settings, difficulty);
          setMatch(current.current);
        }}
      >
        <label htmlFor="solo-opponents">Computer opponents</label>
        <select id="solo-opponents" value={opponents} onChange={(event) => setOpponents(Number(event.target.value))}>
          {Array.from({ length: MAX_PLAYERS - 1 }, (_, index) => (
            <option key={index + 1}>{index + 1}</option>
          ))}
        </select>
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
        <label htmlFor="solo-rounds">Rounds</label>
        <input
          id="solo-rounds"
          type="number"
          min={MIN_ROUNDS}
          max={MAX_ROUNDS}
          required
          value={rounds}
          onChange={(event) => setRounds(event.target.value)}
        />
        <button className="button button--primary">Start single player</button>
      </form>
      <p>
        <a href={toHash({ view: "home" })}>Back to the front page</a>
      </p>
    </section>
  );
}
