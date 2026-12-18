import React, { FormEvent, useRef, useState } from "react";

import { defaultSettings, RoomSettings } from "../../shared/protocol";
import LobbySettings from "../components/LobbySettings";
import { Api, useApiMessages } from "../hooks/useApiConnection";
import { bringIntoView } from "../bringIntoView";
import { navigate } from "../routes";
import { saveHostKey } from "../session";
import ViewTop from "../components/ViewTop";
import SetupPresets from "../components/SetupPresets";
import { loadLastSetup, saveLastSetup } from "../setups";

interface Props {
  api: Api;
}

/** The settings that are not as in the other settings. */
function differences(settings: RoomSettings, from: RoomSettings): Partial<RoomSettings> {
  return Object.fromEntries(
    Object.entries(settings).filter(([key, value]) => from[key as keyof RoomSettings] !== value)
  ) as Partial<RoomSettings>;
}

/**
 * Setting up a new hotseat game, before there is a room: its settings are chosen first, and the room with its QR
 * code is made only when the game is opened to the players, and the settings stay as they are from then on: those who
 * join see the game they join. Going back from here leaves no room behind.
 */
export default function HotseatSetup({ api }: Props) {
  const [creating, setCreating] = useState(false);
  // The last hotseat game this device created is set up the same way again (#412)
  const [last] = useState(() => loadLastSetup("hotseat", defaultSettings()));
  const [settings, setSettings] = useState<RoomSettings>(() => last?.settings ?? defaultSettings());
  const [preset, setPreset] = useState(last?.preset ?? null);
  // The settings as they are after what was just clicked: several quick clicks are all counted
  const wanted = useRef(settings);
  // What was changed here: the room takes it over its own settings, which the server chooses. What was remembered
  // differs from the defaults where it was changed then
  const changed = useRef<Partial<RoomSettings>>(last ? differences(last.settings, defaultSettings()) : {});
  const change = (changes: Partial<RoomSettings>) => {
    wanted.current = { ...wanted.current, ...changes };
    changed.current = { ...changed.current, ...changes };
    setSettings(wanted.current);
  };
  // The room that was made, until its settings are set
  const made = useRef<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useApiMessages(api, (message) => {
    if (message.type === "created" && creating) {
      saveHostKey(message.room, message.hostKey);
      saveLastSetup("hotseat", { settings: wanted.current, preset });
      made.current = message.room;
      if (Object.keys(changed.current).length === 0) navigate({ view: "screen", room: message.room });
    } else if (message.type === "room" && message.state.room === made.current) {
      // A hotseat room is created with the settings of a new room, and told to its screen at once. The screen is
      // its host and changes them before anyone can join, as the QR code is not shown yet
      made.current = null;
      api.send({ type: "settings", settings: { ...message.state.settings, ...changed.current } });
      navigate({ view: "screen", room: message.state.room });
    } else if (message.type === "error" && message.re === "create") {
      setCreating(false);
      setProblem(
        message.code === "busy"
          ? "The server has as many games as it takes right now. Try again in a while."
          : "Starting a game did not work. Try again."
      );
    }
  });

  const create = (event: FormEvent) => {
    event.preventDefault();
    setProblem(null);
    setCreating(api.send({ type: "create", mode: "hotseat" }));
  };

  return (
    <section className="view lobby">
      <ViewTop title="New hotseat game" />
      <form onSubmit={create}>
        <div className="screen__controls">
          <SetupPresets
            setup={{ settings }}
            defaults={defaultSettings}
            chosen={preset}
            onChoose={setPreset}
            apply={(setup) => change(setup?.settings ?? defaultSettings())}
          />
          <LobbySettings settings={settings} players={0} current={() => wanted.current} change={change} />
        </div>
        <div className="setup__start">
          <p className="note">
            The QR code for joining is shown when the game is opened. The settings stay as they are chosen here.
          </p>
          {/* Beside the button that was pressed: the top of the page may be out of view (#340) */}
          {problem && (
            <p className="error" role="alert" ref={bringIntoView}>
              {problem}
            </p>
          )}
          <button className="button button--primary" disabled={!api.connected || creating}>
            Open the game
          </button>
        </div>
      </form>
    </section>
  );
}
