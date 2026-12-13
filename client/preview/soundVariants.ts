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
export type BangVariant = Variant<(kit: SoundKit, radius: number, time: number) => boolean | void>;
export type ChirpVariant = Variant<(kit: SoundKit, time: number, sweeps: number) => void>;
export type BallVariant = Variant<(kit: SoundKit, time: number) => void>;

/** The current explosion, its body and its tail: a rumble over a sinking sine. */
function explosionNow(kit: SoundKit, radius: number) {
  const size = explosionSize(radius);
  const time = 0.35 + 0.9 * size;
  rumble(kit, kit.out, 1400 - 700 * size, 80, kit.at, time, 0.9);
  tone(kit, kit.out, "sine", 110 - 50 * size, 30, kit.at, time * 0.8, 0.8);
}

/** A number near 1, different each time: no two explosions in a chain are quite alike. Only the sound uses it. */
const vary = (by: number) => 1 + (Math.random() * 2 - 1) * by;

/**
 * The sound of the open air: a synthesised impulse response of a field with hills around it. A few early echoes
 * off the ground and the nearest slopes, then a long, thin tail that grows duller as it goes, as the air takes the
 * high pitches first. Made once for each context, in two channels that differ, so that it is wide.
 */
const outdoorBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();
function outdoorResponse(context: BaseAudioContext) {
  let buffer = outdoorBuffers.get(context);
  if (!buffer) {
    const rate = context.sampleRate;
    const length = Math.round(rate * 2.2);
    buffer = context.createBuffer(2, length, rate);
    for (let channel = 0; channel < 2; channel++) {
      const samples = buffer.getChannelData(channel);
      let dull = 0;
      for (let i = 0; i < length; i++) {
        const t = i / rate;
        // The tail: noise dying away over about two seconds, swelling a little at first as the echoes come back
        const loud = Math.exp(-t / 0.45) * Math.min(1, t / 0.04);
        // The air dulls it more and more: a one-pole filter whose cut-off falls with time
        const pole = Math.min(0.995, 0.2 + t * 0.6);
        dull = dull * pole + (Math.random() * 2 - 1) * (1 - pole);
        samples[i] = dull * loud * 2.5;
      }
      // The echoes off the slopes: a few distinct clusters, later and softer, at other times in each ear
      for (const [time, loud] of [
        [0.09, 0.5],
        [0.23, 0.35],
        [0.41, 0.25],
        [0.7, 0.15]
      ]) {
        const start = Math.round(time * (channel ? 1.12 : 0.93) * rate);
        for (let i = 0; i < rate * 0.03 && start + i < length; i++)
          samples[start + i] += (Math.random() * 2 - 1) * loud * Math.exp(-i / (rate * 0.008));
      }
    }
    // As loud as what goes in: the energy of the response is one
    let energy = 0;
    for (let channel = 0; channel < 2; channel++)
      for (const sample of buffer.getChannelData(channel)) energy += sample * sample;
    const scale = 1 / Math.sqrt(energy / 2);
    for (let channel = 0; channel < 2; channel++) {
      const samples = buffer.getChannelData(channel);
      for (let i = 0; i < length; i++) samples[i] *= scale;
    }
    outdoorBuffers.set(context, buffer);
  }
  return buffer;
}

/**
 * Where a sound is sent to be heard outdoors: one convolver for each context, shared by all the explosions, so that
 * an explosion costs only a filter and a gain to send into it. The farther (0 to 1), the duller and the more of it
 * is the echo: a large explosion is heard as from farther away.
 */
const outdoors = new WeakMap<BaseAudioContext, ConvolverNode>();
function outdoor(kit: SoundKit, far: number, wet: number) {
  const { context } = kit;
  let convolver = outdoors.get(context);
  if (!convolver) {
    convolver = context.createConvolver();
    convolver.normalize = false;
    convolver.buffer = outdoorResponse(context);
    convolver.connect(kit.out);
    outdoors.set(context, convolver);
  }
  const dull = context.createBiquadFilter();
  dull.type = "lowpass";
  dull.frequency.value = 6000 - 4500 * far;
  const send = context.createGain();
  send.gain.value = wet * (0.5 + 0.5 * far);
  dull.connect(send).connect(convolver);
  return dull;
}

/** A gain that rises to a peak in `attack` and dies away over `decay`. */
function swell(kit: SoundKit, at: number, attack: number, peak: number, decay: number) {
  const gain = kit.context.createGain();
  gain.gain.setValueAtTime(SILENT, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + attack);
  gain.gain.exponentialRampToValueAtTime(SILENT, at + attack + decay);
  return gain;
}

/** Noise through a filter that moves, into a swell. */
function band(
  kit: SoundKit,
  to: AudioNode,
  type: BiquadFilterType,
  from: number,
  end: number,
  at: number,
  attack: number,
  decay: number,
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
  filter.frequency.exponentialRampToValueAtTime(end, at + attack + decay);
  source
    .connect(filter)
    .connect(swell(kit, at, attack, peak, decay))
    .connect(to);
  source.start(at, Math.random() * 0.5);
  source.stop(at + attack + decay + 0.02);
}

