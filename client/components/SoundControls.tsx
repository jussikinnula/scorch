import React, { useContext } from "react";

import { flightSoundsName, nextFlightSounds, setSound, useSound } from "../sound/sound";
import { OpenDesktopSettings } from "./DesktopSettings";
import { EffectsIcon, FlightToneIcon, MusicIcon, SettingsIcon } from "./Icons";

interface Props {
  className?: string;
  /** Only pictures on the switches, for the bar of a round. */
  compact?: boolean;
}

/**
 * The switches of the music, of the sound effects and of the flight sounds of this device. Each has its picture,
 * with its name beside it or, in the bar of a round, in a tip that is shown when the switch is pointed at. The
 * switch of the flight sounds steps through its three ways: off, by the height and by the speed.
 */
export default function SoundControls({ className, compact = false }: Props) {
  const { music, effects, flightSounds } = useSound();
  const openSettings = useContext(OpenDesktopSettings);
  if (openSettings) {
    return (
      <button
        type="button"
        className={`button button--small ${compact ? "button--icon" : "button--pictured"} ${className ?? ""}`}
        aria-label="Settings"
        aria-haspopup="dialog"
        data-tip="Settings (Esc)"
        onClick={openSettings}
      >
        <SettingsIcon />
        {!compact && "Settings"}
      </button>
    );
  }
  const flight = flightSoundsName(flightSounds);
  const look = (chosen: boolean) =>
    `button button--small ${compact ? "button--icon" : "button--pictured"}${chosen ? " button--chosen" : ""}`;
  return (
    <div className={`sound${className ? ` ${className}` : ""}`} role="group" aria-label="Sound">
      <button
        type="button"
        className={look(music)}
        aria-pressed={music}
        aria-label={compact ? `Music ${music ? "on" : "off"}` : undefined}
        data-tip={compact ? `Music ${music ? "on" : "off"}` : undefined}
        onClick={() => setSound({ music: !music })}
      >
        <MusicIcon off={!music} />
        {!compact && `Music ${music ? "on" : "off"}`}
      </button>
      <button
        type="button"
        className={look(effects)}
        aria-pressed={effects}
        aria-label={compact ? `Effects ${effects ? "on" : "off"}` : undefined}
        data-tip={compact ? `Effects ${effects ? "on" : "off"}` : undefined}
        onClick={() => setSound({ effects: !effects })}
      >
        <EffectsIcon off={!effects} />
        {!compact && `Effects ${effects ? "on" : "off"}`}
      </button>
      {/* The flight sounds are one of the effects: with them off there is nothing to turn on */}
      <button
        type="button"
        className={look(flightSounds !== "off")}
        aria-pressed={flightSounds !== "off"}
        aria-label={compact ? flight : undefined}
        data-tip={compact ? flight : undefined}
        disabled={!effects}
        onClick={() => setSound({ flightSounds: nextFlightSounds(flightSounds) })}
      >
        <FlightToneIcon off={flightSounds === "off"} />
        {!compact && flight}
      </button>
    </div>
  );
}
