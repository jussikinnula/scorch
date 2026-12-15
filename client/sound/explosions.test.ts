import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Effects } from "./effects";
import { drawFar, EXPLOSION_VARIANTS, loadExplosions, saveExplosions } from "./explosions";

/** A node of the sound, which only remembers what it was told. */
const node = () => {
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn()
  });
  return {
    frequency: param(),
    gain: param(),
    Q: param(),
    delayTime: param(),
    curve: null as Float32Array | null,
    onended: null as (() => void) | null,
    connect: vi.fn((to: unknown) => to),
    disconnect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn()
  };
};

let parts: ReturnType<typeof node>[] = [];
const part = () => {
  const made = node();
  parts.push(made);
  return made;
};

class FakeContext {
  currentTime = 10;
  sampleRate = 100;
  state = "running";
  destination = {};
  createOscillator = part;
  createBufferSource = part;
  createGain = node;
  createBiquadFilter = node;
  createDynamicsCompressor = node;
  createWaveShaper = node;
  createDelay = node;
  createBuffer() {
    return { getChannelData: () => new Float32Array(100) };
  }
}

const trials = EXPLOSION_VARIANTS.map(({ id }) => id).filter((id) => id !== "now");

describe("the trial of the sounds of the explosions (issue 304)", () => {
  beforeEach(() => {
    parts = [];
    window.sessionStorage.clear();
    vi.stubGlobal("AudioContext", FakeContext);
  });
  afterEach(() => void vi.unstubAllGlobals());

  it("draws none that is near the one before", () => {
    expect(drawFar(5, undefined, 2, () => 0)).toBe(0);
    expect(drawFar(5, 0, 2, () => 0)).toBe(2);
    expect(drawFar(5, 2, 2, () => 0)).toBe(0);
    expect(drawFar(5, 2, 2, () => 1)).toBe(4);
    expect(drawFar(3, 1, 1, () => 0.99)).toBe(2);
  });

  it.each(trials)("makes no two explosions in a row alike, starts nothing in the past and lets it all go: %s", (id) => {
    const effects = new Effects();
    effects.setEnabled(true);
    effects.setExplosions(id);
    let before = "";
    for (const radius of [10, 40, 40, 40, 40, 150, 400]) {
      parts = [];
      effects.explode(radius);
      expect(parts.length).toBeGreaterThan(2);
      for (const made of parts) {
        expect(made.start.mock.calls[0][0]).toBeGreaterThanOrEqual(10);
        expect(made.stop.mock.calls[0][0]).toBeGreaterThan(made.start.mock.calls[0][0] as number);
        expect(made.stop.mock.calls[0][0]).toBeLessThan(15);
      }
      // All of it is let go with the part that stops last
      const ends = parts.map((made) => made.stop.mock.calls[0][0] as number);
      expect(parts.filter((made) => made.onended)).toEqual([parts[ends.indexOf(Math.max(...ends))]]);
      if (id !== "rolling") expect(effects.drawn).not.toBe(before);
      before = effects.drawn;
    }
  });

  it("makes far fewer parts than the crackle of now, or none after the bang", () => {
    const effects = new Effects();
    effects.setEnabled(true);
    const late = (id: (typeof EXPLOSION_VARIANTS)[number]["id"]) => {
      parts = [];
      effects.setExplosions(id);
      effects.explode(90);
      return parts.filter((made) => (made.start.mock.calls[0][0] as number) > 10.001).length;
    };
    const now = late("now");
    expect(now).toBe(20);
    expect(late("patter")).toBeLessThan(now / 2);
    expect(late("clean")).toBe(0);
  });

  it("keeps the chosen one for the tab", () => {
    expect(loadExplosions()).toBe("now");
    saveExplosions("rolling");
    expect(loadExplosions()).toBe("rolling");
    window.sessionStorage.setItem("scorch.explosion-sounds", "unknown");
    expect(loadExplosions()).toBe("now");
  });
});
