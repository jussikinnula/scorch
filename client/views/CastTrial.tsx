import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { RoomState } from "../../shared/protocol";
import CastRemote from "../components/CastRemote";
import { CastIcon, EffectsIcon } from "../components/Icons";
import SoundControls from "../components/SoundControls";
import SystemMenu, { MenuStep } from "../components/SystemMenu";
import ThemeButton from "../components/ThemeButton";
import { LOBBY_STATE, RESULTS_STATE, ROUND_STATE, SHOP_STATE, TOKEN } from "./castTrialStates";

/**
 * A trial page for issue 270, to choose from before it is built: where Stop casting goes on the computer that casts,
 * how the volume looks, and where the volume goes in the menu of a game on a desktop. The remote is the real one,
 * with rooms recorded from a game played with a stand-in TV. Nothing here makes a sound or casts.
 *
 * The address tells what is shown: #/cast-trial/<stop><look>-<phase>, e.g. #/cast-trial/a1-results, where the stop
 * is main (as now), a (a bar at the top), b (in the header) or c (a bar at the bottom), the look of the volume
 * is 1 (a slider), 2 (presets) or 3 (a stepper), and the phase is lobby, round, shop, results or crowd (the results
 * of seven players). #/cast-trial/m1 and m2 are the volume of a game on a desktop: in the menu, or in the header.
 */

type Stop = "main" | "a" | "b" | "c";
type Look = "1" | "2" | "3";
type Phase = "lobby" | "round" | "shop" | "results" | "crowd";

/** The volume, as steps from silent to loud: 4 is the desktop as now, 8 the TV. */
const MAX = 10;
const DESKTOP = 4;
const TV = 8;
const NAMES: Record<number, string> = { 0: "Silent", [DESKTOP]: "Desktop", [TV]: "TV", [MAX]: "Loud" };
const PRESETS = [
  { name: "Quiet", level: 2 },
  { name: "Desktop", level: DESKTOP },
  { name: "TV", level: TV },
  { name: "Loud", level: MAX }
];

const levelName = (level: number) => NAMES[level] ?? String(level);

function VolumeSlider({ level, onChange }: { level: number; onChange: (level: number) => void }) {
  return (
    <label className="volume volume--slider">
      <span className="volume__name">
        <EffectsIcon off={level === 0} />
        Volume
      </span>
      <span className="volume__track">
        <input
          type="range"
          min={0}
          max={MAX}
          step={1}
          value={level}
          onChange={(event) => onChange(Number(event.target.value))}
          aria-valuetext={levelName(level)}
        />
        <span className="volume__marks" aria-hidden="true">
          <span style={{ left: `${(DESKTOP / MAX) * 100}%` }}>Desktop</span>
          <span style={{ left: `${(TV / MAX) * 100}%` }}>TV</span>
        </span>
      </span>
      <output className="volume__value">{levelName(level)}</output>
    </label>
  );
}

function VolumePresets({ level, onChange }: { level: number; onChange: (level: number) => void }) {
  return (
    <div className="volume volume--presets" role="group" aria-label="Volume">
      <span className="volume__name">
        <EffectsIcon off={level === 0} />
        Volume
      </span>
      {PRESETS.map((preset) => (
        <button
          key={preset.name}
          type="button"
          className={`button button--small${preset.level === level ? " button--chosen" : ""}`}
          aria-pressed={preset.level === level}
          onClick={() => onChange(preset.level)}
        >
          {preset.name}
        </button>
      ))}
    </div>
  );
}

function VolumeStepper({ level, onChange }: { level: number; onChange: (level: number) => void }) {
  return (
    <div className="volume volume--stepper stepper" role="group" aria-label="Volume">
      <span className="volume__name">
        <EffectsIcon off={level === 0} />
        Volume
      </span>
      <button
        type="button"
        className="button button--small"
        aria-label="Quieter"
        disabled={level <= 0}
        onClick={() => onChange(level - 1)}
      >
        −
      </button>
      <output>
        {level}
        {NAMES[level] && level !== 0 ? ` · ${NAMES[level]}` : ""}
      </output>
      <button
        type="button"
        className="button button--small"
        aria-label="Louder"
        disabled={level >= MAX}
        onClick={() => onChange(level + 1)}
      >
        +
      </button>
    </div>
  );
}

function Volume({ look, level, onChange }: { look: Look; level: number; onChange: (level: number) => void }) {
  if (look === "2") return <VolumePresets level={level} onChange={onChange} />;
  if (look === "3") return <VolumeStepper level={level} onChange={onChange} />;
  return <VolumeSlider level={level} onChange={onChange} />;
}

const STOP = (
  <button type="button" className="button button--pictured cast-stop">
    <CastIcon connected />
    Stop casting
  </button>
);

