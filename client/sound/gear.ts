import type { TankType } from "../../shared/protocol";

/**
 * The trial of the sounds of what a tank uses, and of the Funky Bomb (issue 300, the hidden page #/sounds): an engine
 * that drives, a shield that is switched on and one that collapses, a battery, and a Funky Bomb nearer to the original.
 * The "now" of each is as the game is: silence for the engine, the shield that is switched on and the battery.
 *
 * What tells the variants apart is between about 300 and 6,000 Hz, which small speakers play too.
 */

export interface GearChoice {
  engine: "now" | "diesel" | "petrol" | "turbine" | "tracks" | "each";
  up: "now" | "generator" | "bubble" | "arc" | "arcade";
  down: "now" | "generator" | "glass" | "short" | "burst";
  battery: "now" | "charge" | "clamp" | "ratchet" | "arcade";
  funky: "now" | "measured" | "room" | "body" | "half";
}
export type GearSound = keyof GearChoice;

export const NOW: GearChoice = { engine: "now", up: "now", down: "now", battery: "now", funky: "now" };

/** The variants of each sound, in the order of the page. */
export const GEAR_VARIANTS: {
  [Sound in GearSound]: readonly { id: GearChoice[Sound]; name: string; about: string }[];
} = {
  engine: [
    { id: "now", name: "0 · Now", about: "Silent." },
    { id: "diesel", name: "A · Diesel", about: "A heavy, knocking engine that revs up as it sets off." },
    { id: "petrol", name: "B · Petrol engine", about: "A lighter, higher engine that hums, as of an old car." },
    { id: "turbine", name: "C · Turbine", about: "A whine that winds up, with a rush of air: a modern tank." },
    { id: "tracks", name: "D · Tracks", about: "A low engine under the clatter of the tracks." },
    {
      id: "each",
      name: "E · Each tank its own",
      about:
        "The tank has tracks, the heavy tank a deeper engine with tracks, the car a petrol engine, the half-track a petrol engine with tracks, and the hovercraft a fan."
    }
  ],
  up: [
    { id: "now", name: "0 · Now", about: "Silent." },
    { id: "generator", name: "A · Generator", about: "A chord that winds up and opens, and settles into a hum." },
    { id: "bubble", name: "B · Bubble", about: "A soft, round tone that swells up around the tank." },
    { id: "arc", name: "C · Arc", about: "Sparks that catch into a steady buzz: a relative of the zap of a hit." },
    { id: "arcade", name: "D · Arcade", about: "Quick steps up of a square wave, as in an old arcade game." }
  ],
  down: [
    { id: "now", name: "0 · Now", about: "A tone that sinks, with a few sparks." },
    {
      id: "generator",
      name: "A · Generator",
      about: "The chord stutters, winds down and dies: the opposite of A above."
    },
    { id: "glass", name: "B · Glass", about: "It breaks: a crack, and splinters that ring as they fall." },
    { id: "short", name: "C · Short circuit", about: "A bang of sparks that sputters out over a failing buzz." },
    { id: "burst", name: "D · Burst", about: "It bursts as a bubble: a pop, and a round tone that falls away." }
  ],
  battery: [
    { id: "now", name: "0 · Now", about: "Silent." },
    {
      id: "charge",
      name: "A · Charge",
      about: "A hum that fills up, quicker and higher, and a click when it is full."
    },
    { id: "clamp", name: "B · Clamp and chime", about: "A spark as the clamp bites, and two clear notes." },
    { id: "ratchet", name: "C · Repair", about: "A ratchet that turns, and a clank of metal set in place." },
    { id: "arcade", name: "D · Arcade", about: "A run of square notes upwards, as of an extra life." }
  ],
  funky: [
    { id: "now", name: "0 · Now", about: "The jumping tones as measured, with a high whine under them and its echo." },
    {
      id: "measured",
      name: "A · As measured",
      about: "The PC speaker alone: jumping tones with no whine, and chirps that shoot up past what can be heard."
    },
    { id: "room", name: "B · In a room", about: "As A, rounded a little, with a short echo around it." },
    { id: "body", name: "C · With a body", about: "As A, with a soft thump and a puff of air under each ball." },
    { id: "half", name: "D · Half way", about: "As A, with the whine of now far behind it, and without its echo." }
  ]
};

