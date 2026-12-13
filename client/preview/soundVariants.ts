import type { SoundKit } from "../sound/effects";

/**
 * Variants of the sounds of the basic explosion, the nuclear weapons and the Funky Bomb, to choose from on the hidden
 * page #/sounds (issue 236). The second round: each variant is the current sound with one or two changes, named by
 * what it changes, so that the ear can tell what each change does. Made in the browser as the effects are, with few
 * nodes, all of them let go when the sound is over. The chosen ones go into client/sound/effects.ts, and this file
 * goes with the page.
 */

/** The quietest a gain goes to before it is let go: exponential ramps cannot reach 0. */
const SILENT = 0.0001;

/** How large an explosion is, from 0 to 1, as explode() counts it: Missile 0.2, the largest 1. */
export const explosionSize = (radius: number) => Math.min(1, Math.max(0, (radius - 10) / 140));
/** How large a nuclear weapon is, from 0 to 1, as nuke() counts it: a Baby Nuke 0.2, a Nuke 0.9. */
export const nukeSize = (radius: number) => Math.min(1, Math.max(0, (radius - 60) / 100));

/** A tone as the effects make it now: it slides from one pitch to another and dies away from its loudest at once. */
function tone(
  kit: SoundKit,
  to: AudioNode,
  type: OscillatorType,
  from: number,
  end: number,
  at: number,
  time: number,
  volume: number
) {
  const oscillator = kit.context.createOscillator();
  const gain = kit.context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, at);
  oscillator.frequency.exponentialRampToValueAtTime(end, at + time);
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + time);
  oscillator.connect(gain).connect(to);
  oscillator.start(at);
  oscillator.stop(at + time + 0.02);
}

/**
 * A rumble as the effects make it now: noise through a filter that closes, bright at first, then dull, dying away.
 * With an attack it rises to its loudest in that time instead of starting there: a softer edge.
 */
function rumble(
  kit: SoundKit,
  to: AudioNode,
  from: number,
  end: number,
  at: number,
  time: number,
  volume: number,
  attack = 0,
  type: BiquadFilterType = "lowpass"
) {
  const source = kit.context.createBufferSource();
  source.buffer = kit.noise;
  source.loop = true;
  const filter = kit.context.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(end, at + time);
  const gain = kit.context.createGain();
  if (attack > 0) {
    gain.gain.setValueAtTime(SILENT, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + attack);
  } else gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + time);
  source.connect(filter).connect(gain).connect(to);
  source.start(at, Math.random() * 0.5);
  source.stop(at + time + 0.02);
}

/**
 * A little room: an echo that goes left and right and dies away, under the dry sound. What is sent to it must end by
 * `end`; the loop of the echo is opened a moment after, so that its nodes can be let go.
 */
function room(kit: SoundKit, end: number, delay: number, feedback: number, wet: number) {
  const { context, out } = kit;
  const input = context.createGain();
  input.connect(out);
  const send = context.createGain();
  send.gain.value = wet;
  const left = context.createDelay(1);
  const right = context.createDelay(1);
  left.delayTime.value = delay;
  right.delayTime.value = delay * 1.3;
  const back = context.createGain();
  back.gain.value = feedback;
  const panLeft = context.createStereoPanner();
  const panRight = context.createStereoPanner();
  panLeft.pan.value = -0.5;
  panRight.pan.value = 0.5;
  input.connect(send).connect(left);
  left.connect(panLeft).connect(out);
  left.connect(right);
  right.connect(panRight).connect(out);
  right.connect(back).connect(left);
  const echoes = delay * 2.3 * Math.ceil(Math.log(0.001) / Math.log(Math.max(0.01, feedback)));
  back.gain.setValueAtTime(feedback, end);
  back.gain.linearRampToValueAtTime(0, end + echoes);
  const timer = context.createConstantSource();
  timer.onended = () => {
    send.disconnect();
    back.disconnect();
  };
  timer.start(end);
  timer.stop(end + echoes + 0.05);
  return input;
}

export interface Variant<Play> {
  id: string;
  name: string;
  about: string;
  /** Undefined for the current sound. */
  play?: Play;
}

