import type { TankType } from "../../shared/protocol";

/**
 * The engines of the tanks that drive with their fuel (issue 300): each type of tank has its own. They are all our own,
 * not of the original. An engine is one sound however many steps a tank takes: it revs up with the first, runs at full
 * speed for as long as the steps are told, and slows down after the last. What it is heard by is above 300 Hz, so that
 * a small speaker plays it too.
 */

/** What an engine is made of. The pitches are those of full speed, and sink when the tank stops. */
interface EngineKind {
  /** How loud it is: all are about as loud as each other and as a roller that rolls (measured after the limiter). */
  level: number;
  /** How often the cylinders fire, times a second. */
  fire: number;
  /** The tone of the exhaust: its wave, its pitch in hertz, up to where its overtones are heard, and how loud it is. */
  hum: { type: OscillatorType; pitch: number; bright: number; volume: number };
  /** How loud the knocks of the cylinders are. Without it they do not knock. */
  knock?: number;
  /** A rush of air: the middle of its band in hertz, how loud, and how often a blade beats in it, times a second. */
  air?: { pitch: number; volume: number; beat: number };
  /** The clatter of the tracks: how many links a second, and how loud. */
  tracks?: { links: number; volume: number };
}

const TANK_ENGINE: EngineKind = {
  level: 0.21,
  fire: 16,
  hum: { type: "sawtooth", pitch: 64, bright: 600, volume: 0.3 },
  knock: 0.2,
  tracks: { links: 11, volume: 0.7 }
};
/** A deeper and slower one, with heavier tracks. */
const HEAVY_ENGINE: EngineKind = {
  level: 0.22,
  fire: 13,
  hum: { type: "sawtooth", pitch: 50, bright: 650, volume: 0.42 },
  knock: 0.5,
  tracks: { links: 8, volume: 0.55 }
};

/** The engine of each type of tank. A bunker does not move: it has that of a tank only so that every type has one. */
const ENGINES: Record<TankType, EngineKind> = {
  tank: TANK_ENGINE,
  heavy: HEAVY_ENGINE,
  // A petrol engine: lighter and higher, and it hums more than it knocks
  car: { level: 0.23, fire: 33, hum: { type: "square", pitch: 132, bright: 1500, volume: 0.24 }, knock: 0.12 },
  // A petrol engine that pulls tracks
  halftrack: {
    level: 0.22,
    fire: 27,
    hum: { type: "square", pitch: 104, bright: 1200, volume: 0.22 },
    knock: 0.12,
    tracks: { links: 13, volume: 0.4 }
  },
  // A fan: a rush of air that its blades beat
  hover: {
    level: 0.27,
    fire: 12,
    hum: { type: "triangle", pitch: 175, bright: 1200, volume: 0.3 },
    air: { pitch: 900, volume: 0.6, beat: 23 }
  },
  bunker: TANK_ENGINE,
  triple: HEAVY_ENGINE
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
 * The engine of a tank of a type that drives, running from now on into an envelope of the one who asks: it revs up as
 * it starts, and down when the telling stops. All its pitches rise and sink together.
 */
export function makeEngine(type: TankType, context: AudioContext, out: AudioNode, noise: AudioBuffer | null): Engine {
  const at = context.currentTime;
  const { level: loud, fire, hum, knock, air, tracks } = ENGINES[type];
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
  const wave = (wanted: OscillatorType, pitch: number) => {
    const made = keep(context.createOscillator());
    made.type = wanted;
    made.frequency.setValueAtTime(pitch * IDLE, at);
    speeds.push({ param: made.frequency, full: pitch });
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
  const level = gain(loud);
  level.connect(out);

  // The exhaust: a tone that each firing of a cylinder shakes, through a filter that keeps its overtones
  const exhaust = filter("lowpass", hum.bright, 2);
  const shaken = gain(0.65);
  wave("sine", fire).connect(gain(0.35)).connect(shaken.gain);
  wave(hum.type, hum.pitch).connect(exhaust);
  // A second one a little out of tune, softer, so that the engine throbs and does not come and go
  wave(hum.type, hum.pitch * 1.012)
    .connect(gain(0.3))
    .connect(exhaust);
  exhaust.connect(shaken).connect(gain(hum.volume)).connect(level);
  if (knock) {
    const body = filter("bandpass", 750, 1.2);
    hiss()
      .connect(body)
      .connect(beats(fire))
      .connect(gain(knock * 1.4))
      .connect(level);
  }
  if (air) {
    const band = filter("bandpass", air.pitch, 0.8);
    speeds.push({ param: band.frequency, full: air.pitch });
    const beat = gain(0.6);
    wave("sine", air.beat).connect(gain(0.4)).connect(beat.gain);
    hiss().connect(band).connect(beat).connect(gain(air.volume)).connect(level);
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
