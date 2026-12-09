import React, { useEffect, useRef, useState } from "react";

import { defaultSettings, RoomSettings } from "../../shared/protocol";
import LobbySettings from "../components/LobbySettings";
import TankPicker from "../components/TankPicker";
import { loadTank, saveTank } from "../session";
import { toHash } from "../routes";
import { useMusic } from "../sound/sound";
import { COMPUTER_KINDS, ComputerChoice, KIND_NAMES } from "../solo/aim";
import {
  Assignment,
  ComputerOptions,
  Control,
  createSoloMatch,
  DEFAULT_KINDS,
  defaultComputerOptions
} from "../solo/match";
import Play from "./Play";

/** What an opponent can be: the kinds of the original from the weakest to the strongest, and Unknown, which does not tell. */
const CHOICES: ComputerChoice[] = [...COMPUTER_KINDS, "unknown"];

/** What tells that the opponents are not all the same, in the menu that sets them all at once. */
const MIXED = "mixed";

/** What a tank can be turned over to in Reassign Players: any computer, and for the tank of the player the player. */
const COMPUTERS = CHOICES.map((choice) => ({ value: choice as string, name: KIND_NAMES[choice] }));
const WITH_PLAYER = [{ value: "human", name: "You" }, ...COMPUTERS];

function KindOptions() {
  return (
    <>
      {CHOICES.map((choice) => (
        <option key={choice} value={choice}>
          {KIND_NAMES[choice]}
        </option>
      ))}
    </>
  );
}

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
  // One for each opponent there can be: those past the number of opponents keep what they were set to
  const [kinds, setKinds] = useState<ComputerChoice[]>(() => [...DEFAULT_KINDS]);
  const opponents = kinds.slice(0, settings.maxPlayers - 1);
  const same = opponents.every((kind) => kind === opponents[0]);
  const [computers, setComputers] = useState(defaultComputerOptions);
  const [tank, setTank] = useState(loadTank);
  const [match, setMatch] = useState<ReturnType<typeof createSoloMatch> | null>(null);
  const current = useRef(match);
  // What plays each tank of the game, as Reassign Players of the System Menu shows it
  const [assignments, setAssignments] = useState<Assignment[]>([]);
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
        reassign={{
          tanks: assignments.map(({ id, name, own, control }) => ({
            id,
            name,
            control,
            choices: own ? WITH_PLAYER : COMPUTERS
          })),
          onAssign: (id, control) => {
            match.assign(id, control as Control);
            setAssignments(match.assignments());
          }
        }}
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
          current.current = createSoloMatch(wanted.current, kinds, { tank, ...computers });
          setAssignments(current.current.assignments());
          setMatch(current.current);
        }}
      >
        <TankPicker value={tank} onChange={setTank} />
        <div className="screen__controls">
          <div className="solo__kinds" role="group" aria-label="Computer opponents">
            <label className="solo__kind solo__kind--all">
              <span>All computers</span>
              <select
                className="weapon__select"
                value={same ? opponents[0] : MIXED}
                onChange={(event) => {
                  const kind = event.target.value as ComputerChoice;
                  setKinds((now) => now.map(() => kind));
                }}
              >
                {!same && (
                  <option value={MIXED} disabled>
                    Mixed
                  </option>
                )}
                <KindOptions />
              </select>
            </label>
            {opponents.map((kind, index) => (
              <label key={index} className="solo__kind">
                <span>Computer {index + 1}</span>
                <select
                  className="weapon__select"
                  value={kind}
                  onChange={(event) => {
                    const chosen = event.target.value as ComputerChoice;
                    setKinds((now) => now.map((old, at) => (at === index ? chosen : old)));
                  }}
                >
                  <KindOptions />
                </select>
              </label>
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
