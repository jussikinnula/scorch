import type { SoundKit } from "../sound/effects";

/**
 * Variants of the sounds of the basic explosion, the nuclear weapons and the Funky Bomb, to choose from on the hidden
 * page #/sounds (issue 236). Each is made in the browser as the effects are, with few nodes, all of them let go
 * when the sound is over. The chosen ones go into client/sound/effects.ts, and this file goes with the page.
 */

/** The quietest a gain goes to before it is let go: exponential ramps cannot reach 0. */
const SILENT = 0.0001;

/** How large an explosion is, from 0 to 1, as the current explode() counts it: Missile 0.2, the largest 1. */
export const explosionSize = (radius: number) => Math.min(1, Math.max(0, (radius - 10) / 140));
/** How large a nuclear weapon is, from 0 to 1, as the current nuke() counts it: a Baby Nuke 0.2, a Nuke 0.9. */
export const nukeSize = (radius: number) => Math.min(1, Math.max(0, (radius - 60) / 100));

/** A gain that rises to a peak and dies away. */
function envelope(kit: SoundKit, at: number, attack: number, peak: number, decay: number) {
  const gain = kit.context.createGain();
  gain.gain.setValueAtTime(SILENT, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + attack);
  gain.gain.exponentialRampToValueAtTime(SILENT, at + attack + decay);
  return gain;
}

/** A tone that slides from one pitch to another, rising to its peak in `attack` and dying away. */
function tone(
  kit: SoundKit,
  to: AudioNode,
  type: OscillatorType,
  from: number,
  end: number,
  at: number,
  attack: number,
  time: number,
  peak: number
) {
  const oscillator = kit.context.createOscillator();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, at);
  oscillator.frequency.exponentialRampToValueAtTime(end, at + attack + time);
  oscillator.connect(envelope(kit, at, attack, peak, time)).connect(to);
  oscillator.start(at);
  oscillator.stop(at + attack + time + 0.02);
  return oscillator;
}

/** Noise through a filter that moves from one frequency to another, rising to its peak in `attack` and dying away. */
function noise(
  kit: SoundKit,
  to: AudioNode,
  type: BiquadFilterType,
  from: number,
  end: number,
  at: number,
  attack: number,
  time: number,
  peak: number,
  q = 0.7
) {
  const source = kit.context.createBufferSource();
  source.buffer = kit.noise;
  source.loop = true;
  const filter = kit.context.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(end, at + attack + time);
  source
    .connect(filter)
    .connect(envelope(kit, at, attack, peak, time))
    .connect(to);
  source.start(at, Math.random() * 0.5);
  source.stop(at + attack + time + 0.02);
  return source;
}

/** The curves of the saturation, by how hard it drives: made once each. */
const curves = new Map<number, Float32Array<ArrayBuffer>>();

/**
 * A soft saturation: loud parts are rounded off, which adds overtones. A deep tone so gets harmonics that a phone or
 * a laptop can play, where the tone itself is too deep for them.
 */
function saturate(kit: SoundKit, to: AudioNode, drive: number) {
  let curve = curves.get(drive);
  if (!curve) {
    curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.tanh(drive * x) / Math.tanh(drive);
    }
    curves.set(drive, curve);
  }
  const shaper = kit.context.createWaveShaper();
  shaper.curve = curve;
  shaper.oversample = "2x";
  shaper.connect(to);
  return shaper;
}

/**
 * A little space: an echo that goes left and right and dies away, under the dry sound. What is sent to it must end by
 * `end`; the echo is let go a moment after.
 */
