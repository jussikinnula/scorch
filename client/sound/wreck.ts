/**
 * The trial of the sounds of a tank that blows up (issue 315, the hidden page #/tank-sounds): metal that is torn, crushed
 * or burst open as the tank breaks up, and its plates and its turret as they land. All of it is our own. "now" is as the
 * game is: a crunch as the energy runs out, and nothing when the tank is seen to blow up.
 *
 * The metal is struck, not recorded: a few plates are made once, each a handful of tones out of tune with each other that
 * die away, and everything is made of strikes on them at other pitches. What tells one tank from the next is between about
 * 1,000 and 14,000 Hz, which small speakers play too.
 */

import { drawApart, jitter } from "./chance";

/** What is heard as the tank breaks up. */
export type BlowSound = "now" | "torn" | "crushed" | "hull" | "shrapnel" | "scrap";
/** What is heard as its energy runs out, 1.2 seconds before that. */
export type EndSound = "now" | "strain" | "silent";
export interface WreckChoice {
  blow: BlowSound;
  end: EndSound;
}
export const NOW: WreckChoice = { blow: "now", end: "now" };

export const BLOW_SOUNDS: readonly { id: BlowSound; name: string; about: string }[] = [
  {
    id: "now",
    name: "0 · Now",
    about: "Only the weapon it goes up in is heard, if it has one. Nothing breaks, and nothing lands."
  },
  {
    id: "torn",
    name: "A · Torn steel",
    about: "Sheet steel is ripped open with a screech that slides up or down. The plates land dry."
  },
  {
    id: "crushed",
    name: "B · Crushed",
    about: "The tank buckles: a tumble of dull knocks of metal that come slower and slower, over a groan."
  },
  {
    id: "hull",
    name: "C · Burst hull",
    about: "The hull is struck as a great sheet that booms and wobbles, and everything rings on as it lands."
  },
  {
    id: "shrapnel",
    name: "D · Shrapnel",
    about: "A sharp clang, splinters that whirr away through the air, and bright, small pieces that land."
  },
  {
    id: "scrap",
    name: "E · Scrapyard",
    about:
      "Two of the four above are drawn for each tank, one after the other and never the same first one twice, with nuts and bolts that rain down. The most different from tank to tank."
  }
];

export const END_SOUNDS: readonly { id: EndSound; name: string; about: string }[] = [
  { id: "now", name: "0 · Now", about: "A short crunch and a buzz that sinks." },
  {
    id: "strain",
    name: "A · Strain",
    about: "The crunch without the buzz, and steel that creaks tighter until it bursts."
  },
  { id: "silent", name: "B · Silent", about: "Nothing until the tank blows up." }
];

const KEY = "scorch.trial.wreck";

/** What was chosen on the page, for the game in the same tab. */
export function loadWreck(): WreckChoice {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(KEY) ?? "{}") as Partial<Record<keyof WreckChoice, string>>;
    return {
      blow: BLOW_SOUNDS.find(({ id }) => id === saved.blow)?.id ?? NOW.blow,
      end: END_SOUNDS.find(({ id }) => id === saved.end)?.id ?? NOW.end
    };
  } catch {
    return NOW;
  }
}

export function saveWreck(choice: WreckChoice) {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(choice));
  } catch {
    // Not kept, then: the page still uses them
  }
}

let round = false;
/** The page asks for a round of single player to start at once, with many tanks in it. */
export const startTrialRound = () => {
  round = true;
};
/** Whether such a round was asked for: it is told once. */
export function takeTrialRound() {
  const asked = round;
  round = false;
  return asked;
}

/** A tank that is seen to blow up. */
export interface Blow {
  /** Whether it has a ball of fire of its own: what it goes up in is none, so nothing else bangs. */
  ball: boolean;
  /** How many plates fly from it, and whether its turret does. */
  plates: number;
  turret: boolean;
  /** Whether what flies is seen, and told as it lands. With less motion asked for nothing flies, and the sound lands it. */
  seen: boolean;
}

/** A plate or a turret that touches the ground. */
export interface Landing {
  turret: boolean;
  /** How large a plate is, from 0 to 1. */
  size: number;
  /** How hard it lands, from 0 to 1. */
  hard: number;
  /** Whether it is the first time: after that it has bounced, and settles. */
  first: boolean;
}

/** How loud the parts are, before the volume of all the effects (measured after the limiter, beside the explosions). */
const BLOW_LEVEL: Record<Exclude<BlowSound, "now">, number> = {
  torn: 0.45,
  crushed: 0.45,
  hull: 0.4,
  shrapnel: 0.35,
  scrap: 0.35
};
const LAND_LEVEL = 0.56;
const STRAIN_LEVEL = 0.42;

