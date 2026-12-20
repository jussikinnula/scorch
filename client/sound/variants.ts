import { EXPLOSION_LEVEL, Pitch, SoundTrial, TrialKit, voice, Voice } from "./effects";

/**
 * The third trial of the sounds of issue 236, for the hidden page #/sounds: other sounds for an explosion, the bang of
 * a nuclear weapon and the tones of a Funky Bomb, to choose from. Each is made when the sound of now would be, for as
 * long, so nothing in the game is timed otherwise. They go other ways than those already tried and not chosen (PRs
 * 239 and 298): no realistic explosions, no outdoor echo, no thump, crunch or debris added to the sound of now, and
 * for the Funky Bomb no softened, rounder or detuned square, no marimba, slide whistle or bubbles. All are our own:
 * none of them is measured from the original. Once one of each is chosen, the chosen ones go into effects.ts and this
 * file goes.
 */

export type TrialGroup = "explosion" | "nuke" | "funky";

export interface Variant {
  id: string;
  name: string;
  /** What it sounds like, in plain words. */
  about: string;
  sound: SoundTrial;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));
/** How large an explosion is, from 0 for a Baby Missile to 1 for the largest: as explode() has it. */
const sizeOf = (radius: number) => clamp((radius - 10) / 140);
/** A share of a value at random, from 1 - spread to 1 + spread: so that no two in a row are the same. */
const vary = (spread: number) => 1 - spread + 2 * spread * Math.random();

/** A loop of the second of noise of the effects, from anywhere in it. */
function noiseOf(kit: TrialKit, buffer = kit.noise) {
  const source = kit.context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
}

/** A gain that is loud at once and dies away. */
function fading(kit: TrialKit, volume: number, at: number, time: number) {
  const gain = kit.context.createGain();
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + time);
  return gain;
}

/** A tone that slides from one pitch to another and dies away, into a sound. */
function tone(
  kit: TrialKit,
  sound: Voice,
  out: AudioNode,
  type: OscillatorType,
  from: number,
  to: number,
  at: number,
  time: number,
  volume: number
) {
  const oscillator = kit.context.createOscillator();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, at);
  oscillator.frequency.exponentialRampToValueAtTime(to, at + time);
  oscillator.connect(fading(kit, volume, at, time)).connect(out);
  oscillator.start(at);
  oscillator.stop(at + time + 0.02);
  sound.made(oscillator, at + time + 0.02);
}

/** Noise through a filter that slides from one pitch to another, dying away, into a sound. */
function filtered(
  kit: TrialKit,
  sound: Voice,
  out: AudioNode,
  type: BiquadFilterType,
  from: number,
  to: number,
  at: number,
  time: number,
  volume: number,
  q = 0.7
) {
  const source = noiseOf(kit);
  const filter = kit.context.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + time);
  source
    .connect(filter)
    .connect(fading(kit, volume, at, time))
    .connect(out);
  source.start(at, Math.random() * 0.9);
  source.stop(at + time + 0.02);
  sound.made(source, at + time + 0.02);
}

// --- The explosion ---

/** How loud each explosion is, against the level of an explosion of now: set by measuring (see the pull request). */
const ARCADE_LEVEL = 0.22;
const SYNTH_LEVEL = 0.48;
const DRUM_LEVEL = 1.04;

/**
 * The noise of an old game console: a second of it at 16 levels, each value held for an eighth of a millisecond, as
 * if made at 8,000 samples a second. Played slower, it steps lower and grows coarser. One for each audio context.
 */
const steppedNoise = new WeakMap<BaseAudioContext, AudioBuffer>();
function stepped(context: BaseAudioContext) {
  let buffer = steppedNoise.get(context);
  if (!buffer) {
    buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const samples = buffer.getChannelData(0);
    const hold = Math.max(1, Math.round(context.sampleRate / 8000));
    for (let i = 0; i < samples.length; i += hold) {
      const value = (Math.floor(Math.random() * 16) - 7.5) / 7.5;
      samples.fill(value, i, Math.min(samples.length, i + hold));
    }
    steppedNoise.set(context, buffer);
  }
  return buffer;
}