/** Crackle and debris in the tail: short ticks of noise at uneven moments, thinning out, left and right. */
function debris(kit: SoundKit, to: AudioNode, at: number, time: number, count: number, peak: number) {
  const { context } = kit;
  const filter = context.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 1800 * vary(0.2);
  filter.Q.value = 0.9;
  filter.connect(to);
  for (let i = 0; i < count; i++) {
    const start = at + time * (i / count) ** 1.4 + Math.random() * 0.03;
    const source = context.createBufferSource();
    source.buffer = kit.noise;
    const pan = context.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    source
      .connect(
        swell(kit, start, 0.001, peak * (1 - i / count) * (0.4 + 0.6 * Math.random()), 0.008 + Math.random() * 0.025)
      )
      .connect(pan)
      .connect(filter);
    source.start(start, Math.random() * 0.9);
    source.stop(start + 0.05);
  }
}

/** Soft saturation curves, by how hard they drive: made once each. */
const curves = new Map<number, Float32Array<ArrayBuffer>>();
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
  shaper.connect(to);
  return shaper;
}

interface Blast {
  /** From 0 to 1. */
  size: number;
  /** How long the body dies away over, in seconds. */
  decay: number;
  /** How loud, before the shared volume. */
  volume: number;
  /** How deep the body starts, in hertz. */
  low: number;
  /** How many ticks of debris, and how loud. */
  debris: number;
  /** Where the dry sound goes, and the echo of the open air, if any. */
  to: AudioNode;
  air?: AudioNode;
  /** A heavier body, saturated for overtones that small speakers play. */
  heavy?: boolean;
}

/**
 * A realistic explosion: a sharp transient of broadband noise, a dip, then the heavy body (a low sine falling, low
 * noise of 40 to 200 Hz and a band of 100 to 300 Hz that a phone can play) swelling back and dying away slowly,
 * and crackle and debris in the tail. Each a little different in pitch and length.
 */
function blast(kit: SoundKit, shape: Blast) {
  const { at } = kit;
  const { size, volume } = shape;
  const pitch = vary(0.12);
  const decay = shape.decay * vary(0.15);
  const both = kit.context.createGain();
  both.connect(shape.to);
  if (shape.air) both.connect(shape.air);
  // The transient: a few milliseconds of broadband noise, the first edge of the blast wave
  band(kit, both, "highpass", 300, 200, at, 0.0005, 0.012 + 0.01 * size, 1.1 * volume);
  band(kit, both, "lowpass", 5000, 1200, at, 0.0008, 0.04 + 0.03 * size, 0.7 * volume);
  // The body comes back after a dip of some tens of milliseconds, and dies away slowly
  const body = shape.heavy ? saturate(kit, both, 2.5) : both;
  const back = 0.025 + 0.03 * size;
  const sine = kit.context.createOscillator();
  sine.type = "sine";
  sine.frequency.setValueAtTime(shape.low * pitch, at);
  sine.frequency.exponentialRampToValueAtTime(32, at + back + decay);
  sine.connect(swell(kit, at, 0.006, 0.9 * volume, back + decay * 0.6)).connect(body);
  sine.start(at);
  sine.stop(at + back + decay + 0.02);
  band(kit, body, "lowpass", 220 * pitch, 60, at + 0.004, back, decay, 1.3 * volume, 1.2);
  band(kit, both, "bandpass", 200 * pitch, 110, at + 0.004, back, decay * 0.7, 0.9 * volume, 0.8);
  band(kit, both, "lowpass", 1600 - 600 * size, 150, at + 0.004, back * 0.8, decay * 0.5, 0.5 * volume);
  // The crackle and the debris falling back
  if (shape.debris > 0) debris(kit, both, at + 0.08 + 0.1 * size, decay * 1.1, shape.debris, 0.45 * volume);
}

/** The basic explosions that aim for realism, by how far they go: dry, outdoors, or outdoors heavier and farther. */
function realExplosion(kit: SoundKit, radius: number, air: "dry" | "outdoors" | "far") {
  const size = explosionSize(radius);
  const far = air === "far" ? 0.4 + 0.6 * size : 0.15 + 0.5 * size;
  blast(kit, {
    size,
    decay: (0.3 + 0.9 * size) * (air === "far" ? 1.2 : 1),
    volume: (1.2 + 0.3 * size) * (air === "far" ? 0.85 : 1),
    low: 95 - 35 * size,
    debris: Math.round(5 + 10 * size),
    to: kit.out,
    air: air === "dry" ? undefined : outdoor(kit, far, air === "far" ? 0.9 : 0.6),
    heavy: air === "far"
  });
}

