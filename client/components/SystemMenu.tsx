import React, { useEffect, useRef, useState } from "react";

import { playerColor } from "../colors";
import { flightSoundsName, nextFlightSounds, setSound, useSound } from "../sound/sound";
import { nextStereo, stereoName } from "../sound/stereo";
import {
  ClearIcon,
  EffectsIcon,
  FlightToneIcon,
  MassKillIcon,
  MenuIcon,
  MusicIcon,
  ReassignIcon,
  RetreatIcon,
  StereoIcon
} from "./Icons";
import { menuLabels } from "./menuLabels";
import QualityButton from "./QualityButton";
import ThemeButton from "./ThemeButton";
import VolumeControl from "./VolumeControl";

/** What the menu can be opened at: its list, one of the questions it asks before it does something, or the list of the tanks. */
export type MenuStep = "menu" | "retreat" | "massKill" | "reassign";

/** Reassign Players: the tanks of the game, what plays each now, and what it can be turned over to. */
export interface Reassign {
  tanks: { id: number; name: string; control: string; choices: { value: string; name: string }[] }[];
  onAssign: (id: number, control: string) => void;
}

interface Props {
  /** Wipes the traces off the field of this device. Without it there is no such button. */
  onClear?: () => void;
  /** Retreats from the round. Without it there is no such button; `canRetreat` tells whether it can be done now. */
  onRetreat?: () => void;
  canRetreat?: boolean;
  /** Ends the round with a Mass Kill: only the host has it. */
  onMassKill?: () => void;
  /** Reassign Players: only single player has it, where the computer players are. Without it there is no such button. */
  reassign?: Reassign;
  /** Only a picture on the button, for the bar of a round. */
  compact?: boolean;
  className?: string;
  /** Set to what opens the menu, for the keys that open it (F1 and R of the original). */
  opener?: React.MutableRefObject<((step: MenuStep) => void) | null>;
  /**
   * Which volume the menu sets: this device's own, or, on the remote control of a cast, the TV's (castVolume), which
   * is the one heard.
   */
  volumeOf?: "volume" | "castVolume";
}

const QUESTIONS: Record<Exclude<MenuStep, "menu" | "reassign">, { title: string; text: string; yes: string }> = {
  retreat: {
    title: "Retreat from the round?",
    text: "Your tank leaves the round and blows up behind you. Nobody gets points for it, and it costs you nothing.",
    yes: "Retreat"
  },
  massKill: {
    title: "Mass kill?",
    text: "Every tank that is left is destroyed, and they share what the winner of the round would have got. Nobody wins the round.",
    yes: "Kill them all"
  }
};

/**
 * The System Menu of the original, as far as SCORCH has it: Clear Screen, which wipes the traces off the field,
 * retreating from the round, for the host Mass Kill, and in single player Reassign Players. What cannot be undone
 * is asked first. The Sound menu of the original is here too: the music, the effects and Flight Sounds, the last
 * of which is not among the switches at the top of the page, as it is changed seldom, and the volume, which is ours.
 */
