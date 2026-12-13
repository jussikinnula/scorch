import type { LaunchSound } from "./events";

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

type AudioContextClass = typeof AudioContext;

/** What a sound of a trial is made with: the context, where it goes, a second of noise and when it starts. */
export interface SoundKit {
  context: BaseAudioContext;
  out: AudioNode;
  noise: AudioBuffer;
  at: number;
}

/**
 * Sounds to try in place of some of the effects, from the hidden page #/sounds (issue 236): each one that is given
 * is made instead of the effect of its name, with the same timing. It goes with the page once the sounds are chosen.
 */
export interface SoundTrial {
  explode?(kit: SoundKit, radius: number): void;
  /**
   * The bang at the start of a nuclear weapon, in place of its crack: the growl stays. When it tells true, it was
   * made with a roar of its own, and the roar of now is left out.
   *
   * @param time How long the explosion is shown, in seconds.
   */
  nukeBang?(kit: SoundKit, radius: number, time: number): boolean | void;
  chirp?(kit: SoundKit, time: number, sweeps: number): void;
  funkyBall?(kit: SoundKit, time: number): void;
}

/** Takes away what was set to happen to a value, without a jump where the browser can hold it. */
function hold(param: AudioParam, at: number) {
  if (typeof param.cancelAndHoldAtTime === "function") param.cancelAndHoldAtTime(at);
  else param.cancelScheduledValues(at);
}

export class Effects {
  private enabled = false;
  private context: BaseAudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private clicked = 0;
  /** When each of the sounds that are not repeated at once was last made. */
  private made = new Map<string, number>();
  private flightTone = false;
  /** The one voice of the flight tone, once it has been heard: it is silent between the shots. */
  private flying: { oscillator: OscillatorNode; gain: GainNode } | null = null;
  private trial: SoundTrial | null = null;

  /**
   * @param makeContext What makes the context the sounds are made in, in place of that of the browser: an
   *   OfflineAudioContext, to measure the sounds as they would be heard.
   */
  constructor(private readonly makeContext?: () => BaseAudioContext) {}

  /** Sounds to try in place of some of the effects (see SoundTrial), or null for the effects as they are. */
  setTrial(trial: SoundTrial | null) {
    this.trial = trial;
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (enabled) this.touched();
    else this.flight(null);
  }

  /** Whether a projectile in flight is heard as a tone (see flight). */
  setFlightTone(enabled: boolean) {
    this.flightTone = enabled;
    if (!enabled) this.flight(null);
  }

