import React, { KeyboardEvent, useState } from "react";

import { RoomSettings } from "../../shared/protocol";
import {
  deletePreset,
  loadPresets,
  MAX_PRESET_NAME,
  MAX_PRESETS,
  Preset,
  presetName,
  renamePreset,
  sameSetup,
  savePreset,
  Setup
} from "../setups";
import { menuLabels } from "./menuLabels";

interface Props {
  /** The setup as it is on the page now. */
  setup: Setup;
  /** The defaults of the way to play: what a preset lacks is taken from them, and Defaults returns to them. */
  defaults: () => RoomSettings;
  /** The id of the preset the setup was taken from, or null. */
  chosen: string | null;
  onChoose: (id: string | null) => void;
  /** Puts the setup of a preset, or the defaults, on the page. Nothing is sent anywhere before the game is created. */
  apply: (setup: Setup | null) => void;
}

/** What the row is doing: naming a preset that is saved or renamed, or asking whether to delete one. */
type Asking = { kind: "save" | "rename"; name: string } | { kind: "delete" } | null;

/**
 * The presets of a setup page (#412): choosing one puts its settings on the page, where they can still be changed
 * before the game is created. Saving keeps the settings of the page by a name; a name that is taken saves over that
 * preset. The presets are the device's own and the same in every way to play.
 */
export default function SetupPresets({ setup, defaults, chosen, onChoose, apply }: Props) {
  const [presets, setPresets] = useState(() => loadPresets(defaults()));
  const [asking, setAsking] = useState<Asking>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const preset = presets.find((one) => one.id === chosen) ?? null;
  const changed = preset !== null && !sameSetup(preset, setup);
  const label = (one: Preset) => (one.id === chosen && changed ? `${one.name} (changed)` : one.name);

  const choose = (id: string) => {
    setAsking(null);
    setProblem(null);
    const picked = presets.find((one) => one.id === id) ?? null;
    onChoose(picked?.id ?? null);
    if (picked) apply(picked);
  };

  const confirm = () => {
    if (asking === null) return;
    setProblem(null);
    if (asking.kind === "delete") {
      if (preset) setPresets(deletePreset(preset.id, defaults()));
      onChoose(null);
    } else if (asking.kind === "save") {
      if (presetName(asking.name) === "") return setProblem("A preset needs a name.");
      const { presets: now, saved } = savePreset(asking.name, setup, defaults());
      setPresets(now);
      if (!saved) return setProblem(`There are ${MAX_PRESETS} presets already: delete one first.`);
      onChoose(saved.id);
    } else if (preset) {
      const name = presetName(asking.name);
      if (name === "") return setProblem("A preset needs a name.");
      const now = renamePreset(preset.id, name, defaults());
      setPresets(now);
      if (now.find((one) => one.id === preset.id)?.name !== name)
        return setProblem("Another preset has that name already.");
    }
    setAsking(null);
  };

  // Enter in the name saves it, and does not create the game, which the form of the page would
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Enter") {
      event.preventDefault();
      confirm();
    } else if (event.key === "Escape") {
      event.preventDefault();
      setAsking(null);
    }
  };

  const names = presets.map(label);
  return (
    <div className="presets" role="group" aria-label="Presets">
      <div className="presets__row">
        <label className="presets__choice">
          <span>Preset</span>
          <select
            className="weapon__select"
            data-labels={menuLabels(["None", ...names])}
            value={preset?.id ?? ""}
            onChange={(event) => choose(event.target.value)}
          >
            <option value="">None</option>
            {presets.map((one, at) => (
              <option key={one.id} value={one.id}>
                {names[at]}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="button button--small"
          // Its whole name, also where the end of it is not shown
          aria-label={preset ? undefined : "Save as preset"}
          onClick={() => {
            setProblem(null);
            setAsking({ kind: "save", name: preset?.name ?? "" });
          }}
        >
          {/* On a phone held upright the short word, so that the presets are one row (#369) */}
          {preset ? (
            "Save"
          ) : (
            <>
              Save<span className="presets__long"> as preset</span>
            </>
          )}
        </button>
        {preset && (
          <>
            <button
              type="button"
              className="button button--small"
              onClick={() => {
                setProblem(null);
                setAsking({ kind: "rename", name: preset.name });
              }}
            >
              Rename
            </button>
            <button
              type="button"
              className="button button--small"
              onClick={() => {
                setProblem(null);
                setAsking({ kind: "delete" });
              }}
            >
              Delete
            </button>
          </>
        )}
        <button
          type="button"
          className="button button--small"
          onClick={() => {
            setAsking(null);
            setProblem(null);
            onChoose(null);
            apply(null);
          }}
        >
          Defaults
        </button>
      </div>
      {asking && (
        <div className="presets__row">
          {asking.kind === "delete" ? (
            <span>Delete the preset {preset?.name}?</span>
          ) : (
            <input
              aria-label={asking.kind === "save" ? "Name of the preset" : "New name of the preset"}
              value={asking.name}
              maxLength={MAX_PRESET_NAME}
              autoFocus
              onChange={(event) => setAsking({ kind: asking.kind, name: event.target.value })}
              onKeyDown={onKey}
            />
          )}
          <button type="button" className="button button--small button--chosen" onClick={confirm}>
            {asking.kind === "delete" ? "Delete" : asking.kind === "save" ? "Save" : "Rename"}
          </button>
          <button type="button" className="button button--small" onClick={() => setAsking(null)}>
            Cancel
          </button>
        </div>
      )}
      {problem && (
        <p className="note" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}
