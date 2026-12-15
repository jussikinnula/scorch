import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Blast, BLASTS, Crackle, CRACKLES, draw, Effects, jitter } from "./effects";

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
    effects.setFlightTone(true);
    effects.flight(440);
    effects.explode(40);
    effects.nuke(80, 1.6);
    effects.burn(true);
    effects.funkyBall(1);
    effects.rolling(1);
    effects.digging(1);
    expect(FakeContext.oscillators).toHaveLength(0);
    expect(FakeContext.sources).toHaveLength(0);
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
    for (const sound of ["destroyed", "shieldHit", "shieldDown", "bounce", "push", "thunder"] as const) {
      effects[sound]();
      const made = FakeContext.oscillators.length;
      effects[sound]();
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

  it("explode with a crack, a body, a rumble, a deep tone and debris, longer and with more debris the larger", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    effects.explode(10);
    // One crack and ten pieces of debris are bursts of bright noise, the body a band and the rumble a closing filter
    expect(filtersOf("highpass")).toHaveLength(1 + 10);
    expect(filtersOf("bandpass")).toHaveLength(1);
    expect(filtersOf("lowpass")).toHaveLength(1);
    expect(FakeContext.oscillators).toHaveLength(1);
    const small = { filters: FakeContext.filters.length, tone: stopsAt(FakeContext.oscillators[0]) };

    effects.explode(150);
    expect(filtersOf("highpass", small.filters)).toHaveLength(1 + 28);
    expect(stopsAt(FakeContext.oscillators[1])).toBeGreaterThan(small.tone);
    // The deep tone starts lower for a larger explosion
    const pitch = (made: FakeNode) => made.frequency.setValueAtTime.mock.calls[0][0] as number;
    expect(pitch(FakeContext.oscillators[1])).toBeLessThan(pitch(FakeContext.oscillators[0]));
  });

  it("draw another crackle, and another blast, for each explosion of a trial (issue 290)", () => {
    // With the effects off: what is drawn is the same, and hundreds of explosions are not made
    const effects = new Effects();
    for (const trial of ["crackle", "blast", "mixed"] as const) {
      effects.setTrial(trial);
      effects.explode(40);
      let before = effects.lastDrawn();
      const crackles = new Set<string>();
      const blasts = new Set<string>();
      for (let i = 0; i < 200; i++) {
        effects.explode(40);
        const now = effects.lastDrawn();
        expect(now.crackles).toHaveLength(trial === "mixed" ? 2 : 1);
        expect(new Set(now.crackles).size).toBe(now.crackles.length);
        // The first crackle is none of those just heard
        expect(before.crackles).not.toContain(now.crackles[0]);
        if (trial !== "crackle") expect(now.blast).not.toBe(before.blast);
        now.crackles.forEach((crackle) => crackles.add(crackle));
        blasts.add(now.blast);
        before = now;
      }
      expect(crackles.size).toBe(Object.keys(CRACKLES).length);
      expect(blasts.size).toBe(trial === "crackle" ? 1 : Object.keys(BLASTS).length);
    }
  });

  it("let all of each blast and crackle go when it has stopped, and start none in the past", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    for (const radius of [10, 40, 150]) {
      for (const blast of Object.keys(BLASTS) as Blast[]) {
        for (const crackle of Object.keys(CRACKLES) as Crackle[]) {
          FakeContext.sources = [];
          FakeContext.oscillators = [];
          effects.explodeAs(radius, { blast, crackles: [crackle] });
          const made = [...FakeContext.sources, ...FakeContext.oscillators];
          for (const part of made) {
            expect(part.start.mock.calls[0][0]).toBeGreaterThanOrEqual(10);
            expect(stopsAt(part)).toBeGreaterThan(part.start.mock.calls[0][0] as number);
            // Over in a few seconds, also the largest
            expect(stopsAt(part)).toBeLessThan(14);
          }
          // The blast and the crackle are each let go with their last part
          expect(made.filter((part) => part.onended)).toHaveLength(2);
        }
      }
    }
  });

  it("draw one of some things, but none of those just drawn", () => {
    expect(draw(["a", "b", "c"], [], () => 0)).toBe("a");
    expect(draw(["a", "b", "c"], ["a"], () => 0)).toBe("b");
    expect(draw(["a", "b", "c"], ["c"], () => 1)).toBe("b");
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

  it("set off a nuclear weapon with a crack, the growl, a roar and embers", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    effects.nuke(80, 1.6);
    expect(filtersOf("highpass")).toHaveLength(1 + 14);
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
    // A MIRV: many explosions at once, each with its own tail
    for (let i = 0; i < 5; i++) effects.explode(40);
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

  it("let a ball of a Funky Bomb jump as measured, with a whine under it that rings out with an echo", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    effects.funkyBall(1);
    const [ball, whine] = FakeContext.oscillators;
    expect(ball.type).toBe("square");
    expect(stopsAt(ball)).toBeCloseTo(11.02);
    expect(whine.type).toBe("sine");
    expect(whine.frequency.value).toBe(2300);
    // It rings out after the ball, softly, and its echo is of the whine as it swells and fades
    expect(stopsAt(whine)).toBeGreaterThan(stopsAt(ball));
    const swell = whine.connect.mock.results[0].value as FakeNode;
    expect(swell.gain.linearRampToValueAtTime).toHaveBeenCalledWith(expect.any(Number), 10.3);
    expect(swell.gain.linearRampToValueAtTime.mock.calls[0][0]).toBeLessThan(0.09);
    expect(swell.connect).toHaveBeenCalledWith(FakeContext.delays[0]);
    expect(whine.connect).toHaveBeenCalledTimes(1);
    // All of it is let go when it has ended
    whine.onended!();
    expect(swell.disconnect).toHaveBeenCalled();
    expect(FakeContext.delays[0].disconnect).toHaveBeenCalled();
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
});