  /** The user touched the page: a browser lets sound be made only after that. */
  touched() {
    if (this.enabled && this.context?.state === "suspended" && !this.makeContext)
      void (this.context as AudioContext).resume();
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
      this.tone(context, out, "triangle", 120, 32, now, 0.4, 0.9);
      this.tone(context, out, "sine", 60, 28, now, 0.5, 0.5);
      this.rumble(context, out, 1200, 150, now, 0.35, 0.6);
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
      this.tone(context, out, "triangle", 180, 45, now, 0.22, 0.9);
      this.rumble(context, out, 1800, 300, now, 0.18, 0.5);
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

  /** A shield takes a hit and holds: a short ring, as of metal. */
  shieldHit() {
    if (this.often("shield-hit")) return;
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    this.tone(context, out, "sine", 1320, 1250, now, 0.2, 0.3);
    this.tone(context, out, "sine", 1980, 1900, now, 0.14, 0.15);
    this.rumble(context, out, 5000, 2000, now, 0.03, 0.2);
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

  /** Something explodes: a rumble that is longer and deeper the larger the explosion. */
  explode(radius: number) {
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    if (this.trial?.explode && this.noise)
      return this.trial.explode({ context, out, noise: this.noise, at: now }, radius);
    const size = Math.min(1, Math.max(0, (radius - 10) / 140));
    const time = 0.35 + 0.9 * size;
    this.rumble(context, out, 1400 - 700 * size, 80, now, time, 0.9);
    this.tone(context, out, "sine", 110 - 50 * size, 30, now, time * 0.8, 0.8);
  }

  /**
   * A nuclear weapon goes off: a sharp crack, then a low, creaking growl for as long as the ball of
   * plasma is shown, over a deep roar that rolls on a little after it. The growl is after the PC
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
    // The crack of the flash, or the bang of a trial, which may bring a roar of its own
    let roared = false;
    if (this.trial?.nukeBang && this.noise)
      roared = this.trial.nukeBang({ context, out, noise: this.noise, at: now }, radius, time) === true;
    else this.rumble(context, out, 6000, 1200, now, 0.12, 0.8);
    this.growl(context, out, 62 - 14 * size, now + 0.03, time, 0.55);
    if (roared) return;
    // The roar: noise that grows dull slowly, over a tone that sinks below hearing
    this.rumble(context, out, 900 - 300 * size, 50, now + 0.05, time * 1.25, 0.9);
    this.tone(context, out, "sine", 70 - 20 * size, 22, now + 0.05, time * 1.25, 0.9);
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
    if (this.trial?.chirp && this.noise)
      return this.trial.chirp({ context, out, noise: this.noise, at: now }, time, sweeps);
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
    if (this.trial?.funkyBall && this.noise)
      return this.trial.funkyBall({ context, out, noise: this.noise, at: now }, time);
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

  /** Napalm burns: the roar and the crackle of flames, for about as long as they are shown. */
  burn(hot: boolean) {
    const audio = this.audio();
    if (!audio) return;
    const { context, out } = audio;
    const now = context.currentTime;
    // The flames burn for 0.9 s, as in the original (BURN_TIME): the roar dies away just after them
    const time = 1.1;
    // The whoosh as it catches fire, then the low roar of the flames with crackles on top
    this.rumble(context, out, 2500, 500, now, 0.5, hot ? 0.6 : 0.45);
    this.rumble(context, out, hot ? 700 : 500, 200, now + 0.1, time, hot ? 0.5 : 0.35);
    this.crackle(context, out, now + 0.2, time - 0.4, hot ? 0.5 : 0.35);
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
        const Context: AudioContextClass | undefined =
          window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextClass }).webkitAudioContext;
        if (this.makeContext) this.context = this.makeContext();
        else if (Context) this.context = new Context();
        else return null;
        this.out = this.context.createGain();
        this.out.gain.value = EFFECTS_VOLUME;
        // Loud sounds on top of each other are pressed together and not let through as they are
        const limiter = this.context.createDynamicsCompressor();
        this.out.connect(limiter).connect(this.context.destination);
        // A second of noise, to cut the rumbles from
        this.noise = this.context.createBuffer(1, this.context.sampleRate, this.context.sampleRate);
        const samples = this.noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      if (this.context.state === "suspended" && !this.makeContext) void (this.context as AudioContext).resume();
      return this.out ? { context: this.context, out: this.out } : null;
    } catch {
      return null;
    }
  }

  /** A tone that slides from one pitch to another and dies away. */
  private tone(
    context: BaseAudioContext,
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
  }

  /** A whistle: a pure tone that comes in softly, slides from one pitch to another and is let go at the end. */
  private whistle(
    context: BaseAudioContext,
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
  private growl(context: BaseAudioContext, out: AudioNode, pitch: number, at: number, time: number, volume: number) {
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
  }

  /** A crackle: many tiny bursts of bright noise at uneven moments, thinning out towards the end. */
  private crackle(context: BaseAudioContext, out: AudioNode, at: number, time: number, volume: number) {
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
    }
  }

  /** Noise through a filter that closes: bright at first, then dull, dying away. */
  private rumble(
    context: BaseAudioContext,
    out: AudioNode,
    from: number,
    to: number,
    at: number,
    time: number,
    volume: number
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
    source.start(at);
    source.stop(at + time + 0.02);
  }
}
