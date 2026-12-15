/**
 * The trial of the sounds of the explosions (issue 304, the hidden page #/explosion-sounds): explosions with a calmer
 * crackle after the bang, or none. Each explosion draws how bright and how long it is, never near what the last one was.
 * What is drawn moves the sound between about 300 and 8,000 Hz, which small speakers play too: in an earlier trial it
 * moved only the bass, and was not heard.
 */

export type ExplosionVariant = "now" | "patter" | "earth" | "clean" | "bangs" | "rolling" | "boom";

export const EXPLOSION_VARIANTS: readonly { id: ExplosionVariant; name: string; crackle: string; about: string }[] = [
  { id: "now", name: "0 · Now", crackle: "The crackle of now", about: "Every explosion of a size sounds the same." },
  {
    id: "patter",
    name: "A · A little patter",
    crackle: "Much less crackle",
    about: "The bang of now, brighter or duller each time. A few soft, dull clods drop after it, and no sharp clicks."
  },
  {
    id: "earth",
    name: "B · Falling earth",
    crackle: "A soft rush in its place",
    about: "The bang of now, brighter or duller each time. Earth comes down after it as one soft rush, with no clicks."
  },
  {
    id: "clean",
    name: "C · Only the bang",
    crackle: "No crackle",
    about: "The bang of now with nothing after it, brighter or duller, shorter or longer each time."
  },
  {
    id: "bangs",
    name: "D · Five bangs",
    crackle: "No crackle",
    about: "One of five bangs: sharp, deep, double, a fireball or a thump. None comes back before two others."
  },
  {
    id: "rolling",
    name: "E · Rolling away",
    crackle: "No crackle",
    about:
      "A bang that rolls away over the hills in waves, as thunder does. How many and how far apart changes each time."
  },
  {
    id: "boom",
    name: "F · Arcade boom",
    crackle: "No crackle",
    about:
      "A driven boom that falls in pitch, as in an old arcade game, under a short blast. The pitch changes each time."
  }
];

/** How loud each variant is: all are about as loud as the explosion of now (measured after the limiter). */
const LEVELS: Record<Exclude<ExplosionVariant, "now">, number> = {
  patter: 1,
  earth: 1,
  clean: 1,
  bangs: 1,
  rolling: 1,
  boom: 0.58
};

const BANGS = ["sharp", "deep", "double", "fireball", "thump"] as const;
type Bang = (typeof BANGS)[number];
const BANG_LEVELS: Record<Bang, number> = {
  sharp: 0.95,
  deep: 0.74,
  double: 0.49,
  fireball: 0.37,
  thump: 0.52
};

/** How bright an explosion can be, from dull to bright: each is a share of the pitch of its blast. */
const BRIGHT: readonly (readonly [string, number])[] = [
  ["dull", 0.45],
  ["darkish", 0.67],
  ["middle", 1],
  ["brightish", 1.5],
  ["bright", 2.2]
];
/** How long an explosion can be, as a share of the length of now. */
const LONG: readonly (readonly [string, number])[] = [
  ["short", 0.55],
  ["", 1],
  ["long", 1.8]
];

/** A number between two, by chance. */
const between = (least: number, most: number) => least + (most - least) * Math.random();

/**
 * One of some things in order, by chance, but none that is nearer than this to the one drawn before: so that no two
 * in a row are alike.
 */
export function drawFar(count: number, before: number | undefined, apart = 1, random: () => number = Math.random) {
  const left = Array.from({ length: count }, (_, i) => i).filter(
    (i) => before === undefined || Math.abs(i - before) >= apart
  );
  return left[Math.min(left.length - 1, Math.floor(random() * left.length))];
}

/**
 * One explosion as it is made: where its parts go, and what they are made of. When its last part has stopped, all of it
 * is let go.
 */
class Blast {
  readonly out: GainNode;
  private readonly nodes: AudioNode[] = [];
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
    this.nodes.push(this.out);
  }

  /** The level of a part: up in a moment, which is a soft start when it is long, and down for the rest of its time. */
  private envelope(at: number, time: number, volume: number, attack: number) {
    const gain = this.context.createGain();
    if (attack > 0) {
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(volume, at + attack);
    } else gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + time);
    return gain;
  }

  private run(source: AudioScheduledSourceNode, at: number, time: number, offset?: number) {
    const end = at + time + 0.02;
    if (offset === undefined) source.start(at);
    else (source as AudioBufferSourceNode).start(at, offset);
    source.stop(end);
    if (!this.last || end > this.last.end) this.last = { source, end };
  }

  /** Noise through a filter that slides from one pitch to another, from anywhere in the noise. */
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
    filter.frequency.setValueAtTime(Math.min(from, 16000), at);
    filter.frequency.exponentialRampToValueAtTime(Math.min(to, 16000), at + time);
    source
      .connect(filter)
      .connect(this.envelope(at, time, volume, attack))
      .connect(this.out);
    this.run(source, at, time, Math.random() * 0.9);
  }

  /** A deep tone that sinks. Driven, it is pressed flat and gets overtones, which a small speaker plays. */
  tone(from: number, to: number, at: number, time: number, volume: number, drive = 0, fall = time) {
    const oscillator = this.context.createOscillator();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(from, at);
    oscillator.frequency.exponentialRampToValueAtTime(to, at + fall);
    let heard: AudioNode = oscillator;
    if (drive > 0) {
      const shaper = this.context.createWaveShaper();
      shaper.curve = driven(drive);
      heard = oscillator.connect(shaper);
    }
    heard.connect(this.envelope(at, time, volume, 0)).connect(this.out);
    this.run(oscillator, at, time);
  }

  done() {
    const release = () => this.nodes.forEach((node) => node.disconnect());
    if (this.last) this.last.source.onended = release;
    else release();
  }
}

