import { Effects, SoundTrial } from "../sound/effects";

/**
 * Measures sounds for the hidden page #/sounds (issue 236): renders them with an OfflineAudioContext through the
 * whole way of the effects (their volume and the compressor on the output), as they would be heard in the game, and
 * tells how loud they are, how long, and where their energy is. A measure is no ear: it only shows that a sound is
 * not too loud, too long or too sharp.
 */

const RATE = 48000;

/** Something the effects are told to make, this many seconds after the start. */
export interface Cue {
  at: number;
  make: (effects: Effects) => void;
}

/** Renders cues with a trial of sounds, in two channels; the samples of each. */
export async function render(trial: SoundTrial | null, cues: Cue[], seconds: number) {
  const context = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
  const effects = new Effects(() => context);
  effects.setEnabled(true);
  effects.setTrial(trial);
  for (const cue of [...cues].sort((a, b) => a.at - b.at)) {
    if (cue.at <= 0) cue.make(effects);
    else
      void context.suspend(cue.at).then(() => {
        cue.make(effects);
        void context.resume();
      });
  }
  const buffer = await context.startRendering();
  return [buffer.getChannelData(0), buffer.getChannelData(1)];
}

/** In decibels against full scale. */
const db = (value: number) => (value > 0 ? 20 * Math.log10(value) : -Infinity);

/** A Fourier transform in place, of a length that is a power of two. */
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const angle = (-2 * Math.PI) / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < size / 2; k++) {
        const [cos, sin] = [Math.cos(angle * k), Math.sin(angle * k)];
        const [a, b] = [start + k, start + k + size / 2];
        const tr = re[b] * cos - im[b] * sin;
        const ti = re[b] * sin + im[b] * cos;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
}

/** The bands the energy is told in, in hertz: their upper edges. */
export const BANDS = [
  { name: "sub <80", top: 80 },
  { name: "low 80–300", top: 300 },
  { name: "mid 0.3–1k", top: 1000 },
  { name: "upper 1–4k", top: 4000 },
  { name: "high >4k", top: Infinity }
];

/** The parts of a sound the energy is told for, in seconds from its start. */
export const PARTS = [
  { name: "attack 0–60 ms", from: 0, to: 0.06 },
  { name: "body 60–400 ms", from: 0.06, to: 0.4 },
  { name: "tail 400 ms–", from: 0.4, to: Infinity }
];

/** How much the ear hears of a frequency, as a factor of power: the A-weighting. */
function weighting(hertz: number) {
  const f2 = hertz * hertz;
  const ra =
    (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2));
  return (ra * 10 ** (2 / 20)) ** 2;
}

export interface Measure {
  /** The loudest sample, in dB against full scale. */
  peak: number;
  /** How many samples are at full scale or above: those that clip. */
  clipped: number;
  /** The loudness over 50 ms where it is loudest, in dB: about what the ear takes as how loud. */
  loudest: number;
  /** The same, weighted as the ear hears (A-weighting), over 43 ms: how loud sounds of different pitches are against each other. */
  loudestA: number;
  /** How long it is heard, in seconds: until it stays 60 dB under full scale. */
  length: number;
  /** The centre of the spectrum in the first 60 ms, in hertz: high for a sharp start, low for a dull one. */
  attackCentre: number;
  /** For each part, the share of the energy in each band, in percent. */
  bands: number[][];
}

export function measure(channels: Float32Array[]): Measure {
  const [left, right] = channels;
  const mono = new Float32Array(left.length);
  let peak = 0;
  let clipped = 0;
  for (let i = 0; i < left.length; i++) {
    mono[i] = (left[i] + right[i]) / 2;
    const most = Math.max(Math.abs(left[i]), Math.abs(right[i]));
    peak = Math.max(peak, most);
    if (most >= 1) clipped++;
  }
  // The loudest 50 ms, and the last moment above -60 dB
  const window = Math.round(0.05 * RATE);
  let loudest = 0;
  let last = 0;
  for (let start = 0; start + window <= mono.length; start += window / 2) {
    let sum = 0;
    for (let i = start; i < start + window; i++) sum += mono[i] * mono[i];
    const rms = Math.sqrt(sum / window);
    loudest = Math.max(loudest, rms);
  }
  for (let i = mono.length - 1; i >= 0; i--) {
    if (Math.abs(left[i]) > 0.001 || Math.abs(right[i]) > 0.001) {
      last = i;
      break;
    }
  }
  // The spectrum, in frames of 2048 samples
  const size = 2048;
  const hann = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)));
  const energy = PARTS.map(() => BANDS.map(() => 0));
  let centreSum = 0;
  let centreWeight = 0;
  let loudestA = 0;
  const windowPower = hann.reduce((sum, each) => sum + each * each, 0);
  for (let start = 0; start + size <= mono.length; start += size / 2) {
    const middle = (start + size / 2) / RATE;
    const part = PARTS.findIndex((each) => middle >= each.from && middle < each.to);
    const re = Float64Array.from({ length: size }, (_, i) => mono[start + i] * hann[i]);
    const im = new Float64Array(size);
    fft(re, im);
    let heard = 0;
    for (let k = 1; k < size / 2; k++) {
      const hertz = (k * RATE) / size;
      const power = re[k] * re[k] + im[k] * im[k];
      heard += power * weighting(hertz);
      energy[part][BANDS.findIndex((band) => hertz < band.top)] += power;
      if (part === 0) {
        centreSum += hertz * power;
        centreWeight += power;
      }
    }
    // By Parseval: the mean square of the windowed frame, as the ear weighs it
    loudestA = Math.max(loudestA, Math.sqrt((2 * heard) / size / windowPower));
  }
  return {
    peak: db(peak),
    clipped,
    loudest: db(loudest),
    loudestA: db(loudestA),
    length: last / RATE,
    attackCentre: centreWeight > 0 ? centreSum / centreWeight : 0,
    bands: energy.map((part) => {
      const all = part.reduce((sum, each) => sum + each, 0) || 1;
      return part.map((each) => (100 * each) / all);
    })
  };
}
