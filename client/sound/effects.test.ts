import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Effects } from "./effects";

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
});