export type ExplodeVariant = Variant<(kit: SoundKit, radius: number) => void>;
export type BangVariant = Variant<(kit: SoundKit, radius: number) => void>;
export type ChirpVariant = Variant<(kit: SoundKit, time: number, sweeps: number) => void>;
export type BallVariant = Variant<(kit: SoundKit, time: number) => void>;

/** The current explosion, its body and its tail: a rumble over a sinking sine. Longer and brighter with `longer`. */
function explosionNow(kit: SoundKit, radius: number, longer = false) {
  const size = explosionSize(radius);
  const time = (0.35 + 0.9 * size) * (longer ? 1.35 : 1);
  if (longer) rumble(kit, kit.out, 2600 - 1000 * size, 90, kit.at, time, 0.5);
  else rumble(kit, kit.out, 1400 - 700 * size, 80, kit.at, time, 0.9);
  tone(kit, kit.out, "sine", 110 - 50 * size, 30, kit.at, time * 0.8, 0.8);
}

/** A thump in front of an explosion: a short sine that drops fast, bigger for a bigger explosion. */
function thump(kit: SoundKit, radius: number) {
  const size = explosionSize(radius);
  tone(kit, kit.out, "sine", 170 - 40 * size, 45, kit.at, 0.08 + 0.08 * size, 1);
}

/** A crack in front of an explosion: a few hundredths of a second of bright noise. */
function crack(kit: SoundKit, radius: number) {
  const size = explosionSize(radius);
  rumble(kit, kit.out, 2200, 1400, kit.at, 0.03 + 0.02 * size, 0.8 + 0.2 * size, 0, "highpass");
}

export const EXPLOSIONS: ExplodeVariant[] = [
  {
    id: "now",
    name: "Now",
    about: "The current sound: a rumble of noise falling from about 1,400 Hz to 80 Hz over a sine falling to 30 Hz."
  },
  {
    id: "a",
    name: "A · Now + a thump",
    about:
      "The current rumble with a short, deep thump in front of it: a sine dropping from 170 to 45 Hz in a tenth of a second.",
    play(kit, radius) {
      thump(kit, radius);
      explosionNow(kit, radius);
    }
  },
  {
    id: "b",
    name: "B · Now + a crack",
    about:
      "The current rumble with a short crack in front of it: three to five hundredths of a second of bright noise.",
    play(kit, radius) {
      crack(kit, radius);
      explosionNow(kit, radius);
    }
  },
  {
    id: "c",
    name: "C · Now + a thump and a crack",
    about: "The current rumble with both in front of it: the thump of A and the crack of B together.",
    play(kit, radius) {
      thump(kit, radius);
      crack(kit, radius);
      explosionNow(kit, radius);
    }
  },
  {
    id: "d",
    name: "D · C with a longer, noisier body",
    about:
      "As C, and the rumble starts brighter (about 2,500 Hz instead of 1,400) and lasts a third longer: more blast, a longer tail.",
    play(kit, radius) {
      thump(kit, radius);
      crack(kit, radius);
      explosionNow(kit, radius, true);
    }
  }
];

/** The current crack of a nuke: bright noise falling from 6,000 to 1,200 Hz in 0.12 s. */
const nukeCrack = (kit: SoundKit) => rumble(kit, kit.out, 6000, 1200, kit.at, 0.12, 0.8);
/** The crack lowered and softened: the same idea, from 2,000 Hz down to 400, with a soft edge. */
const dullCrack = (kit: SoundKit) => rumble(kit, kit.out, 2000, 400, kit.at, 0.18, 0.8, 0.006);
/** A short low thump: a sine dropping from 90 to 35 Hz. */
const lowThump = (kit: SoundKit, radius: number) =>
  tone(kit, kit.out, "sine", 90 - 15 * nukeSize(radius), 35, kit.at, 0.28, 0.9);

