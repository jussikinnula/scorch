import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Effects } from "./effects";
import { LIMITER, LIMITER_TRIM, Mixer, VOLUME_DB, volumeGain } from "./mixer";

/** A node of the sound that remembers what it was connected to, and the values it was given. */
class FakeNode {
  connected: unknown[] = [];
  gain = { value: 1, setTargetAtTime: vi.fn(), setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
  threshold = { value: 0 };
  knee = { value: 0 };
  ratio = { value: 0 };
  attack = { value: 0 };
  release = { value: 0 };
  type = "";
  frequency = { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
  start = vi.fn();
  stop = vi.fn();
  constructor(readonly kind: string) {}
  connect<T>(to: T) {
    this.connected.push(to);
    return to;
  }
}

class FakeContext {
  static made: FakeContext[] = [];
  nodes: FakeNode[] = [];
  destination = new FakeNode("destination");
  state = "suspended";
  currentTime = 3;
  sampleRate = 100;
  resume = vi.fn(() => {
    this.state = "running";
    return Promise.resolve();
  });
  constructor() {
    FakeContext.made.push(this);
  }
  private make(kind: string) {
    const node = new FakeNode(kind);
    this.nodes.push(node);
    return node;
  }
  createGain = () => this.make("gain");
  createDynamicsCompressor = () => this.make("compressor");
  createMediaElementSource = () => this.make("element");
  createOscillator = () => this.make("oscillator");
  createBiquadFilter = () => this.make("filter");
  createBufferSource = () => this.make("source");
  createBuffer() {
    return { getChannelData: () => new Float32Array(100) };
  }
}

describe("the master bus of the sound", () => {
  beforeEach(() => {
    FakeContext.made = [];
    vi.stubGlobal("AudioContext", FakeContext);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("lifts the TV by 10 dB over the desktop, which is the loudness of the game before there was a volume", () => {
    expect(volumeGain("desktop")).toBe(1);
    expect(VOLUME_DB.tv).toBe(10);
    expect(volumeGain("tv")).toBeCloseTo(3.162, 3);
    expect(volumeGain("quiet")).toBeLessThan(1);
    expect(volumeGain("loud")).toBeGreaterThan(volumeGain("tv"));
  });

  it("goes through the volume and then a limiter at −2 dBFS to the speakers", () => {
    const mixer = new Mixer();
    mixer.setVolume("tv");
    const bus = mixer.bus()!;
    const [context] = FakeContext.made;
    const master = bus.input as unknown as FakeNode;
    expect(master.kind).toBe("gain");
    expect(master.gain.value).toBeCloseTo(volumeGain("tv"), 6);
    const [limiter] = master.connected as FakeNode[];
    expect(limiter.kind).toBe("compressor");
    expect(limiter.threshold.value).toBe(-2);
    expect(limiter.knee.value).toBe(LIMITER.knee);
    expect(limiter.ratio.value).toBe(LIMITER.ratio);
    // The makeup gain of the compressor is taken off: below the threshold the sound is as loud as before
    const [trim] = limiter.connected as FakeNode[];
    expect(trim.gain.value).toBeCloseTo(LIMITER_TRIM, 9);
    expect(20 * Math.log10(LIMITER_TRIM)).toBeCloseTo(-1.14, 2);
    expect(trim.connected).toEqual([context.destination]);
    // One bus for all: asked again, it is the same
    expect(mixer.bus()?.input).toBe(bus.input);
    expect(FakeContext.made).toHaveLength(1);
  });

  it("changes the volume of a bus that plays with a short glide", () => {
    const mixer = new Mixer();
    const master = mixer.bus()!.input as unknown as FakeNode;
    mixer.setVolume("loud");
    expect(master.gain.setTargetAtTime).toHaveBeenCalledWith(volumeGain("loud"), 3, expect.any(Number));
  });

  it("plays the music through the bus, with its fades as a gain of its own and the element at full volume", () => {
    const mixer = new Mixer();
    const element = { volume: 0.5, currentTime: 2, duration: 9, paused: true, play: vi.fn(), pause: vi.fn() };
    const player = mixer.player(element as unknown as HTMLAudioElement);
    const [context] = FakeContext.made;
    const [master, , , gain, source] = context.nodes;
    expect(source.kind).toBe("element");
    expect(source.connected).toEqual([gain]);
    expect(gain.connected).toEqual([master]);
    expect(element.volume).toBe(1);
    expect(player.volume).toBe(0);
    player.volume = 0.25;
    expect(gain.gain.value).toBe(0.25);
    expect(element.volume).toBe(1);
    expect(player.currentTime).toBe(2);
    expect(player.duration).toBe(9);
    // A browser lets the context sound only after a touch: playing asks it to go on
    player.play();
    expect(context.resume).toHaveBeenCalled();
    expect(element.play).toHaveBeenCalled();
  });

  it("puts the effects on the same bus, after their own gain and compressor", () => {
    const mixer = new Mixer();
    const effects = new Effects(() => mixer.bus());
    effects.setEnabled(true);
    effects.click();
    expect(FakeContext.made).toHaveLength(1);
    const [context] = FakeContext.made;
    const master = context.nodes[0];
    const compressors = context.nodes.filter((node) => node.kind === "compressor");
    // The limiter of the bus, and the compressor of the effects, which goes into the bus and not to the speakers
    expect(compressors).toHaveLength(2);
    expect(compressors[1].connected).toEqual([master]);
    expect(context.destination.connected).toEqual([]);
  });

  it("leaves the music as it is when the browser has no context", () => {
    vi.stubGlobal("AudioContext", undefined);
    const mixer = new Mixer();
    const element = { volume: 0.5 } as HTMLAudioElement;
    expect(mixer.player(element)).toBe(element);
    expect(mixer.bus()).toBeNull();
  });
});