const between = (least: number, most: number) => least + (most - least) * Math.random();

/** A short, finished sound as it is made. All of it is let go when its last part has stopped. */
class Kit {
  readonly out: GainNode;
  private last: { source: AudioScheduledSourceNode; end: number } | null = null;

  constructor(
    readonly context: AudioContext,
    out: AudioNode,
    private readonly noise: AudioBuffer,
    level: number
  ) {
    this.out = context.createGain();
    this.out.gain.value = level;
    this.out.connect(out);
  }

  /** A filter in front of the output, for parts that go through one together. */
  filter(type: BiquadFilterType, from: number, to: number, width: number, at: number, time: number) {
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.Q.value = width;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + time);
    filter.connect(this.out);
    return filter;
  }

  /** The level of a part: up over the attack, held until the hold is over, and down to the end. */
  private level(at: number, time: number, volume: number, attack: number, held: number) {
    const gain = this.context.createGain();
    if (attack > 0) {
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(volume, at + attack);
    } else gain.gain.setValueAtTime(volume, at);
    if (held > attack) gain.gain.setValueAtTime(volume, at + held);
    gain.gain.exponentialRampToValueAtTime(0.001, at + time);
    return gain;
  }

  run(source: AudioScheduledSourceNode, at: number, time: number, offset?: number) {
    const end = at + time + 0.02;
    if (offset === undefined) source.start(at);
    else (source as AudioBufferSourceNode).start(at, offset);
    source.stop(end);
    if (!this.last || end > this.last.end) this.last = { source, end };
  }

  tone(
    type: OscillatorType,
    from: number,
    to: number,
    at: number,
    time: number,
    volume: number,
    { attack = 0, held = 0, into = this.out as AudioNode } = {}
  ) {
    const oscillator = this.context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, at);
    oscillator.frequency.exponentialRampToValueAtTime(to, at + time);
    oscillator.connect(this.level(at, time, volume, attack, held)).connect(into);
    this.run(oscillator, at, time);
    return oscillator;
  }

  hiss(
    type: BiquadFilterType,
    from: number,
    to: number,
    width: number,
    at: number,
    time: number,
    volume: number,
    attack = 0
  ) {
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.Q.value = width;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + time);
    source
      .connect(filter)
      .connect(this.level(at, time, volume, attack, 0))
      .connect(this.out);
    this.run(source, at, time, Math.random() * 0.9);
  }

  /** Sparks: noise in a band that is on and off by chance. How likely a spark is goes from one share to another. */
  sparks(pitch: number, at: number, time: number, volume: number, from: number, to: number) {
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const band = this.context.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = pitch;
    band.Q.value = 1.5;
    const gate = this.context.createGain();
    for (let moment = 0; moment < time; moment += between(0.004, 0.016)) {
      const on = moment === 0 || Math.random() < from + (to - from) * (moment / time);
      gate.gain.setValueAtTime(on ? volume * between(0.5, 1) : 0, at + moment);
    }
    gate.gain.setValueAtTime(0, at + time);
    source.connect(band).connect(gate).connect(this.out);
    this.run(source, at, time, Math.random() * 0.9);
  }

  /** Short echoes of all that is made, each softer: they do not feed back, so they end by themselves. */
  echoes(waits: readonly (readonly [number, number])[], to: AudioNode) {
    for (const [wait, back] of waits) {
      const delay = this.context.createDelay(0.5);
      delay.delayTime.value = wait;
      const gain = this.context.createGain();
      gain.gain.value = back;
      this.out.connect(delay).connect(gain).connect(to);
    }
  }

  done(after = 0) {
    const release = () => this.out.disconnect();
    if (!this.last) return release();
    if (after > 0) {
      // Silence for as long as the echoes go on, so that they are not cut off
      const { end } = this.last;
      const rest = this.context.createOscillator();
      const none = this.context.createGain();
      none.gain.value = 0;
      rest.connect(none).connect(this.out);
      this.run(rest, end, after);
    }
    this.last.source.onended = release;
  }
}

/** How loud each sound is: about as loud as the hits and the collapse of a shield are now (measured). */
export const GEAR_LEVELS = {
  engine: { diesel: 0.27, petrol: 0.23, turbine: 0.23, tracks: 0.21, fan: 0.27, heavy: 0.22, halftrack: 0.22 },
  up: { generator: 0.32, bubble: 0.22, arc: 0.34, arcade: 0.35 },
  down: { generator: 0.32, glass: 0.88, short: 0.5, burst: 0.65 },
  battery: { charge: 0.24, clamp: 0.32, ratchet: 0.53, arcade: 0.33 }
};