export default function SystemMenu({
  onClear,
  onRetreat,
  canRetreat = false,
  onMassKill,
  reassign,
  compact = false,
  className,
  opener,
  volumeOf = "volume"
}: Props) {
  const [step, setStep] = useState<MenuStep | null>(null);
  const sound = useSound();
  const { music, effects, flightSounds, stereo } = sound;
  const safe = useRef<HTMLButtonElement>(null);
  const close = () => setStep(null);

  useEffect(() => {
    if (!opener) return;
    opener.current = (wanted) => {
      if (wanted === "retreat" && !(onRetreat && canRetreat)) return;
      if (wanted === "massKill" && !onMassKill) return;
      if (wanted === "reassign" && !reassign) return;
      setStep(wanted);
    };
    return () => {
      opener.current = null;
    };
  }, [opener, onRetreat, canRetreat, onMassKill, reassign !== undefined]);

  // While the menu is open the keys of the game do nothing, and Escape closes it
  useEffect(() => {
    if (step === null) return;
    // On a low screen the menu can be higher than the window: it opens at its top
    safe.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      event.stopPropagation();
      if (event.key === "Escape") setStep(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [step]);

  const act = (action: (() => void) | undefined) => {
    action?.();
    close();
  };
  const question = step !== null && step !== "menu" && step !== "reassign" ? QUESTIONS[step] : null;

  return (
    <>
      {compact ? (
        <button
          type="button"
          className={`button button--icon${className ? ` ${className}` : ""}`}
          aria-label="System menu"
          data-tip="System menu (F1)"
          onClick={() => setStep("menu")}
        >
          <MenuIcon />
        </button>
      ) : (
        <button
          type="button"
          className={`button button--pictured${className ? ` ${className}` : ""}`}
          onClick={() => setStep("menu")}
        >
          <MenuIcon />
          Menu
        </button>
      )}
      {step === "menu" && (
        <div className="ask" onClick={close}>
          <div
            className="ask__plate"
            role="dialog"
            aria-modal="true"
            aria-labelledby="system-menu-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="system-menu-title">System menu</h2>
            <div className="gear__list system__list">
              {onClear && (
                <button type="button" className="button button--pictured" onClick={() => act(onClear)}>
                  <ClearIcon />
                  Clear the traces
                </button>
              )}
              {onRetreat && (
                <button
                  type="button"
                  className="button button--pictured"
                  onClick={() => setStep("retreat")}
                  disabled={!canRetreat}
                >
                  <RetreatIcon />
                  Retreat from the round
                </button>
              )}
              {onMassKill && (
                <button type="button" className="button button--pictured" onClick={() => setStep("massKill")}>
                  <MassKillIcon />
                  Mass kill
                </button>
              )}
              {reassign && (
                <button type="button" className="button button--pictured" onClick={() => setStep("reassign")}>
                  <ReassignIcon />
                  Reassign players
                </button>
              )}
              {/* The sound of this device, as in the Sound menu of the original: the music and the effects have
                  switches at the top of the page too, Flight sounds only here. The flight sounds are one of the
                  effects: with them off there is nothing to turn on */}
              <button
                type="button"
                className={`button button--pictured system__sound${music ? " button--chosen" : ""}`}
                aria-pressed={music}
                onClick={() => setSound({ music: !music })}
              >
                <MusicIcon off={!music} />
                Music {music ? "on" : "off"}
              </button>
              <button
                type="button"
                className={`button button--pictured${effects ? " button--chosen" : ""}`}
                aria-pressed={effects}
                onClick={() => setSound({ effects: !effects })}
              >
                <EffectsIcon off={!effects} />
                Effects {effects ? "on" : "off"}
              </button>
              <button
                type="button"
                className={`button button--pictured${flightSounds !== "off" ? " button--chosen" : ""}`}
                aria-pressed={flightSounds !== "off"}
                disabled={!effects}
                onClick={() => setSound({ flightSounds: nextFlightSounds(flightSounds) })}
              >
                <FlightToneIcon off={flightSounds === "off"} />
                {flightSoundsName(flightSounds)}
              </button>
              {/* Where the effects are heard from (issue 411): where they happen, or all from the middle. Of the effects too */}
              <button
                type="button"
                className={`button button--pictured${stereo !== "mono" ? " button--chosen" : ""}`}
                aria-pressed={stereo !== "mono"}
                disabled={!effects}
                onClick={() => setSound({ stereo: nextStereo(stereo) })}
              >
                <StereoIcon mono={stereo === "mono"} />
                {stereoName(stereo)}
              </button>
              {/* The day or the night look of this device. In a round it is only here: a seventh picture in the bar would
                  squeeze the turn beside it */}
              <VolumeControl
                className="system__volume"
                volume={sound[volumeOf]}
                onChange={(volume) => setSound({ [volumeOf]: volume })}
              />
              <ThemeButton className="system__theme" row />
              {/* The quality of the graphics of this device (issue 413): it changes nothing of the game itself */}
              <QualityButton className="system__quality" />
            </div>
            <div className="ask__answers">
              <button type="button" className="button" ref={safe} onClick={close}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {step === "reassign" && reassign && (
        <div className="ask" onClick={close}>
          <div
            className="ask__plate"
            role="dialog"
            aria-modal="true"
            aria-labelledby="system-menu-reassign"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="system-menu-reassign">Reassign players</h2>
            <p>Who plays each tank from now on. A tank keeps its weapons, its money and its score.</p>
            <div className="gear__list">
              {reassign.tanks.map((tank) => (
                <label key={tank.id} className="reassign__tank">
                  <span>
                    <span className="players__color" style={{ background: playerColor(tank.id) }} />
                    {tank.name}
                  </span>
                  {/* It changes at once: the list stays open, so that several tanks can be set */}
                  <select
                    className="weapon__select"
                    data-labels={menuLabels(tank.choices.map((choice) => choice.name))}
                    value={tank.control}
                    onChange={(event) => reassign.onAssign(tank.id, event.target.value)}
                  >
                    {tank.choices.map((choice) => (
                      <option key={choice.value} value={choice.value}>
                        {choice.name}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div className="ask__answers">
              <button type="button" className="button" ref={safe} onClick={close}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {question && (
        <div className="ask" onClick={close}>
          <div
            className="ask__plate"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="system-menu-question"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="system-menu-question">{question.title}</h2>
            <p>{question.text}</p>
            <div className="ask__answers">
              <button type="button" className="button" ref={safe} onClick={close}>
                Cancel
              </button>
              <button
                type="button"
                className="button button--primary"
                // The question can be open when the connection is lost
                disabled={step === "retreat" ? !canRetreat : !onMassKill}
                onClick={() => act(step === "retreat" ? onRetreat : onMassKill)}
              >
                {question.yes}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
