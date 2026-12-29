import React, { useContext, useEffect, useRef, useState } from "react";

import { playerColor } from "../colors";
import { OpenDesktopSettings } from "./DesktopSettings";
import DeviceSettings from "./DeviceSettings";
import { MuteButton, Muting } from "./PlayerList";
import { PlayerInfo } from "../../shared/protocol";
import { ClearIcon, MassKillIcon, MenuIcon, MuteIcon, ReassignIcon, RetreatIcon } from "./Icons";
import { menuLabels } from "./menuLabels";

/** What the menu can be opened at: its list, one of the questions it asks before it does something, or the list of the tanks. */
export type MenuStep = "menu" | "retreat" | "massKill" | "reassign" | "players";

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
  /** In an online game: the players, to mute one (issue 417). Without it there is no such button. */
  players?: Muting & { list: PlayerInfo[] };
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

const QUESTIONS: Record<
  Exclude<MenuStep, "menu" | "reassign" | "players">,
  { title: string; text: string; yes: string }
> = {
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
  players,
  compact = false,
  className,
  opener,
  volumeOf = "volume"
}: Props) {
  const [step, setStep] = useState<MenuStep | null>(null);
  const openSettings = useContext(OpenDesktopSettings);
  const safe = useRef<HTMLButtonElement>(null);
  const close = () => setStep(null);

  useEffect(() => {
    if (!opener) return;
    opener.current = (wanted) => {
      if (wanted === "retreat" && !(onRetreat && canRetreat)) return;
      if (wanted === "massKill" && !onMassKill) return;
      if (wanted === "reassign" && !reassign) return;
      if (wanted === "players" && !players) return;
      setStep(wanted);
    };
    return () => {
      opener.current = null;
    };
  }, [opener, onRetreat, canRetreat, onMassKill, reassign !== undefined, players !== undefined]);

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
  const question =
    step !== null && step !== "menu" && step !== "reassign" && step !== "players" ? QUESTIONS[step] : null;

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
              {players && (
                <button type="button" className="button button--pictured" onClick={() => setStep("players")}>
                  <MuteIcon />
                  Mute players
                </button>
              )}
              {/* The settings of this device, the same rows as on the page of the settings of the front page */}
              {openSettings ? (
                <button type="button" className="button" onClick={() => act(openSettings)}>
                  Settings
                </button>
              ) : (
                <DeviceSettings volumeOf={volumeOf} />
              )}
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
      {step === "players" && players && (
        <div className="ask" onClick={close}>
          <div
            className="ask__plate"
            role="dialog"
            aria-modal="true"
            aria-labelledby="system-menu-players"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="system-menu-players">Mute players</h2>
            <p>
              {players.forEveryone
                ? "A player you mute is muted for everyone in the game: its name and what it says are hidden. It still plays."
                : "A player you mute has its name and what it says hidden on this device only. Nobody is told."}
            </p>
            <div className="gear__list">
              {players.list
                .filter((player) => player.id !== players.self)
                .map((player) => (
                  <div key={player.id} className="reassign__tank">
                    <span>
                      <span className="players__color" style={{ background: playerColor(player.id) }} />
                      {player.name}
                    </span>
                    <MuteButton player={player} muting={players} />
                  </div>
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
