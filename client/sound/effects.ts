import type { LaunchSound } from "./events";
import type { Bus } from "./mixer";

/**
 * The sound effects, made in the browser: a sound for a shot by the sort of the weapon, a rumble for
 * an explosion, a click for what lands without exploding, and the sounds of what happens to the tanks
 * and to the dirt (docs/PLAN.md, 3.7). Which of them is made when is told in events.ts.
 */

/** How loud the effects are all together, from 0 to 1. */
export const EFFECTS_VOLUME = 0.3;
/** The least time between two clicks, in milliseconds: many things that land at once are one click. */
const CLICK_GAP = 80;
/**
 * The least time between two of the same sound of a tank, of the dirt or of a shot, in milliseconds:
 * what happens to many at once is heard once, and not as many times as loud.
 */
const SAME_GAP = 90;
/** How loud the flight tone is, before the volume of all the effects: it is on for long, so it is quiet. */
const FLIGHT_VOLUME = 0.07;
/** How long the flight tone goes on after its pitch was last told, in seconds: it never hangs when the telling stops. */
const FLIGHT_HOLD = 0.25;

/** The chirp of a thrown bomb: from where it starts, up to where it turns, and how low it dips between two sweeps, in hertz. */
const CHIRP_LOW = 1500;
const CHIRP_HIGH = 9000;
const CHIRP_DIP = 4500;
/** Between which pitches the sound of a ball of a Funky Bomb jumps, in hertz: as measured. */
const BALL_LOW = 150;
const BALL_HIGH = 3000;

/**
 * The echoes of the tail of a sound: how long each waits, in seconds, and how much of what it hears it gives
 * back. Each feeds back into the sound, so it repeats softer and softer; together they give back less than
 * all of it (0.28 + 0.2), so they always die away. A room of our own, not of the original.
 */
const ECHOES: readonly (readonly [number, number])[] = [
  [0.018, 0.28],
  [0.041, 0.2]
];
/**
 * How loud an explosion and a nuclear weapon are, before the volume of all the effects. Their sounds have a
 * crack, a body, debris and a tail besides the rumble and the tone they had alone, and these keep them as loud
 * as before against the music and the other effects, within about 2 dB (measured after the limiter: the
 * loudest 0.4 s of each, against the sounds they replaced, from a Baby Missile to a Nuke).
 */
const EXPLOSION_LEVEL = 0.64;
const NUKE_LEVEL = 0.88;
/**
 * The one echo of the tail of burning Napalm, as on the page the sound was made on (issue 236): longer than those of
 * an explosion, and it gives back a quarter, so that it dies away.
 */
const FLAME_ECHO: readonly (readonly [number, number])[] = [[0.05, 0.25]];
/**
 * How loud burning Napalm, a roller that rolls and a digger that digs are, before the volume of all the effects:
 * measured after the limiter as the explosions were, against the burn that was before, an explosion and the rest of
 * the effects (PR of the second round of issue 236).
 */
const BURN_LEVEL = 0.7;
const ROLL_LEVEL = 0.4;
const DIG_LEVEL = 0.7;
/** How long a sound that goes on goes on after it was last told, in seconds: it never hangs when the telling stops. */
const HELD_HOLD = 0.3;
/** How long a roller and a digger take to fall silent when they are done, in seconds: not a click. */
const ROLL_RELEASE = 0.25;
const DIG_RELEASE = 0.2;
/**
 * The least that a digger digs to the ear, in seconds. Its heads are done in about a tenth of a second, as in the
 * original, and are told on the ground once or twice: so short a rasp would be only a tick, with no bite in it.
 */
const DIG_LEAST = 0.5;
/**
 * The high whine under the jumping tones of a ball of a Funky Bomb: its pitch, how loud it swells, and its echo (how
 * long it waits, and how much it gives back). Our own, from the page the sound was made on (issue 236).
 */
const WHINE_PITCH = 2300;
const WHINE_VOLUME = 0.06;
const WHINE_ECHO = [0.09, 0.4] as const;
/**
 * The clang of a tank that is hit, as of a bell of thin steel: its lowest pitch, in hertz, and how much that differs
 * from one clang to another, as a share either way.
 */
const CLANG_PITCH = 380;
const CLANG_SPREAD = 0.06;
/** The tones of the clang: each a share of the lowest pitch, out of tune with each other as those of a plate are, and how loud. */
const CLANG_TONES: readonly (readonly [number, number])[] = [
  [1, 0.5],
  [2.32, 0.35],
  [4.25, 0.22],
  [6.63, 0.12]
];
/** How loud the clang is for the hardest hit: it is heard over the explosion, and does not make it louder (measured after the limiter). */
const CLANG_LEVEL = 0.5;
/** A hit that takes this much energy or more clangs the loudest and the longest. */
const CLANG_FULL = 50;

/** A factor of 1, more or less by at most a share, by chance: so that a sound is not the same every time. */
export function jitter(share: number, random: () => number = Math.random) {
  return 1 + (random() * 2 - 1) * share;
}

/**
 * The trial of explosions that are not alike (issue 290, the hidden page #/sounds): what is drawn by chance for each.
 * - now: nothing, as it is.
 * - crackle: one of the crackles, over the blast as it is.
 * - blast: one of the crackles and one of the blasts.
 * - mixed: two of the crackles, one after the other, and one of the blasts.
 */
export type ExplosionTrial = "now" | "crackle" | "blast" | "mixed";

/** The crackles that can follow a blast, and how loud each is: made about as loud as each other (measured). */
export const CRACKLES = { gravel: 0.3, stones: 1.5, pops: 0.45, shards: 0.75, rain: 0.22 };
export type Crackle = keyof typeof CRACKLES;

/** The blasts, and how loud each is: made about as loud as each other (measured). */
export const BLASTS = { plain: 0.92, sharp: 1.02, deep: 0.62, double: 0.5, rolling: 0.92 };
export type Blast = keyof typeof BLASTS;

/** What was drawn for an explosion, for the trial page to tell. */
export interface Drawn {
  blast: Blast;
  crackles: Crackle[];
}

/** One of some things by chance, but not one that was just drawn: so that no two in a row are alike. */
export function draw<Thing>(things: readonly Thing[], not: readonly Thing[] = [], random: () => number = Math.random) {
  const left = things.filter((thing) => !not.includes(thing));
  return left[Math.min(left.length - 1, Math.floor(random() * left.length))];
}

/** A number between two, by chance. */
const between = (least: number, most: number) => least + (most - least) * Math.random();

type AudioContextClass = typeof AudioContext;