/** The results of a game of seven: the remote is at its tallest there. */
function crowd(state: RoomState): RoomState {
  const names = ["Ville", "Anna", "Pekka", "Liisa"];
  const players = [
    ...state.players,
    ...names.map((name, index) => ({ ...state.players[1], id: state.players.length + index, name }))
  ];
  return { ...state, players };
}

const STATES: Record<Phase, RoomState> = {
  lobby: LOBBY_STATE,
  round: ROUND_STATE,
  shop: SHOP_STATE,
  results: RESULTS_STATE,
  crowd: crowd(RESULTS_STATE)
};

/** What goes into the header of the page, which is App's: it is shown there while this page is. */
function InHeader({ children }: { children: React.ReactNode }) {
  const [place, setPlace] = useState<Element | null>(null);
  useEffect(() => setPlace(document.querySelector(".app__tools")), []);
  return place ? createPortal(children, place) : null;
}

function Index() {
  const link = (variant: string, text: string) => (
    <li key={variant}>
      <a href={`#/cast-trial/${variant}`}>{text}</a>
    </li>
  );
  const phases: Phase[] = ["lobby", "round", "shop", "results", "crowd"];
  return (
    <section className="view">
      <h2>Casting: Stop casting and the volume (issue 270)</h2>
      <p className="note">A trial page. Nothing here casts or makes a sound.</p>
      <h3>Where Stop casting goes</h3>
      {(["main", "a", "b", "c"] as Stop[]).map((stop) => (
        <ul key={stop}>
          {phases.map((phase) =>
            link(
              `${stop}${stop === "main" ? "" : "1"}-${phase}`,
              `${stop === "main" ? "As now" : stop.toUpperCase()}: ${phase}`
            )
          )}
        </ul>
      ))}
      <h3>How the volume looks</h3>
      <ul>
        {link("a1-lobby", "1 · Slider")}
        {link("a2-lobby", "2 · Presets")}
        {link("a3-lobby", "3 · Stepper")}
      </ul>
      <h3>The volume of a game on a desktop</h3>
      <ul>
        {link("m1", "M1 · In the System menu")}
        {link("m2", "M2 · In the header")}
      </ul>
    </section>
  );
}

export default function CastTrial({ variant }: { variant: string }) {
  const [level, setLevel] = useState(TV);
  const opener = useRef<((step: MenuStep) => void) | null>(null);
  const match = /^(main|[abc])([123])?-(lobby|round|shop|results|crowd)$/.exec(variant);
  const menu = /^m([12])$/.exec(variant);

  useEffect(() => {
    if (menu?.[1] === "1") opener.current?.("menu");
  }, [variant]);

  if (menu) {
    // A game on a desktop: the volume is the same, but its default is the desktop's
    const [desk, setDesk] = [level === TV ? DESKTOP : level, setLevel];
    return (
      <section className="view cast-trial">
        <h2>The volume of a game on a desktop</h2>
        {menu[1] === "1" ? (
          <>
            <p className="note">
              M1: in the System menu, under the sound switches. The menu is in a round and in the lobby.
            </p>
            <SystemMenu opener={opener} onClear={() => {}} onMassKill={() => {}}>
              <div className="system__volume">
                <VolumeSlider level={desk} onChange={setDesk} />
              </div>
            </SystemMenu>
          </>
        ) : (
          <>
            <p className="note">
              M2: a Volume switch beside the sound switches in the header. It opens the slider under it. In a round on
              the big screen it is a picture on the bar, as the other switches are.
            </p>
            <InHeader>
              <span className="volume-pop">
                <button type="button" className="button button--small button--pictured button--chosen">
                  <EffectsIcon off={false} />
                  Volume
                </button>
                <span className="volume-pop__plate">
                  <VolumeSlider level={desk} onChange={setDesk} />
                </span>
              </span>
            </InHeader>
          </>
        )}
      </section>
    );
  }

  if (!match) return <Index />;
  const [, stop, look = "1", phase] = match as unknown as [string, Stop, Look | undefined, Phase];
  const volume = <Volume look={look as Look} level={level} onChange={setLevel} />;
  const remote = (
    <CastRemote state={STATES[phase]} token={TOKEN} connected problem={null} onCommand={() => {}} onStop={() => {}} />
  );

  return (
    <div className={`cast-trial cast-trial--${stop}`}>
      {stop === "a" && (
        <div className="cast-bar cast-bar--top">
          <span className="cast-bar__what">
            <CastIcon connected /> Casting to the TV
          </span>
          {volume}
          {STOP}
        </div>
      )}
      {stop === "b" && (
        <InHeader>
          <span className="cast-head">
            {/* The switches of the header are only pictures while casting, to leave room for the volume and Stop */}
            <SoundControls compact />
            <ThemeButton />
            {volume}
            {STOP}
          </span>
        </InHeader>
      )}
      {remote}
      {stop === "c" && (
        <div className="cast-bar cast-bar--bottom">
          {volume}
          {STOP}
        </div>
      )}
    </div>
  );
}
