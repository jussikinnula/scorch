import type { TankType } from "../../shared/protocol";
import { drawApart, jitter } from "./chance";
import { crackle, CRACKLE_AFTER } from "./crackle";
import { ENGINE_RELEASE, makeEngine } from "./engine";
import type { LaunchSound } from "./events";
import type { Bus } from "./mixer";
import { openChannel } from "./radio";
import { PAN_MAKEUP, panOf, placeStep, PLACE_STEPS } from "./stereo";
import { blowUp, Breakup, land, Landing, makeSteel, Steel, strain } from "./wreck";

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
/** How fast a sound that moves follows where it is told to be, in seconds: it glides and does not jump. */
const PAN_GLIDE = 0.05;

/**
 * The chirp of a thrown bomb: from where it starts, up to where it turns, and how low it dips between two sweeps, in
 * hertz. The original goes past 20,000: here it turns where hardly anyone hears it, and well below the highest pitch
 * that every device can play.
 */
const CHIRP_LOW = 1500;
const CHIRP_HIGH = 17000;
const CHIRP_DIP = 8000;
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
 * crack and a body, and a nuclear weapon a tail, besides the rumble and the tone they had alone, and these keep them as loud
 * as before against the music and the other effects, within about 2 dB (measured after the limiter: the
 * loudest 0.4 s of each, against the sounds they replaced, from a Baby Missile to a Nuke).
 */
export const EXPLOSION_LEVEL = 0.64;
const NUKE_LEVEL = 0.88;
/**
 * How bright an explosion can be, as a share of the pitch of its noise: an octave or more apart from one explosion to
 * the next. It moves what is heard between about 300 and 8,000 Hz, which small speakers play too (issue 304).
 */
const BLAST_BRIGHT = [0.45, 0.67, 1, 1.5, 2.2] as const;
const BRIGHT_APART = 2;
/** How long an explosion can be, as a share of its usual length. */
const BLAST_LONG = [0.55, 1, 1.8] as const;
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
 * How loud a shield that is switched on, one that collapses and a battery are, before the volume of all the effects:
 * about as loud as a hit on a tank or a little softer (measured after the limiter). The collapse is heard next to the
 * explosion that caused it: a little louder than that, and softer than the clang of a tank, which it does not cover.
 */
const SHIELD_UP_LEVEL = 0.22;
const SHIELD_DOWN_LEVEL = 0.25;
const BATTERY_LEVEL = 0.53;
/** The buzz of a shield that fails: when each piece of it comes, how long it is, in seconds, and its pitch, in hertz. */
const FAILING_BUZZ: readonly (readonly [number, number, number])[] = [
  [0, 0.16, 170],
  [0.2, 0.1, 140],
  [0.36, 0.08, 115],
  [0.52, 0.14, 95]
];
/** The clank of a battery that is set in place: the pitch of each tone, in hertz, how loud and how long it is, in seconds. */
const CLANK_TONES: readonly (readonly [number, number, number])[] = [
  [430, 0.3, 0.3],
  [1010, 0.22, 0.22],
  [1890, 0.14, 0.16],
  [2950, 0.08, 0.1]
];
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
/** How large the explosion of a tank is that goes up in nothing of its own, in pixels: as large as its ball of fire is drawn. */
const TANK_BLAST = 17;
/** How long the steel of a tank creaks before it blows up, in seconds: until just before it, 1.2 seconds (DEATH_DELAY). */
const STRAIN_TIME = 1.15;
/** Tanks that blow up, and parts that land, so soon after each other that each is softer than the one before, in milliseconds. */
const BLOWS_TOGETHER = 900;
const LANDS_TOGETHER = 400;
/** Speech bubbles so soon after each other that each is softer than the one before, in milliseconds. */
const BUBBLES_TOGETHER = 900;
/** The least time between two parts that are heard to land, in milliseconds. */
const LAND_GAP = 28;

/**
 * The pitch of a shield as a share of that of an ordinary Shield (100): the stronger it is, the lower, from a Mag
 * Deflector (50) to a Heavy Shield and a Super Mag (200). It is 1.37 at the weakest and 0.73 at the strongest.
 */