/** The sounds that go on for as long as what makes them: a roller that rolls, and the heads of a digger that dig. */
type HeldSound = "roll" | "dig";

/**
 * A sound that goes on: what is heard goes through its envelope, and its sources run until it is let go. The sources
 * all stop at the same moment, so the first of them tells when all of it can be let go.
 */
interface Held {
  envelope: GainNode;
  level: number;
  /** How long it takes to fall silent, in seconds. */
  release: number;
  /** Until when it is heard at least, on the clock of the sound, when it is let go by being told to stop. */
  least: number;
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  /** Lets it go when it has not been told for a while: the telling can stop without a word, as when a view is left. */
  timer: ReturnType<typeof setTimeout> | null;
}

/** Takes away what was set to happen to a value, without a jump where the browser can hold it. */
function hold(param: AudioParam, at: number) {
  if (typeof param.cancelAndHoldAtTime === "function") param.cancelAndHoldAtTime(at);
  else param.cancelScheduledValues(at);
}

/**
 * One sound made of many parts, which go to its input: a level of its own, and a tail of echoes if it has one.
 * Each part that is made is told to it (`made`), and when the sound is made (`done`) the echoes are cut off
 * where the last part ends, and all of the sound is let go when that part has stopped. So the echoes, which
 * feed back into the sound, never ring on or keep the nodes alive.
 */
interface Voice {
  input: GainNode;
  made(part: AudioScheduledSourceNode | undefined, end: number): void;
  done(): void;
}

function voice(
  context: AudioContext,
  out: AudioNode,
  level: number,
  tail: boolean,
  echoes: readonly (readonly [number, number])[] = ECHOES
): Voice {
  const input = context.createGain();
  input.gain.value = level;
  input.connect(out);
  const nodes: AudioNode[] = [input];
  const loops: GainNode[] = [];
  if (tail) {
    for (const [wait, back] of echoes) {
      const delay = context.createDelay(0.1);
      delay.delayTime.value = wait;
      const feedback = context.createGain();
      feedback.gain.value = back;
      input.connect(delay).connect(feedback).connect(input);
      nodes.push(delay, feedback);
      loops.push(feedback);
    }
  }
  let last: { part: AudioScheduledSourceNode; end: number } | null = null;
  const release = () => nodes.forEach((node) => node.disconnect());
  return {
    input,
    made(part, end) {
      if (part && (!last || end >= last.end)) last = { part, end };
    },
    done() {
      if (!last) return release();
      for (const loop of loops) loop.gain.setValueAtTime(0, last.end);
      last.part.onended = release;
    }
  };
}

export class Effects {
  /** @param bus The master bus of the device (mixer.ts), which the effects go through. Without it they go to the speakers. */
  constructor(private readonly bus?: () => Bus | null) {}

  private enabled = false;
  private context: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private clicked = 0;
  /** When each of the sounds that are not repeated at once was last made. */
  private made = new Map<string, number>();
  private flightTone = false;
  /** The one voice of the flight tone, once it has been heard: it is silent between the shots. */
  private flying: { oscillator: OscillatorNode; gain: GainNode } | null = null;
  /** The sounds that go on now, one of each however many make it. */
  private held = new Map<HeldSound, Held>();
  /** What is drawn by chance for each explosion (issue 290), and what was drawn for the last one. */
  private trial: ExplosionTrial = "now";
  private drawn: Drawn = { blast: "plain", crackles: [] };

  /** Which trial of explosions that are not alike is heard, from the page #/sounds. */
  setTrial(trial: ExplosionTrial) {
    this.trial = trial;
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (enabled) this.touched();
    else this.silence();
  }

  /**
   * Silences at once all that goes on: the flight tone, a roll and a dig. For when what makes them is gone: the
   * round is over, or the field is no longer shown.
   */
  silence() {
    this.flight(null);
    for (const [kind, sound] of this.held) this.letGo(kind, sound, true);
  }

  /** Whether a projectile in flight is heard as a tone (see flight). */
  setFlightTone(enabled: boolean) {
    this.flightTone = enabled;
    if (!enabled) this.flight(null);
  }

  /** The user touched the page: a browser lets sound be made only after that. */
  touched() {
    if (this.enabled && this.context?.state === "suspended") void this.context.resume();
  }

  /**
   * A tank fires. Each sort of weapon has a sound of its own, all of them short: a pop for the smallest
   * missile, a thump for an ordinary one, a deep boom for a heavy one, a thump with a chirp for what
   * splits, a hollow knock for a roller, a dull thud for what moves dirt, a whoosh for napalm and a
   * blip for a tracer.
   */
  launch(sound: LaunchSound) {
    if (sound === "none" || this.often(`launch-${sound}`)) return;
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    if (sound === "pop") {
      this.tone(context, out, "triangle", 520, 170, now, 0.07, 0.5);
      this.rumble(context, out, 3000, 800, now, 0.05, 0.25);
    } else if (sound === "heavy") {
      // The report of a big gun, a deep thump, and the whoosh of the exhaust, with a tail
      const shot = voice(context, out, 1, true);
      shot.made(this.crack(context, shot.input, now, 0.04, 0.8, 800), now + 0.04);
      shot.made(this.tone(context, shot.input, "sine", 45, 26, now, 0.35, 0.8), now + 0.35);
      shot.made(this.rumble(context, shot.input, 300, 80, now, 0.2, 0.6), now + 0.2);
      shot.made(this.body(context, shot.input, 900, 0.6, now, 0.45, 0.5), now + 0.45);
      shot.done();
    } else if (sound === "cluster") {
      this.tone(context, out, "triangle", 200, 60, now, 0.2, 0.7);
      this.rumble(context, out, 1800, 300, now, 0.15, 0.4);
      this.tone(context, out, "square", 300, 900, now + 0.02, 0.12, 0.12);
    } else if (sound === "roller") {
      this.tone(context, out, "sine", 140, 70, now, 0.18, 0.8);
      this.tone(context, out, "sine", 110, 60, now + 0.09, 0.14, 0.4);
    } else if (sound === "earth") {
      this.tone(context, out, "sine", 90, 40, now, 0.2, 0.6);
      this.rumble(context, out, 700, 120, now, 0.25, 0.7);
    } else if (sound === "napalm") {
      this.tone(context, out, "triangle", 150, 50, now, 0.15, 0.5);
      // The filter opens and does not close: a whoosh
      this.rumble(context, out, 400, 2600, now, 0.3, 0.45);
    } else if (sound === "tracer") {
      this.tone(context, out, "square", 1400, 700, now, 0.08, 0.18);
    } else {
      // A shot: a crack, a short thump and a whoosh, with a tail
      const shot = voice(context, out, 1, true);
      shot.made(this.crack(context, shot.input, now, 0.025, 0.7, 1200), now + 0.025);
      shot.made(this.tone(context, shot.input, "sine", 70, 40, now, 0.16, 0.7), now + 0.16);
      shot.made(this.body(context, shot.input, 1100, 0.6, now, 0.3, 0.4), now + 0.3);
      shot.done();
    }
  }

