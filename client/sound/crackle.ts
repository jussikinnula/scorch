/**
 * What is heard of a tank that lightning has struck (issue 377, our own): three zaps of bright noise, each shorter and
 * softer, as its light is seen (arcLevel in components/electric.ts), after the crack of the thunder and while it still
 * rolls. It is short: a crackle that went on was found disturbing in the explosions. It is between about 1,200 and 8,000
 * Hz, which small speakers play too, and above the roll of the thunder.
 */
import { jitter } from "./chance";

/** How long after the crack of the thunder it begins, in seconds: with the arcs that are seen, and clear of the crack. */
export const CRACKLE_AFTER = 0.13;

/** How loud it is, before the volume of all the effects. */
const LEVEL = 0.76;

/** The zaps: how long after the first, in seconds, for how long, how loud, and at what pitch. */
const ZAPS = [
  [0, 0.24, 0.5, 3400],
  [0.33, 0.13, 0.36, 4100],
  [0.56, 0.08, 0.24, 4700]
];

/** A zap: noise in a band around a pitch that sparks on and off unevenly and dies away. */
function zap(
  context: BaseAudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  at: number,
  time: number,
  pitch: number,
  loud: number
) {
  const source = context.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const band = context.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = pitch;
  band.Q.value = 1.4;
  const gain = context.createGain();
  for (let moment = 0; moment < time; moment += 0.004 + Math.random() * 0.011) {
    const on = moment === 0 || Math.random() < 0.62;
    gain.gain.setValueAtTime(on ? loud * (1 - moment / time) : 0, at + moment);
  }
  gain.gain.setValueAtTime(0, at + time);
  source.connect(band).connect(gain).connect(out);
  source.start(at, Math.random() * 0.9);
  source.stop(at + time + 0.02);
}

/** A thin buzz of the current itself, dulled so that only its edge is heard. */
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

/** Makes the crackle of a struck tank, from a moment on the clock of the context. */
export function crackle(context: BaseAudioContext, output: AudioNode, noise: AudioBuffer, at: number) {
  const out = context.createGain();
  out.gain.value = LEVEL;
  out.connect(output);
  const pitch = jitter(0.1);
  for (const [after, time, loud, high] of ZAPS)
    zap(context, out, noise, at + after * jitter(0.06), time * jitter(0.12), high * pitch, loud);
  buzz(context, out, at, 0.22, 130 * pitch, 110 * pitch, 0.07);
}