export function shieldPitch(strength: number) {
  return Math.pow(100 / Math.min(200, Math.max(50, strength)), 0.45);
}

/** How a tone comes and stays: how long it takes to be at its loudest, and until when it stays so, in seconds. */
interface Swell {
  attack?: number;
  held?: number;
}

type AudioContextClass = typeof AudioContext;

/** The sounds that go on for as long as what makes them: a roller that rolls, a digger that digs, a tank that drives. */
type HeldSound = "roll" | "dig" | "drive";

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
  /** What else happens when it is told again: an engine is at full speed until a moment, and slows down from there. */
  told?(now: number, until: number): void;
  /** Where it is heard: it moves with what makes it. Null when the browser cannot pan. */
  panner: StereoPannerNode | null;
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
export interface Voice {
  input: GainNode;
  made(part: AudioScheduledSourceNode | undefined, end: number): void;
  /** A node of the sound that is not a source, let go with the rest of it. */
  keep(node: AudioNode): void;
  done(): void;
}

/** A pitch of a sound that moves, and when it is there, in seconds from the start of the sound. */
export interface Pitch {
  pitch: number;
  at: number;
}

/** What a sound of the trial of issue 236 is made with. */
export interface TrialKit {
  context: AudioContext;
  /** Where the sound goes: the panner of its place, or the effects. */
  out: AudioNode;
  /** When the sound starts, on the clock of the sound. */
  now: number;
  /** A second of white noise. */
  noise: AudioBuffer;
}

/**
 * Other sounds for an explosion, the bang of a nuclear weapon and the tones of a Funky Bomb, to choose from on a
 * hidden trial page (issue 236). Each is made when the sound of now would be, for as long, and on the same pitches;
 * what is not given is as now. Null in the game.
 */
export interface SoundTrial {
  /** In place of all of explode(). */
  explode?(kit: TrialKit, radius: number): void;
  /**
   * In place of the crack of nuke(), into its voice; the growl and the roar come as now. It may give a node for the
   * growl and the roar to go through, to change how they come in.
   *
   * @param size From 0 for a Baby Nuke to 1 for the largest.
   * @param time How long the explosion is shown, in seconds.
   */
  nukeBang?(kit: TrialKit, sound: Voice, size: number, time: number): AudioNode | void;
  /** In place of the square wave of chirp(): the pitches it slides between, one after another. */
  chirp?(kit: TrialKit, path: readonly Pitch[], time: number): void;
  /** In place of the square wave of funkyBall(): the pitches it jumps to. The thump and the puff stay. */
  funkyBall?(kit: TrialKit, hops: readonly Pitch[], time: number): void;
}

/**
 * The pitches of the chirp of a thrown bomb: from the first, each slides to the next. Up fast, down to a dip between
 * two sweeps, and all the way down at the end of the last.
 */
export function chirpPath(time: number, sweeps: number): Pitch[] {
  const count = Math.max(1, Math.round(sweeps));
  const path: Pitch[] = [{ pitch: CHIRP_LOW, at: 0 }];
  for (let sweep = 0; sweep < count; sweep++) {
    const from = (time * sweep) / count;
    const part = time / count;
    path.push({ pitch: CHIRP_HIGH, at: from + part * 0.6 });
    path.push({ pitch: sweep === count - 1 ? CHIRP_LOW : CHIRP_DIP, at: from + part });
  }
  return path;
}

/** The pitches a ball of a Funky Bomb jumps to, any from low to high, each held a little longer than the one before. */
export function ballHops(time: number): Pitch[] {
  const hops: Pitch[] = [];
  for (let moment = 0; moment < time; moment += 0.004 + 0.022 * (moment / time)) {
    hops.push({ pitch: BALL_LOW + (BALL_HIGH - BALL_LOW) * Math.random(), at: moment });
  }
  return hops;
}