  /**
   * A tank falls: a whistle that sinks for as long as the tank is shown falling, and a thud when it
   * lands, the heavier the further it fell. A short fall is only the thud.
   *
   * @param time How long the tank falls, in seconds.
   */
  fall(time: number) {
    if (this.often("fall")) return;
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    const long = Math.min(1.5, Math.max(0, time));
    const size = Math.min(1, long / 0.7);
    if (long > 0.2) this.whistle(context, out, 900, 900 - 500 * size, now, long, 0.14);
    this.tone(context, out, "sine", 95, 35, now + long, 0.16, 0.4 + 0.4 * size);
    this.rumble(context, out, 500, 100, now + long, 0.12, 0.25 + 0.25 * size);
  }

  /** A tank is destroyed: a crunch and a buzz that sinks. The explosion of the tank comes a moment later. */
  destroyed() {
    if (this.often("destroyed")) return;
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    this.rumble(context, out, 3000, 200, now, 0.25, 0.6);
    this.tone(context, out, "square", 220, 40, now, 0.45, 0.25);
  }

  /**
   * A shield takes a hit: a zap, an arc of bright noise that sparks on and off many times, unevenly, over a low buzz. Its
   * length and its pitch differ a little each time.
   */
  shieldHit() {
    if (this.often("shield-hit")) return;
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    const time = 0.3 * jitter(0.15);
    const pitch = jitter(0.08);
    this.sparks(context, out, 3200 * pitch, now, time, 0.3);
    this.tone(context, out, "sawtooth", 120 * pitch, 100 * pitch, now, time, 0.1);
  }

  /**
   * A tank is hit: a clang of metal on top of the explosion, louder and longer the more energy it takes, and a little
   * higher or lower each time. Many hit at once are one clang.
   *
   * @param damage How much energy the explosion takes from the tank, from 0 to 100.
   */
  tankHit(damage: number) {
    if (damage <= 0 || this.often("tank-hit")) return;
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    const size = Math.min(1, damage / CLANG_FULL);
    const pitch = CLANG_PITCH * jitter(CLANG_SPREAD);
    const level = (0.4 + 0.6 * size) * CLANG_LEVEL;
    const time = 0.25 + 0.35 * size;
    this.crack(context, out, now, 0.012, level * 0.5, 3000);
    // The higher a tone is, the sooner it dies away
    CLANG_TONES.forEach(([share, loud], i) => {
      const tone = pitch * share;
      this.tone(context, out, "sine", tone, tone * 0.995, now, time / (1 + 0.35 * i), level * loud);
    });
  }

  /** A shield is gone: a tone that sinks away, with a few sparks. */
  shieldDown() {
    if (this.often("shield-down")) return;
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    this.tone(context, out, "sawtooth", 900, 120, now, 0.35, 0.2);
    this.crackle(context, out, now, 0.25, 0.3);
  }

  /** A Force Shield throws a projectile back: a springy tone that jumps up. */
  bounce() {
    if (this.often("bounce")) return;
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    this.tone(context, out, "triangle", 350, 1100, now, 0.14, 0.35);
    this.tone(context, out, "sine", 1600, 1500, now + 0.02, 0.1, 0.12);
  }

  /** A Mag Deflector pushes a projectile away: a low hum that swells upwards. */
  push() {
    if (this.often("push")) return;
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    this.tone(context, out, "sawtooth", 140, 260, now, 0.3, 0.2);
    this.tone(context, out, "square", 70, 130, now, 0.3, 0.12);
  }

  /**
   * Dirt lands: a soft, dull thud with no pitch, longer the more of it there is.
   *
   * @param amount How much dirt, from 0 (a little) to 1 (a lot).
   */
  dirt(amount: number) {
    if (this.often("dirt")) return;
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const size = Math.min(1, Math.max(0, amount));
    this.rumble(context, out, 500, 90, context.currentTime, 0.25 + 0.35 * size, 0.35 + 0.3 * size);
  }

  /** Lightning strikes: a sharp crack, then thunder that rolls away. */
  thunder() {
    if (this.often("thunder")) return;
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    this.rumble(context, out, 7000, 900, now, 0.08, 0.8);
    this.tone(context, out, "sawtooth", 2400, 200, now, 0.1, 0.15);
    this.rumble(context, out, 500, 60, now + 0.05, 1.4, 0.6);
    this.rumble(context, out, 300, 50, now + 0.35, 1, 0.35);
  }

  /**
   * The flight tone of the original: one tone for as long as something flies, whose pitch is told
   * again and again and glides from one telling to the next. It has one voice however many fly, and
   * it dies away by itself a moment after the last telling. It is a setting of its own, off until it is
   * turned on, and is not heard when the effects are off.
   *
   * @param pitch In hertz, or null when nothing flies.
   */
  flight(pitch: number | null) {
    if (pitch === null || !this.flightTone || !this.enabled) {
      if (!this.flying || !this.context) return;
      const now = this.context.currentTime;
      hold(this.flying.gain.gain, now);
      this.flying.gain.gain.setTargetAtTime(0, now, 0.02);
      return;
    }
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    try {
      if (!this.flying) {
        // A square wave, as of the PC speaker, dulled a little so that it does not sting
        const oscillator = context.createOscillator();
        oscillator.type = "square";
        oscillator.frequency.setValueAtTime(pitch, now);
        const filter = context.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 2400;
        const gain = context.createGain();
        gain.gain.setValueAtTime(0, now);
        oscillator.connect(filter).connect(gain).connect(out);
        oscillator.start(now);
        this.flying = { oscillator, gain };
      }
      const { oscillator, gain } = this.flying;
      hold(oscillator.frequency, now);
      oscillator.frequency.setTargetAtTime(pitch, now, 0.03);
      hold(gain.gain, now);
      gain.gain.setTargetAtTime(FLIGHT_VOLUME, now, 0.02);
      gain.gain.setTargetAtTime(0, now + FLIGHT_HOLD, 0.04);
    } catch {
      // No tone, then: the game goes on without it
    }
  }