/** How much lower a strong shield is than a weak one, as a share of the pitch: from a Mag Deflector (50) to a Super Mag (200). */
export const shieldPitch = (strength: number) => Math.pow(100 / Math.min(200, Math.max(50, strength)), 0.45);

/** A shield is switched on. The stronger it is, the lower. */
export function shieldUp(
  variant: Exclude<GearChoice["up"], "now">,
  context: AudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  strength: number
) {
  const at = context.currentTime;
  const p = shieldPitch(strength);
  const kit = new Kit(context, out, noise, GEAR_LEVELS.up[variant]);
  if (variant === "generator") {
    const open = kit.filter("lowpass", 300, 5200, 2, at, 0.55);
    for (const [share, loud] of [
      [1, 0.2],
      [1.505, 0.15],
      [2.01, 0.13]
    ]) {
      kit.tone("sawtooth", 70 * p * share, 220 * p * share, at, 0.5, loud, { attack: 0.1, held: 0.48, into: open });
      kit.tone("sawtooth", 220 * p * share, 218 * p * share, at + 0.5, 0.5, loud, { held: 0.12, into: open });
    }
    kit.tone("sine", 1320 * p, 1320 * p, at + 0.5, 0.45, 0.12, { attack: 0.02 });
  } else if (variant === "bubble") {
    kit.tone("sine", 180 * p, 620 * p, at, 0.42, 0.4, { attack: 0.12, held: 0.3 });
    kit.tone("triangle", 362 * p, 1245 * p, at + 0.03, 0.42, 0.2, { attack: 0.15, held: 0.3 });
    kit.tone("sine", 930 * p, 940 * p, at + 0.36, 0.5, 0.22, { attack: 0.05 });
    kit.tone("sine", 1396 * p, 1390 * p, at + 0.4, 0.5, 0.12, { attack: 0.05 });
    kit.hiss("bandpass", 600 * p, 2600 * p, 1.5, at, 0.5, 0.18, 0.2);
  } else if (variant === "arc") {
    kit.sparks(2600 * p, at, 0.35, 0.45, 0.15, 0.95);
    const dull = kit.filter("lowpass", 900, 2600, 1, at, 0.4);
    kit.tone("sawtooth", 100 * p, 160 * p, at, 0.4, 0.2, { attack: 0.3, into: dull });
    kit.tone("sawtooth", 160 * p, 160 * p, at + 0.33, 0.5, 0.3, { held: 0.15, into: dull });
    kit.tone("sawtooth", 161.5 * p, 161.5 * p, at + 0.33, 0.5, 0.3, { held: 0.15, into: dull });
    kit.hiss("highpass", 3000, 3000, 0.7, at + 0.33, 0.04, 0.5);
  } else {
    [1, 1.26, 1.5, 2, 2.52, 3].forEach((share, i) => {
      kit.tone("square", 330 * p * share, 345 * p * share, at + i * 0.055, 0.06, 0.16, { held: 0.045 });
    });
    kit.tone("square", 1320 * p, 1320 * p, at + 0.33, 0.35, 0.14, { held: 0.05 });
    kit.tone("square", 1328 * p, 1328 * p, at + 0.33, 0.35, 0.1, { held: 0.05 });
  }
  kit.done();
}