/** The curve that presses a wave flat, the more the larger the drive. */
function driven(drive: number) {
  const curve = new Float32Array(257);
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i - 128) / 128) * drive);
  return curve;
}

/** What was drawn for the last explosion, so that the next one is not near it. */
let bright: number | undefined;
let long: number | undefined;
/** The last two bangs, the newest first. */
let heard: Bang[] = [];

/**
 * Makes an explosion of a variant.
 *
 * @param size How large it is, from 0 to 1, as in `Effects.explode`.
 * @param level How loud the explosion of now is.
 * @returns What was drawn for it, for the page to tell.
 */
export function explodeAs(
  variant: Exclude<ExplosionVariant, "now">,
  context: AudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  size: number,
  level: number
): string {
  const at = context.currentTime;
  const time = 0.5 + 1.1 * size;
  const low = 60 - 20 * size;
  bright = drawFar(BRIGHT.length, bright, 2);
  long = drawFar(LONG.length, long);
  const [brightName, shine] = BRIGHT[bright];
  const [longName, stretch] = LONG[long];
  const told = [longName, brightName].filter(Boolean).join(" and ");

  if (variant === "bangs") {
    const left = BANGS.filter((each) => !heard.includes(each));
    const kind = left[drawFar(left.length, undefined)];
    heard = [kind, ...heard].slice(0, 2);
    const blast = new Blast(context, out, noise, level * LEVELS.bangs * BANG_LEVELS[kind]);
    bangs(blast, kind, at, size, time, low);
    blast.done();
    return kind;
  }

  const blast = new Blast(context, out, noise, level * LEVELS[variant]);
  if (variant === "rolling") {
    const waves = rolling(blast, at, size, time, low, shine);
    blast.done();
    return `${waves} waves, ${brightName}`;
  }
  if (variant === "boom") {
    // Falls over about three octaves, high enough at first for a small speaker, and its overtones go on being heard
    const top = 420 * Math.sqrt(shine) * (1 - 0.35 * size);
    blast.hiss("highpass", 1800, 1800, 0.7, at, 0.03, 0.6);
    blast.hiss("bandpass", 1500 * shine, 250, 0.8, at, 0.25 + 0.25 * size, 0.8 / Math.sqrt(shine));
    blast.tone(
      top,
      42,
      at,
      time * 0.95 * stretch,
      0.42 / (Math.pow(shine, 0.4) * Math.sqrt(stretch)),
      3.5,
      time * 0.5 * stretch
    );
    blast.hiss("lowpass", 900, 90, 0.7, at, time * stretch, 0.5);
    blast.done();
    return `${longName ? `${longName} and ` : ""}${shine < 1 ? "low" : shine > 1 ? "high" : "middle"}`;
  }

  // The bang of now, with what was drawn: its parts are those of Effects.explode without the debris
  const body = (0.35 + 0.3 * size) * stretch;
  // A short one is louder while it lasts, so that it is heard as loud as a long one
  const even = Math.pow(stretch, -0.35);
  blast.hiss("highpass", 2500 * Math.sqrt(shine), 2500 * Math.sqrt(shine), 0.7, at, 0.03, 0.9);
  blast.hiss("bandpass", 1500 * shine, 1100 * shine, 0.7, at, body, (even * 0.75) / Math.pow(shine, 0.65));
  blast.hiss("lowpass", 700 * shine, 70 * shine, 0.7, at, time * stretch, (even * 0.7) / Math.pow(shine, 0.45));
  blast.tone(low, 30, at, time * 0.9, 0.7);
  if (variant === "patter") {
    const clods = 3 + Math.round(between(0, 2) + 3 * size);
    for (let i = 0; i < clods; i++) {
      // Further and further apart, each with a soft start: dull knocks, not clicks
      const start = at + 0.22 + time * 0.95 * Math.pow((i + between(0, 0.9)) / clods, 1.2);
      const pitch = between(350, 1100);
      blast.hiss(
        "bandpass",
        pitch,
        pitch * 0.7,
        1.6,
        start,
        between(0.05, 0.11),
        0.34 * (1 - (0.6 * i) / clods),
        0.008
      );
    }
  } else if (variant === "earth") {
    const start = at + 0.1;
    const rush = (0.7 + 0.8 * size) * between(0.85, 1.3);
    const pitch = between(900, 2400);
    blast.hiss("bandpass", pitch, pitch * 0.35, 0.6, start, rush, 0.17, rush * 0.3);
  }
  blast.done();
  return told;
}