/** How high a tank sounds as it breaks, and how long it takes: each tank is two steps and one step from the one before. */
const PITCHES = [0.62, 0.79, 1, 1.27, 1.6] as const;
const PITCH_APART = 2;
const LENGTHS = [0.7, 1, 1.4] as const;

/** The tones of a plate of steel with free edges, as shares of the lowest: our own values, after how such plates ring. */
const MODES = [1, 1.47, 2.09, 2.56, 3.39, 4.08, 5.2, 6.3, 7.7, 9.1];

const between = (least: number, most: number) => least + (most - least) * Math.random();
const pick = <T>(list: readonly T[]) => list[Math.min(list.length - 1, Math.floor(Math.random() * list.length))];

/** The plates that are struck: small ones, and the great ones of a hull or a turret. */
export interface Steel {
  plates: AudioBuffer[];
  hulls: AudioBuffer[];
}

/**
 * Makes a plate: its tones, each from a moment of its own in its wave, over the tick of what strikes it. The higher a tone
 * is, the sooner it is gone.
 */
function plate(context: BaseAudioContext, pitch: number, time: number, modes: readonly number[]) {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.ceil(rate * time), rate);
  const samples = buffer.getChannelData(0);
  modes.forEach((share, i) => {
    const tone = pitch * share * jitter(i === 0 ? 0 : 0.05);
    if (tone > Math.min(16000, rate * 0.45)) return;
    const loud = between(0.4, 1) / (1 + 0.12 * i);
    // It is a thousandth of what it was at the end of its own time
    const own = time / (1 + 0.28 * i);
    const turn = (2 * Math.PI * tone) / rate;
    const fade = Math.exp(-6.9 / (own * rate));
    const [cos, sin] = [Math.cos(turn) * fade, Math.sin(turn) * fade];
    const start = between(0, 2 * Math.PI);
    let [x, y] = [loud * Math.cos(start), loud * Math.sin(start)];
    const end = Math.min(samples.length, Math.ceil(own * rate));
    for (let s = 0; s < end; s++) {
      samples[s] += y;
      [x, y] = [x * cos - y * sin, x * sin + y * cos];
    }
  });
  const tick = Math.min(samples.length, Math.ceil(rate * 0.006));
  for (let s = 0; s < tick; s++) samples[s] += between(-2, 2) * (1 - s / tick) ** 3;
  let most = 0.001;
  for (const sample of samples) most = Math.max(most, Math.abs(sample));
  for (let s = 0; s < samples.length; s++) samples[s] /= most;
  return buffer;
}

/** The steel of the page, made once: it takes a few thousandths of a second. */
export function makeSteel(context: BaseAudioContext): Steel {
  return {
    plates: [760, 930, 1120, 1340, 1620].map((pitch) => plate(context, pitch, 0.42, MODES)),
    // A hull has many tones close to each other, so that it beats as it rings
    hulls: [265, 330].map((pitch) =>
      plate(context, pitch, 1.1, [1, 1.31, 1.83, 2.2, 2.9, 3.6, 4.4, 5.9, 7.3, 9.6, 12.1, 15.2])
    )
  };
}

interface Strike {
  /** How much higher than it was made, and to what it slides. */
  rate: number;
  to?: number;
  volume: number;
  /** How long it is let ring, in seconds. Without it, until it is silent by itself. */
  ring?: number;
  into?: AudioNode;
}

/** A sound made of many parts, which is let go when the last of them has stopped. */
class Kit {
  readonly out: GainNode;
  private last: { source: AudioScheduledSourceNode; end: number } | null = null;

  constructor(
    private readonly context: AudioContext,
    out: AudioNode,
    private readonly noise: AudioBuffer,
    level: number
  ) {
    this.out = context.createGain();
    this.out.gain.value = level;
    this.out.connect(out);
  }

  done() {
    if (this.last) this.last.source.onended = () => this.out.disconnect();
    else this.out.disconnect();
  }

  private run(source: AudioScheduledSourceNode, end: number) {
    source.stop(end);
    if (!this.last || end > this.last.end) this.last = { source, end };
  }

  strike(steel: AudioBuffer, at: number, { rate, to, volume, ring, into = this.out }: Strike) {
    const source = this.context.createBufferSource();
    source.buffer = steel;
    const time = Math.min(ring ?? Infinity, steel.duration / Math.min(rate, to ?? rate));
    source.playbackRate.setValueAtTime(rate, at);
    if (to) source.playbackRate.exponentialRampToValueAtTime(to, at + time);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(volume, at);
    if (ring) gain.gain.exponentialRampToValueAtTime(0.001, at + time);
    source.connect(gain).connect(into);
    source.start(at);
    this.run(source, at + time + 0.01);
    return source;
  }