/** A shield is gone. The stronger it was, the lower. */
export function shieldGone(
  variant: Exclude<GearChoice["down"], "now">,
  context: AudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  strength: number
) {
  const at = context.currentTime;
  const p = shieldPitch(strength);
  const kit = new Kit(context, out, noise, GEAR_LEVELS.down[variant]);
  if (variant === "generator") {
    const close = kit.filter("lowpass", 5200, 220, 2, at, 0.85);
    // Three stutters, each lower, and then it winds down
    [0, 0.09, 0.17].forEach((wait, i) => {
      for (const share of [1, 1.505, 2.01]) {
        kit.tone("sawtooth", 220 * p * share * (1 - 0.12 * i), 190 * p * share * (1 - 0.12 * i), at + wait, 0.07, 0.2, {
          held: 0.045,
          into: close
        });
      }
    });
    for (const share of [1, 1.505, 2.01]) {
      kit.tone("sawtooth", 170 * p * share, 32 * p * share, at + 0.26, 0.65, 0.24, { held: 0.2, into: close });
    }
    kit.hiss("highpass", 2500, 2500, 0.7, at, 0.04, 0.5);
  } else if (variant === "glass") {
    kit.hiss("highpass", 3200, 3200, 0.7, at, 0.08, 0.9);
    kit.hiss("bandpass", 1500 * p, 900 * p, 1, at, 0.15, 0.5);
    for (let i = 0; i < 18; i++) {
      const start = at + 0.01 + 0.6 * Math.pow(Math.random(), 1.6);
      const pitch = between(1500, 6200) * p;
      kit.tone("sine", pitch, pitch * 0.995, start, between(0.07, 0.24), between(0.06, 0.16) * (1 - (start - at)));
    }
  } else if (variant === "short") {
    kit.hiss("highpass", 1500, 1500, 0.7, at, 0.06, 0.9);
    kit.sparks(3000 * p, at, 0.75, 0.55, 0.95, 0.04);
    // The buzz fails: it breaks off and comes back, lower each time
    for (const [wait, time, pitch] of [
      [0, 0.16, 170],
      [0.2, 0.1, 140],
      [0.36, 0.08, 115],
      [0.52, 0.14, 95]
    ]) {
      kit.tone("sawtooth", pitch * p, pitch * p * 0.85, at + wait, time, 0.3, { held: time * 0.7 });
    }
  } else {
    kit.hiss("bandpass", 2400, 700, 0.8, at, 0.06, 1);
    kit.tone("sine", 1250 * p, 150 * p, at, 0.5, 0.45);
    kit.tone("triangle", 1880 * p, 220 * p, at + 0.015, 0.4, 0.2);
    kit.tone("sine", 900 * p, 120 * p, at + 0.16, 0.45, 0.2);
    kit.hiss("bandpass", 1800, 300, 0.7, at + 0.03, 0.4, 0.3, 0.03);
  }
  kit.done();
}

/** A battery is used: the tank gets energy back. */
export function batteryUsed(
  variant: Exclude<GearChoice["battery"], "now">,
  context: AudioContext,
  out: AudioNode,
  noise: AudioBuffer
) {
  const at = context.currentTime;
  const kit = new Kit(context, out, noise, GEAR_LEVELS.battery[variant]);
  if (variant === "charge") {
    // The hum is broken into beats that come quicker and quicker as it fills
    let moment = 0;
    for (let i = 0; moment < 0.6; i++) {
      const length = Math.max(0.03, 0.085 - 0.006 * i);
      const pitch = 260 * Math.pow(3.2, moment / 0.6);
      kit.tone("triangle", pitch, pitch * 1.05, at + moment, length * 0.9, 0.4, { attack: 0.004, held: length * 0.5 });
      kit.tone("sawtooth", pitch / 2, pitch / 1.95, at + moment, length * 0.9, 0.1, { held: length * 0.5 });
      moment += length;
    }
    kit.hiss("highpass", 2200, 2200, 0.7, at + moment + 0.02, 0.015, 0.6);
    kit.tone("sine", 1660, 1660, at + moment + 0.02, 0.25, 0.22);
  } else if (variant === "clamp") {
    kit.sparks(3400, at, 0.09, 0.5, 0.9, 0.4);
    kit.tone("sawtooth", 110, 120, at, 0.1, 0.2, { held: 0.07 });
    for (const [wait, pitch] of [
      [0.14, 784],
      [0.27, 1175]
    ]) {
      kit.tone("sine", pitch, pitch, at + wait, 0.45, 0.34, { attack: 0.005 });
      kit.tone("sine", pitch * 2.01, pitch * 2, at + wait, 0.2, 0.12, { attack: 0.005 });
      kit.tone("triangle", pitch * 3, pitch * 3, at + wait, 0.06, 0.08);
    }
  } else if (variant === "ratchet") {
    for (let i = 0; i < 7; i++) {
      const start = at + i * 0.045;
      kit.hiss("bandpass", 2700, 2100, 3, start, 0.022, 0.9);
      kit.tone("square", 520, 430, start, 0.014, 0.16);
    }
    const set = at + 0.4;
    kit.hiss("highpass", 1800, 1800, 0.7, set, 0.02, 0.5);
    for (const [pitch, loud, time] of [
      [430, 0.3, 0.3],
      [1010, 0.22, 0.22],
      [1890, 0.14, 0.16],
      [2950, 0.08, 0.1]
    ]) {
      kit.tone("sine", pitch, pitch * 0.995, set, time, loud);
    }
  } else {
    [523, 659, 784, 1047, 1319, 1568].forEach((pitch, i) => {
      kit.tone("square", pitch, pitch, at + i * 0.065, i === 5 ? 0.3 : 0.062, 0.15, { held: i === 5 ? 0.08 : 0.05 });
    });
  }
  kit.done();
}