/** One of the five bangs, as far from each other as they are told apart on a small speaker. */
function bangs(blast: Blast, kind: Bang, at: number, size: number, time: number, low: number) {
  if (kind === "sharp") {
    // Near and dry: a hard, bright bang that is soon over
    blast.hiss("highpass", 1800, 1800, 0.7, at, 0.07, 1);
    blast.hiss("bandpass", 4200, 2600, 0.7, at, 0.28 + 0.2 * size, 0.75);
    blast.hiss("lowpass", 1600, 150, 0.7, at, time * 0.55, 0.6);
    blast.tone(low * 2.2, 45, at, time * 0.4, 0.8);
  } else if (kind === "deep") {
    // Far and heavy: no crack, and a boom that goes on
    blast.hiss("bandpass", 480, 260, 0.8, at, 0.6 + 0.5 * size, 1.1, 0.015);
    blast.hiss("lowpass", 420, 60, 0.7, at, time * 1.4, 0.9, 0.01);
    blast.tone(low * 1.6, 28, at, time * 1.2, 0.6, 2);
  } else if (kind === "double") {
    // Two bangs close together, the second duller and larger
    const second = at + between(0.12, 0.2);
    blast.hiss("highpass", 2500, 2500, 0.7, at, 0.03, 0.9);
    blast.hiss("bandpass", 2100, 1500, 0.7, at, 0.12, 0.8);
    blast.tone(low * 2, 45, at, 0.13, 0.7);
    blast.hiss("highpass", 1500, 1500, 0.7, second, 0.04, 0.8);
    blast.hiss("bandpass", 950, 500, 0.7, second, 0.35 + 0.3 * size, 0.9);
    blast.hiss("lowpass", 700, 70, 0.7, second, time, 0.7);
    blast.tone(low, 30, second, time * 0.9, 0.7);
  } else if (kind === "fireball") {
    // A ball of fire that rushes out: a soft start, and a wind that falls from high to low
    const top = between(3800, 5600);
    blast.hiss("bandpass", top, 260, 1.4, at, 0.65 + 0.6 * size, 1.5, 0.03);
    blast.hiss("lowpass", 900, 80, 0.7, at, time, 0.6, 0.02);
    blast.tone(low * 1.4, 30, at, time * 0.7, 0.6);
  } else {
    // A thump in the ground: a driven knock that drops in pitch, with hardly any noise
    blast.tone(460 - 120 * size, 50, at, time * 0.8, 0.5, 5, 0.3 + 0.2 * size);
    blast.hiss("bandpass", 800, 300, 0.8, at, 0.08, 0.6);
    blast.hiss("lowpass", 300, 60, 0.7, at, time, 0.8);
  }
}

/** A bang that rolls away: waves of noise that come back from the hills, each duller and softer than the one before. */
function rolling(blast: Blast, at: number, size: number, time: number, low: number, shine: number) {
  blast.hiss("highpass", 2500, 2500, 0.7, at, 0.03, 0.8);
  blast.hiss("bandpass", 1500 * shine, 900 * shine, 0.7, at, 0.22, 0.75 / Math.pow(shine, 0.4));
  blast.hiss("lowpass", 800, 90, 0.7, at, time * 0.6, 0.7);
  blast.tone(low, 30, at, time, 0.6);
  const waves = 2 + Math.round(Math.random() * 2);
  let start = at;
  for (let wave = 0; wave < waves; wave++) {
    start += between(0.15, 0.4) * (0.8 + 0.6 * size);
    const pitch = between(420, 900) * (1 - 0.12 * wave);
    const fade = 1 - (0.75 * wave) / waves;
    blast.hiss("bandpass", pitch, pitch * 0.45, 0.7, start, 0.4 + 0.45 * size, 0.6 * fade, 0.07);
  }
  return waves;
}

const KEY = "scorch.explosion-sounds";

/** The variant that was chosen on the page, kept for the tab: a round that is started from it hears it. */
export function loadExplosions(): ExplosionVariant {
  try {
    const saved = window.sessionStorage.getItem(KEY);
    return EXPLOSION_VARIANTS.find(({ id }) => id === saved)?.id ?? "now";
  } catch {
    return "now";
  }
}

export function saveExplosions(variant: ExplosionVariant) {
  try {
    window.sessionStorage.setItem(KEY, variant);
  } catch {
    // Not kept, then: the page still uses it
  }
}