  /**
   * Something explodes: a sharp crack, a bright body of noise, a dull rumble that closes over a deep tone,
   * debris that crackles and fades, and a short tail. The larger the explosion, the longer and deeper it is and
   * the more debris there is.
   */
  explode(radius: number) {
    if (this.trial !== "now") {
      const blast = this.trial === "crackle" ? "plain" : draw(Object.keys(BLASTS) as Blast[], [this.drawn.blast]);
      const first = draw(Object.keys(CRACKLES) as Crackle[], this.drawn.crackles);
      const crackles = this.trial === "mixed" ? [first, draw(Object.keys(CRACKLES) as Crackle[], [first])] : [first];
      this.explodeAs(radius, { blast, crackles });
      return;
    }
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    const size = Math.min(1, Math.max(0, (radius - 10) / 140));
    const time = 0.5 + 1.1 * size;
    const sound = voice(context, out, EXPLOSION_LEVEL, true);
    const input = sound.input;
    sound.made(this.crack(context, input, now, 0.03, 0.9, 2500), now + 0.03);
    sound.made(this.body(context, input, 1500, 0.7, now, 0.35 + 0.3 * size, 0.55), now + 0.35 + 0.3 * size);
    sound.made(this.rumble(context, input, 700, 70, now, time, 0.7), now + time);
    sound.made(this.tone(context, input, "sine", 60 - 20 * size, 30, now, time * 0.9, 0.7), now + time * 0.9);
    this.debris(context, sound, now + 0.02, time * 0.8, 10 + Math.round(18 * size), 0.25);
    sound.done();
  }

  /** What was drawn for the last explosion of a trial. */
  lastDrawn(): Drawn {
    return this.drawn;
  }

  /**
   * An explosion with a blast and crackles that are told (issue 290). The blast has the tail of echoes, and the crackles
   * do not: so short echoes ring each bit of them at the same pitch, and make them all sound alike.
   */
  explodeAs(radius: number, drawn: Drawn) {
    this.drawn = drawn;
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    const size = Math.min(1, Math.max(0, (radius - 10) / 140));
    const blast = voice(context, out, EXPLOSION_LEVEL * BLASTS[drawn.blast], true);
    this.blast(context, blast, drawn.blast, now, size);
    blast.done();
    let at = now + 0.06;
    for (const crackle of drawn.crackles) {
      const time = (0.55 + 0.75 * size) * between(0.8, 1.25);
      // The larger the explosion, the louder, as its blast is; and of two, each a little softer
      const level = CRACKLES[crackle] * (0.75 + 1.1 * size) * (drawn.crackles.length > 1 ? 0.85 : 1);
      const sound = voice(context, out, EXPLOSION_LEVEL * level, false);
      this[crackle](context, sound, at, time, size);
      sound.done();
      at += time * 0.45;
    }
  }

  /** The blast of an explosion, without its crackle: one of BLASTS. */
  private blast(context: AudioContext, sound: Voice, kind: Blast, at: number, size: number) {
    const { input } = sound;
    const crack = (start: number, length: number, volume: number, lowest: number) =>
      sound.made(this.crack(context, input, start, length, volume, lowest), start + length);
    const body = (start: number, pitch: number, length: number, volume: number) =>
      sound.made(this.body(context, input, pitch, 0.7, start, length, volume), start + length);
    const rumble = (start: number, from: number, to: number, length: number, volume: number) =>
      sound.made(this.rumble(context, input, from, to, start, length, volume, Math.random() * 0.9), start + length);
    const tone = (start: number, from: number, to: number, length: number, volume: number) =>
      sound.made(this.tone(context, input, "sine", from, to, start, length, volume), start + length);
    const time = 0.5 + 1.1 * size;
    const low = 60 - 20 * size;
    if (kind === "sharp") {
      // Near and dry: a hard, bright bang that is soon over
      crack(at, 0.06, 1, 1800);
      body(at, 2600, 0.22 + 0.2 * size, 0.9);
      rumble(at, 1600, 150, time * 0.55, 0.6);
      tone(at, low * 2.2, 45, time * 0.4, 0.8);
    } else if (kind === "deep") {
      // Dull and heavy: hardly a crack, and a boom that goes on
      body(at, 420, 0.5 + 0.4 * size, 0.8);
      rumble(at, 380, 55, time * 1.45, 0.95);
      tone(at, low * 1.1, 26, time * 1.3, 0.9);
    } else if (kind === "double") {
      // Two bangs close together, the second duller
      const second = at + between(0.11, 0.19);
      crack(at, 0.03, 0.9, 2500);
      body(at, 1700, 0.14, 0.7);
      tone(at, low * 1.5, 40, 0.14, 0.7);
      crack(second, 0.04, 0.8, 1500);
      body(second, 900, 0.35 + 0.3 * size, 0.7);
      rumble(second, 700, 70, time, 0.75);
      tone(second, low, 30, time * 0.9, 0.7);
    } else if (kind === "rolling") {
      // A bang that rolls away in waves, as thunder does
      crack(at, 0.03, 0.8, 2500);
      body(at, 1200, 0.2, 0.55);
      let start = at;
      for (let wave = 0; wave < 4; wave++) {
        rumble(start, between(450, 1000), 80, time * 0.5, 0.8 * (1 - wave * 0.19));
        start += time * between(0.16, 0.32);
      }
      tone(at, low, 30, time, 0.6);
    } else {
      crack(at, 0.03, 0.9, 2500);
      body(at, 1500, 0.35 + 0.3 * size, 0.55);
      rumble(at, 700, 70, time, 0.7);
      tone(at, low, 30, time * 0.9, 0.7);
    }
  }

  /** A crackle: fine gravel that patters down fast, dense at first and thinner later. */
  private gravel(context: AudioContext, sound: Voice, at: number, time: number) {
    const pitch = between(4200, 6500);
    this.gated(context, sound, pitch, 0.9, at, time, (part) =>
      Math.random() < 0.55 * (1 - part) + 0.08
        ? { volume: between(0.4, 1) * (1 - 0.7 * part), length: 0.004 }
        : { volume: 0, length: between(0.003, 0.014) }
    );
  }

  /** A crackle: a few heavy stones that knock as they land, one by one, further and further apart. */
  private stones(context: AudioContext, sound: Voice, at: number, time: number, size: number) {
    const count = 4 + Math.round(between(0, 2) + 3 * size);
    for (let i = 0; i < count; i++) {
      const start = at + 0.08 + time * 1.2 * ((i + between(0, 0.8)) / count) ** 1.3;
      const loud = 1 - 0.55 * (i / count);
      const pitch = between(380, 1000);
      sound.made(this.body(context, sound.input, pitch, 7, start, 0.09, 2.2 * loud), start + 0.09);
      sound.made(
        this.tone(context, sound.input, "triangle", pitch, pitch * 0.8, start, 0.05, 0.3 * loud),
        start + 0.05
      );
    }
  }

