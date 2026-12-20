import { afterEach, describe, expect, it, vi } from "vitest";

import { chirpPath, ballHops, TrialKit, Voice } from "./effects";
import { onScale, pitchAt, trialOf, VARIANTS } from "./variants";

/** A value of a node of the sound, which only remembers what it was told. */
const param = () => ({
  value: 0,
  setValueAtTime: vi.fn(),
  linearRampToValueAtTime: vi.fn(),
  exponentialRampToValueAtTime: vi.fn(),
  setTargetAtTime: vi.fn()
});

type FakeNode = ReturnType<typeof node>;
const made: FakeNode[] = [];

function node() {
  const one = {
    type: "",
    loop: false,
    buffer: null as unknown,
    curve: null as unknown,
    frequency: param(),
    detune: param(),
    playbackRate: param(),
    gain: param(),
    Q: param(),
    onended: null as (() => void) | null,
    connect: vi.fn((to: unknown) => to),
    disconnect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn()
  };
  return one;
}

/** A node that is counted among those made. */
function create() {
  const one = node();
  made.push(one);
  return one;
}

/** What a browser makes sound with, as far as the variants use it. */
const context = {
  currentTime: 10,
  sampleRate: 48000,
  createOscillator: create,
  createGain: create,
  createBiquadFilter: create,
  createBufferSource: create,
  createWaveShaper: create,
  createDelay: create,
  createBuffer: (_channels: number, length: number) => {
    const samples = new Float32Array(length);
    return { getChannelData: () => samples };
  }
};

const kit = () =>
  ({
    context: context as unknown as AudioContext,
    out: create() as unknown as AudioNode,
    now: 10,
    noise: {} as AudioBuffer
  }) satisfies TrialKit;

/** A voice of a nuclear weapon, which only remembers what is told to it. */
const nukeVoice = () => ({ input: create(), made: vi.fn(), keep: vi.fn(), done: vi.fn() });

/** When the last of what was made stops, in the time of the sound. */
const lastStop = () =>
  Math.max(...made.filter((one) => one.stop.mock.calls.length).map((one) => one.stop.mock.calls[0][0]));

describe("the variants of the sounds (issue 236)", () => {
  afterEach(() => {
    made.length = 0;
  });

  it("put the sound of now first in each group, and give each other variant a sound of its group", () => {
    for (const [group, variants] of Object.entries(VARIANTS)) {
      expect(variants[0].name).toBe("0 · Now");
      expect(variants[0].sound).toEqual({});
      for (const variant of variants.slice(1)) {
        expect(variant.about.length).toBeGreaterThan(40);
        const hooks = Object.keys(variant.sound);
        if (group === "explosion") expect(hooks).toEqual(["explode"]);
        if (group === "nuke") expect(hooks).toEqual(["nukeBang"]);
        if (group === "funky") expect(hooks.sort()).toEqual(["chirp", "funkyBall"]);
      }
    }
    expect(trialOf({ explosion: "now", nuke: "now", funky: "now" })).toBeNull();
    const trial = trialOf({ explosion: "drum", nuke: "braam", funky: "wah" });
    expect(Object.keys(trial!).sort()).toEqual(["chirp", "explode", "funkyBall", "nukeBang"]);
  });

  it("make each explosion within its time, and let all of it go when it has stopped", () => {
    for (const variant of VARIANTS.explosion.slice(1)) {
      for (const radius of [20, 40, 90]) {
        made.length = 0;
        variant.sound.explode!(kit(), radius);
        // No explosion of now is longer than about two seconds, nor any of these
        expect(lastStop()).toBeLessThan(12.5);
        const ended = made.filter((one) => one.onended);
        expect(ended).toHaveLength(1);
        ended[0].onended!();
        expect(made.filter((one) => one.disconnect.mock.calls.length).length).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("make the bang of a nuclear weapon into its voice, and tell the voice of all it makes", () => {
    for (const variant of VARIANTS.nuke.slice(1)) {
      made.length = 0;
      const sound = nukeVoice();
      const through = variant.sound.nukeBang!(kit(), sound as unknown as Voice, 0.5, 2.3);
      // Each part is told, so that the echoes of the voice last until it ends; the bang is no longer than the growl
      const parts = made.filter((one) => one.start.mock.calls.length);
      expect(sound.made).toHaveBeenCalledTimes(parts.filter((one) => one.stop.mock.calls.length).length);
      for (const [, end] of sound.made.mock.calls) expect(end).toBeLessThan(10 + 2.3 * 1.3);
      // Every node that is not a source is let go with the voice; a node that the growl goes through goes into it
      if (through) {
        expect(sound.keep).toHaveBeenCalledWith(through);
        expect((through as unknown as FakeNode).connect).toHaveBeenCalledWith(sound.input);
      }
      expect(sound.done).not.toHaveBeenCalled();
    }
  });

  it("play the Funky Bomb for as long as now, on the pitches of now", () => {
    const path = chirpPath(0.9, 3);
    const hops = ballHops(0.14);
    for (const variant of VARIANTS.funky.slice(1)) {
      made.length = 0;
      variant.sound.chirp!(kit(), path, 0.9);
      expect(lastStop()).toBeCloseTo(10.92);
      made.length = 0;
      variant.sound.funkyBall!(kit(), hops, 0.14);
      expect(lastStop()).toBeCloseTo(10.16);
    }
  });

  it("follow the chirp of now, and put a pitch on the nearest note of the scale", () => {
    const path = chirpPath(1, 1);
    expect(pitchAt(path, 0)).toBe(1500);
    expect(pitchAt(path, 0.6)).toBeCloseTo(17000);
    expect(pitchAt(path, 0.3)).toBeCloseTo(Math.sqrt(1500 * 17000));
    expect(pitchAt(path, 2)).toBe(1500);
    // A, C and G are in a pentatonic scale on C; a G sharp is not
    expect(onScale(440)).toBeCloseTo(440);
    expect(onScale(261.63)).toBeCloseTo(261.63, 1);
    expect(onScale(415.3)).not.toBeCloseTo(415.3, 0);
    expect([392, 440].map((note) => Math.round(note))).toContain(Math.round(onScale(415.3)));
  });
});
