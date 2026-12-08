import React, { useEffect, useRef, useState } from "react";

import { defaultSettings, RoomSettings } from "../../shared/protocol";
import LobbySettings from "../components/LobbySettings";
import TankPicker from "../components/TankPicker";
import { loadTank, saveTank } from "../session";
import { toHash } from "../routes";
import { useMusic } from "../sound/sound";
import { Difficulty } from "../solo/aim";
import { ComputerOptions, createSoloMatch, defaultComputerOptions } from "../solo/match";
import Play from "./Play";

/** How good the computer players are: chosen like the other settings, from buttons side by side. */
const DIFFICULTIES: [Difficulty, string][] = [
  ["easy", "Easy"],
  ["normal", "Normal"],
  ["hard", "Hard"]
];

/**
 * The settings of the original about the computer players, with its names. They are not settings of
 * a room: only single player has computer players, so they stay in the browser.
 */
const COMPUTER_OPTIONS: [keyof ComputerOptions, string][] = [
  ["computersBuy", "Computers buy"],
  ["fastComputers", "Fast computers"]
];

export default function Solo() {
  const [settings, setSettings] = useState<RoomSettings>(() => ({ ...defaultSettings(), maxPlayers: 4, rounds: 3 }));
  const wanted = useRef(settings);
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [computers, setComputers] = useState(defaultComputerOptions);
  const [tank, setTank] = useState(loadTank);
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
          saveTank(tank);
          current.current = createSoloMatch(wanted.current, difficulty, { tank, ...computers });
          setMatch(current.current);
        }}
      >
        <TankPicker value={tank} onChange={setTank} />
        <div className="screen__controls">
          <div className="stepper" role="group" aria-label="Difficulty">
            <span>Difficulty</span>
            {DIFFICULTIES.map(([level, name]) => (
              <button
                key={level}
                type="button"
                className={`button button--small${difficulty === level ? " button--chosen" : ""}`}
                aria-pressed={difficulty === level}
                onClick={() => setDifficulty(level)}
              >
                {name}
              </button>
            ))}
          </div>
          {COMPUTER_OPTIONS.map(([option, name]) => (
            <div key={option} className="stepper" role="group" aria-label={name}>
              <span>{name}</span>
              {[false, true].map((on) => (
                <button
                  key={String(on)}
                  type="button"
                  className={`button button--small${computers[option] === on ? " button--chosen" : ""}`}
                  aria-pressed={computers[option] === on}
                  onClick={() => setComputers((now) => ({ ...now, [option]: on }))}
                >
                  {on ? "On" : "Off"}
                </button>
              ))}
            </div>
          ))}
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
      <p className="view__back">
        <a className="button" href={toHash({ view: "home" })}>
          Back to the front page
        </a>
      </p>
    </section>
  );
}
