import React from "react";

import { setSound, useSound } from "../sound/sound";
import { EffectsIcon, FlightToneIcon, MusicIcon } from "./Icons";

interface Props {
  className?: string;
  /** Only pictures on the switches, for the bar of a round. */
  compact?: boolean;
}

/** What the flight tone is, for one who has not met it: the other two switches tell it by their names. */
const FLIGHT_TONE = "a tone that follows the height of what flies";

/**
 * The switches of the music, of the sound effects and of the flight tone of this device. Each has its
 * picture, with its name beside it or, in the bar of a round, in a tip that is shown when the switch is
 * pointed at.
 */
export default function SoundControls({ className, compact = false }: Props) {
  const { music, effects, flightTone } = useSound();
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
      {/* The flight tone is one of the effects: with them off there is nothing to turn on */}
      <button
        type="button"
        className={look(flightTone)}
        aria-pressed={flightTone}
        aria-label={`Flight tone ${flightTone ? "on" : "off"}`}
        data-tip={compact ? `Flight tone ${flightTone ? "on" : "off"}: ${FLIGHT_TONE}` : `Flight tone: ${FLIGHT_TONE}`}
        disabled={!effects}
        onClick={() => setSound({ flightTone: !flightTone })}
      >
        <FlightToneIcon off={!flightTone} />
        {!compact && `Tone ${flightTone ? "on" : "off"}`}
      </button>
    </div>
  );
}