/** Between which pitches a ball of a Funky Bomb jumps, and how the chirp of a bomb sweeps, in hertz: as measured. */
const BALL_LOW = 150;
const BALL_HIGH = 3000;
const CHIRP_LOW = 1500;
/** The original goes past 20 kHz. Here it stops where hardly anyone hears it: higher would fold back to be heard. */
const CHIRP_HIGH = 17000;
const CHIRP_DIP = 8000;
const FUNKY_VOLUME = 0.09;

/** A ball of a Funky Bomb grows: the jumping tones as measured, in one of the settings of the trial. */
export function funkyBall(
  variant: Exclude<GearChoice["funky"], "now">,
  context: AudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  time: number
) {
  const at = context.currentTime;
  const kit = new Kit(context, out, noise, 1);
  const tones = (into: AudioNode) => {
    const oscillator = context.createOscillator();
    oscillator.type = "square";
    for (let moment = 0; moment < time; moment += 0.004 + 0.022 * (moment / time)) {
      oscillator.frequency.setValueAtTime(between(BALL_LOW, BALL_HIGH), at + moment);
    }
    const gain = context.createGain();
    gain.gain.setValueAtTime(FUNKY_VOLUME, at);
    gain.gain.setValueAtTime(FUNKY_VOLUME, at + time);
    gain.gain.linearRampToValueAtTime(0, at + time + 0.005);
    oscillator.connect(gain).connect(into);
    kit.run(oscillator, at, time);
  };
  if (variant === "room") {
    tones(kit.filter("lowpass", 3600, 3600, 0.7, at, time));
    kit.echoes(ROOM, out);
    kit.done(ROOM_REST);
    return;
  }
  tones(kit.out);
  if (variant === "body") {
    kit.tone("sine", 240, 70, at, time + 0.16, 0.26, { held: time * 0.4 });
    kit.hiss("bandpass", 900, 350, 0.8, at, time + 0.14, 0.4, 0.01);
  } else if (variant === "half") {
    kit.tone("sine", 2300, 2300, at, time + 0.25, 0.022, { attack: time * 0.3 });
  }
  kit.done();
}

const ROOM: readonly (readonly [number, number])[] = [
  [0.07, 0.45],
  [0.14, 0.24],
  [0.23, 0.12]
];
const ROOM_REST = 0.25;

/** A bomb of a Funky Bomb flies: the chirp as measured, up past what can be heard and down again. */
export function funkyChirp(
  variant: Exclude<GearChoice["funky"], "now">,
  context: AudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  time: number,
  sweeps: number
) {
  const at = context.currentTime;
  const kit = new Kit(context, out, noise, 1);
  const count = Math.max(1, Math.round(sweeps));
  const part = time / count;
  const oscillator = context.createOscillator();
  oscillator.type = "square";
  oscillator.frequency.setValueAtTime(CHIRP_LOW, at);
  for (let sweep = 0; sweep < count; sweep++) {
    const from = at + sweep * part;
    oscillator.frequency.exponentialRampToValueAtTime(CHIRP_HIGH, from + part * 0.6);
    oscillator.frequency.exponentialRampToValueAtTime(sweep === count - 1 ? CHIRP_LOW : CHIRP_DIP, from + part);
  }
  const gain = context.createGain();
  gain.gain.setValueAtTime(FUNKY_VOLUME, at);
  gain.gain.setValueAtTime(FUNKY_VOLUME, at + time);
  gain.gain.linearRampToValueAtTime(0, at + time + 0.005);
  oscillator.connect(gain).connect(variant === "room" ? kit.filter("lowpass", 6000, 6000, 0.7, at, time) : kit.out);
  kit.run(oscillator, at, time);
  if (variant === "room") kit.echoes(ROOM, out);
  kit.done(variant === "room" ? ROOM_REST : 0);
}