const arcade: SoundTrial = {
  explode(kit, radius) {
    const { context, now } = kit;
    const size = sizeOf(radius);
    const time = (0.4 + 0.9 * size) * vary(0.15);
    const sound = voice(context, kit.out, EXPLOSION_LEVEL * ARCADE_LEVEL, false);
    const smooth = context.createBiquadFilter();
    smooth.type = "lowpass";
    smooth.frequency.value = 7000;
    smooth.connect(sound.input);
    sound.keep(smooth);
    // The crunch: the console's noise, played slower and slower, so that it falls and grows coarse
    const source = noiseOf(kit, stepped(context));
    const rate = vary(0.25);
    source.playbackRate.setValueAtTime(rate, now);
    source.playbackRate.exponentialRampToValueAtTime(rate * (0.22 - 0.08 * size), now + time);
    source.connect(fading(kit, 1, now, time)).connect(smooth);
    source.start(now, Math.random() * 0.9);
    source.stop(now + time + 0.02);
    sound.made(source, now + time + 0.02);
    // The kick of the bass channel of such a console: a triangle wave that drops
    tone(kit, sound, smooth, "triangle", 130 - 40 * size, 38, now, 0.2 + 0.25 * size, 0.9);
    sound.done();
  }
};

const synth: SoundTrial = {
  explode(kit, radius) {
    const { context, now } = kit;
    const size = sizeOf(radius);
    const time = (0.45 + 1 * size) * vary(0.15);
    const sound = voice(context, kit.out, EXPLOSION_LEVEL * SYNTH_LEVEL, false);
    // Noise through a filter that rings at its edge as it closes: the edge sweeps down and is heard as a falling tone
    filtered(
      kit,
      sound,
      sound.input,
      "lowpass",
      (2400 - 900 * size) * vary(0.25),
      45,
      now,
      time,
      1,
      5 + 3 * Math.random()
    );
    sound.done();
  }
};

/** The modes of a drum skin: how much higher than the lowest each is, how loud, and how long it rings, as a share. */
const DRUM_MODES: readonly (readonly [number, number, number])[] = [
  [1, 1, 1],
  [1.59, 0.55, 0.6],
  [2.14, 0.35, 0.45],
  [2.65, 0.25, 0.3]
];

const drum: SoundTrial = {
  explode(kit, radius) {
    const { context, now } = kit;
    const size = sizeOf(radius);
    const pitch = (95 - 40 * size) * vary(0.08);
    const time = 0.6 + 1.2 * size;
    // A deeper drum is louder, so that a large one is heard as large through the softness of the ear for low tones
    const sound = voice(context, kit.out, EXPLOSION_LEVEL * DRUM_LEVEL * (1 + size), false);
    // The skin rings a little high as it is struck, and settles
    for (const [ratio, loud, long] of DRUM_MODES) {
      const oscillator = context.createOscillator();
      oscillator.frequency.setValueAtTime(pitch * ratio * 1.12, now);
      oscillator.frequency.exponentialRampToValueAtTime(pitch * ratio, now + 0.06);
      oscillator.connect(fading(kit, loud, now, time * long)).connect(sound.input);
      oscillator.start(now);
      oscillator.stop(now + time * long + 0.02);
      sound.made(oscillator, now + time * long + 0.02);
    }
    // The slap of the stick on the skin, and the air that the drum pushes
    filtered(kit, sound, sound.input, "bandpass", 1400, 900, now, 0.04, 0.6, 0.8);
    filtered(kit, sound, sound.input, "lowpass", 380, 120, now, 0.25 + 0.3 * size, 0.5);
    sound.done();
  }
};

// --- The bang of a nuclear weapon ---

/** The bang of a nuclear weapon: tried at the level of the crack of now, against the growl and the roar after it. */
const RING_LEVEL = 0.05;

const ringing: SoundTrial = {
  nukeBang(kit, sound, size, time) {
    const { context, now } = kit;
    // A deep boom with the flash
    tone(kit, sound, sound.input, "sine", 75 - 20 * size, 26, now, 0.9 + 0.5 * size, 1);
    filtered(kit, sound, sound.input, "lowpass", 320, 60, now, 0.8 + 0.4 * size, 0.9);
    // The ears ring: a thin high tone that comes at once and fades slowly
    const ring = context.createOscillator();
    ring.frequency.value = 3400;
    const gain = context.createGain();
    const fade = 0.4 + Math.min(time, 2.5) * 0.6;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(RING_LEVEL, now + 0.08);
    gain.gain.setValueAtTime(RING_LEVEL, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + fade);
    ring.connect(gain).connect(sound.input);
    ring.start(now);
    ring.stop(now + fade + 0.02);
    sound.made(ring, now + fade + 0.02);
    // The growl and the roar come in muffled, as through deafened ears, and clear up
    const ears = context.createBiquadFilter();
    ears.type = "lowpass";
    ears.frequency.setValueAtTime(220, now);
    ears.frequency.exponentialRampToValueAtTime(16000, now + Math.min(1.2, time * 0.7));
    ears.connect(sound.input);
    sound.keep(ears);
    return ears;
  }
};

