import React, { FormEvent, useRef, useState } from "react";

import { defaultSettings, MAX_NAME_LENGTH, RoomSettings } from "../../shared/protocol";
import { hasRefusedWord } from "../../shared/wordFilter";
import LobbySettings from "../components/LobbySettings";
import { Api, useApiMessages } from "../hooks/useApiConnection";
import { bringIntoView } from "../bringIntoView";
import { navigate, toHash } from "../routes";
import TankPicker from "../components/TankPicker";
import { loadName, loadTank, saveName, savePlayerKey, saveTank } from "../session";
import SetupPresets from "../components/SetupPresets";
import { loadLastSetup, saveLastSetup } from "../setups";

interface Props {
  api: Api;
}

/** What is told of a name the word filter of the public games refuses (issue 492): not which word it was. */
const BAD_NAME = "That name is not allowed in a public game. Try another one, or make the game private.";
/** Why the settings are chosen here and not in the lobby. */
const FIXED = "The settings cannot be changed after the game has been created: the others choose it by them.";

/** Setting up a new online game: who starts it, who can join it, and its settings. */
export default function NewGame({ api }: Props) {
  const [name, setName] = useState(loadName);
  const [tank, setTank] = useState(loadTank);
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  // The settings of the game that is being set up: they are fixed when the game is created. They start as those of
  // the last online game this device created (#412)
  const [last] = useState(() => loadLastSetup("online", defaultSettings()));
  const [settings, setSettings] = useState<RoomSettings>(() => last?.settings ?? defaultSettings());
  const [preset, setPreset] = useState(last?.preset ?? null);
  const wanted = useRef(settings);
  const change = (changed: Partial<RoomSettings>) => {
    wanted.current = { ...wanted.current, ...changed };
    setSettings(wanted.current);
  };
  const [problem, setProblem] = useState<string | null>(null);

  useApiMessages(api, (message) => {
    if (message.type === "joined" && creating) {
      savePlayerKey(message.room, message.playerKey);
      saveLastSetup("online", { settings: wanted.current, preset });
      saveName(name.trim());
      saveTank(tank);
      navigate({ view: "play", room: message.room });
    } else if (message.type === "error" && message.re === "create") {
      setCreating(false);
      setProblem(
        message.code === "busy"
          ? "The server has as many games as it takes right now. Try again in a while."
          : message.code === "bad-name"
            ? BAD_NAME
            : "Starting a game did not work. Try again."
      );
    }
  });

  const create = (event: FormEvent) => {
    event.preventDefault();
    setProblem(null);
    // The server refuses such a name too (issue 492): asked here first, so that the player is told at once
    if (open && hasRefusedWord(name)) return setProblem(BAD_NAME);
    setCreating(api.send({ type: "create", mode: "online", name: name.trim(), public: open, settings, tank }));
  };

  return (
    <section className="view lobby">
      <h2>New online game</h2>
      <form className="home__online" onSubmit={create}>
        <div className="setup__choices">
          <label htmlFor="online-name">Your name</label>
          <input
            id="online-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={MAX_NAME_LENGTH}
            autoComplete="nickname"
            autoCapitalize="words"
          />
          <TankPicker value={tank} onChange={setTank} />
        </div>
        <div className="screen__controls">
          <SetupPresets
            setup={{ settings }}
            defaults={defaultSettings}
            chosen={preset}
            onChoose={setPreset}
            apply={(setup) => change(setup?.settings ?? defaultSettings())}
          />
          <LobbySettings
            settings={settings}
            players={1}
            current={() => wanted.current}
            change={change}
            game={
              <>
                <div className="stepper" role="group" aria-label="Who can join">
                  <span>Who can join</span>
                  <button
                    type="button"
                    className={`button button--small${open ? "" : " button--chosen"}`}
                    aria-pressed={!open}
                    onClick={() => setOpen(false)}
                  >
                    Those with the link
                  </button>
                  <button
                    type="button"
                    className={`button button--small${open ? " button--chosen" : ""}`}
                    aria-pressed={open}
                    onClick={() => setOpen(true)}
                  >
                    Anyone
                  </button>
                </div>
                <p className="note">
                  {open
                    ? "Anyone can find this game in Online games."
                    : "This game is private and can be joined with its invitation link."}
                </p>
                {/* On a low window the note over the button is here, where it takes no room from the tanks (#353) */}
                <p className="note setup__fixed">{FIXED}</p>
              </>
            }
          />
        </div>
        <div className="setup__start">
          <p className="note">{FIXED}</p>
          {/* Beside the button that was pressed: the top of the page may be out of view (#340) */}
          {problem && (
            <p className="error" role="alert" ref={bringIntoView}>
              {problem}
            </p>
          )}
          <button className="button button--primary" disabled={!api.connected || creating || name.trim() === ""}>
            Start an online game
          </button>
        </div>
      </form>
      <p className="view__back">
        <a className="button" href={toHash({ view: "online" })}>
          Back to the games
        </a>
      </p>
    </section>
  );
}
