import React from "react";

import { setSound, useSound } from "../sound/sound";
import { EffectsIcon, FlightToneIcon, MusicIcon } from "./Icons";

interface Props {
  className?: string;
  /** Only pictures on the switches, for the bar of a round. */
  compact?: boolean;
}

/** The switches of the music, of the sound effects and of the flight tone of this device. */
export default function SoundControls({ className, compact = false }: Props) {
  const { music, effects, flightTone } = useSound();
  return (
    <div className={`sound${className ? ` ${className}` : ""}`} role="group" aria-label="Sound">
      <button
        type="button"
        className={`button button--small${compact ? " button--icon" : ""}${music ? " button--chosen" : ""}`}
        aria-pressed={music}
        aria-label={compact ? `Music ${music ? "on" : "off"}` : undefined}
        title={compact ? `Music ${music ? "on" : "off"}` : undefined}
        onClick={() => setSound({ music: !music })}
      >
        {compact ? <MusicIcon off={!music} /> : `Music ${music ? "on" : "off"}`}
      </button>
      <button
        type="button"
        className={`button button--small${compact ? " button--icon" : ""}${effects ? " button--chosen" : ""}`}
        aria-pressed={effects}
        aria-label={compact ? `Effects ${effects ? "on" : "off"}` : undefined}
        title={compact ? `Effects ${effects ? "on" : "off"}` : undefined}
        onClick={() => setSound({ effects: !effects })}
      >
        {compact ? <EffectsIcon off={!effects} /> : `Effects ${effects ? "on" : "off"}`}
      </button>
      {/* The flight tone is one of the effects: with them off there is nothing to turn on */}
      <button
        type="button"
        className={`button button--small${compact ? " button--icon" : ""}${flightTone ? " button--chosen" : ""}`}
        aria-pressed={flightTone}
        aria-label={`Flight tone ${flightTone ? "on" : "off"}`}
        title={`Flight tone ${flightTone ? "on" : "off"}: a tone that follows the height of what flies`}
        disabled={!effects}
        onClick={() => setSound({ flightTone: !flightTone })}
      >
        {compact ? <FlightToneIcon off={!flightTone} /> : `Tone ${flightTone ? "on" : "off"}`}
      </button>
    </div>
  );
}
