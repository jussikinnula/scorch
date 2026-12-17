/**
 * The trial of what is heard of a tank that lightning has struck (issue 377, the hidden page #/electric): electricity
 * that runs out of it, after the crack of the thunder and while it still rolls. All of it is our own, and short: a
 * crackle that went on was found disturbing in the explosions. What is heard is between about 1,200 and 8,000 Hz, which
 * small speakers play too, and above the roll of the thunder.
 */
import { jitter } from "./chance";

export type Crackle = "now" | "arc" | "snaps" | "ladder" | "fizz";

export const CRACKLES: readonly { id: Crackle; name: string; about: string }[] = [
  { id: "now", name: "0 · Now", about: "Only the thunder." },
  {
    id: "arc",
    name: "A · Arc",
    about: "Three zaps of bright noise, each shorter and softer, as the arcs are seen: the kin of a shield that is hit."
  },
  {
    id: "snaps",
    name: "B · Snaps",
    about: "Seven dry snaps that come further and further apart, as sparks that jump one at a time."
  },
  {
    id: "ladder",
    name: "C · Rising arc",
    about: "One arc that climbs: a buzz that rises over half a second and breaks off with a snap."
  },
  {
    id: "fizz",
    name: "D · Fizz",
    about: "The softest: a smooth hiss that sinks and dies away, with no crackle in it."
  }
];

/** How long after the crack of the thunder it begins, in seconds: with the arcs that are seen, and clear of the crack. */
export const CRACKLE_AFTER = 0.13;

/** How loud each is, before the volume of all the effects: all are about as loud to the ear (measured). */
const LEVELS: Record<Exclude<Crackle, "now">, number> = { arc: 0.76, snaps: 1.15, ladder: 0.58, fizz: 0.7 };

/** Noise in a band around a pitch, through a gain that is told how loud it is. */
function hiss(
  context: BaseAudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  at: number,
  time: number,
  pitch: number,
  width: number
) {
  const source = context.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const band = context.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.setValueAtTime(pitch, at);
  band.Q.value = width;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, at);
  source.connect(band).connect(gain).connect(out);
  source.start(at, Math.random() * 0.9);
  source.stop(at + time + 0.02);
  return { band: band.frequency, gain: gain.gain };
}

/** A zap: noise that sparks on and off unevenly and dies away, over a thin buzz. */
function zap(
  context: BaseAudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  at: number,
  time: number,
  pitch: number,
  loud: number
) {
  const { gain } = hiss(context, out, noise, at, time, pitch, 1.4);
  for (let moment = 0; moment < time; moment += 0.004 + Math.random() * 0.011) {
    const on = moment === 0 || Math.random() < 0.62;
    gain.setValueAtTime(on ? loud * (1 - moment / time) : 0, at + moment);
  }
  gain.setValueAtTime(0, at + time);
}

/** A snap: a click of bright noise that rings for a few thousandths of a second. */
function snap(context: BaseAudioContext, out: AudioNode, noise: AudioBuffer, at: number, pitch: number, loud: number) {
  const { gain } = hiss(context, out, noise, at, 0.03, pitch, 2.2);
  gain.setValueAtTime(loud, at);
  gain.exponentialRampToValueAtTime(0.001, at + 0.022);
}

/** A buzz of the current itself, dulled so that only its edge is heard. */
function buzz(
  context: BaseAudioContext,
  out: AudioNode,
  at: number,
  time: number,
  from: number,
  to: number,
  loud: number
) {
  const oscillator = context.createOscillator();
  oscillator.type = "sawtooth";
  oscillator.frequency.setValueAtTime(from, at);
  oscillator.frequency.exponentialRampToValueAtTime(to, at + time);
  const filter = context.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = 700;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(loud, at + 0.02);
  gain.gain.setValueAtTime(loud, at + time * 0.8);
  gain.gain.linearRampToValueAtTime(0, at + time);
  oscillator.connect(filter).connect(gain).connect(out);
  oscillator.start(at);
  oscillator.stop(at + time + 0.02);
}

/** Makes what is heard of a struck tank, from a moment on the clock of the context. */
export function crackleOf(
  sound: Crackle,
  context: BaseAudioContext,
  output: AudioNode,
  noise: AudioBuffer,
  at: number
) {
  if (sound === "now") return;
  const out = context.createGain();
  out.gain.value = LEVELS[sound];
  out.connect(output);
  const pitch = jitter(0.1);
  if (sound === "arc") {
    // As the bursts of the arcs that are seen (arcLevel in components/electric.ts)
    for (const [after, time, loud, high] of [
      [0, 0.24, 0.5, 3400],
      [0.33, 0.13, 0.36, 4100],
      [0.56, 0.08, 0.24, 4700]
    ]) {
      zap(context, out, noise, at + after * jitter(0.06), time * jitter(0.12), high * pitch, loud);
    }
    buzz(context, out, at, 0.22, 130 * pitch, 110 * pitch, 0.07);
  } else if (sound === "snaps") {
    let after = 0;
    for (let i = 0; i < 7; i++) {
      snap(context, out, noise, at + after, (2600 + 2600 * Math.random()) * pitch, 1.5 * (1 - i / 9));
      after += (0.03 + 0.026 * i) * jitter(0.35);
    }
  } else if (sound === "ladder") {
    const time = 0.52 * jitter(0.08);
    buzz(context, out, at, time, 95 * pitch, 240 * pitch, 0.24);
    const { band, gain } = hiss(context, out, noise, at, time, 1500 * pitch, 2.4);
    band.exponentialRampToValueAtTime(6500 * pitch, at + time);
    // It shakes at the pace of the buzz, faster as it climbs
    for (let moment = 0, step = 0; moment < time; step++) {
      gain.setValueAtTime(step % 2 ? 0.12 : 0.5 * (0.5 + (0.5 * moment) / time), at + moment);
      moment += 0.0105 - 0.006 * (moment / time);
    }
    gain.setValueAtTime(0, at + time);
    snap(context, out, noise, at + time, 5200 * pitch, 1.3);
  } else {
    const time = 0.6 * jitter(0.1);
    const { band, gain } = hiss(context, out, noise, at, time, 6800 * pitch, 0.8);
    band.exponentialRampToValueAtTime(1900 * pitch, at + time);
    gain.linearRampToValueAtTime(0.42, at + 0.03);
    gain.exponentialRampToValueAtTime(0.001, at + time);
  }
}