function space(kit: SoundKit, end: number, delay: number, feedback: number, wet: number) {
  const { context, out } = kit;
  const input = context.createGain();
  input.connect(out);
  const send = context.createGain();
  send.gain.value = wet;
  const left = context.createDelay(1);
  const right = context.createDelay(1);
  left.delayTime.value = delay;
  right.delayTime.value = delay;
  const back = context.createGain();
  back.gain.value = feedback;
  const panLeft = context.createStereoPanner();
  const panRight = context.createStereoPanner();
  panLeft.pan.value = -0.6;
  panRight.pan.value = 0.6;
  input.connect(send).connect(left);
  left.connect(panLeft).connect(out);
  left.connect(right);
  right.connect(panRight).connect(out);
  right.connect(back).connect(left);
  // The loop is opened when the sound is over and its echoes have died away, so that its nodes can be let go
  const echoes = delay * 2 * Math.ceil(Math.log(0.001) / Math.log(Math.max(0.01, feedback)));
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

/** A panner at a place from -1 (left) to 1 (right), on its way to `to`. */
function panned(kit: SoundKit, to: AudioNode, pan: number) {
  const panner = kit.context.createStereoPanner();
  panner.pan.value = pan;
  panner.connect(to);
  return panner;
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

/** The thump, the crack and the blast that the explosions A, B and D start with. */
function blast(kit: SoundKit, to: AudioNode, size: number, body: number) {
  const { at } = kit;
  // The thump: a deep tone that drops fast
  tone(kit, to, "sine", 150 - 60 * size, 38, at, 0.003, 0.12 + 0.2 * size, 0.6 + 0.4 * size);
  // The crack: a few milliseconds of bright noise
  noise(kit, to, "highpass", 2500, 1800, at, 0.001, 0.025 + 0.02 * size, 0.35 + 0.15 * size);
  // The blast: broad noise that grows dull
  noise(kit, to, "lowpass", 4500 - 2000 * size, 350, at, 0.004, body, 0.5 + 0.5 * size);
}

export const EXPLOSIONS: ExplodeVariant[] = [
  {
    id: "now",
    name: "Now",
    about: "The current sound: a band of noise falling from about 1,400 Hz to 80 Hz over a sine falling to 30 Hz."
  },
  {
    id: "a",
    name: "A · Thump, blast, tail",
    about:
      "The three parts: a deep thump that drops fast with a short crack on it, a broad blast that grows dull, and a rolling tail of low noise that swells as the blast fades. All longer and deeper the larger it is.",
    play(kit, radius) {
      const size = explosionSize(radius);
      const time = 0.35 + 0.9 * size;
      blast(kit, kit.out, size, time * 0.45);
      noise(kit, kit.out, "lowpass", 700 - 200 * size, 60, kit.at + 0.03, 0.08, time * 1.2, 0.45 + 0.15 * size);
    }
  },
  {
    id: "b",
    name: "B · Crunch",
    about:
      "As A, but the blast is driven into a soft saturation: grittier and denser, more of a crunch than a hiss, and heard better on small speakers.",
    play(kit, radius) {
      const size = explosionSize(radius);
      const time = 0.35 + 0.9 * size;
      const grit = saturate(kit, kit.out, 3);
      const drive = kit.context.createGain();
      drive.gain.value = 0.32;
      drive.connect(grit);
      blast(kit, drive, size, time * 0.5);
      noise(kit, kit.out, "lowpass", 600, 55, kit.at + 0.03, 0.08, time * 1.2, 0.4 + 0.15 * size);
    }
  },
  {
    id: "c",
    name: "C · Rolling echo",
    about:
      "A dull thump and blast, then its echo off the hills: two or three softer, duller booms that roll away from left to right. Bigger explosions echo longer.",
    play(kit, radius) {
      const size = explosionSize(radius);
      const time = 0.3 + 0.7 * size;
      tone(kit, kit.out, "sine", 130 - 50 * size, 35, kit.at, 0.003, 0.15 + 0.2 * size, 0.8 + 0.4 * size);
      // Through an echo whose repeats are duller than the sound
      const end = kit.at + time + 0.05;
      const dull = kit.context.createBiquadFilter();
      dull.type = "lowpass";
      dull.frequency.value = 900;
      const echo = space(kit, end, 0.12 + 0.08 * size, 0.42, 0.6);
      dull.connect(echo);
      noise(kit, dull, "lowpass", 3500 - 1500 * size, 120, kit.at, 0.004, time, 0.8 + 0.5 * size);
    }
  },
  {
    id: "d",
    name: "D · Debris",
    about:
      "As A, with debris raining down in the tail: short, scattered ticks of dirt and stones, left and right, thinning out. More of them the larger it is.",
    play(kit, radius) {
      const size = explosionSize(radius);
      const time = 0.35 + 0.9 * size;
      blast(kit, kit.out, size, time * 0.45);
      noise(kit, kit.out, "lowpass", 600, 60, kit.at + 0.03, 0.08, time * 1.1, 0.4 + 0.1 * size);
      // The debris: a few bursts through one filter, each a few milliseconds
      const grit = kit.context.createBiquadFilter();
      grit.type = "bandpass";
      grit.frequency.value = 1400;
      grit.Q.value = 0.8;
      grit.connect(kit.out);
      const count = 4 + Math.round(6 * size);
      for (let i = 0; i < count; i++) {
        const start = kit.at + 0.12 + time * 0.9 * (i / count) + Math.random() * 0.05;
        const loud = 0.5 * (1 - i / count) * (0.5 + 0.5 * Math.random());
        const source = kit.context.createBufferSource();
        source.buffer = kit.noise;
        source
          .connect(envelope(kit, start, 0.001, loud, 0.02 + Math.random() * 0.03))
          .connect(panned(kit, grit, Math.random() * 1.4 - 0.7));
        source.start(start, Math.random() * 0.9);
        source.stop(start + 0.06);
      }
    }
  }
];

export const BANGS: BangVariant[] = [
  {
    id: "now",
    name: "Now",
    about: "The current crack: bright noise falling from 6,000 to 1,200 Hz in 0.12 s, then the growl and the roar."
  },
  {
    id: "a",
    name: "A · Deep thump",
    about:
      "A heavy sine thump falling from 90 Hz (70 for a Nuke) to below hearing over most of a second, and a dull swell of low noise: nothing above a few hundred hertz. Felt more than heard; a phone or a laptop plays little of it.",
    play(kit, radius) {
      const size = nukeSize(radius);
      tone(kit, kit.out, "sine", 90 - 20 * size, 26, kit.at, 0.004, 0.8 + 0.4 * size, 1);
      noise(kit, kit.out, "lowpass", 320, 60, kit.at, 0.01, 1 + 0.5 * size, 0.9 + 0.2 * size);
    }
  },
  {
    id: "b",
    name: "B · Deep thump, saturated",
    about:
      "The thump of A, starting higher at 110 Hz, driven into a soft saturation, which gives it overtones from 100 to 400 Hz: as deep and round, but heard on small speakers too. The low noise opens a little wider, still with no hiss.",
    play(kit, radius) {
      const size = nukeSize(radius);
      const warm = saturate(kit, kit.out, 6);
      const drive = kit.context.createGain();
      drive.gain.value = 0.9;
      drive.connect(warm);
      tone(kit, drive, "sine", 110 - 25 * size, 32, kit.at, 0.004, 0.8 + 0.4 * size, 1);
      noise(kit, kit.out, "lowpass", 550, 70, kit.at, 0.015, 1 + 0.5 * size, 0.8 + 0.2 * size);
    }
  },
  {
    id: "c",
    name: "C · Pressure wave",
    about:
      "A soft-edged whump, as of air pushed away: low noise that swells open for a tenth of a second and closes again, over a long sub tone. Rounder at the start than A and B; the bang is still at the moment of the flash.",
    play(kit, radius) {
      const size = nukeSize(radius);
      const { context, at } = kit;
      tone(kit, kit.out, "sine", 60 - 10 * size, 28, at, 0.02, 1.2 + 0.4 * size, 0.9);
      const source = context.createBufferSource();
      source.buffer = kit.noise;
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.Q.value = 1.5;
      filter.frequency.setValueAtTime(90, at);
      filter.frequency.exponentialRampToValueAtTime(700 + 200 * size, at + 0.1);
      filter.frequency.exponentialRampToValueAtTime(70, at + 1.2);
      source
        .connect(filter)
        .connect(envelope(kit, at, 0.03, 1.1, 1.2 + 0.4 * size))
        .connect(kit.out);
      source.start(at, Math.random() * 0.5);
      source.stop(at + 1.7);
    }
  },
  {
    id: "d",
    name: "D · Low clap and boom",
    about:
      "A dull, low clap (noise below 1,500 Hz, not the bright crack of now) with a deep thump under it, and the boom coming back off the ground a moment later, in stereo. More of an event than A to C.",
    play(kit, radius) {
      const size = nukeSize(radius);
      const { at } = kit;
      noise(kit, kit.out, "lowpass", 1500, 200, at, 0.002, 0.25, 0.75);
      tone(kit, kit.out, "sine", 80 - 15 * size, 28, at, 0.004, 0.9 + 0.3 * size, 0.95);
      const left = panned(kit, kit.out, -0.5);
      const right = panned(kit, kit.out, 0.5);
      noise(kit, left, "lowpass", 400, 60, at + 0.11, 0.02, 0.9, 0.5);
      noise(kit, right, "lowpass", 350, 55, at + 0.19, 0.03, 0.9, 0.4);
    }
  }
];

/** The pitches of the chirp now: from where it starts, up to where it turns, and how low it dips between two sweeps. */
const CHIRP = { low: 1500, high: 9000, dip: 4500 };
/** Between which pitches a ball hops now, in hertz: as measured from the original. */
const BALL = { low: 150, high: 3000 };

/** Sets the pitch of a chirp: up fast, down to a dip between two sweeps, and all the way down at the end of the last. */
function sweep(param: AudioParam, at: number, time: number, sweeps: number, low: number, high: number, dip: number) {
  const count = Math.max(1, Math.round(sweeps));
  param.setValueAtTime(low, at);
  for (let i = 0; i < count; i++) {
    const from = at + (time * i) / count;
    const part = time / count;
    param.exponentialRampToValueAtTime(high, from + part * 0.6);
    param.exponentialRampToValueAtTime(i === count - 1 ? low : dip, from + part);
  }
}

/** A gain that swells in, holds and is let go: the envelope of a whole chirp. */
function held(kit: SoundKit, at: number, time: number, peak: number) {
  const gain = kit.context.createGain();
  gain.gain.setValueAtTime(SILENT, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + Math.min(0.012, time / 3));
  gain.gain.setValueAtTime(peak, at + time * 0.8);
  gain.gain.exponentialRampToValueAtTime(SILENT, at + time + 0.04);
  return gain;
}

/** The moments a ball hops to a new pitch: a few milliseconds apart at first, longer at the end, as measured. */
function hops(time: number, least: number, most: number) {
  const moments: { moment: number; step: number }[] = [];
  for (let moment = 0; moment < time;) {
    const step = least + (most - least) * (moment / time);
    moments.push({ moment, step });
    moment += step;
  }
  return moments;
}

/** Two oscillators a little apart in pitch, which beat against each other as a chorus does. */
function pair(
  kit: SoundKit,
  to: AudioNode,
  type: OscillatorType | PeriodicWave,
  cents: number,
  at: number,
  end: number
) {
  return [-cents, cents].map((detune) => {
    const oscillator = kit.context.createOscillator();
    if (type instanceof PeriodicWave) oscillator.setPeriodicWave(type);
    else oscillator.type = type;
    oscillator.detune.value = detune;
    oscillator.connect(to);
    oscillator.start(at);
    oscillator.stop(end);
    return oscillator;
  });
}

/** A pulse a quarter of its period high: thinner and softer than the square of the PC speaker. Made once a context. */
const pulses = new WeakMap<BaseAudioContext, PeriodicWave>();
function pulse(context: BaseAudioContext) {
  let wave = pulses.get(context);
  if (!wave) {
    const harmonics = 24;
    const real = new Float32Array(harmonics);
    const imag = new Float32Array(harmonics);
    for (let n = 1; n < harmonics; n++) imag[n] = ((2 / (n * Math.PI)) * Math.sin((n * Math.PI) / 4)) / (1 + n / 8);
    wave = context.createPeriodicWave(real, imag);
    pulses.set(context, wave);
  }
  return wave;
}

/** The notes of a major pentatonic scale from about 150 to 3,000 Hz: what a ball of B hops between. */
const PENTATONIC = (() => {
  const notes: number[] = [];
  for (let semitone = -24; semitone <= 30; semitone++) {
    if ([0, 2, 4, 7, 9].includes(((semitone % 12) + 12) % 12)) notes.push(523.25 * 2 ** (semitone / 12));
  }
  return notes.filter((pitch) => pitch >= 150 && pitch <= 3000);
})();

export const CHIRPS: ChirpVariant[] = [
  {
    id: "now",
    name: "Now",
    about: "The current chirp: a square wave from 1,500 Hz up to 9,000 Hz and back, with a dip for each sweep."
  },
  {
    id: "a",
    name: "A · Soft synth",
    about:
      "Two triangle waves a little apart in pitch, an octave lower than now (750 to 4,500 Hz), swelling in and let go, with a short echo from left to right.",
    play(kit, time, sweeps) {
      const end = kit.at + time + 0.06;
      const gain = held(kit, kit.at, time, 0.07);
      gain.connect(space(kit, end, 0.07, 0.3, 0.35));
      const filter = kit.context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 5000;
      filter.connect(gain);
      for (const oscillator of pair(kit, filter, "triangle", 9, kit.at, end))
        sweep(oscillator.frequency, kit.at, time, sweeps, CHIRP.low / 2, CHIRP.high / 2, CHIRP.dip / 2);
    }
  },
  {
    id: "b",
    name: "B · Slide whistle",
    about:
      "A pure tone with a wobble, as of a slide whistle, from 700 Hz up to 2,800 Hz and back with its dips. Goes with the marimba balls of B.",
    play(kit, time, sweeps) {
      const { context, at } = kit;
      const end = at + time + 0.06;
      const oscillator = context.createOscillator();
      oscillator.type = "sine";
      sweep(oscillator.frequency, at, time, sweeps, 700, 2800, 1500);
      const wobble = context.createOscillator();
      wobble.frequency.value = 14;
      const depth = context.createGain();
      depth.gain.value = 40;
      wobble.connect(depth).connect(oscillator.frequency);
      oscillator.connect(held(kit, at, time, 0.15)).connect(panned(kit, kit.out, Math.random() * 0.8 - 0.4));
      for (const each of [oscillator, wobble]) {
        each.start(at);
        each.stop(end);
      }
    }
  },
  {
    id: "c",
    name: "C · Chip, filtered",
    about:
      "Closest to now: a thin pulse wave in two voices a little apart, through a filter that rings softly, up to 6,000 Hz instead of 9,000, with an echo. A PC speaker of the 2020s.",
    play(kit, time, sweeps) {
      const { context, at } = kit;
      const end = at + time + 0.06;
      const gain = held(kit, at, time, 0.09);
      gain.connect(space(kit, end, 0.09, 0.32, 0.35));
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.Q.value = 4;
      sweep(filter.frequency, at, time, sweeps, 2500, 7000, 4000);
      filter.connect(gain);
      for (const oscillator of pair(kit, filter, pulse(context), 7, at, end))
        sweep(oscillator.frequency, at, time, sweeps, CHIRP.low, 6000, 3500);
    }
  },
  {
    id: "d",
    name: "D · Bubbles",
    about:
      "A soft sine that rises through each sweep in little bubbling steps, from 500 to 2,500 Hz: more water than whistle. Goes with the bubble balls of D.",
    play(kit, time, sweeps) {
      const { context, at } = kit;
      const end = at + time + 0.06;
      const oscillator = context.createOscillator();
      oscillator.type = "sine";
      sweep(oscillator.frequency, at, time, sweeps, 500, 2500, 1200);
      // The bubbling: the loudness flutters 30 times a second
      const flutter = context.createOscillator();
      flutter.frequency.value = 30;
      const depth = context.createGain();
      depth.gain.value = 0.05;
      const gain = held(kit, at, time, 0.085);
      flutter.connect(depth).connect(gain.gain);
      oscillator.connect(gain).connect(space(kit, end, 0.06, 0.25, 0.3));
      for (const each of [oscillator, flutter]) {
        each.start(at);
        each.stop(end);
      }
    }
  }
];

export const BALLS: BallVariant[] = [
  {
    id: "now",
    name: "Now",
    about: "The current ball: a square wave jumping between random pitches from 150 to 3,000 Hz, slower at the end."
  },
  {
    id: "a",
    name: "A · Soft synth",
    about:
      "Two triangle waves a little apart, hopping between the same random pitches with a short glide, each hop plucked and fading; each ball somewhere of its own from left to right, with an echo.",
    play(kit, time) {
      const { context, at } = kit;
      const end = at + time + 0.05;
      const gain = context.createGain();
      gain.connect(space(kit, end, 0.07, 0.3, 0.35));
      const pan = panned(kit, gain, Math.random() * 1.2 - 0.6);
      const oscillators = pair(kit, pan, "triangle", 10, at, end);
      let last = at;
      for (const { moment, step } of hops(time, 0.006, 0.03)) {
        const start = at + moment;
        const pitch = BALL.low + (BALL.high - BALL.low) * Math.random();
        for (const oscillator of oscillators) oscillator.frequency.setTargetAtTime(pitch, start, 0.003);
        gain.gain.setValueAtTime(0.02, start);
        gain.gain.linearRampToValueAtTime(0.085, start + 0.002);
        gain.gain.exponentialRampToValueAtTime(0.02, start + step * 0.9);
        last = start;
      }
      gain.gain.exponentialRampToValueAtTime(SILENT, Math.max(last + 0.01, at + time + 0.04));
    }
  },
  {
    id: "b",
    name: "B · Marimba",
    about:
      "Each hop a soft mallet note on a major pentatonic scale between 150 and 3,000 Hz, so that it always sounds happy; the hops slow down towards the end as now, but no faster than 50 a second.",
    play(kit, time) {
      const { context, at } = kit;
      const end = at + time + 0.15;
      const gain = context.createGain();
      gain.gain.value = SILENT;
      gain.connect(panned(kit, kit.out, Math.random() * 1.2 - 0.6));
      // The body of the note and a quiet overtone four times higher, as of a bar of wood
      const body = context.createOscillator();
      body.type = "sine";
      const knock = context.createOscillator();
      knock.type = "sine";
      const overtone = context.createGain();
      overtone.gain.value = 0.15;
      body.connect(gain);
      knock.connect(overtone).connect(gain);
      for (const { moment, step } of hops(time, 0.02, 0.05)) {
        const start = at + moment;
        const pitch = PENTATONIC[Math.floor(Math.random() * PENTATONIC.length)];
        body.frequency.setValueAtTime(pitch, start);
        knock.frequency.setValueAtTime(pitch * 4, start);
        gain.gain.setValueAtTime(SILENT, start);
        gain.gain.linearRampToValueAtTime(0.19, start + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.011, start + step * 0.95);
      }
      gain.gain.exponentialRampToValueAtTime(SILENT, end);
      for (const each of [body, knock]) {
        each.start(at);
        each.stop(end);
      }
    }
  },
  {
    id: "c",
    name: "C · Chip, filtered",
    about:
      "Closest to now: the thin pulse wave in two voices, through a softly ringing filter, jumping between the measured random pitches with a short envelope on each, and an echo.",
    play(kit, time) {
      const { context, at } = kit;
      const end = at + time + 0.05;
      const gain = context.createGain();
      gain.gain.value = SILENT;
      gain.connect(space(kit, end, 0.09, 0.32, 0.35));
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.Q.value = 3;
      filter.connect(panned(kit, gain, Math.random() * 1.2 - 0.6));
      const oscillators = pair(kit, filter, pulse(context), 7, at, end);
      for (const { moment, step } of hops(time, 0.004, 0.026)) {
        const start = at + moment;
        const pitch = BALL.low + (BALL.high - BALL.low) * Math.random();
        for (const oscillator of oscillators) oscillator.frequency.setValueAtTime(pitch, start);
        filter.frequency.setValueAtTime(Math.min(8000, pitch * 3), start);
        gain.gain.setValueAtTime(0.03, start);
        gain.gain.linearRampToValueAtTime(0.1, start + 0.001);
        gain.gain.exponentialRampToValueAtTime(0.03, start + step * 0.9);
      }
      gain.gain.exponentialRampToValueAtTime(SILENT, at + time + 0.04);
    }
  },
  {
    id: "d",
    name: "D · Bubbles",
    about:
      "Each hop a bloop that bends up by half again, as a bubble does, at random pitches from 200 to 1,600 Hz, slower at the end; with an echo.",
    play(kit, time) {
      const { context, at } = kit;
      const end = at + time + 0.1;
      const oscillator = context.createOscillator();
      oscillator.type = "sine";
      const gain = context.createGain();
      gain.gain.value = SILENT;
      oscillator.connect(gain).connect(panned(kit, space(kit, end, 0.06, 0.25, 0.3), Math.random() * 1.2 - 0.6));
      for (const { moment, step } of hops(time, 0.015, 0.045)) {
        const start = at + moment;
        const pitch = 200 * 8 ** Math.random();
        oscillator.frequency.setValueAtTime(pitch, start);
        oscillator.frequency.exponentialRampToValueAtTime(pitch * 1.5, start + step * 0.8);
        gain.gain.setValueAtTime(SILENT, start);
        gain.gain.linearRampToValueAtTime(0.14, start + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.005, start + step * 0.9);
      }
      gain.gain.exponentialRampToValueAtTime(SILENT, end);
      oscillator.start(at);
      oscillator.stop(end);
    }
  }
];