  tone(
    type: OscillatorType,
    from: number,
    to: number,
    at: number,
    time: number,
    volume: number,
    into?: AudioNode,
    held = 0
  ) {
    const source = this.context.createOscillator();
    source.type = type;
    source.frequency.setValueAtTime(from, at);
    source.frequency.exponentialRampToValueAtTime(to, at + time);
    source.connect(this.fade(at, time, volume, held)).connect(into ?? this.out);
    source.start(at);
    this.run(source, at + time + 0.02);
    return source;
  }

  /** Noise in a band. The band is given back, to be moved. */
  hiss(
    type: BiquadFilterType,
    pitch: number,
    width: number,
    at: number,
    time: number,
    volume: number,
    into?: AudioNode,
    held = 0
  ) {
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const band = this.filter(type, pitch, width, at);
    source
      .connect(band)
      .connect(this.fade(at, time, volume, held))
      .connect(into ?? this.out);
    source.start(at, Math.random() * 0.9);
    this.run(source, at + time + 0.02);
    return band;
  }

  filter(type: BiquadFilterType, pitch: number, width: number, at: number) {
    const band = this.context.createBiquadFilter();
    band.type = type;
    band.Q.value = width;
    band.frequency.setValueAtTime(pitch, at);
    return band;
  }

  /** A gain of its own for a part, so that it can be shaken. */
  shaker() {
    const gain = this.context.createGain();
    gain.connect(this.out);
    return gain;
  }

  /** In at once, held for a share of its time, and down to nothing at the end. */
  private fade(at: number, time: number, volume: number, held = 0) {
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(volume, at + Math.min(0.012, time / 4));
    if (held > 0) gain.gain.linearRampToValueAtTime(volume * 0.6, at + time * held);
    gain.gain.exponentialRampToValueAtTime(0.001, at + time);
    return gain;
  }
}

/** How a tank sounds as it breaks: how high, how long, and which way its pitch goes. */
interface Draw {
  pitch: number;
  long: number;
  up: boolean;
}

/** Sheet steel is ripped open: it gives a little at a time, many times a second, with a screech over it. */
function tear(kit: Kit, steel: Steel, at: number, { pitch, long, up }: Draw, volume = 1) {
  const time = 0.55 * long;
  const sheet = pick(steel.plates);
  const [from, to] = up ? [0.75, 1.5] : [1.5, 0.75];
  for (let moment = 0; moment < time;) {
    const part = moment / time;
    const bend = from * Math.pow(to / from, part) * jitter(0.07);
    const loud = volume * (0.4 - 0.2 * part) * between(0.5, 1);
    kit.strike(sheet, at + moment, { rate: pitch * bend, volume: loud, ring: 0.07 });
    // It rips faster and faster
    moment += (0.03 - 0.016 * part) * jitter(0.35);
  }
  // The screech: two narrow bands that stick and slip together
  const high = 2300 * Math.sqrt(pitch);
  const bands = [1, 1.83].map((share) => ({
    share,
    band: kit.hiss(
      "bandpass",
      high * share * from,
      16,
      at,
      time * 1.1,
      volume * (share === 1 ? 1.1 : 0.8),
      undefined,
      0.75
    )
  }));
  for (let moment = 0.03; moment < time; moment += between(0.035, 0.09)) {
    const bend = from * Math.pow(to / from, moment / time) * jitter(0.16);
    for (const { share, band } of bands)
      band.frequency.linearRampToValueAtTime(Math.min(12000, high * share * bend), at + moment);
  }
}

/** The tank buckles: knocks of metal that tumble over each other and come slower and slower, over a groan that bends. */
function crush(kit: Kit, steel: Steel, at: number, { pitch, long, up }: Draw, volume = 1) {
  const time = 0.75 * long;
  let gap = 0.026;
  // What is crushed is dulled: it does not ring out
  const dull = kit.filter("lowpass", 3600 * Math.sqrt(pitch), 0.7, at);
  dull.connect(kit.out);
  for (let moment = 0; moment < time; moment += gap * jitter(0.5), gap *= 1.2) {
    const part = moment / time;
    const rate = pitch * between(0.45, 1.15);
    const loud = volume * (1 - 0.7 * part) * between(0.35, 0.9);
    // Dented as it is struck: its tone gives way
    kit.strike(pick(steel.plates), at + moment, {
      rate,
      to: rate * between(0.72, 0.95),
      volume: loud,
      ring: 0.12,
      into: dull
    });
  }
  const groan = kit.filter("bandpass", 900 * pitch, 2.5, at);
  groan.connect(kit.out);
  const low = 130 * pitch;
  const [from, to] = up ? [low, low * 1.7] : [low * 1.7, low];
  kit.tone("sawtooth", from, to, at + 0.04, time * 0.9, volume * 0.55, groan);
  kit.tone("sawtooth", from * 1.07, to * 0.96, at + 0.04, time * 0.9, volume * 0.4, groan);
}