export function voice(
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
    keep(node) {
      nodes.push(node);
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

  /** Other sounds to try in place of some of these (issue 236): set only on the hidden trial page. */
  trial: SoundTrial | null = null;

  private enabled = false;
  private context: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private clicked = 0;
  /** When each of the sounds that are not repeated at once was last made. */
  private made = new Map<string, number>();
  private flightTone = false;
  /** The one voice of the flight tone, once it has been heard: it is silent between the shots. */
  private flying: { oscillator: OscillatorNode; gain: GainNode; panner: StereoPannerNode | null } | null = null;
  /** The sounds that go on now, one of each however many make it. */
  private held = new Map<HeldSound, Held>();
  /** Which tank drives: its engine is that of its type. */
  private driver: TankType = "tank";
  /** How bright and how long the last explosion was, as steps of BLAST_BRIGHT and BLAST_LONG: the next one is not near it. */
  private blast: { bright: number; long: number } | null = null;
  /** The steel of the tanks that blow up, what the last of them sounded like, and when tanks blew up and parts landed. */
  private steel: Steel | null = null;
  private broke: Breakup | null = null;
  private blows: number[] = [];
  private lands: number[] = [];
  /** When speech bubbles were heard. */
  private bubbles: number[] = [];
  /**
   * Where the panned sounds go, lifted as the pan needs (PAN_MAKEUP), and the panners of the sounds that do not move,
   * one for each step across the field, made when one is first needed. Null when the browser cannot pan: then every
   * sound is heard from the middle, as it was before.
   */
  private placed: GainNode | null = null;
  private panners = new Map<number, StereoPannerNode>();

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
  launch(sound: LaunchSound, at?: number) {
    if (sound === "none" || this.often(`launch-${sound}`)) return;
    const audio = this.audio(at);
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
  fall(time: number, at?: number) {
    if (this.often("fall")) return;
    const audio = this.audio(at);
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    const long = Math.min(1.5, Math.max(0, time));
    const size = Math.min(1, long / 0.7);
    if (long > 0.2) this.whistle(context, out, 900, 900 - 500 * size, now, long, 0.14);
    this.tone(context, out, "sine", 95, 35, now + long, 0.16, 0.4 + 0.4 * size);
    this.rumble(context, out, 500, 100, now + long, 0.12, 0.25 + 0.25 * size);
  }

  /**
   * The energy of a tank runs out: a crunch, and its steel creaks tighter and tighter until it blows up (`tankBlows`).
   *
   * @param pace How many times the usual pace the round goes at: the sooner it blows up, the shorter it creaks.
   */
  destroyed(pace = 1, at?: number) {
    if (this.often("destroyed")) return;
    const audio = this.audio(at);
    if (!audio || !this.noise) return;
    this.steel ??= makeSteel(audio.context);
    strain(audio.context, audio.out, this.noise, this.steel, STRAIN_TIME / pace);
  }

  /**
   * A destroyed tank is seen to blow up: its steel breaks, in two of four ways drawn by chance, and unlike that of the tank
   * before it. It is told by what shows the field (`followDead`). Tanks that blow up at once are one.
   *
   * @param ball Whether it has a ball of fire of its own, as what it goes up in has none: then it bangs too.
   * @param seen Whether what flies is seen, and told as it lands. With less motion asked for it is not, and lands by chance.
   */
  tankBlows({
    ball,
    plates,
    turret,
    seen,
    at
  }: {
    ball: boolean;
    plates: number;
    turret: boolean;
    seen: boolean;
    at?: number;
  }) {
    if (this.often("tank-blows")) return;
    const audio = this.audio(at);
    if (!audio || !this.noise) return;
    const { context, out } = audio;
    if (ball) this.explode(TANK_BLAST, at);
    this.steel ??= makeSteel(context);
    const share = this.together(this.blows, BLOWS_TOGETHER, 1);
    this.broke = blowUp(context, out, this.noise, this.steel, this.broke, share);
    if (seen) return;
    for (let part = 0; part < plates + (turret ? 1 : 0); part++) {
      const landing = { turret: part === plates, size: Math.random(), hard: 0.5 + 0.5 * Math.random(), first: true };
      const at = context.currentTime + 0.6 + 0.6 * Math.random();
      land(context, out, this.noise, this.steel, landing, share, at);
    }
  }

  /** A plate or a turret of a tank that blew up comes down on the ground: it clatters, the harder the louder. */
  partLands(landing: Landing, at?: number) {
    if (!this.enabled) return;
    const last = this.lands[this.lands.length - 1] ?? -Infinity;
    if (!landing.turret && performance.now() - last < LAND_GAP) return;
    const audio = this.audio(at);
    if (!audio || !this.noise) return;
    this.steel ??= makeSteel(audio.context);
    const share = this.together(this.lands, LANDS_TOGETHER, 0.5);
    land(audio.context, audio.out, this.noise, this.steel, landing, share);
  }

  /**
   * A speech bubble appears above a tank: a radio is heard for a moment. Bubbles at the same moment are one, and one that
   * comes soon after others is softer, so that many tanks that talk do not pile up.
   */
  bubble(at?: number) {
    if (this.often("bubble")) return;
    const audio = this.audio(at);
    if (!audio || !this.noise) return;
    openChannel(audio.context, audio.out, this.noise, this.together(this.bubbles, BUBBLES_TOGETHER, 1));
  }

  /** How loud one more of a sound is, from 0 to 1: the more of them there were just now, the softer. It counts as made now. */
  private together(made: number[], within: number, softer: number) {
    const now = performance.now();
    while (made.length > 0 && now - made[0] > within) made.shift();
    const share = 1 / (1 + softer * made.length);
    made.push(now);
    return share;
  }

  /**
   * A shield takes a hit: a zap, an arc of bright noise that sparks on and off many times, unevenly, over a low buzz. Its
   * length and its pitch differ a little each time.
   */
  shieldHit(at?: number) {
    if (this.often("shield-hit")) return;
    const audio = this.audio(at);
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
  tankHit(damage: number, at?: number) {
    if (damage <= 0 || this.often("tank-hit")) return;
    const audio = this.audio(at);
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

  /**
   * A tank drives: its engine, for as long as it is told, a step at a time. It starts with the first step, runs on over
   * the steps that follow, and stops a moment after the last. It has one voice however many drive.
   */
  driving(type: TankType, at?: number) {
    this.driver = type;
    this.keep("drive", 0, at);
  }

  /**
   * A shield is switched on: a soft, round tone that swells up around the tank and settles into two that ring out.
   *
   * @param strength How much damage it takes before it is gone: the stronger, the lower.
   */
  shieldUp(strength: number, at?: number) {
    if (this.often("shield-up")) return;
    const audio = this.audio(at);
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    const pitch = shieldPitch(strength);
    const sound = voice(context, out, SHIELD_UP_LEVEL, false);
    const ring = (
      type: OscillatorType,
      from: number,
      to: number,
      wait: number,
      time: number,
      loud: number,
      how: Swell
    ) =>
      sound.made(
        this.tone(context, sound.input, type, from * pitch, to * pitch, now + wait, time, loud, how),
        now + wait + time
      );
    ring("sine", 180, 620, 0, 0.42, 0.4, { attack: 0.12, held: 0.3 });
    ring("triangle", 362, 1245, 0.03, 0.42, 0.2, { attack: 0.15, held: 0.3 });
    ring("sine", 930, 940, 0.36, 0.5, 0.22, { attack: 0.05 });
    ring("sine", 1396, 1390, 0.4, 0.5, 0.12, { attack: 0.05 });
    this.body(context, sound.input, 600 * pitch, 1.5, now, 0.5, 0.18, 2600 * pitch, 0.2);
    sound.done();
  }

  /**
   * A shield is gone: a short circuit, a bang of sparks that sputters out over a buzz that fails, breaking off and coming
   * back lower each time.
   *
   * @param strength How much damage it took when it was put up: the stronger, the lower.
   */
  shieldDown(strength: number, at?: number) {
    if (this.often("shield-down")) return;
    const audio = this.audio(at);
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    const pitch = shieldPitch(strength);
    const time = 0.75;
    const sound = voice(context, out, SHIELD_DOWN_LEVEL, false);
    this.crack(context, sound.input, now, 0.06, 0.9, 1500);
    const sparks = this.sparks(context, sound.input, 3000 * pitch, now, time, 0.55, {
      likely: (part) => 0.95 - 0.91 * part,
      loud: () => 0.5 + 0.5 * Math.random()
    });
    sound.made(sparks, now + time);
    for (const [wait, length, buzz] of FAILING_BUZZ) {
      this.tone(context, sound.input, "sawtooth", buzz * pitch, buzz * pitch * 0.85, now + wait, length, 0.3, {
        held: length * 0.7
      });
    }
    sound.done();
  }

  /** A battery gives a tank some of its energy back: a ratchet that turns, and a clank of metal that is set in place. */
  battery(at?: number) {
    if (this.often("battery")) return;
    const audio = this.audio(at);
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    const sound = voice(context, out, BATTERY_LEVEL, false);
    for (let click = 0; click < 7; click++) {
      const start = now + click * 0.045;
      this.body(context, sound.input, 2700, 3, start, 0.022, 0.9, 2100);
      this.tone(context, sound.input, "square", 520, 430, start, 0.014, 0.16);
    }
    const set = now + 0.4;
    this.crack(context, sound.input, set, 0.02, 0.5, 1800);
    for (const [pitch, loud, time] of CLANK_TONES) {
      sound.made(this.tone(context, sound.input, "sine", pitch, pitch * 0.995, set, time, loud), set + time);
    }
    sound.done();
  }

  /** A Force Shield throws a projectile back: a springy tone that jumps up. */
  bounce(at?: number) {
    if (this.often("bounce")) return;
    const audio = this.audio(at);
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    this.tone(context, out, "triangle", 350, 1100, now, 0.14, 0.35);
    this.tone(context, out, "sine", 1600, 1500, now + 0.02, 0.1, 0.12);
  }

  /** A Mag Deflector pushes a projectile away: a low hum that swells upwards. */
  push(at?: number) {
    if (this.often("push")) return;
    const audio = this.audio(at);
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
  dirt(amount: number, at?: number) {
    if (this.often("dirt")) return;
    const audio = this.audio(at);
    if (!audio) return;
    const { context, out } = audio;
    const size = Math.min(1, Math.max(0, amount));
    this.rumble(context, out, 500, 90, context.currentTime, 0.25 + 0.35 * size, 0.35 + 0.3 * size);
  }

  /** Lightning strikes: a sharp crack, then thunder that rolls away. */
  thunder(at?: number) {
    if (this.often("thunder")) return;
    const audio = this.audio(at);
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    this.rumble(context, out, 7000, 900, now, 0.08, 0.8);
    this.tone(context, out, "sawtooth", 2400, 200, now, 0.1, 0.15);
    this.rumble(context, out, 500, 60, now + 0.05, 1.4, 0.6);
    this.rumble(context, out, 300, 50, now + 0.35, 1, 0.35);
  }

  /** A tank that lightning struck crackles, a moment after the crack of the thunder. */
  struck(at?: number) {
    if (this.often("struck")) return;
    const audio = this.audio(at);
    if (!audio || !this.noise) return;
    crackle(audio.context, audio.out, this.noise, audio.context.currentTime + CRACKLE_AFTER);
  }

  /**
   * The flight tone of the original: one tone for as long as something flies, whose pitch is told
   * again and again and glides from one telling to the next. It has one voice however many fly, and
   * it dies away by itself a moment after the last telling. It is a setting of its own, off until it is
   * turned on, and is not heard when the effects are off.
   *
   * @param pitch In hertz, or null when nothing flies.
   */
  flight(pitch: number | null, at?: number) {
    if (pitch === null || !this.flightTone || !this.enabled) {
      if (!this.flying || !this.context) return;
      const now = this.context.currentTime;
      hold(this.flying.gain.gain, now);
      this.flying.gain.gain.setTargetAtTime(0, now, 0.02);
      return;
    }
    const audio = this.bare();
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
        const panner = this.moving(context, at);
        oscillator
          .connect(filter)
          .connect(gain)
          .connect(panner ?? out);
        oscillator.start(now);
        this.flying = { oscillator, gain, panner };
      }
      const { oscillator, gain, panner } = this.flying;
      this.follow(panner, at, now);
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
   * Something explodes: a sharp crack, a bright body of noise and a dull rumble that closes over a deep tone, and
   * nothing after them. The larger the explosion, the longer and deeper it is. Each is brighter or duller, and shorter
   * or longer, than the one before it.
   */
  explode(radius: number, at?: number) {
    const audio = this.audio(at);
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    if (this.trial?.explode && this.noise) return this.trial.explode({ context, out, now, noise: this.noise }, radius);
    const size = Math.min(1, Math.max(0, (radius - 10) / 140));
    this.blast = {
      bright: drawApart(BLAST_BRIGHT.length, this.blast?.bright ?? null, BRIGHT_APART),
      long: drawApart(BLAST_LONG.length, this.blast?.long ?? null)
    };
    const bright = BLAST_BRIGHT[this.blast.bright];
    const long = BLAST_LONG[this.blast.long];
    // A short one is louder while it lasts and a bright one softer, so that all are about as loud to the ear (measured)
    const even = Math.pow(long, -0.35);
    const time = 0.5 + 1.1 * size;
    const bang = (0.35 + 0.3 * size) * long;
    const roll = time * long;
    const sound = voice(context, out, EXPLOSION_LEVEL, false);
    const input = sound.input;
    sound.made(this.crack(context, input, now, 0.03, 0.9, 2500 * Math.sqrt(bright)), now + 0.03);
    const loud = (even * 0.75) / Math.pow(bright, 0.65);
    sound.made(this.body(context, input, 1500 * bright, 0.7, now, bang, loud, 1100 * bright), now + bang);
    const dull = (even * 0.7) / Math.pow(bright, 0.45);
    sound.made(this.rumble(context, input, 700 * bright, 70 * bright, now, roll, dull, true), now + roll);
    sound.made(this.tone(context, input, "sine", 60 - 20 * size, 30, now, time * 0.9, 0.7), now + time * 0.9);
    sound.done();
  }

  /**
   * A nuclear weapon goes off: a sharp crack, then a low, creaking growl for as long as the ball of
   * plasma is shown, over a deep roar that rolls on a little after it, and a short tail. The growl is after the PC
   * speaker of the original: a square wave that jumps between low pitches. The larger the weapon,
   * the deeper: a Baby Nuke is a small one of these, a Nuke a large one.
   *
   * @param time How long the explosion is shown, in seconds.
   */
  nuke(radius: number, time: number, at?: number) {
    const audio = this.audio(at);
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    const size = Math.min(1, Math.max(0, (radius - 60) / 100));
    const sound = voice(context, out, NUKE_LEVEL, true);
    let input: AudioNode = sound.input;
    // The crack of the flash
    if (this.trial?.nukeBang && this.noise) {
      input = this.trial.nukeBang({ context, out, now, noise: this.noise }, sound, size, time) ?? input;
    } else sound.made(this.crack(context, input, now, 0.12, 1, 3000), now + 0.12);
    sound.made(this.growl(context, input, 62 - 14 * size, now + 0.03, time, 0.6), now + 0.03 + time);
    // The roar: noise that grows dull slowly, over a tone that sinks below hearing
    const roar = time * 1.3;
    sound.made(this.rumble(context, input, 500 - 150 * size, 50, now + 0.05, roar, 0.8), now + 0.05 + roar);
    sound.made(this.tone(context, input, "sine", 50 - 15 * size, 22, now + 0.05, roar, 0.7), now + 0.05 + roar);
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
  chirp(time: number, sweeps: number, at?: number) {
    const audio = this.audio(at);
    if (!audio || time <= 0) return;
    const { context, out } = audio;
    const now = context.currentTime;
    const path = chirpPath(time, sweeps);
    if (this.trial?.chirp && this.noise) return this.trial.chirp({ context, out, now, noise: this.noise }, path, time);
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "square";
    const [first, ...rest] = path;
    oscillator.frequency.setValueAtTime(first.pitch, now + first.at);
    for (const { pitch, at } of rest) oscillator.frequency.exponentialRampToValueAtTime(pitch, now + at);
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
  funkyBall(time: number, at?: number) {
    const audio = this.audio(at);
    if (!audio || time <= 0) return;
    const { context, out } = audio;
    const now = context.currentTime;
    const hops = ballHops(time);
    if (this.trial?.funkyBall && this.noise) this.trial.funkyBall({ context, out, now, noise: this.noise }, hops, time);
    else {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "square";
      for (const { pitch, at } of hops) oscillator.frequency.setValueAtTime(pitch, now + at);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.setValueAtTime(0.09, now + time);
      gain.gain.linearRampToValueAtTime(0, now + time + 0.005);
      oscillator.connect(gain).connect(out);
      oscillator.start(now);
      oscillator.stop(now + time + 0.02);
    }
    // Under the tones, which are as measured, a soft thump and a puff of air, which are our own (issue 300)
    this.tone(context, out, "sine", 240, 70, now, time + 0.16, 0.26, { held: time * 0.4 });
    this.body(context, out, 900, 0.8, now, time + 0.14, 0.4, 350, 0.01);
  }

  /** A Plasma Blast: a rising hum of energy that breaks into a crackle. */
  plasma(radius: number, at?: number) {
    const audio = this.audio(at);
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
  burn(hot: boolean, at?: number) {
    const audio = this.audio(at);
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
  rolling(weight: number | null, at?: number) {
    this.keep("roll", weight, at);
  }

  /**
   * The heads of a digger or a sandhog dig: a scraping rasp that bites on and off, with a low bite as they set off, for
   * as long as it is told. It has one voice however many dig, and dies away by itself a moment after the last telling.
   *
   * @param weight How heavy the heaviest that digs is, from 0 (a Baby Digger) to 1 (a Heavy one): the heavier, the
   * lower. Null when none digs: it falls silent at once.
   */
  digging(weight: number | null, at?: number) {
    this.keep("dig", weight, at);
  }

  /** Starts a sound that goes on, or keeps it going; or, with null, lets it go. It moves to where it is told to be. */
  private keep(kind: HeldSound, weight: number | null, at?: number) {
    const held = this.held.get(kind);
    if (weight === null || !this.enabled) {
      if (held) this.letGo(kind, held, !this.enabled);
      return;
    }
    const audio = this.bare();
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    try {
      let sound = held;
      if (!sound) {
        const size = Math.min(1, Math.max(0, weight));
        // Its own panner, which is let go with it
        const panner = this.moving(context, at);
        const to = panner ?? out;
        sound =
          kind === "roll"
            ? this.roll(context, to, now, size)
            : kind === "dig"
              ? this.dig(context, to, now, size)
              : this.drive(context, to, now);
        sound.panner = panner;
        if (panner) sound.nodes.push(panner);
        this.held.set(kind, sound);
      }
      this.follow(sound.panner, at, now);
      // Up while it is told, and down by itself a moment after the last telling, on the clock of the sound
      const gain = sound.envelope.gain;
      hold(gain, now);
      gain.setTargetAtTime(sound.level, now, 0.02);
      gain.setTargetAtTime(0, now + HELD_HOLD, sound.release / 4);
      sound.told?.(now, now + HELD_HOLD);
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
    return { envelope, level, release, least: at + least, sources: [], nodes: [envelope], timer: null, panner: null };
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

  /** The engine of a tank (see driving). */
  private drive(context: AudioContext, out: AudioNode, at: number): Held {
    const sound = this.heldSound(context, out, at, 1, ENGINE_RELEASE);
    const engine = makeEngine(this.driver, context, sound.envelope, this.noise);
    sound.sources.push(...engine.sources);
    sound.nodes.push(...engine.nodes);
    sound.told = engine.told;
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
  zap(at?: number) {
    const audio = this.audio(at);
    if (!audio) return;
    const { context, out } = audio;
    this.tone(context, out, "sawtooth", 1800, 220, context.currentTime, 0.3, 0.35);
  }

  /** Something lands without exploding: a small click. */
  click(at?: number) {
    const audio = this.audio(at);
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

  /**
   * What the sounds are made with, when the effects are on and the browser can make sound: where a sound goes is
   * the panner of its place, or of the middle when it has none, and the bus of the effects when the browser cannot pan.
   */
  private audio(at?: number) {
    const audio = this.bare();
    return audio && { context: audio.context, out: this.pannerAt(audio.context, at) };
  }

  /** What the sounds are made with, and the bus of the effects itself, for a sound that has a panner of its own. */
  private bare() {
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
        if (typeof this.context.createStereoPanner === "function") {
          this.placed = this.context.createGain();
          this.placed.gain.value = PAN_MAKEUP;
          this.placed.connect(this.out);
        }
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

  /** The panner of a place, shared by all that is heard there. Without panning, the bus of the effects. */
  private pannerAt(context: AudioContext, at: number | undefined): AudioNode {
    if (!this.placed || !this.out) return this.out as AudioNode;
    const step = placeStep(at);
    let panner = this.panners.get(step);
    if (!panner) {
      panner = context.createStereoPanner();
      panner.pan.value = panOf(step / PLACE_STEPS);
      panner.connect(this.placed);
      this.panners.set(step, panner);
    }
    return panner;
  }

  /** A panner of a sound that moves, of its own, at its place now. Null when the browser cannot pan. */
  private moving(context: AudioContext, at: number | undefined): StereoPannerNode | null {
    if (!this.placed) return null;
    const panner = context.createStereoPanner();
    panner.pan.value = panOf(at);
    panner.connect(this.placed);
    return panner;
  }

  /** Glides a sound that moves to where it is told to be. */
  private follow(panner: StereoPannerNode | null, at: number | undefined, now: number) {
    if (!panner) return;
    hold(panner.pan, now);
    panner.pan.setTargetAtTime(panOf(at), now, PAN_GLIDE);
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
    volume: number,
    { attack = 0, held = 0 }: Swell = {}
  ) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, at);
    oscillator.frequency.exponentialRampToValueAtTime(to, at + time);
    if (attack > 0) {
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(volume, at + attack);
    } else gain.gain.setValueAtTime(volume, at);
    if (held > attack) gain.gain.setValueAtTime(volume, at + held);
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

  /**
   * The sparks of an arc: noise in a band that is on and off by chance every few thousandths of a second, and dies away. How likely and how
   * loud they are can be told for each part of the time, from 0 to 1.
   */
  private sparks(
    context: AudioContext,
    out: AudioNode,
    pitch: number,
    at: number,
    time: number,
    volume: number,
    { likely, loud }: { likely: (part: number) => number; loud: (part: number) => number } = {
      likely: () => 0.6,
      loud: (part) => 1 - part
    }
  ) {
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
      const on = moment === 0 || Math.random() < likely(moment / time);
      gate.gain.setValueAtTime(on ? volume * loud(moment / time) : 0, at + moment);
    }
    gate.gain.setValueAtTime(0, at + time);
    source.connect(band).connect(gate).connect(out);
    source.start(at, Math.random() * 0.9);
    source.stop(at + time + 0.02);
    return source;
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
    /** Whether it is cut from anywhere in the second of noise, so that no two are the same, and not from its start. */
    anywhere = false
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
    source.start(at, anywhere ? Math.random() * 0.9 : 0);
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
    volume: number,
    /** The pitch it slides to. */
    to = pitch,
    /** How long it takes to be at its loudest, in seconds. */
    attack = 0
  ): AudioBufferSourceNode | undefined {
    if (!this.noise) return;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(pitch, at);
    if (to !== pitch) filter.frequency.exponentialRampToValueAtTime(to, at + time);
    filter.Q.value = width;
    const gain = context.createGain();
    if (attack > 0) {
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(volume, at + attack);
    } else gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + time);
    source.connect(filter).connect(gain).connect(out);
    source.start(at, Math.random() * 0.9);
    source.stop(at + time + 0.02);
    return source;
  }
}