const speaker: SoundTrial = {
  nukeBang(kit, sound, size) {
    const { context, now } = kit;
    // The square wave of the growl, tumbling down from the middle to its low pitches in quick, uneven jumps
    const fall = 0.4 + 0.2 * size;
    const oscillator = context.createOscillator();
    oscillator.type = "square";
    for (let moment = 0; moment < fall; moment += 0.012 + Math.random() * 0.013) {
      const down = Math.pow(moment / fall, 0.6);
      oscillator.frequency.setValueAtTime((320 - 270 * down) * (0.7 + 0.6 * Math.random()), now + moment);
    }
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2400, now);
    // It ends as dull as the growl is
    filter.frequency.exponentialRampToValueAtTime(420, now + fall);
    const end = fall + 0.15;
    oscillator
      .connect(filter)
      .connect(fading(kit, 0.65, now, end))
      .connect(sound.input);
    oscillator.start(now);
    oscillator.stop(now + end + 0.02);
    sound.made(oscillator, now + end + 0.02);
    // A low square under it, for weight
    tone(kit, sound, sound.input, "square", 55 - 10 * size, 30, now, 0.5, 0.25);
  }
};

/** The curve of a hard clip: what is louder than a third is cut flat, so that it buzzes. One for each audio context. */
const clipCurves = new WeakMap<BaseAudioContext, Float32Array<ArrayBuffer>>();
function clipCurve(context: BaseAudioContext) {
  let curve = clipCurves.get(context);
  if (!curve) {
    curve = new Float32Array(1025);
    for (let i = 0; i < curve.length; i++) curve[i] = Math.max(-1, Math.min(1, (i / 512 - 1) * 3));
    clipCurves.set(context, curve);
  }
  return curve;
}

const overload: SoundTrial = {
  nukeBang(kit, sound, size) {
    const { context, now } = kit;
    // A deep boom, far too loud for the microphone: driven into a hard clip, it rasps and buzzes
    const drive = context.createGain();
    drive.gain.value = 4;
    const shaper = context.createWaveShaper();
    shaper.curve = clipCurve(context);
    const time = 1.2 + 0.4 * size;
    const after = context.createGain();
    after.gain.setValueAtTime(0.42, now);
    after.gain.setValueAtTime(0.42, now + 0.3);
    after.gain.exponentialRampToValueAtTime(0.001, now + time);
    drive.connect(shaper).connect(after).connect(sound.input);
    sound.keep(drive);
    sound.keep(shaper);
    sound.keep(after);
    tone(kit, sound, drive, "sine", 85 - 15 * size, 28, now, time, 1);
    filtered(kit, sound, drive, "lowpass", 900, 90, now, time * 0.8, 1);
  }
};

const braam: SoundTrial = {
  nukeBang(kit, sound, size) {
    const { context, now } = kit;
    // A low blare of brass, as in a film: three sawtooth waves a little apart, through a filter that opens wide at
    // once and closes slowly, sagging in pitch
    const pitch = 55 - 10 * size;
    const time = 1.6 + 0.5 * size;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 2;
    filter.frequency.setValueAtTime(120, now);
    filter.frequency.exponentialRampToValueAtTime(1600, now + 0.05);
    filter.frequency.exponentialRampToValueAtTime(180, now + time * 0.85);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.012);
    gain.gain.setValueAtTime(0.32, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + time);
    filter.connect(gain).connect(sound.input);
    sound.keep(filter);
    sound.keep(gain);
    for (const apart of [1, 1.007, 0.993]) {
      const oscillator = context.createOscillator();
      oscillator.type = "sawtooth";
      oscillator.frequency.setValueAtTime(pitch * apart, now);
      oscillator.frequency.exponentialRampToValueAtTime(pitch * apart * 0.94, now + time);
      oscillator.connect(filter);
      oscillator.start(now);
      oscillator.stop(now + time + 0.02);
      sound.made(oscillator, now + time + 0.02);
    }
    // The blow itself, low
    filtered(kit, sound, sound.input, "lowpass", 400, 60, now, 0.35, 0.7);
  }
};

// --- The Funky Bomb ---

/**
 * How loud the tones of a Funky Bomb are: as the square wave of now (0.09), or as measured to be as loud as it, the
 * chirp of a bomb and a ball each.
 */
