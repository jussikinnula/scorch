import type { Player } from "./music";

/**
 * The master bus of the sound of this device (issue 270): the music and the effects go through one gain, the volume,
 * and a limiter last. The volume lifts both by the same amount, so that they keep their balance, and the limiter
 * keeps their sum from clipping when the volume is above the desktop's.
 *
 * The music is played by audio elements, which are taken into the same AudioContext as the effects. Their own
 * volume stays at 1, and the fades of the music are made with a gain of each: some mobile browsers ignore the volume
 * of an audio element, and a gain in the context is heard alike in every browser.
 */

/** How loud the sound is: Desktop is the loudness of the game before there was a choice, TV is for casting. */
export type Volume = "quiet" | "desktop" | "tv" | "loud";

/** The volumes in the order they are offered. */
export const VOLUMES: readonly Volume[] = ["quiet", "desktop", "tv", "loud"];

/** The name of each volume, as its button tells it. */
export const VOLUME_NAMES: Record<Volume, string> = { quiet: "Quiet", desktop: "Desktop", tv: "TV", loud: "Loud" };

/**
 * The gain of each volume, in decibels over the desktop's. TV is measured (PR 279): the music of the game is at about
 * −25 … −28 LUFS on a desktop, the ordinary programmes of a TV at −23 LUFS and the apps at −14 … −16 LUFS, so +10 dB
 * brings the music to about −15 … −18 LUFS. Loud is half as much again, Quiet half as loud.
 */
export const VOLUME_DB: Record<Volume, number> = { quiet: -6, desktop: 0, tv: 10, loud: 15 };

/** The gain of a volume as a factor of the sound. */
export function volumeGain(volume: Volume): number {
  return Math.pow(10, VOLUME_DB[volume] / 20);
}

/**
 * The limiter last on the bus: it lets everything below −2 dBFS through as it is, and presses down what would go
 * above it at once. On the desktop nothing of the game reaches it (the loudest sum measured is −4.7 dBFS); at TV only
 * the loudest moments, such as a nuke, are pressed by a few decibels. The ratio is the most a compressor of the
 * browser has, so it is not a wall: what is 10 dB over the threshold comes out 0.5 dB over it. Measured, −1 dB let a
 * sudden loud burst at Loud reach +0.1 dBFS; −2 dB keeps it under full scale.
 */
export const LIMITER = { threshold: -2, knee: 0, ratio: 20, attack: 0.001, release: 0.1 };

/** What takes the makeup gain of the limiter off again, as a factor: about −1.14 dB. */
export const LIMITER_TRIM = Math.pow(10, (0.6 * LIMITER.threshold * (1 - 1 / LIMITER.ratio)) / 20);

type AudioContextClass = typeof AudioContext;

export interface Bus {
  context: AudioContext;
  /** Where the sounds go: the volume, then the limiter, then the speakers. */
  input: AudioNode;
}

export class Mixer {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private failed = false;
  private volume: Volume = "desktop";

  /** The bus, made the first time it is needed. Null when the browser cannot make sound with a context. */
  bus(): Bus | null {
    if (this.failed) return null;
    try {
      if (!this.context) {
        const Context: AudioContextClass | undefined =
          window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextClass }).webkitAudioContext;
        if (!Context) {
          this.failed = true;
          return null;
        }
        const context = new Context();
        const master = context.createGain();
        master.gain.value = volumeGain(this.volume);
        const limiter = context.createDynamicsCompressor();
        limiter.threshold.value = LIMITER.threshold;
        limiter.knee.value = LIMITER.knee;
        limiter.ratio.value = LIMITER.ratio;
        limiter.attack.value = LIMITER.attack;
        limiter.release.value = LIMITER.release;
        // A compressor lifts all it lets through by a makeup gain of its own (Web Audio: the full-range gain to the
        // power of 0.6). It is taken off again, so that below the threshold the sound is exactly as loud as it was
        const trim = context.createGain();
        trim.gain.value = LIMITER_TRIM;
        master.connect(limiter).connect(trim).connect(context.destination);
        this.context = context;
        this.master = master;
      }
      return this.master ? { context: this.context, input: this.master } : null;
    } catch {
      this.failed = true;
      return null;
    }
  }

  setVolume(volume: Volume) {
    this.volume = volume;
    // A short glide, so that the change is not a click
    if (this.master && this.context)
      this.master.gain.setTargetAtTime(volumeGain(volume), this.context.currentTime, 0.02);
  }

  /** The user touched the page: a browser lets a context make sound only after that. */
  touched() {
    if (this.context?.state === "suspended") void this.context.resume();
  }

  /**
   * An audio element of the music, played through the bus. Its volume is a gain of its own in the context. Without a
   * context the element is played as it is.
   */
  player(element: HTMLAudioElement): Player {
    const bus = this.bus();
    if (!bus) return element;
    let gain: GainNode;
    try {
      gain = bus.context.createGain();
      gain.gain.value = 0;
      bus.context.createMediaElementSource(element).connect(gain).connect(bus.input);
    } catch {
      return element;
    }
    element.volume = 1;
    return {
      get volume() {
        return gain.gain.value;
      },
      set volume(value: number) {
        gain.gain.value = value;
      },
      get currentTime() {
        return element.currentTime;
      },
      get duration() {
        return element.duration;
      },
      get paused() {
        return element.paused;
      },
      play: () => {
        // The context waits for a touch of the page too: the music tries again with each touch (sound.ts)
        if (bus.context.state === "suspended") void bus.context.resume().catch(() => {});
        return element.play();
      },
      pause: () => element.pause(),
      addEventListener: (type, listener) => element.addEventListener(type, listener)
    };
  }
}