/** The hull bursts: a great sheet that is struck, booms and wobbles as it bends, with a second blow that answers. */
function burst(kit: Kit, steel: Steel, at: number, { pitch, long }: Draw, volume = 1) {
  const time = 0.95 * long;
  const shaken = kit.shaker();
  const beat = between(0.05, 0.11);
  const hull = pick(steel.hulls);
  const sources = [1, 1.52].map((share) =>
    kit.strike(hull, at, {
      rate: pitch * share * 1.25,
      volume: volume * (share === 1 ? 1 : 0.6),
      into: shaken
    })
  );
  // As the sheet swings its pitch and its loudness go to and fro, less and less
  for (let moment = beat, side = 1; moment < time; moment += beat, side = -side) {
    const left = 1 - moment / time;
    shaken.gain.linearRampToValueAtTime(1 - (side > 0 ? 0.65 : 0) * left, at + moment);
    sources.forEach((source, i) =>
      source.playbackRate.linearRampToValueAtTime(pitch * [1.25, 1.9][i] * (1 + 0.09 * side * left), at + moment)
    );
  }
  kit.strike(pick(steel.plates), at, { rate: pitch * 0.8, volume: volume * 0.7 });
  kit.strike(pick(steel.plates), at + between(0.09, 0.2), { rate: pitch * between(0.9, 1.3), volume: volume * 0.55 });
}

/** Splinters whirr away: each a thin tone and a breath of air that flutter as it tumbles, sinking as it goes. */
function splinters(kit: Kit, steel: Steel, at: number, { pitch, long }: Draw, volume = 1) {
  kit.strike(pick(steel.plates), at, { rate: pitch * 1.3, volume: volume * 0.9 });
  const count = 4 + Math.floor(Math.random() * 3);
  for (let i = 0; i < count; i++) {
    const start = at + 0.02 + i * between(0.03, 0.09);
    const time = between(0.3, 0.6) * long;
    const high = between(1900, 4200) * Math.sqrt(pitch);
    const flutter = kit.shaker();
    let beat = between(0.011, 0.02);
    flutter.gain.setValueAtTime(1, start);
    for (let moment = 0, on = false; moment < time; moment += beat, on = !on) {
      flutter.gain.linearRampToValueAtTime(on ? 1 : 0.1, start + moment + beat);
      beat *= 1.02;
    }
    const down = between(0.45, 0.75);
    kit.tone("triangle", high, high * down, start, time, volume * 0.12, flutter, 0.6);
    kit
      .hiss("bandpass", high * 1.5, 5, start, time, volume * 0.45, flutter, 0.6)
      .frequency.exponentialRampToValueAtTime(high * 1.5 * down, start + time);
  }
}

const OPENINGS = [tear, crush, burst, splinters];

/** Nuts and bolts rain down: small, bright strikes with no order. */
function bolts(kit: Kit, steel: Steel, at: number, long: number, volume = 1) {
  const count = 4 + Math.floor(Math.random() * 6);
  for (let i = 0; i < count; i++) {
    const loud = volume * between(0.1, 0.28);
    const rate = between(2, 3.6);
    const start = at + between(0.35, 1.25) * long;
    kit.strike(pick(steel.plates), start, { rate, volume: loud, ring: 0.1 });
    kit.strike(pick(steel.plates), start + between(0.05, 0.1), { rate: rate * 1.1, volume: loud * 0.5, ring: 0.06 });
  }
}

/** What the last tank that blew up sounded like, so that the next is not like it. */
export interface Last {
  pitch: number;
  long: number;
  opening: number;
}

/**
 * A tank breaks up.
 *
 * @param share How loud it is, from 0 to 1: less when others have just blown up.
 * @returns What was drawn, for the next one.
 */
