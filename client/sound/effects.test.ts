import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { canMove, PLAYER_TANK_TYPES } from "../../shared/protocol";
import { drawApart, jitter } from "./chance";
import { CRACKLE_AFTER } from "./crackle";
import { Effects, EFFECTS_VOLUME, shieldPitch } from "./effects";
import { PLACE_STEPS } from "./stereo";
import type { Bus } from "./mixer";

/** A value of a node of the sound, which only remembers what it was told. */
const param = () => ({
  value: 0,
  setValueAtTime: vi.fn(),
  linearRampToValueAtTime: vi.fn(),
  exponentialRampToValueAtTime: vi.fn(),
  setTargetAtTime: vi.fn(),
  cancelScheduledValues: vi.fn()
});

const node = () => {
  const made = {
    type: "",
    loop: false,
    buffer: null as unknown,
    frequency: param(),
    playbackRate: param(),
    gain: param(),
    Q: param(),
    delayTime: param(),
    onended: null as (() => void) | null,
    connect: vi.fn((to: unknown) => to),
    disconnect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn()
  };
  return made;
};

type FakeNode = ReturnType<typeof node>;

/** When a node is set to stop, in the time of the sound. */
const stopsAt = (made: FakeNode) => made.stop.mock.calls[0][0] as number;

/** What a browser makes sound with, as far as the effects use it: it counts what is made. */
class FakeContext {
  static oscillators: ReturnType<typeof node>[] = [];
  static gains: ReturnType<typeof node>[] = [];
  static filters: FakeNode[] = [];
  static sources: FakeNode[] = [];
  static delays: FakeNode[] = [];
  currentTime = 10;
  sampleRate = 100;
  state = "running";
  destination = {};
  createOscillator() {
    const made = node();
    FakeContext.oscillators.push(made);
    return made;
  }
  createGain() {
    const made = node();
    FakeContext.gains.push(made);
    return made;
  }
  createBiquadFilter() {
    const made = node();
    FakeContext.filters.push(made);
    return made;
  }
  createDynamicsCompressor = node;
  createBufferSource() {
    const made = node();
    FakeContext.sources.push(made);
    return made;
  }
  createDelay() {
    const made = node();
    FakeContext.delays.push(made);
    return made;
  }
  createBuffer() {
    return { getChannelData: () => new Float32Array(100) };
  }
}

/** A browser that can pan, too: it counts the panners it makes. */
class PanningContext extends FakeContext {
  static panners: (FakeNode & { pan: ReturnType<typeof param> })[] = [];
  createStereoPanner() {
    const made = { ...node(), pan: param() };
    PanningContext.panners.push(made);
    return made;
  }
}