/** What an engine is made of. The pitches are those of full speed, and sink when the tank stops. */
interface EngineKind {
  /** How often the cylinders fire, times a second, and how much of it is heard as knocks. */
  fire: number;
  /** The tone of the exhaust, in hertz, its wave, and how bright and how loud it is. */
  hum: { type: OscillatorType; pitch: number; bright: number; volume: number };
  knock: number;
  /** A whine over it, in hertz, and how loud. */
  whine?: { pitch: number; volume: number };
  /** A rush of air: the middle of its band, how loud, and how often it beats. */
  air?: { pitch: number; volume: number; beat: number };
  /** The clatter of the tracks: how many links a second, and how loud. */
  tracks?: { links: number; volume: number };
}

const ENGINES: Record<keyof typeof GEAR_LEVELS.engine, EngineKind> = {
  diesel: { fire: 19, hum: { type: "sawtooth", pitch: 76, bright: 900, volume: 0.35 }, knock: 0.6 },
  petrol: { fire: 33, hum: { type: "square", pitch: 132, bright: 1500, volume: 0.24 }, knock: 0.12 },
  turbine: {
    fire: 12,
    hum: { type: "sawtooth", pitch: 110, bright: 500, volume: 0.12 },
    knock: 0,
    whine: { pitch: 1150, volume: 0.13 },
    air: { pitch: 2000, volume: 0.25, beat: 0 }
  },
  tracks: {
    fire: 16,
    hum: { type: "sawtooth", pitch: 64, bright: 600, volume: 0.3 },
    knock: 0.2,
    tracks: { links: 11, volume: 0.7 }
  },
  heavy: {
    fire: 13,
    hum: { type: "sawtooth", pitch: 50, bright: 650, volume: 0.42 },
    knock: 0.5,
    tracks: { links: 8, volume: 0.55 }
  },
  halftrack: {
    fire: 27,
    hum: { type: "square", pitch: 104, bright: 1200, volume: 0.22 },
    knock: 0.12,
    tracks: { links: 13, volume: 0.4 }
  },
  fan: {
    fire: 12,
    hum: { type: "triangle", pitch: 175, bright: 1200, volume: 0.3 },
    knock: 0,
    air: { pitch: 900, volume: 0.6, beat: 23 }
  }
};

/** The engine of a tank of a type, when each has its own. */
const OF_TYPE: Record<TankType, keyof typeof ENGINES> = {
  tank: "tracks",
  heavy: "heavy",
  car: "petrol",
  halftrack: "halftrack",
  hover: "fan",
  bunker: "diesel",
  triple: "heavy"
};

/** How long an engine takes to rev up, to lose its speed, and to fall silent, in seconds. */
const REV_UP = 0.12;
const REV_DOWN = 0.14;
export const ENGINE_RELEASE = 0.5;
/** The speed an engine starts from, and the one it falls to as it stops, as a share of full speed. */
const IDLE = 0.5;

export interface Engine {
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  /** The tank drives now: the engine is at full speed, and slows down from a moment on unless it is told again. */
  told(now: number, until: number): void;
}

/**
 * The engine of a tank that drives, running from now on into an envelope of the one who asks: it revs up as it starts,
 * and down when the telling stops. Its speed is one number that all its pitches follow.
 */
