import React from "react";

import { setSound, useSound } from "../sound/sound";
import { EffectsIcon, FlightToneIcon, MusicIcon } from "./Icons";

interface Props {
  className?: string;
  /** Only pictures on the switches, for the bar of a round. */
  compact?: boolean;
}

/**
 * The switches of the music and of the sound effects of this device. Each has its picture, with its name beside
 * it or, in the bar of a round, in a tip that is shown when the switch is pointed at. The bar of a round, where
 * things fly, has a picture of Flight sounds too; elsewhere they are only in the System menu, as they are in a
 * menu of the original.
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
      {/* The flight sounds are one of the effects: with them off there is nothing to turn on */}
      {compact && (
        <button
          type="button"
          className={look(flightTone)}
          aria-pressed={flightTone}
          aria-label={`Flight sounds ${flightTone ? "on" : "off"}`}
          data-tip={`Flight sounds ${flightTone ? "on" : "off"}`}
          disabled={!effects}
          onClick={() => setSound({ flightTone: !flightTone })}
        >
          <FlightToneIcon off={!flightTone} />
        </button>
      )}
    </div>
  );
}