describe("the sound effects", () => {
  let clock = 0;

  beforeEach(() => {
    FakeContext.oscillators = [];
    FakeContext.gains = [];
    FakeContext.filters = [];
    FakeContext.sources = [];
    FakeContext.delays = [];
    clock = 1000;
    vi.stubGlobal("AudioContext", FakeContext);
    vi.spyOn(performance, "now").mockImplementation(() => clock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("make nothing while they are off", () => {
    const effects = new Effects();
    effects.launch("shot");
    effects.fall(0.5);
    effects.thunder();
    effects.struck();
    effects.setFlightTone(true);
    effects.flight(440);
    effects.explode(40);
    effects.nuke(80, 1.6);
    effects.burn(true);
    effects.funkyBall(1);
    effects.rolling(1);
    effects.digging(1);
    effects.driving("tank");
    effects.shieldUp(100);
    effects.shieldDown(100);
    effects.battery();
    effects.tankBlows({ ball: true, plates: 2, turret: true, seen: false });
    effects.partLands({ turret: true, size: 1, hard: 1, first: true });
    effects.bubble();
    expect(FakeContext.oscillators).toHaveLength(0);
    expect(FakeContext.sources).toHaveLength(0);
  });

  it("break the steel of a tank that blows up, with a bang when nothing else bangs", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    const explode = vi.spyOn(effects, "explode");
    effects.tankBlows({ ball: false, plates: 2, turret: false, seen: true });
    expect(explode).not.toHaveBeenCalled();
    const one = FakeContext.sources.length;
    expect(one).toBeGreaterThan(3);
    // Several at the same moment are one
    effects.tankBlows({ ball: true, plates: 2, turret: false, seen: true });
    expect(FakeContext.sources).toHaveLength(one);
    clock += 1000;
    effects.tankBlows({ ball: true, plates: 2, turret: false, seen: true });
    expect(explode).toHaveBeenCalledTimes(1);
  });

  it("creak no longer than until the tank blows up, which is sooner in a hurried round", () => {
    const last = (pace?: number) => {
      FakeContext.sources = [];
      const effects = new Effects();
      effects.setEnabled(true);
      effects.destroyed(pace);
      return Math.max(...FakeContext.sources.map((source) => (source.start.mock.calls[0]?.[0] ?? 10) - 10));
    };
    expect(last()).toBeGreaterThan(0.9);
    expect(last()).toBeLessThan(1.2);
    expect(last(4)).toBeGreaterThan(0.1);
    expect(last(4)).toBeLessThan(0.3);
  });

  it("land what flies from a tank by chance when it is not seen to land", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const made = (seen: boolean) => {
      FakeContext.sources = [];
      const effects = new Effects();
      effects.setEnabled(true);
      effects.tankBlows({ ball: false, plates: 6, turret: true, seen });
      return FakeContext.sources.length;
    };
    expect(made(false)).toBeGreaterThanOrEqual(made(true) + 7);
  });

  it("clatter softer the more lands together, and not for two plates at the same moment", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    const plate = { turret: false, size: 0.5, hard: 1, first: true };
    const land = (landing = plate) => {
      const [gains, sources] = [FakeContext.gains.length, FakeContext.sources.length];
      effects.partLands(landing);
      return { heard: FakeContext.sources.length > sources, level: FakeContext.gains[gains]?.gain.value };
    };
    // The first makes what the effects are made with too
    land();
    expect(land().heard).toBe(false);
    // A turret is heard whatever lands with it
    expect(land({ ...plate, turret: true }).heard).toBe(true);
    clock += 1000;
    const alone = land().level;
    clock += 60;
    const second = land().level;
    clock += 60;
    expect(second).toBeLessThan(alone);
    expect(land().level).toBeLessThan(second);
  });

  it("open a radio channel for each speech bubble, one for those at once, and softer the more there are", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    const say = () => {
      const [gains, beeps] = [FakeContext.gains.length, FakeContext.oscillators.length];
      effects.bubble();
      return { beeps: FakeContext.oscillators.length - beeps, level: FakeContext.gains[gains]?.gain.value };
    };
    // The first makes what the effects are made with too. It is static that a beep ends
    expect(say().beeps).toBe(1);
    expect(FakeContext.sources).toHaveLength(1);
    const [beep] = FakeContext.oscillators;
    expect(beep.start.mock.calls[0][0]).toBeGreaterThan(FakeContext.sources[0].start.mock.calls[0][0] as number);
    expect(stopsAt(beep)).toBeLessThan(10.3);
    expect(say().beeps).toBe(0);
    clock += 1000;
    const alone = say();
    expect(alone.beeps).toBe(1);
    clock += 250;
    const second = say();
    expect(second.level).toBeLessThan(alone.level);
    clock += 250;
    expect(say().level).toBeLessThan(second.level);
    // And as loud as ever once it has been quiet for a moment
    clock += 1000;
    expect(say()).toEqual(alone);
  });

  it("play a speech bubble through the volume of the effects and the master bus of the device", () => {
    const context = new FakeContext();
    const input = node();
    const effects = new Effects(() => ({ context, input }) as unknown as Bus);
    effects.setEnabled(true);
    effects.bubble();
    const way: FakeNode[] = [FakeContext.oscillators[0]];
    while (way[way.length - 1].connect.mock.calls.length > 0) {
      way.push(way[way.length - 1].connect.mock.calls[0][0] as FakeNode);
    }
    expect(way[way.length - 1]).toBe(input);
    expect(way.map(({ gain }) => gain.value)).toContain(EFFECTS_VOLUME);
  });

  it("let a tank that lightning struck crackle three times, after the crack of the thunder and for under a second", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    effects.struck();
    const zaps = FakeContext.sources.map((source) => [source.start.mock.calls[0][0] as number, stopsAt(source)]);
    expect(zaps).toHaveLength(3);
    expect(zaps[0][0]).toBeCloseTo(10 + CRACKLE_AFTER);
    const lengths = zaps.map(([from, to]) => to - from);
    expect(lengths[0]).toBeGreaterThan(lengths[1]);
    expect(lengths[1]).toBeGreaterThan(lengths[2]);
    for (const [, to] of zaps) expect(to).toBeLessThan(11);
  });

  it("make the same sound once for what happens to many at once, and again a moment later", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    effects.launch("pop");
    const one = FakeContext.oscillators.length;
    expect(one).toBeGreaterThan(0);
    effects.launch("pop");
    expect(FakeContext.oscillators).toHaveLength(one);
    // Another sort of weapon fired at the same moment is still heard
    effects.launch("heavy");
    const two = FakeContext.oscillators.length;
    expect(two).toBeGreaterThan(one);
    clock += 200;
    effects.launch("pop");
    expect(FakeContext.oscillators.length).toBeGreaterThan(two);
    // The same goes for the sounds of the tanks and of the dirt
    for (const make of [
      () => effects.destroyed(),
      () => effects.shieldHit(),
      () => effects.shieldUp(100),
      () => effects.shieldDown(100),
      () => effects.battery(),
      () => effects.bounce(),
      () => effects.push(),
      () => effects.thunder(),
      () => effects.struck()
    ]) {
      make();
      const made = FakeContext.oscillators.length;
      make();
      expect(FakeContext.oscillators).toHaveLength(made);
    }
  });

  it("zap on a shield that is hit: sparks over a low buzz, and no ring of metal (issue 290)", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    effects.shieldHit();
    expect(FakeContext.oscillators.map((made) => made.type)).toEqual(["sawtooth"]);
    expect(FakeContext.sources).toHaveLength(1);
    // The sparks start at once, go on and off, and end silent
    const gate = FakeContext.gains.find((made) => made.gain.setValueAtTime.mock.calls.length > 5)!;
    const told = gate.gain.setValueAtTime.mock.calls as [number, number][];
    expect(told[0]).toEqual([0.3, 10]);
    expect(told[told.length - 1][0]).toBe(0);
    for (const [volume, at] of told) {
      expect(volume).toBeGreaterThanOrEqual(0);
      expect(volume).toBeLessThanOrEqual(0.3);
      expect(at).toBeLessThanOrEqual(10 + 0.3 * 1.15);
    }
  });

  it("clang for a tank that is hit, louder and longer the harder, and each a little different (issue 290)", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    const clang = (damage: number) => {
      clock += 1000;
      const from = { tones: FakeContext.oscillators.length, gains: FakeContext.gains.length };
      effects.tankHit(damage);
      const tones = FakeContext.oscillators.slice(from.tones);
      // The first gain is of the strike, and the others of the tones
      const loud = FakeContext.gains.slice(from.gains + (from.gains === 0 ? 2 : 1));
      return {
        tones: tones.length,
        pitch: tones[0]?.frequency.setValueAtTime.mock.calls[0][0] as number,
        end: tones[0] && stopsAt(tones[0]),
        loud: loud[0]?.gain.setValueAtTime.mock.calls[0][0] as number
      };
    };
    const light = clang(10);
    const hard = clang(60);
    expect(light.tones).toBe(4);
    expect(hard.loud).toBeGreaterThan(light.loud);
    expect(hard.end).toBeGreaterThan(light.end);
    // No harder than the hardest
    expect(clang(100).loud).toBeCloseTo(hard.loud);
    expect(clang(0).tones).toBe(0);
    const pitches = Array.from({ length: 30 }, () => clang(30).pitch);
    expect(new Set(pitches).size).toBeGreaterThan(1);
    expect(Math.min(...pitches)).toBeGreaterThanOrEqual(380 * 0.94);
    expect(Math.max(...pitches)).toBeLessThanOrEqual(380 * 1.06);
    // Several hit at once are one clang
    const before = FakeContext.oscillators.length;
    effects.tankHit(30);
    expect(FakeContext.oscillators).toHaveLength(before);
  });

  it("vary within their share either way", () => {
    expect(jitter(0.1, () => 0)).toBeCloseTo(0.9);
    expect(jitter(0.1, () => 0.5)).toBe(1);
    expect(jitter(0.1, () => 1)).toBeCloseTo(1.1);
  });

  it("fire what is not thrown with no sound", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    effects.launch("none");
    expect(FakeContext.oscillators).toHaveLength(0);
  });

  it("whistle only for a tank that falls far enough, and thud for any", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    effects.fall(0.1);
    expect(FakeContext.oscillators).toHaveLength(1);
    clock += 200;
    effects.fall(0.6);
    expect(FakeContext.oscillators).toHaveLength(3);
    // The thud comes when the tank lands
    expect(FakeContext.oscillators[2].start).toHaveBeenCalledWith(10.6);
  });

  it("keep the flight tone off until it is turned on, with one voice however often its pitch is told", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    effects.flight(440);
    expect(FakeContext.oscillators).toHaveLength(0);

    effects.setFlightTone(true);
    effects.flight(440);
    effects.flight(880);
    effects.flight(660);
    expect(FakeContext.oscillators).toHaveLength(1);
    const [voice] = FakeContext.oscillators;
    expect(voice.frequency.setTargetAtTime).toHaveBeenLastCalledWith(660, 10, expect.any(Number));
    // It is let die away by itself a moment after each telling, so that it never hangs
    const gain = FakeContext.gains[FakeContext.gains.length - 1].gain;
    const [level, at] = gain.setTargetAtTime.mock.calls[gain.setTargetAtTime.mock.calls.length - 1];
    expect(level).toBe(0);
    expect(at).toBeGreaterThan(10);

    // Nothing flies any more, or the tone or the effects are turned off: it is silenced at once
    for (const silence of [
      () => effects.flight(null),
      () => effects.setFlightTone(false),
      () => effects.setEnabled(false)
    ]) {
      gain.setTargetAtTime.mockClear();
      silence();
      expect(gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 10, expect.any(Number));
    }
    effects.flight(440);
    expect(gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 10, expect.any(Number));
    expect(FakeContext.oscillators).toHaveLength(1);
  });

  /** The filters made since the last count, by their sort. */
  const filtersOf = (type: string, from = 0) => FakeContext.filters.slice(from).filter((made) => made.type === type);

  it("explode with a crack, a body, a rumble and a deep tone, and nothing that crackles after them", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    const pitch = (made: FakeNode) => made.frequency.setValueAtTime.mock.calls[0][0] as number;
    const tones = [10, 40, 150].map((radius) => {
      const from = FakeContext.filters.length;
      const sources = FakeContext.sources.length;
      effects.explode(radius);
      for (const type of ["highpass", "bandpass", "lowpass"]) expect(filtersOf(type, from)).toHaveLength(1);
      // All of it starts at once: no bits come after the bang
      const parts = FakeContext.sources.slice(sources);
      expect(parts).toHaveLength(3);
      for (const part of parts) expect(part.start).toHaveBeenCalledWith(10, expect.any(Number));
      return FakeContext.oscillators[FakeContext.oscillators.length - 1];
    });
    expect(FakeContext.oscillators).toHaveLength(3);
    // The deep tone is longer, and starts lower, for a larger explosion
    expect(stopsAt(tones[2])).toBeGreaterThan(stopsAt(tones[0]));
    expect(pitch(tones[2])).toBeLessThan(pitch(tones[0]));
    // It has no echoes, and all of it is let go when its last part has stopped
    expect(FakeContext.delays).toHaveLength(0);
    expect([...FakeContext.sources, ...FakeContext.oscillators].filter((made) => made.onended)).toHaveLength(3);
  });

  it("make every explosion brighter or duller, and shorter or longer, than the one before it (issue 304)", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    const heard = Array.from({ length: 60 }, () => {
      const from = FakeContext.filters.length;
      const sources = FakeContext.sources.length;
      effects.explode(40);
      const [body] = filtersOf("bandpass", from);
      // The crack, the body and the rumble, in the order they are made
      const rumble = FakeContext.sources[sources + 2];
      return { pitch: body.frequency.setValueAtTime.mock.calls[0][0] as number, time: stopsAt(rumble) - 10 };
    });
    heard.slice(1).forEach(({ pitch, time }, i) => {
      // About an octave at least, which is heard on a small speaker too
      const octaves = Math.abs(Math.log2(pitch / heard[i].pitch));
      expect(octaves).toBeGreaterThan(1);
      expect(Math.abs(time - heard[i].time)).toBeGreaterThan(0.2);
    });
    expect(new Set(heard.map(({ pitch }) => pitch)).size).toBe(5);
    expect(new Set(heard.map(({ time }) => time)).size).toBe(3);
  });

  it("draw a step that is not near the one before", () => {
    expect(drawApart(5, null, 2, () => 0)).toBe(0);
    expect(drawApart(5, 0, 2, () => 0)).toBe(2);
    expect(drawApart(5, 2, 2, () => 0)).toBe(0);
    expect(drawApart(5, 2, 2, () => 1)).toBe(4);
    expect(drawApart(3, 1, 1, () => 0.99)).toBe(2);
  });

  it("fire a shot and a heavy missile with a crack and a body, and the other sorts as before", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    for (const sound of ["shot", "heavy"] as const) {
      const from = FakeContext.filters.length;
      effects.launch(sound);
      expect(filtersOf("highpass", from)).toHaveLength(1);
      expect(filtersOf("bandpass", from)).toHaveLength(1);
    }
    expect(FakeContext.delays).toHaveLength(4);
    const from = FakeContext.filters.length;
    effects.launch("pop");
    expect(filtersOf("highpass", from)).toHaveLength(0);
    expect(FakeContext.delays).toHaveLength(4);
  });

  it("set off a nuclear weapon with a crack, the growl, a roar, and no embers that crackle", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    effects.nuke(80, 1.6);
    expect(filtersOf("highpass")).toHaveLength(1);
    // The growl is dulled by a filter of its own, and the roar closes as a rumble does
    expect(filtersOf("lowpass")).toHaveLength(2);
    const [crack] = FakeContext.sources;
    expect(crack.start).toHaveBeenCalledWith(10, expect.any(Number));
    // The growl goes on for as long as the explosion is shown
    const growl = FakeContext.oscillators.find((made) => made.type === "square")!;
    expect(stopsAt(growl)).toBeCloseTo(10 + 0.03 + 1.6 + 0.02);
  });

  it("cut the echoes of each sound where it ends, and let all of it go when it has stopped", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    // Many at once, each with its own tail
    for (let i = 0; i < 5; i++) effects.nuke(80, 1.6);
    expect(FakeContext.delays).toHaveLength(10);
    const lastStop = Math.max(...[...FakeContext.sources, ...FakeContext.oscillators].map(stopsAt));
    // Each echo feeds back through a gain of less than one, and is cut off at the end of the sound
    const loops = FakeContext.gains.filter((made) =>
      FakeContext.delays.some((delay) => delay.connect.mock.results[0]?.value === made)
    );
    expect(loops).toHaveLength(10);
    let back = 0;
    for (const loop of loops) {
      expect(loop.gain.value).toBeLessThan(1);
      back += loop.gain.value;
      const [level, at] = loop.gain.setValueAtTime.mock.calls[0];
      expect(level).toBe(0);
      expect(at).toBeGreaterThan(10);
      expect(at).toBeLessThanOrEqual(lastStop);
    }
    expect(back / 5).toBeLessThan(1);

    // Nothing is let go before the sound has stopped; then its input, delays and echoes are
    expect(FakeContext.delays.some((delay) => delay.disconnect.mock.calls.length > 0)).toBe(false);
    const ended = [...FakeContext.sources, ...FakeContext.oscillators].filter((made) => made.onended);
    expect(ended).toHaveLength(5);
    ended.forEach((made) => made.onended!());
    for (const delay of FakeContext.delays) expect(delay.disconnect).toHaveBeenCalled();
    for (const loop of loops) expect(loop.disconnect).toHaveBeenCalled();
  });

  it("burn with a catch, a roar, a flickering sizzle, the body of the flames, embers and a tail", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    effects.burn(false);
    // The catch and each ember are bursts of bright noise; the sizzle and the body are bands; the roar closes
    expect(filtersOf("highpass").length).toBeGreaterThanOrEqual(2);
    const bands = filtersOf("bandpass");
    expect(bands).toHaveLength(2);
    expect(bands[0].frequency.value).toBe(3200);
    expect(filtersOf("lowpass")).toHaveLength(1);
    // The sizzle flickers: a slow sine wave turns its gain up and down
    const [flicker] = FakeContext.oscillators;
    expect(flicker.type).toBe("sine");
    expect(flicker.frequency.value).toBe(4);
    // One echo, which feeds back less than all of it, is cut where the sound ends, and is let go after it
    expect(FakeContext.delays).toHaveLength(1);
    const loop = FakeContext.delays[0].connect.mock.results[0].value as FakeNode;
    expect(loop.gain.value).toBeLessThan(1);
    expect(loop.gain.setValueAtTime).toHaveBeenCalledWith(0, expect.any(Number));
    const ended = [...FakeContext.sources, ...FakeContext.oscillators].filter((made) => made.onended);
    expect(ended).toHaveLength(1);
    ended[0].onended!();
    expect(FakeContext.delays[0].disconnect).toHaveBeenCalled();

    // Hot Napalm sizzles higher and flickers quicker
    const from = FakeContext.filters.length;
    const waves = FakeContext.oscillators.length;
    effects.burn(true);
    expect(filtersOf("bandpass", from)[0].frequency.value).toBe(4200);
    expect(FakeContext.oscillators[waves].frequency.value).toBe(7);
  });

  it("let a ball of a Funky Bomb jump as measured, over a soft thump and a puff of air, with no whine (issue 300)", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    effects.funkyBall(1);
    expect(FakeContext.oscillators).toHaveLength(2);
    const [ball, thump] = FakeContext.oscillators;
    expect(ball.type).toBe("square");
    expect(stopsAt(ball)).toBeCloseTo(11.02);
    const pitches = ball.frequency.setValueAtTime.mock.calls.map(([pitch]) => pitch as number);
    expect(Math.min(...pitches)).toBeGreaterThanOrEqual(150);
    expect(Math.max(...pitches)).toBeLessThanOrEqual(3000);
    // The thump is deep, and sinks
    expect(thump.type).toBe("sine");
    expect(thump.frequency.setValueAtTime).toHaveBeenCalledWith(240, 10);
    expect(thump.frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(70, expect.any(Number));
    expect(FakeContext.sources).toHaveLength(1);
    expect(FakeContext.delays).toHaveLength(0);
  });

  it("chirp up to the edge of hearing for a bomb of a Funky Bomb, once for each sweep", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    effects.chirp(0.09, 3);
    const [chirp] = FakeContext.oscillators;
    const to = chirp.frequency.exponentialRampToValueAtTime.mock.calls.map(([pitch]) => pitch as number);
    expect(to).toEqual([17000, 8000, 17000, 8000, 17000, 1500]);
  });

  it("let a trial of other sounds stand in for an explosion, a bang, a chirp and a ball, on the same timing (issue 236)", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    const trial = {
      explode: vi.fn(),
      nukeBang: vi.fn((kit: { context: AudioContext }) => kit.context.createBiquadFilter()),
      chirp: vi.fn(),
      funkyBall: vi.fn()
    };
    effects.trial = trial;
    effects.explode(40);
    expect(trial.explode).toHaveBeenCalledWith(expect.objectContaining({ now: 10 }), 40);
    // Nothing of the explosion of now is made
    expect(FakeContext.sources).toHaveLength(0);
    expect(FakeContext.oscillators).toHaveLength(0);

    // The bang of a nuclear weapon is the trial's, and the growl and the roar go through the node it gives
    effects.nuke(80, 1.6);
    expect(trial.nukeBang).toHaveBeenCalledWith(expect.objectContaining({ now: 10 }), expect.anything(), 0.2, 1.6);
    expect(filtersOf("highpass")).toHaveLength(0);
    const through = trial.nukeBang.mock.results[0].value as unknown as FakeNode;
    const growl = FakeContext.oscillators.find((made) => made.type === "square")!;
    expect(stopsAt(growl)).toBeCloseTo(10 + 0.03 + 1.6 + 0.02);
    const growlFilter = growl.connect.mock.results[0].value as FakeNode;
    const growlGain = growlFilter.connect.mock.results[0].value as FakeNode;
    expect(growlGain.connect).toHaveBeenCalledWith(through);

    // A chirp gets the pitches of now at their moments, and a ball its hops; the thump and the puff of a ball stay
    FakeContext.oscillators = [];
    effects.chirp(0.09, 3);
    expect(FakeContext.oscillators).toHaveLength(0);
    const [, path, time] = trial.chirp.mock.calls[0] as unknown as [unknown, { pitch: number; at: number }[], number];
    expect(time).toBe(0.09);
    expect(path.map(({ pitch }) => pitch)).toEqual([1500, 17000, 8000, 17000, 8000, 17000, 1500]);
    expect(path[path.length - 1].at).toBeCloseTo(0.09);
    effects.funkyBall(1);
    const [, hops] = trial.funkyBall.mock.calls[0] as unknown as [unknown, { pitch: number; at: number }[]];
    expect(hops[0].at).toBe(0);
    expect(hops[hops.length - 1].at).toBeLessThan(1);
    expect(FakeContext.oscillators.map((made) => made.type)).toEqual(["sine"]);

    // Without a trial, the sounds of now
    effects.trial = null;
    FakeContext.oscillators = [];
    effects.chirp(0.09, 3);
    expect(FakeContext.oscillators[0].type).toBe("square");
  });

  it("switch a shield on and let it collapse, the lower the stronger it is, and be done with it (issue 300)", () => {
    expect(shieldPitch(100)).toBe(1);
    const effects = new Effects();
    effects.setEnabled(true);
    const first = (made: FakeNode) => made.frequency.setValueAtTime.mock.calls[0][0] as number;
    for (const sound of ["shieldUp", "shieldDown"] as const) {
      const pitches = [50, 100, 200].map((strength) => {
        clock += 200;
        FakeContext.oscillators = [];
        FakeContext.sources = [];
        effects[sound](strength);
        const made = [...FakeContext.sources, ...FakeContext.oscillators];
        for (const part of made) expect(stopsAt(part)).toBeLessThan(11);
        // All of it is let go when the last part has stopped, and not before
        const ended = made.filter((part) => part.onended);
        expect(ended).toHaveLength(1);
        expect(stopsAt(ended[0])).toBe(Math.max(...made.map(stopsAt)));
        return first(FakeContext.oscillators[0]);
      });
      expect(pitches[0]).toBeGreaterThan(pitches[1]);
      expect(pitches[1]).toBeGreaterThan(pitches[2]);
    }
  });

  it("sputter out as a shield collapses: the sparks thin out, and the buzz comes back lower each time", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    effects.shieldDown(100);
    const buzz = FakeContext.oscillators.map((made) => made.frequency.setValueAtTime.mock.calls[0][0] as number);
    expect(buzz).toEqual([...buzz].sort((a, b) => b - a));
    expect(buzz).toHaveLength(4);
    const gate = FakeContext.gains.find((made) => made.gain.setValueAtTime.mock.calls.length > 5)!;
    const told = gate.gain.setValueAtTime.mock.calls as [number, number][];
    const lit = (from: number, to: number) => {
      const part = told.filter(([, at]) => at >= 10 + from && at < 10 + to);
      return part.filter(([volume]) => volume > 0).length / part.length;
    };
    expect(lit(0, 0.25)).toBeGreaterThan(lit(0.5, 0.75));
    expect(told[told.length - 1][0]).toBe(0);
  });

  it("repair with a battery: seven clicks of a ratchet, and then a clank", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    effects.battery();
    const clicks = FakeContext.oscillators.filter((made) => made.type === "square");
    const clank = FakeContext.oscillators.filter((made) => made.type === "sine");
    expect(clicks).toHaveLength(7);
    expect(clank).toHaveLength(4);
    for (const tone of clank) expect(tone.start).toHaveBeenCalledWith(10.4);
    expect(Math.max(...clicks.map(stopsAt))).toBeLessThan(10.4);
  });

  describe("the engine of a tank that drives (issue 300)", () => {
    const parts = () => [...FakeContext.oscillators, ...FakeContext.sources];
    const stopped = () => parts().filter((made) => made.stop.mock.calls.length > 0).length;
    beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
    afterEach(() => void vi.useRealTimers());

    it("starts once for many steps, stops after the last, and starts again with the next", () => {
      const effects = new Effects();
      effects.setEnabled(true);
      const step = () => {
        effects.driving("tank");
        vi.advanceTimersByTime(50);
      };
      step();
      const started = parts().length;
      expect(started).toBeGreaterThan(0);
      // Two seconds of a button that is held
      for (let i = 0; i < 40; i++) step();
      expect(parts()).toHaveLength(started);
      expect(stopped()).toBe(0);
      vi.advanceTimersByTime(2000);
      expect(stopped()).toBe(started);
      step();
      expect(parts()).toHaveLength(2 * started);
    });

    it("revs up from half its speed, and slows down a moment after the last step", () => {
      const effects = new Effects();
      effects.setEnabled(true);
      effects.driving("car");
      const hum = FakeContext.oscillators.find((made) => made.type === "square")!;
      expect(hum.frequency.setValueAtTime).toHaveBeenCalledWith(66, 10);
      expect(hum.frequency.setTargetAtTime.mock.calls).toEqual([
        [132, 10, expect.any(Number)],
        [66, 10.3, expect.any(Number)]
      ]);
    });

    it("is another one for each type of tank that moves, and falls silent with the rest", () => {
      const effects = new Effects();
      effects.setEnabled(true);
      const types = PLAYER_TANK_TYPES.filter(canMove);
      const engines = types.map((type) => {
        FakeContext.oscillators = [];
        FakeContext.sources = [];
        effects.driving(type);
        expect(stopped()).toBe(0);
        effects.silence();
        expect(stopped()).toBe(parts().length);
        return JSON.stringify(
          FakeContext.oscillators.map((made) => [made.type, made.frequency.setValueAtTime.mock.calls])
        );
      });
      expect(new Set(engines).size).toBe(types.length);
    });
  });

  // A dig is heard for half a second at least: its heads are done in a tenth of one
  for (const [name, tell, least] of [
    ["roll", (effects: Effects, weight: number | null) => effects.rolling(weight), 0],
    ["dig", (effects: Effects, weight: number | null) => effects.digging(weight), 0.5]
  ] as const) {
    it(`${name} with one voice however often it is told, and stop when told to`, () => {
      const effects = new Effects();
      effects.setEnabled(true);
      tell(effects, 0.5);
      const made = { oscillators: FakeContext.oscillators.length, sources: FakeContext.sources.length };
      expect(made.sources).toBeGreaterThan(0);
      // Many that roll or dig at once, told again and again, are one voice
      for (let i = 0; i < 5; i++) tell(effects, 1);
      expect(FakeContext.oscillators).toHaveLength(made.oscillators);
      expect(FakeContext.sources).toHaveLength(made.sources);
      // It goes on until it is told to stop
      const parts = [...FakeContext.oscillators, ...FakeContext.sources];
      const held = parts.filter((part) => part.stop.mock.calls.length === 0);
      expect(held.length).toBeGreaterThanOrEqual(2);
      // Each telling keeps it up, and lets it die away by itself a moment later
      const envelope = FakeContext.gains.find((gain) => gain.gain.setTargetAtTime.mock.calls.length > 0)!;
      const [, at] = envelope.gain.setTargetAtTime.mock.calls[envelope.gain.setTargetAtTime.mock.calls.length - 1];
      expect(at).toBeGreaterThan(10);

      tell(effects, null);
      // It falls silent (after its least time), and all that went on stops at the same moment, a little later
      expect(envelope.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 10 + least, expect.any(Number));
      const ends = new Set(held.map(stopsAt));
      expect(ends.size).toBe(1);
      expect([...ends][0]).toBeGreaterThan(10 + least);
      expect([...ends][0]).toBeLessThan(10 + least + 0.5);
      // When it has stopped, all of it is let go
      const ended = held.filter((part) => part.onended);
      expect(ended).toHaveLength(1);
      ended[0].onended!();
      expect(envelope.disconnect).toHaveBeenCalled();
      for (const part of held) expect(part.disconnect).toHaveBeenCalled();

      // Told again, it is a new voice
      tell(effects, 0);
      expect(FakeContext.sources.length).toBeGreaterThan(made.sources);
    });

    it(`${name} no more at once when the effects are turned off or it is silenced, or when it is not told for a while`, () => {
      vi.useFakeTimers();
      try {
        const effects = new Effects();
        effects.setEnabled(true);
        tell(effects, 0);
        const first = [...FakeContext.oscillators, ...FakeContext.sources];
        effects.setEnabled(false);
        for (const part of first.filter((made) => made.loop)) expect(stopsAt(part)).toBeLessThan(10.5);

        effects.setEnabled(true);
        tell(effects, 0);
        const silenced = [...FakeContext.oscillators, ...FakeContext.sources].filter((part) => !first.includes(part));
        // The round is over, or the view is left
        effects.silence();
        for (const part of silenced.filter((made) => made.loop)) expect(stopsAt(part)).toBeLessThan(10.5);
        first.push(...silenced);

        effects.setEnabled(true);
        tell(effects, 0);
        const second = [...FakeContext.oscillators, ...FakeContext.sources].filter((part) => !first.includes(part));
        expect(second.length).toBeGreaterThan(0);
        // The telling stops without a word, as when the view is left: it is let go by itself
        vi.advanceTimersByTime(200);
        expect(second.some((part) => part.stop.mock.calls.length > 0 && part.loop)).toBe(false);
        vi.advanceTimersByTime(1000);
        for (const part of second.filter((made) => made.loop)) expect(part.stop).toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });
  }

  it("roll deeper for a heavier roller, and roll and dig at the same time", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    effects.rolling(0);
    const light = FakeContext.oscillators.find((made) => made.type === "sawtooth")!;
    effects.rolling(null);
    effects.rolling(1);
    const heavy = FakeContext.oscillators.filter((made) => made.type === "sawtooth")[1];
    expect(heavy.frequency.value).toBeLessThan(light.frequency.value);
    const before = FakeContext.sources.length;
    effects.digging(1);
    expect(FakeContext.sources.length).toBeGreaterThan(before);
    expect(heavy.stop).not.toHaveBeenCalled();
  });

  describe("where they are heard (issue 411)", () => {
    beforeEach(() => {
      PanningContext.panners = [];
      vi.stubGlobal("AudioContext", PanningContext);
    });

    /** The pans of the panners that each sound went to, by the order they were made. */
    const pans = () => PanningContext.panners.map((made) => made.pan.value);

    it("are heard from the middle when the browser cannot pan, as before", () => {
      vi.stubGlobal("AudioContext", FakeContext);
      const effects = new Effects();
      effects.setEnabled(true);
      effects.explode(60, 0);
      effects.setFlightTone(true);
      effects.flight(1000, 1);
      effects.rolling(1, 0);
      expect(FakeContext.oscillators.length).toBeGreaterThan(0);
      // Nothing is lifted for a pan that is not there
      expect(FakeContext.gains.some((made) => made.gain.value === Math.SQRT2)).toBe(false);
    });

    it("pan what goes off to where it is, and lift all that is panned as the pan needs", () => {
      const effects = new Effects();
      effects.setEnabled(true);
      effects.explode(60, 0);
      effects.tankHit(40, 1);
      effects.click();
      expect(pans()).toEqual([expect.closeTo(-0.35), expect.closeTo(0.35), 0]);
      const lift = FakeContext.gains.find((made) => made.gain.value === Math.SQRT2)!;
      for (const panner of PanningContext.panners) expect(panner.connect).toHaveBeenCalledWith(lift);
      // The lift goes to the volume of the effects
      expect(lift.connect.mock.calls[0][0]).toMatchObject({ gain: { value: EFFECTS_VOLUME } });
    });

    it("share a panner for each place, however many go off at once, as the warheads of a MIRV and a Funky Bomb", () => {
      const effects = new Effects();
      effects.setEnabled(true);
      for (let round = 0; round < 20; round++) {
        for (const at of [0.3, 0.4, 0.5, 0.6, 0.7]) effects.explode(40, at);
        for (const at of [0.1, 0.2, 0.75, 0.9]) effects.funkyBall(0.5, at);
        effects.nuke(110, 1.2, 0.5);
      }
      expect(PanningContext.panners).toHaveLength(9);
      // None of them is let go: they are few, and nothing is heard through them once the sounds have stopped
      expect(PanningContext.panners.length).toBeLessThanOrEqual(PLACE_STEPS + 1);
    });

    it("move a sound that goes on with what makes it, and let its panner go with it", () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      try {
        const effects = new Effects();
        effects.setEnabled(true);
        effects.driving("tank", 0.1);
        const panner = PanningContext.panners[0];
        expect(panner.pan.value).toBeCloseTo(-0.28);
        effects.driving("tank", 0.9);
        // The same engine, gliding to where the tank is now
        expect(PanningContext.panners).toHaveLength(1);
        expect(panner.pan.setTargetAtTime).toHaveBeenLastCalledWith(expect.closeTo(0.28), 10, expect.any(Number));
        vi.advanceTimersByTime(3000);
        const first = [...FakeContext.oscillators, ...FakeContext.sources].find((made) => made.onended)!;
        first.onended!();
        expect(panner.disconnect).toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });

    it("move the flight tone with what flies, with one panner however long it flies", () => {
      const effects = new Effects();
      effects.setEnabled(true);
      effects.setFlightTone(true);
      for (let step = 0; step <= 10; step++) effects.flight(1000 + step * 50, step / 10);
      expect(PanningContext.panners).toHaveLength(1);
      expect(PanningContext.panners[0].pan.setTargetAtTime).toHaveBeenLastCalledWith(
        expect.closeTo(0.35),
        10,
        expect.any(Number)
      );
    });
  });
});
