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
    connect: vi.fn((to: unknown) => to),
    start: vi.fn(),
    stop: vi.fn()
  };
  return made;
};

/** What a browser makes sound with, as far as the effects use it: it counts what is made. */
class FakeContext {
  static oscillators: ReturnType<typeof node>[] = [];
  static gains: ReturnType<typeof node>[] = [];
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
  createBiquadFilter = node;
  createDynamicsCompressor = node;
  createBufferSource = node;
  createBuffer() {
    return { getChannelData: () => new Float32Array(100) };
  }
}

describe("the sound effects", () => {
  let clock = 0;

  beforeEach(() => {
    FakeContext.oscillators = [];
    FakeContext.gains = [];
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
    expect(FakeContext.oscillators).toHaveLength(0);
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
  it("make the sounds of a trial in place of theirs, with the same timing, and only the bang of a nuke", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    const trial = { explode: vi.fn(), nukeBang: vi.fn(), chirp: vi.fn(), funkyBall: vi.fn() };
    effects.setTrial(trial);
    effects.explode(40);
    effects.chirp(0.3, 2);
    effects.funkyBall(0.15);
    expect(FakeContext.oscillators).toHaveLength(0);
    expect(trial.explode).toHaveBeenCalledWith(expect.objectContaining({ at: 10 }), 40);
    expect(trial.chirp).toHaveBeenCalledWith(expect.objectContaining({ at: 10 }), 0.3, 2);
    expect(trial.funkyBall).toHaveBeenCalledWith(expect.objectContaining({ at: 10 }), 0.15);
    // The growl and the roar of a nuke stay as they are
    effects.nuke(150, 2.3);
    expect(trial.nukeBang).toHaveBeenCalledWith(expect.objectContaining({ at: 10 }), 150, 2.3);
    expect(FakeContext.oscillators).toHaveLength(2);
    // A bang that brings a roar of its own leaves out the roar of now, and keeps the growl
    trial.nukeBang.mockReturnValueOnce(true);
    effects.nuke(150, 2.3);
    expect(FakeContext.oscillators).toHaveLength(3);
    // Without a trial the effects are as before
    effects.setTrial(null);
    effects.explode(40);
    expect(trial.explode).toHaveBeenCalledTimes(1);
    expect(FakeContext.oscillators).toHaveLength(4);
  });

  it("are made in a context that is given, as one to measure them in", () => {
    const context = new FakeContext();
    const effects = new Effects(() => context as unknown as BaseAudioContext);
    effects.setEnabled(true);
    effects.explode(40);
    expect(FakeContext.oscillators).toHaveLength(1);
  });
});