  /** A crackle: loud pops in a few clumps with silence between them, as of firecrackers. */
  private pops(context: AudioContext, sound: Voice, at: number, time: number, size: number) {
    const clumps = 2 + Math.round(between(0, 1) + size);
    for (let clump = 0; clump < clumps; clump++) {
      let start = at + 0.05 + time * ((clump + between(0, 0.5)) / clumps);
      const count = 2 + Math.floor(between(0, 4));
      for (let i = 0; i < count; i++) {
        const length = between(0.012, 0.03);
        const loud = between(0.7, 1.1) * (1 - 0.4 * (clump / clumps));
        sound.made(this.crack(context, sound.input, start, length, loud, between(900, 2200)), start + length);
        start += between(0.018, 0.05);
      }
    }
  }

  /** A crackle: shards of metal and glass that tinkle as they come down, each with a pitch of its own. */
  private shards(context: AudioContext, sound: Voice, at: number, time: number, size: number) {
    const count = 8 + Math.round(between(0, 4) + 8 * size);
    for (let i = 0; i < count; i++) {
      const start = at + 0.04 + time * 1.1 * Math.random();
      const pitch = between(2200, 6800);
      const length = between(0.05, 0.16);
      const loud = between(0.1, 0.22) * (1 - (0.6 * (start - at)) / (time * 1.2));
      sound.made(this.tone(context, sound.input, "sine", pitch, pitch * 0.99, start, length, loud), start + length);
    }
  }

  /** A crackle: earth that rains down in gusts, a rushing noise that comes and goes and sinks. */
  private rain(context: AudioContext, sound: Voice, at: number, time: number) {
    this.gated(
      context,
      sound,
      between(1600, 2600),
      0.6,
      at + 0.05,
      time * 1.25,
      (part) => ({
        volume: between(0.1, 1) * Math.sin(Math.PI * Math.min(1, 0.25 + part)),
        length: between(0.03, 0.09)
      }),
      0.35
    );
  }

  /**
   * Noise in a band that is made louder and softer piece by piece, as told for each part of the time (from 0 to 1): for
   * what is too many to make one by one.
   *
   * @param sinks How low the band ends, as a share of where it starts.
   */
  private gated(
    context: AudioContext,
    sound: Voice,
    pitch: number,
    width: number,
    at: number,
    time: number,
    piece: (part: number) => { volume: number; length: number },
    sinks = 1
  ) {
    if (!this.noise) return;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const band = context.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.setValueAtTime(pitch, at);
    band.frequency.exponentialRampToValueAtTime(pitch * sinks, at + time);
    band.Q.value = width;
    const gate = context.createGain();
    gate.gain.setValueAtTime(0, at);
    for (let moment = 0; moment < time;) {
      const { volume, length } = piece(moment / time);
      gate.gain.setTargetAtTime(volume, at + moment, Math.min(0.012, length / 4));
      moment += length;
    }
    gate.gain.setTargetAtTime(0, at + time, 0.01);
    source.connect(band).connect(gate).connect(sound.input);
    source.start(at, Math.random() * 0.9);
    source.stop(at + time + 0.06);
    sound.made(source, at + time + 0.06);
  }

  /**
   * A nuclear weapon goes off: a sharp crack, then a low, creaking growl for as long as the ball of
   * plasma is shown, over a deep roar with embers crackling in it that rolls on a little after it, and a
   * short tail. The growl is after the PC
   * speaker of the original: a square wave that jumps between low pitches. The larger the weapon,
   * the deeper: a Baby Nuke is a small one of these, a Nuke a large one.
   *
   * @param time How long the explosion is shown, in seconds.
   */
  nuke(radius: number, time: number) {
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    const size = Math.min(1, Math.max(0, (radius - 60) / 100));
    const sound = voice(context, out, NUKE_LEVEL, true);
    const input = sound.input;
    // The crack of the flash
    sound.made(this.crack(context, input, now, 0.12, 1, 3000), now + 0.12);
    sound.made(this.growl(context, input, 62 - 14 * size, now + 0.03, time, 0.6), now + 0.03 + time);
    // The roar: noise that grows dull slowly, over a tone that sinks below hearing, with embers crackling in it
    const roar = time * 1.3;
    sound.made(this.rumble(context, input, 500 - 150 * size, 50, now + 0.05, roar, 0.8), now + 0.05 + roar);
    sound.made(this.tone(context, input, "sine", 50 - 15 * size, 22, now + 0.05, roar, 0.7), now + 0.05 + roar);
    this.debris(context, sound, now + 0.05, time * 0.8, 14, 0.3);
    sound.done();
  }

  /**
   * A bomb that a Funky Bomb threw flies: a chirp of the PC speaker of the original, a square wave that shoots up
   * from a tone to the edge of hearing and comes back down as the bomb lands, dipping on the way once for each of
   * its sweeps. The higher the bomb is thrown, the longer the chirp and the more sweeps in it. The pitches are our
   * own, after the measured ones: the original goes far above what can be heard (docs/ORIGINAL.md, "Sounds").
   *
   * @param time How long the bomb flies, in seconds.
   * @param sweeps How many times the chirp sweeps up and down.
   */
  chirp(time: number, sweeps: number) {
    const audio = this.audio();
    if (!audio || time <= 0) return;
    const { context, out } = audio;
    const now = context.currentTime;
    const count = Math.max(1, Math.round(sweeps));
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "square";
    oscillator.frequency.setValueAtTime(CHIRP_LOW, now);
    for (let sweep = 0; sweep < count; sweep++) {
      const from = now + (time * sweep) / count;
      const part = time / count;
      // Up fast, down to a dip between two sweeps, and all the way down at the end of the last
      oscillator.frequency.exponentialRampToValueAtTime(CHIRP_HIGH, from + part * 0.6);
      oscillator.frequency.exponentialRampToValueAtTime(sweep === count - 1 ? CHIRP_LOW : CHIRP_DIP, from + part);
    }
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.setValueAtTime(0.09, now + time);
    gain.gain.linearRampToValueAtTime(0, now + time + 0.005);
    oscillator.connect(gain).connect(out);
    oscillator.start(now);
    oscillator.stop(now + time + 0.02);
  }