const SQUARE_LEVEL = 0.09;
const WAH_LEVEL = { chirp: 0.14, ball: 0.22 };
const TALK_LEVEL = { chirp: 0.5, ball: 0.7 };

/** The pitch of a path at a moment: it slides from one pitch to the next as the square wave of now does. */
export function pitchAt(path: readonly Pitch[], moment: number) {
  for (let i = 1; i < path.length; i++) {
    const [from, to] = [path[i - 1], path[i]];
    if (moment <= to.at) {
      const part = to.at > from.at ? (moment - from.at) / (to.at - from.at) : 1;
      return from.pitch * Math.pow(to.pitch / from.pitch, clamp(part));
    }
  }
  return path[path.length - 1].pitch;
}

/** The notes of a major pentatonic scale on C, in hertz, from below the lowest pitch of a ball to the top of hearing. */
const SCALE: readonly number[] = (() => {
  const notes: number[] = [];
  for (let note = 36; note <= 136; note++) {
    if ([0, 2, 4, 7, 9].includes(note % 12)) notes.push(440 * Math.pow(2, (note - 69) / 12));
  }
  return notes;
})();

/** The note of the scale nearest to a pitch, as the ear hears near. */
export function onScale(pitch: number) {
  let best = SCALE[0];
  for (const note of SCALE) if (Math.abs(Math.log(note / pitch)) < Math.abs(Math.log(best / pitch))) best = note;
  return best;
}

/** A square wave, as now, that ends as the one of now does. */
function square(kit: TrialKit, time: number, set: (frequency: AudioParam) => void) {
  const { context, now } = kit;
  const oscillator = context.createOscillator();
  oscillator.type = "square";
  set(oscillator.frequency);
  const gain = context.createGain();
  gain.gain.setValueAtTime(SQUARE_LEVEL, now);
  gain.gain.setValueAtTime(SQUARE_LEVEL, now + time);
  gain.gain.linearRampToValueAtTime(0, now + time + 0.005);
  oscillator.connect(gain).connect(kit.out);
  oscillator.start(now);
  oscillator.stop(now + time + 0.02);
}

/** How often a chirp on the scale steps to the next note, in seconds. */
const SCALE_STEP = 0.022;

const scale: SoundTrial = {
  chirp(kit, path, time) {
    square(kit, time, (frequency) => {
      for (let moment = 0; moment < time; moment += SCALE_STEP) {
        frequency.setValueAtTime(onScale(pitchAt(path, moment)), kit.now + moment);
      }
    });
  },
  funkyBall(kit, hops, time) {
    square(kit, time, (frequency) => {
      for (const { pitch, at } of hops) frequency.setValueAtTime(onScale(pitch), kit.now + at);
    });
  }
};

/**
 * A sawtooth wave through a filter that rings, whose edge a slow wave moves up and down by more than an octave each
 * way: the wah-wah of a funk guitar. How fast it wobbles goes from the first rate to the second.
 */
function wahWah(
  kit: TrialKit,
  level: number,
  time: number,
  rate: [number, number],
  set: (oscillator: OscillatorNode, filter: BiquadFilterNode) => void
) {
  const { context, now } = kit;
  const sound = voice(context, kit.out, level, false);
  const oscillator = context.createOscillator();
  oscillator.type = "sawtooth";
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = 7;
  set(oscillator, filter);
  const wobble = context.createOscillator();
  wobble.frequency.setValueAtTime(rate[0], now);
  wobble.frequency.linearRampToValueAtTime(rate[1], now + time);
  const depth = context.createGain();
  depth.gain.value = 1500;
  wobble.connect(depth).connect(filter.detune);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(1, now + 0.005);
  gain.gain.setValueAtTime(1, now + time);
  gain.gain.linearRampToValueAtTime(0, now + time + 0.01);
  oscillator.connect(filter).connect(gain).connect(sound.input);
  sound.keep(depth);
  for (const each of [oscillator, wobble]) {
    each.start(now);
    each.stop(now + time + 0.02);
  }
  sound.made(oscillator, now + time + 0.02);
  sound.done();
}