export function makeEngine(
  variant: Exclude<GearChoice["engine"], "now">,
  type: TankType,
  context: AudioContext,
  out: AudioNode,
  noise: AudioBuffer
): Engine {
  const at = context.currentTime;
  const key = variant === "each" ? OF_TYPE[type] : variant;
  const kind = ENGINES[key];
  const sources: AudioScheduledSourceNode[] = [];
  const nodes: AudioNode[] = [];
  const speeds: { param: AudioParam; full: number }[] = [];
  const keep = <N extends AudioNode>(node: N) => {
    nodes.push(node);
    return node;
  };
  const gain = (value: number) => {
    const made = keep(context.createGain());
    made.gain.value = value;
    return made;
  };
  const filter = (kindOf: BiquadFilterType, pitch: number, width: number) => {
    const made = keep(context.createBiquadFilter());
    made.type = kindOf;
    made.frequency.value = pitch;
    made.Q.value = width;
    return made;
  };
  const wave = (wanted: OscillatorType, pitch: number, follows = true) => {
    const made = keep(context.createOscillator());
    made.type = wanted;
    made.frequency.setValueAtTime(follows ? pitch * IDLE : pitch, at);
    if (follows) speeds.push({ param: made.frequency, full: pitch });
    made.start(at);
    sources.push(made);
    return made;
  };
  const hiss = () => {
    const made = keep(context.createBufferSource());
    made.buffer = noise;
    made.loop = true;
    made.start(at, Math.random() * 0.9);
    sources.push(made);
    return made;
  };
  /** A gain that beats: a sawtooth that falls from loud to silent each time, as a knock or a link does. */
  const beats = (often: number) => {
    const beat = gain(0.5);
    // A sawtooth of the browser rises: turned over, it falls
    wave("sawtooth", often).connect(gain(-0.5)).connect(beat.gain);
    return beat;
  };
  const level = gain(GEAR_LEVELS.engine[key]);
  level.connect(out);

  // The exhaust: a tone that each firing of a cylinder shakes, through a filter that keeps its overtones
  const { hum, knock, whine, air, tracks } = kind;
  const exhaust = filter("lowpass", hum.bright, 2);
  const shaken = gain(0.65);
  wave("sine", kind.fire).connect(gain(0.35)).connect(shaken.gain);
  wave(hum.type, hum.pitch).connect(exhaust);
  // A second one a little out of tune, softer, so that the engine throbs and does not come and go
  wave(hum.type, hum.pitch * 1.012)
    .connect(gain(0.3))
    .connect(exhaust);
  exhaust.connect(shaken).connect(gain(hum.volume)).connect(level);
  if (knock > 0) {
    const body = filter("bandpass", 750, 1.2);
    hiss()
      .connect(body)
      .connect(beats(kind.fire))
      .connect(gain(knock * 1.4))
      .connect(level);
  }
  if (whine) {
    wave("sine", whine.pitch).connect(gain(whine.volume)).connect(level);
    wave("triangle", whine.pitch * 1.503)
      .connect(gain(whine.volume * 0.45))
      .connect(level);
  }
  if (air) {
    const band = filter("bandpass", air.pitch, 0.8);
    speeds.push({ param: band.frequency, full: air.pitch });
    let rush: AudioNode = hiss().connect(band);
    if (air.beat > 0) {
      const beat = gain(0.6);
      wave("sine", air.beat).connect(gain(0.4)).connect(beat.gain);
      rush = rush.connect(beat);
    }
    rush.connect(gain(air.volume)).connect(level);
  }
  if (tracks) {
    // Each link is a knock of steel: noise in two bands, one for the clank and one for the clatter
    const links = beats(tracks.links);
    const steel = hiss();
    steel.connect(filter("bandpass", 1650, 5)).connect(links);
    steel.connect(filter("bandpass", 3100, 6)).connect(links);
    links.connect(gain(tracks.volume * 2)).connect(level);
  }

  return {
    sources,
    nodes,
    told(now, until) {
      for (const { param, full } of speeds) {
        if (typeof param.cancelAndHoldAtTime === "function") param.cancelAndHoldAtTime(now);
        else param.cancelScheduledValues(now);
        param.setTargetAtTime(full, now, REV_UP);
        param.setTargetAtTime(full * IDLE, until, REV_DOWN);
      }
    }
  };
}

const KEY = "scorch.gear-sounds";

/** The variants that were chosen on the page, kept for the tab: a round that is started from it hears them. */
export function loadGear(): GearChoice {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(KEY) ?? "{}") as Partial<Record<GearSound, string>>;
    const known = <Sound extends GearSound>(sound: Sound) =>
      GEAR_VARIANTS[sound].find(({ id }) => id === saved[sound])?.id ?? NOW[sound];
    return {
      engine: known("engine"),
      up: known("up"),
      down: known("down"),
      battery: known("battery"),
      funky: known("funky")
    };
  } catch {
    return NOW;
  }
}

export function saveGear(choice: GearChoice) {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(choice));
  } catch {
    // Not kept, then: the page still uses them
  }
}