  /**
   * A ball of a Funky Bomb grows: the PC speaker of the original jumps from one pitch to another, any pitch from
   * low to high, and holds each a little longer than the one before. Measured: pitches from 150 to 3,000 Hz, held
   * from a few milliseconds at first to some 25 at the end (docs/ORIGINAL.md, "Sounds").
   *
   * @param time How long the ball grows, in seconds.
   */
  funkyBall(time: number) {
    const audio = this.audio();
    if (!audio || time <= 0) return;
    const { context, out } = audio;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "square";
    for (let moment = 0; moment < time; moment += 0.004 + 0.022 * (moment / time)) {
      oscillator.frequency.setValueAtTime(BALL_LOW + (BALL_HIGH - BALL_LOW) * Math.random(), now + moment);
    }
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.setValueAtTime(0.09, now + time);
    gain.gain.linearRampToValueAtTime(0, now + time + 0.005);
    oscillator.connect(gain).connect(out);
    oscillator.start(now);
    oscillator.stop(now + time + 0.02);
    this.whine(context, out, now, time);
  }

  /**
   * The whine under a ball of a Funky Bomb ("ujellus", issue 236): a high, pure tone that swells while the ball grows,
   * rings out after it, and is heard once more a moment later as an echo. The jumping tones above it stay as measured.
   */
  private whine(context: AudioContext, out: AudioNode, at: number, time: number) {
    const oscillator = context.createOscillator();
    oscillator.type = "sine";
    oscillator.frequency.value = WHINE_PITCH;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(WHINE_VOLUME, at + time * 0.3);
    gain.gain.exponentialRampToValueAtTime(0.001, at + time + 0.4);
    // The echo is of the whine as it swells and rings out, so it dies away with it
    const [wait, back] = WHINE_ECHO;
    const delay = context.createDelay(0.2);
    delay.delayTime.value = wait;
    const echo = context.createGain();
    echo.gain.value = back;
    oscillator.connect(gain).connect(out);
    gain.connect(delay).connect(echo).connect(out);
    oscillator.start(at);
    oscillator.stop(at + time + 0.6);
    oscillator.onended = () => [gain, delay, echo].forEach((node) => node.disconnect());
  }

  /** A Plasma Blast: a rising hum of energy that breaks into a crackle. */
  plasma(radius: number) {
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    const time = 0.5 + Math.min(1, radius / 150) * 0.6;
    this.tone(context, out, "sawtooth", 90, 520, now, time, 0.35);
    this.tone(context, out, "square", 183, 1040, now, time, 0.12);
    this.crackle(context, out, now + time * 0.4, time * 0.9, 0.5);
  }

  /**
   * Napalm burns: the crack as it catches fire, the low roar of the flames, a high sizzle that flickers over them,
   * the body of the flames, embers that pop on top, and a short tail. Hot Napalm roars louder and sizzles hotter, with
   * a quicker flicker. It lasts about as long as the flames are shown.
   */
  burn(hot: boolean) {
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    // The flames burn for 0.9 s, as in the original (BURN_TIME): the roar dies away a little after them
    const time = 1.4;
    const sound = voice(context, out, BURN_LEVEL, true, FLAME_ECHO);
    const input = sound.input;
    sound.made(this.crack(context, input, now, 0.05, 0.5, 1800), now + 0.05);
    sound.made(this.rumble(context, input, 800, 120, now, time, hot ? 0.55 : 0.4), now + time);
    sound.made(this.sizzle(context, input, now + 0.05, time, hot ? 0.5 : 0.35, hot), now + 0.05 + time);
    sound.made(this.body(context, input, 1200, 0.6, now, time * 0.7, 0.25), now + time * 0.7);
    this.crackle(context, input, now + 0.15, time - 0.3, hot ? 0.6 : 0.4, sound);
    sound.done();
  }

  /**
   * Rollers roll: a heavy, chugging roll, a low tone that pulses over gravel and a rumble, for as long as it is told.
   * It has one voice however many roll, and dies away by itself a moment after the last telling.
   *
   * @param weight How heavy the heaviest that rolls is, from 0 (a Baby Roller) to 1 (a Heavy Roller): the heavier, the
   * deeper and slower. Null when none rolls: it falls silent at once.
   */
  rolling(weight: number | null) {
    this.keep("roll", weight);
  }

  /**
   * The heads of a digger or a sandhog dig: a scraping rasp that bites on and off, with a low bite as they set off, for
   * as long as it is told. It has one voice however many dig, and dies away by itself a moment after the last telling.
   *
   * @param weight How heavy the heaviest that digs is, from 0 (a Baby Digger) to 1 (a Heavy one): the heavier, the
   * lower. Null when none digs: it falls silent at once.
   */
  digging(weight: number | null) {
    this.keep("dig", weight);
  }

  /** Starts a sound that goes on, or keeps it going; or, with null, lets it go. */
  private keep(kind: HeldSound, weight: number | null) {
    const held = this.held.get(kind);
    if (weight === null || !this.enabled) {
      if (held) this.letGo(kind, held, !this.enabled);
      return;
    }
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    try {
      let sound = held;
      if (!sound) {
        const size = Math.min(1, Math.max(0, weight));
        sound = kind === "roll" ? this.roll(context, out, now, size) : this.dig(context, out, now, size);
        this.held.set(kind, sound);
      }
      // Up while it is told, and down by itself a moment after the last telling, on the clock of the sound
      const gain = sound.envelope.gain;
      hold(gain, now);
      gain.setTargetAtTime(sound.level, now, 0.02);
      gain.setTargetAtTime(0, now + HELD_HOLD, sound.release / 4);
      if (sound.timer) clearTimeout(sound.timer);
      sound.timer = setTimeout(
        () => {
          const now = this.held.get(kind);
          if (now) this.letGo(kind, now, true);
        },
        (HELD_HOLD + sound.release) * 1000 + 100
      );
    } catch {
      // Not heard, then: the game goes on without it
    }
  }

  /**
   * Silences a sound that goes on, and lets all of it go when it has stopped. Told to stop, it is heard for its least
   * time first; at once, it is silenced now.
   */
  private letGo(kind: HeldSound, sound: Held, atOnce = false) {
    this.held.delete(kind);
    if (sound.timer) clearTimeout(sound.timer);
    sound.timer = null;
    const context = this.context;
    if (!context) return;
    try {
      const now = atOnce ? context.currentTime : Math.max(context.currentTime, sound.least);
      const gain = sound.envelope.gain;
      hold(gain, context.currentTime);
      if (now > context.currentTime) gain.setTargetAtTime(sound.level, context.currentTime, 0.02);
      gain.setTargetAtTime(0, now, sound.release / 4);
      const end = now + sound.release;
      sound.sources.forEach((source) => source.stop(end));
      sound.sources[0].onended = () => sound.nodes.forEach((node) => node.disconnect());
    } catch {
      sound.nodes.forEach((node) => node.disconnect());
    }
  }