const wah: SoundTrial = {
  chirp(kit, path, time) {
    wahWah(kit, WAH_LEVEL.chirp, time, [9, 9], (oscillator, filter) => {
      const [first, ...rest] = path;
      oscillator.frequency.setValueAtTime(first.pitch, kit.now + first.at);
      filter.frequency.setValueAtTime(first.pitch * 1.5, kit.now + first.at);
      for (const { pitch, at } of rest) {
        oscillator.frequency.exponentialRampToValueAtTime(pitch, kit.now + at);
        filter.frequency.exponentialRampToValueAtTime(Math.min(pitch * 1.5, 20000), kit.now + at);
      }
    });
  },
  funkyBall(kit, hops, time) {
    // The wah slows down as the hops do
    wahWah(kit, WAH_LEVEL.ball, time, [7, 3.5], (oscillator, filter) => {
      filter.frequency.value = 900;
      for (const { pitch, at } of hops) oscillator.frequency.setValueAtTime(pitch, kit.now + at);
    });
  }
};

/** The three lowest resonances of a voice for some vowels, in hertz: as an adult says them, roughly. */
const VOWELS: Record<"a" | "e" | "i" | "o" | "u", readonly [number, number, number]> = {
  a: [730, 1090, 2440],
  e: [530, 1840, 2480],
  i: [270, 2290, 3010],
  o: [570, 840, 2410],
  u: [300, 870, 2240]
};
type Vowel = keyof typeof VOWELS;
/** How loud each resonance of a vowel is. */
const FORMANT_LOUD = [1, 0.5, 0.3] as const;
/** How much lower a chirp is sung than the chirp of now: three octaves, so that a voice can sing it. */
const SUNG_LOWER = 8;

/** A sawtooth wave through the resonances of a voice, which glide from vowel to vowel: a talk box. */
function talkBox(
  kit: TrialKit,
  level: number,
  time: number,
  set: (oscillator: OscillatorNode, formants: BiquadFilterNode[]) => void
) {
  const { context, now } = kit;
  const sound = voice(context, kit.out, level, false);
  const oscillator = context.createOscillator();
  oscillator.type = "sawtooth";
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(1, now + 0.008);
  gain.gain.setValueAtTime(1, now + time);
  gain.gain.linearRampToValueAtTime(0, now + time + 0.01);
  gain.connect(sound.input);
  sound.keep(gain);
  const formants = FORMANT_LOUD.map((loud) => {
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 9;
    const level = context.createGain();
    level.gain.value = loud;
    oscillator.connect(filter).connect(level).connect(gain);
    sound.keep(filter);
    sound.keep(level);
    return filter;
  });
  set(oscillator, formants);
  oscillator.start(now);
  oscillator.stop(now + time + 0.02);
  sound.made(oscillator, now + time + 0.02);
  sound.done();
}

/** Glides the resonances to a vowel. */
function say(formants: BiquadFilterNode[], vowel: Vowel, at: number, glide: number) {
  formants.forEach((filter, index) => filter.frequency.setTargetAtTime(VOWELS[vowel][index], at, glide));
}

const talk: SoundTrial = {
  chirp(kit, path, time) {
    talkBox(kit, TALK_LEVEL.chirp, time, (oscillator, formants) => {
      const [first, ...rest] = path;
      oscillator.frequency.setValueAtTime(first.pitch / SUNG_LOWER, kit.now + first.at);
      formants.forEach((filter, index) => filter.frequency.setValueAtTime(VOWELS.u[index], kit.now));
      let before = first;
      for (const each of rest) {
        oscillator.frequency.exponentialRampToValueAtTime(each.pitch / SUNG_LOWER, kit.now + each.at);
        // Up is "ee", down is "oo": wheee-ooo
        say(formants, each.pitch > before.pitch ? "i" : "u", kit.now + before.at, (each.at - before.at) / 3);
        before = each;
      }
    });
  },
  funkyBall(kit, hops, time) {
    const names = Object.keys(VOWELS) as Vowel[];
    talkBox(kit, TALK_LEVEL.ball, time, (oscillator, formants) => {
      for (const { pitch, at } of hops) oscillator.frequency.setValueAtTime(pitch, kit.now + at);
      // Another vowel every so often, slower at the end, as the hops are
      let vowel: Vowel = "a";
      formants.forEach((filter, index) => filter.frequency.setValueAtTime(VOWELS.a[index], kit.now));
      for (let moment = 0.05; moment < time; moment += 0.05 + 0.08 * (moment / time)) {
        const others = names.filter((name) => name !== vowel);
        vowel = others[Math.floor(Math.random() * others.length)];
        say(formants, vowel, kit.now + moment, 0.012);
      }
    });
  }
};

/** The sound of now, which the trial leaves alone. */
const NOW: Variant = { id: "now", name: "0 · Now", about: "", sound: {} };