export const BANGS: BangVariant[] = [
  {
    id: "now",
    name: "Now",
    about: "The current crack: bright noise falling from 6,000 to 1,200 Hz in 0.12 s, then the growl and the roar."
  },
  {
    id: "a",
    name: "A · The crack lowered and softened",
    about:
      "The same crack, but from 2,000 down to 400 Hz over 0.18 s, and rising in 6 ms instead of starting at once: duller, no hiss.",
    play: dullCrack
  },
  {
    id: "b",
    name: "B · Now + a low thump",
    about: "The current crack with a short low thump under it: a sine dropping from 90 to 35 Hz in 0.28 s.",
    play(kit, radius) {
      nukeCrack(kit);
      lowThump(kit, radius);
    }
  },
  {
    id: "c",
    name: "C · A short boom instead of the crack",
    about:
      "The crack replaced by a short boom that a phone can still play: noise from 700 down to 120 Hz and a sine from 180 to 60 Hz, a quarter of a second, most of it between 100 and 300 Hz.",
    play(kit, radius) {
      const size = nukeSize(radius);
      rumble(kit, kit.out, 700, 120, kit.at, 0.25, 0.85, 0.004);
      tone(kit, kit.out, "sine", 180 - 30 * size, 60, kit.at, 0.22, 0.8);
    }
  },
  {
    id: "d",
    name: "D · A + a low thump",
    about: "The lowered, softened crack of A with the low thump of B under it.",
    play(kit, radius) {
      dullCrack(kit);
      lowThump(kit, radius);
    }
  }
];

/** The pitches of the chirp, as now: from where it starts, up to where it turns, and how low it dips between sweeps. */
const CHIRP = { low: 1500, high: 9000, dip: 4500 };
/** Between which pitches a ball hops, as now: as measured from the original. */
const BALL = { low: 150, high: 3000 };
/** How long the edges are: the swell in and the letting go at the start and the end, and around each hop, in seconds. */
const EDGE = 0.003;
const HOP_EDGE = 0.0012;

/** The pitch of a chirp as now: up fast, down to a dip between two sweeps, and all the way down at the end. */
function sweep(param: AudioParam, at: number, time: number, sweeps: number, times = 1) {
  const count = Math.max(1, Math.round(sweeps));
  param.setValueAtTime(CHIRP.low * times, at);
  for (let i = 0; i < count; i++) {
    const from = at + (time * i) / count;
    const part = time / count;
    param.exponentialRampToValueAtTime(Math.min(20000, CHIRP.high * times), from + part * 0.6);
    param.exponentialRampToValueAtTime((i === count - 1 ? CHIRP.low : CHIRP.dip) * times, from + part);
  }
}

/** The moments a ball hops to a new pitch, as now: 4 ms apart at first, 26 ms at the end. */
function hops(time: number) {
  const moments: number[] = [];
  for (let moment = 0; moment < time; moment += 0.004 + 0.022 * (moment / time)) moments.push(moment);
  return moments;
}

/**
 * The waves the Funky Bomb is played with: a square, and a square mixed half with a triangle, which is rounder. Both
 * without the overtones above the 31st, so that a high pitch does not fold back into harsh noise. Made once for each
 * context.
 */
type Wave = "square" | "round";
const waves = new WeakMap<BaseAudioContext, Record<Wave, PeriodicWave>>();
function wave(context: BaseAudioContext, kind: Wave) {
  let made = waves.get(context);
  if (!made) {
    const harmonics = 32;
    const shape = (weight: (n: number) => number) => {
      const real = new Float32Array(harmonics);
      const imag = new Float32Array(harmonics);
      for (let n = 1; n < harmonics; n += 2) imag[n] = weight(n);
      return context.createPeriodicWave(real, imag);
    };
    made = {
      square: shape((n) => 1 / n),
      // Half a square and half a triangle: the overtones fall faster than those of a square
      round: shape((n) => 0.5 / n + (0.5 * (n % 4 === 1 ? 1 : -1)) / (n * n))
    };
    waves.set(context, made);
  }
  return made[kind];
}

/** How a Funky Bomb is played in a variant: the wave, a filter, a room, and two voices apart. */
interface Timbre {
  wave: Wave;
  /** A low-pass filter at this many times the pitch. */
  filter: number;
  room?: boolean;
  /** Two voices this many cents apart, or one. */
  detune?: number;
  volume: number;
}

/**
 * The voices of a sound of the Funky Bomb: one or two oscillators of the wave, through a filter that follows the
 * pitch, into a gain with soft edges at the start and the end, and a room. The pitch is set on what is returned.
 */
