/**
 * The trial of the sound of a speech bubble (issue 316, the hidden page #/bubble-sounds): a radio that is heard for a
 * moment, a beep with a little static, each time a bubble appears above a tank. It is the same for every tank. All of
 * it is our own: what the original does when a tank talks was not measured.
 *
 * The static is a smooth, soft hiss with no crackle in it, and everything is between about 700 and 5,000 Hz, which
 * small speakers play too.
 */

export type RadioSound = "now" | "roger" | "opens" | "double" | "blip" | "distant";

export const RADIO_SOUNDS: readonly { id: RadioSound; name: string; about: string }[] = [
  { id: "now", name: "0 · Now", about: "A bubble appears without a sound." },
  {
    id: "roger",
    name: "A · Over",
    about: "One beep, and a short breath of static after it, as when the button of a radio is let go. 0.2 seconds."
  },
  {
    id: "opens",
    name: "B · Channel opens",
    about: "Static swells up first, and a higher beep ends it. 0.25 seconds."
  },
  {
    id: "double",
    name: "C · Two beeps",
    about: "Two beeps, the second one higher, with faint static under both. 0.25 seconds."
  },
  {
    id: "blip",
    name: "D · Blip",
    about: "The shortest: one high blip with a touch of static at the same moment. 0.08 seconds."
  },
  {
    id: "distant",
    name: "E · Far away",
    about: "The longest: a low, thin beep that wavers inside the static, as from far away. 0.4 seconds."
  }
];

interface Beep {
  /** When it starts and how long it is, in seconds. */
  at: number;
  time: number;
  /** In hertz. */
  pitch: number;
  volume: number;
  type?: OscillatorType;
  /** How many times a second its pitch wavers, and by how many hertz either way. */
  waver?: { often: number; by: number };
}

interface Static {
  at: number;
  time: number;
  /** The middle of its band, in hertz, and how narrow it is. */
  pitch: number;
  width: number;
  volume: number;
  /** When it is at its loudest, as a share of its time: early for a breath that dies away, late for one that swells up. */
  peak: number;
}

interface Radio {
  /** How loud all of it is, before the volume of all the effects: all are about as loud to the ear (measured). */
  level: number;
  beeps: readonly Beep[];
  hiss: readonly Static[];
}

const RADIOS: Record<Exclude<RadioSound, "now">, Radio> = {
  roger: {
    level: 0.034,
    beeps: [{ at: 0, time: 0.09, pitch: 1150, volume: 1 }],
    hiss: [{ at: 0.085, time: 0.12, pitch: 2400, width: 0.7, volume: 1.7, peak: 0.1 }]
  },
  opens: {
    level: 0.036,
    beeps: [{ at: 0.18, time: 0.075, pitch: 1750, volume: 1 }],
    hiss: [{ at: 0, time: 0.2, pitch: 2800, width: 0.7, volume: 1.5, peak: 0.8 }]
  },
  double: {
    level: 0.03,
    beeps: [
      { at: 0, time: 0.07, pitch: 920, volume: 1 },
      { at: 0.11, time: 0.1, pitch: 1380, volume: 1 }
    ],
    hiss: [{ at: 0, time: 0.25, pitch: 2400, width: 0.7, volume: 1.1, peak: 0.3 }]
  },
  blip: {
    level: 0.042,
    beeps: [{ at: 0, time: 0.055, pitch: 2200, volume: 1 }],
    hiss: [{ at: 0, time: 0.08, pitch: 3600, width: 0.7, volume: 2, peak: 0.1 }]
  },
  distant: {
    level: 0.042,
    beeps: [{ at: 0.09, time: 0.2, pitch: 740, volume: 0.5, type: "square", waver: { often: 17, by: 14 } }],
    hiss: [{ at: 0, time: 0.4, pitch: 1900, width: 1.1, volume: 1, peak: 0.35 }]
  }
};

/** How long a beep takes to come and to go, in seconds: not a click. */
const EDGE = 0.006;

/**
 * Makes the sound of a bubble.
 *
 * @param share How loud it is, from 0 to 1: less when other bubbles have just been heard.
 */
export function playRadio(
  sound: Exclude<RadioSound, "now">,
  context: BaseAudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  share = 1
) {
  const { level, beeps, hiss } = RADIOS[sound];
  const now = context.currentTime;
  const input = context.createGain();
  input.gain.value = level * share;
  input.connect(out);
  let last: { part: AudioScheduledSourceNode; end: number } | null = null;
  const run = (part: AudioScheduledSourceNode, at: number, time: number, offset?: number) => {
    const end = at + time + 0.02;
    if (offset === undefined) part.start(at);
    else (part as AudioBufferSourceNode).start(at, offset);
    part.stop(end);
    if (!last || end > last.end) last = { part, end };
  };
  for (const { at, time, pitch, volume, type = "sine", waver } of beeps) {
    const start = now + at;
    const beep = context.createOscillator();
    beep.type = type;
    beep.frequency.setValueAtTime(pitch, start);
    if (waver) {
      const wave = context.createOscillator();
      wave.frequency.setValueAtTime(waver.often, start);
      const by = context.createGain();
      by.gain.value = waver.by;
      wave.connect(by).connect(beep.frequency);
      run(wave, start, time);
    }
    // Dulled, so that the overtones of a wave that has them do not sting
    const dull = context.createBiquadFilter();
    dull.type = "lowpass";
    dull.frequency.value = 2600;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + EDGE);
    gain.gain.setValueAtTime(volume, start + time - 2 * EDGE);
    gain.gain.linearRampToValueAtTime(0, start + time);
    beep.connect(dull).connect(gain).connect(input);
    run(beep, start, time);
  }
  for (const { at, time, pitch, width, volume, peak } of hiss) {
    const start = now + at;
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const band = context.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = pitch;
    band.Q.value = width;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + time * peak);
    gain.gain.linearRampToValueAtTime(0, start + time);
    source.connect(band).connect(gain).connect(input);
    // From anywhere in the second of noise, so that no two are the same
    run(source, start, time, Math.random() * 0.9);
  }
  const ended = last as { part: AudioScheduledSourceNode } | null;
  if (ended) ended.part.onended = () => input.disconnect();
}

const KEY = "scorch.trial.bubble";

/** What was chosen on the page, for the game in the same tab. */
export function loadRadio(): RadioSound {
  try {
    const saved = window.sessionStorage.getItem(KEY);
    return RADIO_SOUNDS.find(({ id }) => id === saved)?.id ?? "now";
  } catch {
    return "now";
  }
}

export function saveRadio(sound: RadioSound) {
  try {
    window.sessionStorage.setItem(KEY, sound);
  } catch {
    // Not kept, then: the page still uses it
  }
}

let round = false;
/** The page asks for a round of single player to start at once, in which every tank talks. */
export const startTrialRound = () => {
  round = true;
};
/** Whether such a round was asked for: it is told once. */
export function takeTrialRound() {
  const asked = round;
  round = false;
  return asked;
}