  /** The beginning of a sound that goes on: its envelope, silent until it is told. */
  private heldSound(
    context: AudioContext,
    out: AudioNode,
    at: number,
    level: number,
    release: number,
    least = 0
  ): Held {
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, at);
    envelope.connect(out);
    return { envelope, level, release, least: at + least, sources: [], nodes: [envelope], timer: null };
  }

  /** Noise that goes on, from anywhere in the second of noise. */
  private noiseFor(context: AudioContext, sound: Held, at: number) {
    const source = context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    source.start(at, Math.random() * 0.9);
    sound.sources.push(source);
    sound.nodes.push(source);
    return source;
  }

  /**
   * A gain that a wave of its own turns up and down around a middle: for a pulse with a square wave, for a flicker
   * with a sine.
   */
  private pulse(
    context: AudioContext,
    sound: Held,
    at: number,
    middle: number,
    depth: number,
    rate: number,
    type: OscillatorType
  ) {
    const gain = context.createGain();
    gain.gain.value = middle;
    const wave = context.createOscillator();
    wave.type = type;
    wave.frequency.value = rate;
    const amount = context.createGain();
    amount.gain.value = depth;
    wave.connect(amount).connect(gain.gain);
    wave.start(at);
    sound.sources.push(wave);
    sound.nodes.push(gain, wave, amount);
    return gain;
  }

  /** The roll of a roller (see rolling). */
  private roll(context: AudioContext, out: AudioNode, at: number, weight: number): Held {
    const sound = this.heldSound(context, out, at, ROLL_LEVEL, ROLL_RELEASE);
    const { envelope } = sound;
    // The chug: a low sawtooth, dulled, that a square wave turns on and off
    const saw = context.createOscillator();
    saw.type = "sawtooth";
    saw.frequency.value = 48 - 14 * weight;
    const dull = context.createBiquadFilter();
    dull.type = "lowpass";
    dull.frequency.value = 220;
    const chug = this.pulse(context, sound, at, 0.3, 0.27, 6.5 - 1.5 * weight, "square");
    saw.connect(dull).connect(chug).connect(envelope);
    saw.start(at);
    sound.sources.push(saw);
    sound.nodes.push(saw, dull);
    // The gravel: noise in a low band
    const gravel = context.createBiquadFilter();
    gravel.type = "bandpass";
    gravel.frequency.value = 180;
    gravel.Q.value = 0.6;
    const gravelGain = context.createGain();
    gravelGain.gain.value = 0.24;
    this.noiseFor(context, sound, at).connect(gravel).connect(gravelGain).connect(envelope);
    // The rumble under it, which grows dull as the roller gets going
    const rumble = context.createBiquadFilter();
    rumble.type = "lowpass";
    rumble.frequency.setValueAtTime(300, at);
    rumble.frequency.setTargetAtTime(90, at, 1);
    const rumbleGain = context.createGain();
    rumbleGain.gain.value = 0.3;
    this.noiseFor(context, sound, at).connect(rumble).connect(rumbleGain).connect(envelope);
    sound.nodes.push(gravel, gravelGain, rumble, rumbleGain);
    return sound;
  }

  /** The dig of a digger or a sandhog (see digging). */
  private dig(context: AudioContext, out: AudioNode, at: number, weight: number): Held {
    const sound = this.heldSound(context, out, at, DIG_LEVEL, DIG_RELEASE, DIG_LEAST);
    const { envelope } = sound;
    // The rasp: noise in a band, that a square wave turns on and off
    const rasp = context.createBiquadFilter();
    rasp.type = "bandpass";
    rasp.frequency.value = 1100 - 250 * weight;
    rasp.Q.value = 0.8;
    const bite = this.pulse(context, sound, at, 0.33, 0.22, 9, "square");
    this.noiseFor(context, sound, at).connect(rasp).connect(bite).connect(envelope);
    sound.nodes.push(rasp);
    // The low bite as the heads set off: it ends by itself, and is silenced with the rest when they are done
    this.tone(context, envelope, "sine", 120 - 30 * weight, 60 - 15 * weight, at, 0.48, 0.165);
    return sound;
  }

  /** A beam: a short tone that falls from high to low. */
  zap() {
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    this.tone(context, out, "sawtooth", 1800, 220, context.currentTime, 0.3, 0.35);
  }

  /** Something lands without exploding: a small click. */
  click() {
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const now = performance.now();
    if (now - this.clicked < CLICK_GAP) return;
    this.clicked = now;
    this.tone(context, out, "square", 1100, 500, context.currentTime, 0.04, 0.25);
  }

  /** Whether a sound was made only just now, and so is not made again. When not, it counts as made now. */
  private often(sound: string) {
    if (!this.enabled) return true;
    const now = performance.now();
    if (now - (this.made.get(sound) ?? -Infinity) < SAME_GAP) return true;
    this.made.set(sound, now);
    return false;
  }

  /** What the sounds are made with, when the effects are on and the browser can make sound. */
  private audio() {
    if (!this.enabled) return null;
    try {
      if (!this.context) {
        const bus = this.bus?.() ?? null;
        const Context: AudioContextClass | undefined =
          window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextClass }).webkitAudioContext;
        if (!bus && !Context) return null;
        this.context = bus ? bus.context : new (Context as AudioContextClass)();
        this.out = this.context.createGain();
        this.out.gain.value = EFFECTS_VOLUME;
        // Loud sounds on top of each other are pressed together and not let through as they are
        const limiter = this.context.createDynamicsCompressor();
        this.out.connect(limiter).connect(bus ? bus.input : this.context.destination);
        // A second of noise, to cut the rumbles from
        this.noise = this.context.createBuffer(1, this.context.sampleRate, this.context.sampleRate);
        const samples = this.noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      if (this.context.state === "suspended") void this.context.resume();
      return this.out ? { context: this.context, out: this.out } : null;
    } catch {
      return null;
    }
  }

  /** A tone that slides from one pitch to another and dies away. */
  private tone(
    context: AudioContext,
    out: AudioNode,
    type: OscillatorType,
    from: number,
    to: number,
    at: number,
    time: number,
    volume: number
  ) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, at);
    oscillator.frequency.exponentialRampToValueAtTime(to, at + time);
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + time);
    oscillator.connect(gain).connect(out);
    oscillator.start(at);
    oscillator.stop(at + time + 0.02);
    return oscillator;
  }

  /** A whistle: a pure tone that comes in softly, slides from one pitch to another and is let go at the end. */
  private whistle(
    context: AudioContext,
    out: AudioNode,
    from: number,
    to: number,
    at: number,
    time: number,
    volume: number
  ) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(from, at);
    oscillator.frequency.exponentialRampToValueAtTime(to, at + time);
    gain.gain.setValueAtTime(0.001, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.04);
    gain.gain.setValueAtTime(volume, at + time * 0.8);
    gain.gain.exponentialRampToValueAtTime(0.001, at + time);
    oscillator.connect(gain).connect(out);
    oscillator.start(at);
    oscillator.stop(at + time + 0.02);
  }

  /**
   * A growl: a square wave that jumps from one low pitch to another many times a second, dulled so
   * that it creaks more than it buzzes. It swells at once, sinks a little in pitch as it goes on, and
   * dies away over its last third.
   */
  private growl(context: AudioContext, out: AudioNode, pitch: number, at: number, time: number, volume: number) {
    const oscillator = context.createOscillator();
    oscillator.type = "square";
    for (let moment = 0; moment < time; moment += 0.035 + Math.random() * 0.045) {
      const sunk = 1 - 0.3 * (moment / time);
      oscillator.frequency.setValueAtTime(pitch * sunk * (0.6 + 0.8 * Math.random()), at + moment);
    }
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.001, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.05);
    gain.gain.setValueAtTime(volume, at + time * 0.66);
    gain.gain.exponentialRampToValueAtTime(0.001, at + time);
    oscillator.connect(filter).connect(gain).connect(out);
    oscillator.start(at);
    oscillator.stop(at + time + 0.02);
    return oscillator;
  }

  /** The sparks of an arc: noise in a band that is on and off by chance every few thousandths of a second, and dies away. */
  private sparks(context: AudioContext, out: AudioNode, pitch: number, at: number, time: number, volume: number) {
    if (!this.noise) return;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const band = context.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = pitch;
    band.Q.value = 1.5;
    const gate = context.createGain();
    for (let moment = 0; moment < time; moment += 0.004 + Math.random() * 0.012) {
      // It starts with a spark, so that it is heard at once
      const on = moment === 0 || Math.random() < 0.6;
      gate.gain.setValueAtTime(on ? volume * (1 - moment / time) : 0, at + moment);
    }
    gate.gain.setValueAtTime(0, at + time);
    source.connect(band).connect(gate).connect(out);
    source.start(at, Math.random() * 0.9);
    source.stop(at + time + 0.02);
  }

  /** A crackle: many tiny bursts of bright noise at uneven moments, thinning out towards the end. */
  private crackle(context: AudioContext, out: AudioNode, at: number, time: number, volume: number, sound?: Voice) {
    if (!this.noise) return;
    const filter = context.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 1800;
    filter.connect(out);
    for (let moment = 0; moment < time; moment += 0.03 + Math.random() * 0.09) {
      const source = context.createBufferSource();
      source.buffer = this.noise;
      const gain = context.createGain();
      const start = at + moment;
      const loud = volume * (0.3 + 0.7 * Math.random()) * (1 - moment / time);
      gain.gain.setValueAtTime(loud, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.025);
      source.connect(gain).connect(filter);
      source.start(start, Math.random() * 0.9);
      source.stop(start + 0.04);
      // A part of one sound: its tail lasts until the last of them
      sound?.made(source, start + 0.04);
    }
  }

  /** Noise through a filter that closes: bright at first, then dull, dying away. */
  private rumble(
    context: AudioContext,
    out: AudioNode,
    from: number,
    to: number,
    at: number,
    time: number,
    volume: number,
    /** Where in the second of noise it starts, in seconds. */
    offset = 0
  ) {
    if (!this.noise) return;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + time);
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + time);
    source.connect(filter).connect(gain).connect(out);
    source.start(at, offset);
    source.stop(at + time + 0.02);
    return source;
  }

  /**
   * A sizzle: noise in a high band that flickers, slowly for a fire and quicker for a hotter one, and dies away. The
   * flicker is inside the fading, so it fades with it.
   */
  private sizzle(context: AudioContext, out: AudioNode, at: number, time: number, volume: number, hot: boolean) {
    if (!this.noise) return;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = hot ? 4200 : 3200;
    filter.Q.value = 0.7;
    const flicker = context.createGain();
    flicker.gain.value = 0.5;
    const wave = context.createOscillator();
    wave.type = "sine";
    wave.frequency.value = hot ? 7 : 4;
    const depth = context.createGain();
    depth.gain.value = 0.4;
    wave.connect(depth).connect(flicker.gain);
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + time);
    source.connect(filter).connect(flicker).connect(gain).connect(out);
    source.start(at, Math.random() * 0.9);
    source.stop(at + time + 0.02);
    wave.start(at);
    wave.stop(at + time + 0.02);
    return source;
  }

  /** A crack: a short burst of bright noise, the sharp start of a blast or of a shot. */
  private crack(
    context: AudioContext,
    out: AudioNode,
    at: number,
    time: number,
    volume: number,
    lowest = 2500
  ): AudioBufferSourceNode | undefined {
    if (!this.noise) return;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    const filter = context.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = lowest;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + time);
    source.connect(filter).connect(gain).connect(out);
    // From anywhere in the second of noise, so that no two cracks are the same
    source.start(at, Math.random() * 0.9);
    source.stop(at + time + 0.02);
    return source;
  }

  /** A body: noise through a band around one pitch, the bright middle of a blast or the whoosh of a shot. */
  private body(
    context: AudioContext,
    out: AudioNode,
    pitch: number,
    width: number,
    at: number,
    time: number,
    volume: number
  ): AudioBufferSourceNode | undefined {
    if (!this.noise) return;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = pitch;
    filter.Q.value = width;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + time);
    source.connect(filter).connect(gain).connect(out);
    source.start(at, Math.random() * 0.9);
    source.stop(at + time + 0.02);
    return source;
  }

  /**
   * Debris: a number of cracks at moments chosen by chance, each of its own brightness, softer the later they
   * come. They are a part of one sound, so its tail lasts until the last of them.
   */
  private debris(context: AudioContext, sound: Voice, at: number, time: number, count: number, volume: number) {
    for (let i = 0; i < count; i++) {
      const start = at + Math.random() * time * 0.9;
      const length = 0.012 + Math.random() * 0.02;
      const loud = volume * (0.4 + 0.6 * Math.random()) * (1 - (start - at) / time);
      sound.made(this.crack(context, sound.input, start, length, loud, 1500 + Math.random() * 1500), start + length);
    }
  }
}