function voices(kit: SoundKit, timbre: Timbre, time: number) {
  const { context, at } = kit;
  const end = at + time + EDGE;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(timbre.volume, at + EDGE);
  gain.gain.setValueAtTime(timbre.volume, Math.max(at + EDGE, at + time - EDGE));
  gain.gain.linearRampToValueAtTime(0, end);
  gain.connect(timbre.room ? room(kit, end, 0.08, 0.3, 0.3) : kit.out);
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = 0.5;
  filter.connect(gain);
  const oscillators = (timbre.detune ? [-timbre.detune / 2, timbre.detune / 2] : [0]).map((detune) => {
    const oscillator = context.createOscillator();
    oscillator.setPeriodicWave(wave(context, timbre.wave));
    oscillator.detune.value = detune;
    oscillator.connect(filter);
    oscillator.start(at);
    oscillator.stop(end + 0.01);
    return oscillator;
  });
  return { gain, filter, oscillators };
}

function funkyChirp(timbre: Timbre) {
  return (kit: SoundKit, time: number, sweeps: number) => {
    const made = voices(kit, timbre, time);
    for (const oscillator of made.oscillators) sweep(oscillator.frequency, kit.at, time, sweeps);
    // The filter follows the pitch, so many times above it
    sweep(made.filter.frequency, kit.at, time, sweeps, timbre.filter);
  };
}

function funkyBall(timbre: Timbre) {
  return (kit: SoundKit, time: number) => {
    const made = voices(kit, timbre, time);
    for (const moment of hops(time)) {
      const start = kit.at + moment;
      const pitch = BALL.low + (BALL.high - BALL.low) * Math.random();
      for (const oscillator of made.oscillators) oscillator.frequency.setValueAtTime(pitch, start);
      made.filter.frequency.setValueAtTime(Math.min(20000, pitch * timbre.filter), start);
      // A tiny dip around each hop, so that the jump of the pitch does not click
      if (moment > 0 && moment + HOP_EDGE < time - EDGE) {
        made.gain.gain.setValueAtTime(timbre.volume, start - HOP_EDGE);
        made.gain.gain.linearRampToValueAtTime(timbre.volume * 0.35, start);
        made.gain.gain.linearRampToValueAtTime(timbre.volume, start + HOP_EDGE);
      }
    }
  };
}

/** The steps from now, one change at a time. The chirp and the ball of a step have the same timbre. */
const STEPS: { id: string; name: string; about: string; timbre: Timbre }[] = [
  {
    id: "a",
    name: "A · Softened",
    about:
      "The same pitches, sweeps and random hops as now, but the square is filtered a little (its overtones above three times the pitch rolled off), and it swells in and out over 3 ms at the start, at the end and around each hop: no clicks.",
    timbre: { wave: "square", filter: 3, volume: 0.09 }
  },
  {
    id: "b",
    name: "B · Softened, with room",
    about: "A, with a little room: a short echo from left to right.",
    timbre: { wave: "square", filter: 3, room: true, volume: 0.09 }
  },
  {
    id: "c",
    name: "C · Rounder, with room",
    about: "B, with the square mixed half with a triangle: rounder, less of a buzz, still the same tune.",
    timbre: { wave: "round", filter: 3, room: true, volume: 0.095 }
  },
  {
    id: "d",
    name: "D · Rounder, with room, detuned",
    about: "C, played in two voices a seventh of a semitone apart, which beat gently against each other.",
    timbre: { wave: "round", filter: 3, room: true, detune: 14, volume: 0.055 }
  }
];

export const CHIRPS: ChirpVariant[] = [
  {
    id: "now",
    name: "Now",
    about: "The current chirp: a square wave from 1,500 Hz up to 9,000 Hz and back, with a dip for each sweep."
  },
  ...STEPS.map(({ id, name, about, timbre }) => ({ id, name, about, play: funkyChirp(timbre) }))
];

export const BALLS: BallVariant[] = [
  {
    id: "now",
    name: "Now",
    about: "The current ball: a square wave jumping between random pitches from 150 to 3,000 Hz, slower at the end."
  },
  ...STEPS.map(({ id, name, about, timbre }) => ({ id, name, about, play: funkyBall(timbre) }))
];
