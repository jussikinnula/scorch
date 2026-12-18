import { useEffect, useSyncExternalStore } from "react";

import { Effects } from "./effects";
import { Mixer, Volume, VOLUMES } from "./mixer";
import { Music, Track, tracksOf } from "./music";
import { Stereo, STEREOS } from "./stereo";

/**
 * The sound of this device: the music and the effects, each on or off as the user has chosen, and
 * the flight sounds of the original, which are one of the effects. The choices are remembered on the
 * device. The music and the flight sounds are off until they are turned on; the effects are on. The volume lifts or
 * lowers all of it together (mixer.ts): a device has its own, and a TV that it casts to has another.
 */

/**
 * The flight sounds of the original (Flight Sounds in its Sound menu): off, or a tone whose pitch follows the
 * height of what flies (Pos in the original) or its speed (Vel).
 */
export type FlightSounds = "off" | "height" | "speed";

/** The flight sounds in the order the switch steps through them. */
export const FLIGHT_SOUNDS: readonly FlightSounds[] = ["off", "height", "speed"];

/** The flight sounds that the switch goes to next. */
export function nextFlightSounds(now: FlightSounds): FlightSounds {
  return FLIGHT_SOUNDS[(FLIGHT_SOUNDS.indexOf(now) + 1) % FLIGHT_SOUNDS.length];
}

/** The name of the switch of the flight sounds, which tells how they are now. */
export function flightSoundsName(now: FlightSounds) {
  return now === "off" ? "Flight sounds off" : `Flight sounds: ${now}`;
}

export interface SoundSettings {
  music: boolean;
  effects: boolean;
  /** The flight sounds of the original. They are one of the effects. */
  flightSounds: FlightSounds;
  /** How loud this device plays. */
  volume: Volume;
  /** How loud a TV plays that this device casts to: louder than a desktop, as a TV is listened to from afar. */
  castVolume: Volume;
  /** How wide the effects are spread, by where they happen on the field (stereo.ts). */
  stereo: Stereo;
}

const KEY = "scorch.sound";
const DEFAULTS: SoundSettings = {
  music: false,
  effects: true,
  flightSounds: "off",
  volume: "desktop",
  castVolume: "tv",
  stereo: "narrow"
};

const isVolume = (value: unknown): value is Volume => VOLUMES.includes(value as Volume);

function load(): SoundSettings {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Partial<SoundSettings> & {
      flightTone?: unknown;
    };
    // Before there was a choice of how, the flight sounds were only on or off, and on was by the height
    const older: FlightSounds | undefined =
      typeof saved.flightTone === "boolean" ? (saved.flightTone ? "height" : "off") : undefined;
    return {
      music: typeof saved.music === "boolean" ? saved.music : DEFAULTS.music,
      effects: typeof saved.effects === "boolean" ? saved.effects : DEFAULTS.effects,
      flightSounds: FLIGHT_SOUNDS.includes(saved.flightSounds as FlightSounds)
        ? (saved.flightSounds as FlightSounds)
        : (older ?? DEFAULTS.flightSounds),
      volume: isVolume(saved.volume) ? saved.volume : DEFAULTS.volume,
      castVolume: isVolume(saved.castVolume) ? saved.castVolume : DEFAULTS.castVolume,
      stereo: STEREOS.includes(saved.stereo as Stereo) ? (saved.stereo as Stereo) : DEFAULTS.stereo
    };
  } catch {
    return DEFAULTS;
  }
}

// The music files that are in the build, whatever they are: the game goes on without those that are not
const files = import.meta.glob<string>("../assets/music/*.mp3", { eager: true, query: "?url", import: "default" });

let settings = load();
const listeners = new Set<() => void>();

export const mixer = new Mixer();
export const music = new Music(tracksOf(files), (url) => mixer.player(new Audio(url)));
export const effects = new Effects(() => mixer.bus());
mixer.setVolume(settings.volume);
music.setEnabled(settings.music);
effects.setEnabled(settings.effects);
effects.setFlightTone(settings.flightSounds !== "off");
effects.setStereo(settings.stereo);

// A browser lets a page make sound only after the user has touched it. Which event counts as a touch
// differs: the press of a mouse does, but of a finger only its lifting, and some browsers want the
// click itself. So each of them is a new try, until the music has started.
if (typeof window !== "undefined") {
  for (const event of ["pointerdown", "pointerup", "touchend", "click", "keydown"] as const) {
    window.addEventListener(event, () => {
      mixer.touched();
      music.touched();
      effects.touched();
    });
  }
}

export function setSound(changed: Partial<SoundSettings>) {
  settings = { ...settings, ...changed };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // The choice is not remembered, but it holds for now
  }
  mixer.setVolume(settings.volume);
  music.setEnabled(settings.music);
  effects.setEnabled(settings.effects);
  effects.setFlightTone(settings.flightSounds !== "off");
  effects.setStereo(settings.stereo);
  listeners.forEach((listener) => listener());
}

/** The choices of the user as they are now, for what plays the sounds. */
export function soundSettings(): SoundSettings {
  return settings;
}

/** The choices of the user, for a view that shows them. */
export function useSound(): SoundSettings {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => settings
  );
}

/**
 * Asks for the music of a view for as long as the view is shown with it. Null is silence.
 *
 * @param mine Whether the music is this view's to choose right now: a view that leaves it to another asks for nothing.
 */
export function useMusic(track: Track | null, mine = true) {
  useEffect(() => {
    if (mine) music.want(track);
  }, [track, mine]);
}