/** The variants of each sound, "0 · Now" first. */
export const VARIANTS: Record<TrialGroup, readonly Variant[]> = {
  explosion: [
    {
      ...NOW,
      about:
        "As in the game: a short crack, a bright body of noise and a dull rumble over a deep tone, each one a little brighter or duller, shorter or longer than the one before (issue 304)."
    },
    {
      id: "arcade",
      name: "A · Arcade",
      about:
        "The explosion of an old game console: coarse, stepped noise that falls in pitch and grows grainier as it dies away, over the short drop of a triangle-wave kick. Retro on purpose, to go with the pixels. Larger is longer and lower; each starts at a pitch of its own.",
      sound: arcade
    },
    {
      id: "synth",
      name: "B · Analog synth",
      about:
        "The explosion of an old analog synthesizer: one wash of noise through a filter that rings at its edge while it closes, so a falling 'pyeeow-whoom' tone is heard in the blast. Smooth, no crack. Each rings a little differently and starts at its own height.",
      sound: synth
    },
    {
      id: "drum",
      name: "C · Big drum",
      about:
        "A hit on a big drum, as a taiko: a short slap of the stick, then the tuned, booming ring of the skin, with a puff of air. Musical rather than noisy. Larger is deeper and rings longer; the tuning moves a little from one to the next.",
      sound: drum
    }
  ],
  nuke: [
    {
      ...NOW,
      about:
        "As in the game: a short, bright crack (noise above 3,000 Hz, 0.12 s), then the growl of the square wave and the deep roar."
    },
    {
      id: "ringing",
      name: "A · Boom, ringing ears",
      about:
        "A deep, round boom with the flash, and the ears ring: a thin high tone that fades slowly. The growl and the roar come in muffled, as through deafened ears, and clear up over about a second. On small speakers the boom is felt little; the ringing and the opening up carry it.",
      sound: ringing
    },
    {
      id: "speaker",
      name: "B · In the voice of the growl",
      about:
        "The bang is made of the same square wave as the growl: it tumbles in quick, uneven jumps from the middle down to the growl's low pitches in about half a second, dulling as it falls, so bang and growl are one sound, after the PC speaker. A low square under it gives weight; it is heard on phones too.",
      sound: speaker
    },
    {
      id: "overload",
      name: "C · Overloaded microphone",
      about:
        "A deep boom so loud that the microphone gives up: hard-clipped, it rasps and buzzes for a moment, as in old film of a test, then sinks into the growl and the roar. Harsh where the others are round; the buzz is what small speakers play.",
      sound: overload
    },
    {
      id: "braam",
      name: "D · Braam",
      about:
        "The blare of a film trailer: a low brass chord that blasts open with the flash and closes slowly over about a second and a half, sagging in pitch, with a low thump under it. Big and dramatic, and less of a noise than the others.",
      sound: braam
    }
  ],
  funky: [
    {
      ...NOW,
      about:
        "As in the game: the bombs chirp on a square wave from 1,500 Hz to the edge of hearing and back, and the balls jump between random pitches from 150 to 3,000 Hz, with a soft thump and a puff under them."
    },
    {
      id: "scale",
      name: "A · On a scale",
      about:
        "The square wave of now, but every pitch is put on the nearest note of a pentatonic scale: the chirps run up and down the scale in little steps, and the balls play random tunes instead of random noise. Same speed, same range, still the PC speaker.",
      sound: scale
    },
    {
      id: "wah",
      name: "B · Wah-wah",
      about:
        "A funk guitar's wah pedal on a sawtooth wave: the same pitches as now, but a ringing filter opens and closes a few times a second, 'wow-wow'. On the balls it slows down as the hops do. Warmer and rounder than the square.",
      sound: wah
    },
    {
      id: "talk",
      name: "C · Talk box",
      about:
        "The tones sing through the vowels of a voice, as a talk box does: each bomb goes 'wheee-ooo' as it rises and falls, three octaves lower than now so a voice can sing it, and the balls babble from vowel to vowel on their random pitches, slower at the end.",
      sound: talk
    }
  ]
};

/** The sounds of a choice of one variant of each group, for the effects. Null when all are as now. */
export function trialOf(chosen: Record<TrialGroup, string>): SoundTrial | null {
  const sound: SoundTrial = {};
  for (const group of Object.keys(VARIANTS) as TrialGroup[]) {
    const found = VARIANTS[group].find((variant) => variant.id === chosen[group]);
    Object.assign(sound, found?.sound);
  }
  return Object.keys(sound).length > 0 ? sound : null;
}
