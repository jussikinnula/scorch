import React from "react";

import { flightSoundsName, nextFlightSounds, setSound, useSound } from "../sound/sound";
import { setStickOn, useStickOn } from "../thumbStick";
import { setTreesShown, useTreesShown } from "../treesSetting";
import { EffectsIcon, FlightToneIcon, MusicIcon, StickIcon, TreeIcon } from "./Icons";
import QualityButton from "./QualityButton";
import ThemeButton from "./ThemeButton";
import VolumeControl from "./VolumeControl";
import WidescreenButton from "./WidescreenButton";

interface Props {
  /**
   * Which volume is set: this device's own, or, on the remote control of a cast, the TV's (castVolume), which is the
   * one heard.
   */
  volumeOf?: "volume" | "castVolume";
}

/**
 * The settings of this device, as rows of a list: the Sound menu of the original (the music, the effects and Flight
 * Sounds), the volume, the look, the quality of the graphics and the thumb stick of a phone held sideways. Both the
 * System menu of a game and the page of the settings of the front page (issue 427) are these same rows over the same
 * stored values, so the two never disagree.
 */
export default function DeviceSettings({ volumeOf = "volume" }: Props) {
  const sound = useSound();
  const { music, effects, flightSounds } = sound;
  const trees = useTreesShown();
  const stickOn = useStickOn();
  return (
    <>
      {/* The music and the effects have switches at the top of the page too, Flight sounds only here. The flight
          sounds are one of the effects: with them off there is nothing to turn on */}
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
      <VolumeControl
        className="system__volume"
        volume={sound[volumeOf]}
        onChange={(volume) => setSound({ [volumeOf]: volume })}
      />
      {/* The day or the night look of this device. In a round it is only here: a seventh picture in the bar would
          squeeze the turn beside it */}
      <ThemeButton className="system__theme" row />
      {/* The quality of the graphics of this device (issue 413): it changes nothing of the game itself */}
      <QualityButton className="system__quality" />
      {/* The trees of the field are only a look (issue 386), our own: the original has none, so they can be turned off */}
      <button
        type="button"
        className={`button button--pictured${trees ? " button--chosen" : ""}`}
        aria-pressed={trees}
        onClick={() => setTreesShown(!trees)}
      >
        <TreeIcon off={!trees} />
        Trees {trees ? "on" : "off"}
      </button>
      <WidescreenButton />
      {/* The thumb stick at the lower left of the field of a phone held sideways (#378) */}
      <button
        type="button"
        className={`button button--pictured system__stick${stickOn ? " button--chosen" : ""}`}
        aria-pressed={stickOn}
        onClick={() => setStickOn(!stickOn)}
      >
        <StickIcon off={!stickOn} />
        Thumb stick {stickOn ? "on" : "off"}
      </button>
    </>
  );
}