export function blowUp(
  sound: Exclude<BlowSound, "now">,
  context: AudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  steel: Steel,
  last: Last | null,
  share: number
): Last {
  const drawn: Last = {
    pitch: drawApart(PITCHES.length, last?.pitch ?? null, PITCH_APART),
    long: drawApart(LENGTHS.length, last?.long ?? null),
    opening: drawApart(OPENINGS.length, last?.opening ?? null)
  };
  const draw: Draw = {
    pitch: PITCHES[drawn.pitch] * jitter(0.05),
    long: LENGTHS[drawn.long],
    up: Math.random() < 0.5
  };
  const kit = new Kit(context, out, noise, BLOW_LEVEL[sound] * share);
  // Just after the crack of what it goes up in, which would cover the start of it
  const at = context.currentTime + 0.035;
  if (sound === "torn") tear(kit, steel, at, draw);
  else if (sound === "crushed") crush(kit, steel, at, draw);
  else if (sound === "hull") burst(kit, steel, at, draw);
  else if (sound === "shrapnel") splinters(kit, steel, at, draw);
  else {
    const second = drawApart(OPENINGS.length, drawn.opening);
    OPENINGS[drawn.opening](kit, steel, at, draw);
    OPENINGS[second](
      kit,
      steel,
      at + between(0.16, 0.34),
      { ...draw, pitch: pick(PITCHES), long: draw.long * 0.8 },
      0.6
    );
    bolts(kit, steel, at, draw.long);
  }
  kit.done();
  return drawn;
}

/** How long a plate rings in each variant, in seconds, and how much higher it is. */
const LANDS: Record<Exclude<BlowSound, "now" | "scrap">, { ring: number; high: number }> = {
  torn: { ring: 0.13, high: 1 },
  crushed: { ring: 0.09, high: 0.75 },
  hull: { ring: 0.4, high: 0.9 },
  shrapnel: { ring: 0.22, high: 1.7 }
};

/** A plate or a turret lands: a strike, and a rattle that runs out as it comes to lie. */
export function land(
  sound: Exclude<BlowSound, "now">,
  context: AudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  steel: Steel,
  { turret, size, hard, first }: Landing,
  share: number,
  at = context.currentTime
) {
  const { ring, high } = LANDS[sound === "scrap" ? pick(["torn", "crushed", "hull", "shrapnel"] as const) : sound];
  const kit = new Kit(context, out, noise, LAND_LEVEL * share);
  const volume = (0.35 + 0.65 * hard) * (first ? 1 : 0.55);
  if (turret) {
    // Heavy: a hull that is struck, and the thud of the ground under it
    const rate = between(1.15, 1.6) * Math.sqrt(high);
    kit.strike(pick(steel.hulls), at, { rate, volume: volume * 0.8, ring: ring * 2.2 });
    kit.strike(pick(steel.plates), at + 0.012, { rate: rate * 0.7, volume: volume * 0.6, ring: ring * 1.5 });
    kit.tone("sine", 130, 55, at, 0.14, volume * 0.5);
    kit.hiss("lowpass", 700, 0.7, at, 0.12, volume * 0.5);
  }
  const rate = high * (1.4 - 0.6 * size) * jitter(0.16);
  const sheet = pick(steel.plates);
  if (!turret) kit.strike(sheet, at, { rate, volume, ring: ring * (first ? 1 : 0.7) });
  let gap = between(0.055, 0.085);
  let when = at + gap;
  const rattles = 1 + Math.floor(Math.random() * 3);
  for (let i = 0; i < rattles; i++, gap *= 0.72, when += gap) {
    const loud = volume * 0.42 * Math.pow(0.7, i);
    kit.strike(sheet, when, { rate: rate * jitter(0.1), volume: loud, ring: Math.min(ring, 0.09) });
  }
  kit.done();
}

/** Steel creaks as the fire in it presses outwards: it gives in small jerks, closer and higher until it bursts. */
export function strain(context: AudioContext, out: AudioNode, noise: AudioBuffer, steel: Steel, time: number) {
  const kit = new Kit(context, out, noise, STRAIN_LEVEL);
  const at = context.currentTime;
  kit.hiss("lowpass", 3000, 0.7, at, 0.22, 0.9).frequency.exponentialRampToValueAtTime(300, at + 0.22);
  const pitch = between(0.75, 1.15);
  const hull = pick(steel.hulls);
  for (let moment = 0.12; moment < time;) {
    const part = moment / time;
    const rate = pitch * (1.1 + 1.1 * part) * jitter(0.06);
    kit.strike(hull, at + moment, {
      rate,
      to: rate * 1.12,
      volume: between(0.25, 0.5) * (0.3 + 0.7 * part),
      ring: 0.11
    });
    // It holds for a moment now and then
    moment += (0.07 - 0.048 * part) * jitter(0.4) + (Math.random() < 0.1 ? 0.12 : 0);
  }
  kit.done();
}
