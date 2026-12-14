import React from "react";

import { Volume, VOLUME_NAMES, VOLUMES } from "../sound/mixer";
import { EffectsIcon } from "./Icons";

interface Props {
  volume: Volume;
  onChange: (volume: Volume) => void;
  className?: string;
}

/** The volume, as four choices: Quiet, Desktop (as the game has always been), TV (for casting) and Loud. */
export default function VolumeControl({ volume, onChange, className }: Props) {
  return (
    <div className={`volume${className ? ` ${className}` : ""}`} role="group" aria-label="Volume">
      <span className="volume__name" aria-hidden="true">
        <EffectsIcon off={false} />
        Volume
      </span>
      {VOLUMES.map((choice) => (
        <button
          key={choice}
          type="button"
          className={`button button--small${choice === volume ? " button--chosen" : ""}`}
          aria-pressed={choice === volume}
          onClick={() => onChange(choice)}
        >
          {VOLUME_NAMES[choice]}
        </button>
      ))}
    </div>
  );
}