export const EXPLOSIONS: ExplodeVariant[] = [
  {
    id: "now",
    name: "Now",
    about: "The current sound: a rumble of noise falling from about 1,400 Hz to 80 Hz over a sine falling to 30 Hz."
  },
  {
    id: "a",
    name: "A · Now + a thump and a crack",
    about:
      "The small step: the current rumble with an attack in front of it, a short sine dropping from 170 to 45 Hz and 30 to 50 ms of bright noise.",
    play(kit, radius) {
      const size = explosionSize(radius);
      tone(kit, kit.out, "sine", 170 - 40 * size, 45, kit.at, 0.08 + 0.08 * size, 1);
      rumble(kit, kit.out, 2200, 1400, kit.at, 0.03 + 0.02 * size, 0.8 + 0.2 * size, 0, "highpass");
      explosionNow(kit, radius);
    }
  },
  {
    id: "b",
    name: "B · Realistic, dry",
    about:
      "A sharp transient of broadband noise, a short dip, then a heavy low body (40 to 200 Hz, and a band at 100 to 300 Hz for phones) that swells back and dies away slowly, with crackle and debris falling in the tail. A little different each time.",
    play: (kit, radius) => realExplosion(kit, radius, "dry")
  },
  {
    id: "c",
    name: "C · Realistic, outdoors",
    about:
      "B in the open air: early echoes off the ground and the slopes and a long tail that grows dull, from a reverb of a synthesised field. The larger the explosion, the duller and the more echo: bigger and farther.",
    play: (kit, radius) => realExplosion(kit, radius, "outdoors")
  },
  {
    id: "d",
    name: "D · Realistic, outdoors, heavier and farther",
    about:
      "C with the body saturated a little (more weight on small speakers), a fifth longer, and heard from farther away: duller and with more of the echo.",
    play: (kit, radius) => realExplosion(kit, radius, "far")
  }
];

/** The current crack of a nuke lowered and softened: from 2,000 Hz down to 400, with a soft edge. */
const dullCrack = (kit: SoundKit) => rumble(kit, kit.out, 2000, 400, kit.at, 0.18, 0.8, 0.006);

/** The realistic detonation of a nuclear weapon: the blast at its largest, from far away, in the open air. */
function detonation(kit: SoundKit, radius: number, decay: number, volume: number) {
  const size = nukeSize(radius);
  blast(kit, {
    size: 1,
    decay,
    volume,
    low: 70 - 15 * size,
    debris: 0,
    to: kit.out,
    air: outdoor(kit, 0.7 + 0.3 * size, 0.9),
    heavy: true
  });
}

export const BANGS: BangVariant[] = [
  {
    id: "now",
    name: "Now",
    about: "The current crack: bright noise falling from 6,000 to 1,200 Hz in 0.12 s, then the growl and the roar."
  },
  {
    id: "a",
    name: "A · The crack lowered and softened, + a low thump",
    about:
      "The small step: the current crack from 2,000 down to 400 Hz instead of 6,000 to 1,200, rising in 6 ms, with a sine thump from 90 to 35 Hz under it. The growl and the roar as now.",
    play(kit, radius) {
      dullCrack(kit);
      tone(kit, kit.out, "sine", 90 - 15 * nukeSize(radius), 35, kit.at, 0.28, 0.9);
    }
  },
  {
    id: "b",
    name: "B · A realistic detonation",
    about:
      "A heavy detonation in place of the crack: a sharp broadband transient, a dip, and a deep, saturated body that swells back and rolls away over about 1.5 s in the open air, dull as from far away. The growl and the roar follow as now.",
    play: (kit, radius) => detonation(kit, radius, 1.2 + 0.4 * nukeSize(radius), 0.85)
  },
  {
    id: "c",
    name: "C · A realistic detonation that replaces the roar",
    about:
      "B with the body lasting as long as the ball is shown, in place of the roar of now: the growl alone stays on top of it.",
    play(kit, radius, time) {
      detonation(kit, radius, time * 1.1, 1);
      return true;
    }
  },
  {
    id: "d",
    name: "D · A realistic detonation, with thunder off the hills",
    about:
      "B, and the boom comes back off the hills around: two or three late, dull rolls of thunder, left and right, under the growl. The roar as now.",
    play(kit, radius) {
      const size = nukeSize(radius);
      detonation(kit, radius, 1.2 + 0.4 * size, 0.8);
      const air = outdoor(kit, 1, 0.6);
      for (const [delay, pan, loud] of [
        [0.45, -0.6, 0.55],
        [0.8, 0.6, 0.4],
        [1.3, -0.2, 0.3]
      ]) {
        const side = kit.context.createStereoPanner();
        side.pan.value = pan;
        side.connect(kit.out);
        side.connect(air);
        band(kit, side, "lowpass", 400 * vary(0.1), 60, kit.at + delay * vary(0.1), 0.06, 0.9 + 0.4 * size, loud, 1);
      }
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
