import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PLAYER_TANK_TYPES } from "../../shared/protocol";
import { Effects } from "./effects";
import { GEAR_VARIANTS, loadGear, NOW, saveGear, shieldPitch } from "./gear";

/** A node of the sound, which only remembers what it was told. */
const node = () => {
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    cancelScheduledValues: vi.fn()
  });
  return {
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
};

let parts: ReturnType<typeof node>[] = [];
const part = () => {
  const made = node();
  parts.push(made);
  return made;
};

class FakeContext {
  static now = 10;
  get currentTime() {
    return FakeContext.now;
  }
  sampleRate = 100;
  state = "running";
  destination = {};
  createOscillator = part;
  createBufferSource = part;
  createGain = node;
  createBiquadFilter = node;
  createDynamicsCompressor = node;
  createDelay = node;
  createBuffer() {
    return { getChannelData: () => new Float32Array(100) };
  }
}

const trials = <Id extends string>(variants: readonly { id: Id }[]) =>
  variants.map(({ id }) => id).filter((id) => id !== "now");

describe("the trial of the sounds of the tanks and of the Funky Bomb (issue 300)", () => {
  let effects: Effects;
  beforeEach(() => {
    vi.useFakeTimers();
    parts = [];
    FakeContext.now = 10;
    window.sessionStorage.clear();
    vi.stubGlobal("AudioContext", FakeContext);
    effects = new Effects();
    effects.setEnabled(true);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("is silent for what has no sound now", () => {
    effects.driving("tank");
    effects.shieldUp(100);
    effects.battery();
    expect(parts).toHaveLength(0);
  });

  /** Every part starts now or later and stops, and all of it is let go with the last. */
  const finished = () => {
    expect(parts.length).toBeGreaterThan(0);
    const ends = parts.map((made) => made.stop.mock.calls[0][0] as number);
    parts.forEach((made, i) => {
      expect(made.start.mock.calls[0][0]).toBeGreaterThanOrEqual(10);
      expect(ends[i]).toBeGreaterThan(made.start.mock.calls[0][0] as number);
      expect(ends[i]).toBeLessThan(12);
    });
    expect(parts.filter((made) => made.onended)).toEqual([parts[ends.indexOf(Math.max(...ends))]]);
  };

  it.each(trials(GEAR_VARIANTS.up))("switches a shield on and is done: %s", (up) => {
    effects.setGear({ ...NOW, up });
    effects.shieldUp(150);
    finished();
  });
  it.each(trials(GEAR_VARIANTS.down))("lets a shield collapse and is done: %s", (down) => {
    effects.setGear({ ...NOW, down });
    effects.shieldDown(150);
    finished();
  });
  it.each(trials(GEAR_VARIANTS.battery))("uses a battery and is done: %s", (battery) => {
    effects.setGear({ ...NOW, battery });
    effects.battery();
    finished();
  });
  it.each(trials(GEAR_VARIANTS.funky))("makes a ball and a chirp of a Funky Bomb and is done: %s", (funky) => {
    effects.setGear({ ...NOW, funky });
    effects.funkyBall(0.15);
    finished();
    parts = [];
    effects.chirp(0.09, 5);
    finished();
  });

  it.each(trials(GEAR_VARIANTS.engine))(
    "starts one engine for many steps, and stops it after the last: %s",
    (engine) => {
      effects.setGear({ ...NOW, engine });
      const step = () => {
        effects.driving("tank");
        vi.advanceTimersByTime(50);
        FakeContext.now += 0.05;
      };
      step();
      const started = parts.length;
      expect(started).toBeGreaterThan(0);
      for (let i = 0; i < 40; i++) step();
      expect(parts).toHaveLength(started);
      expect(parts.some((made) => made.stop.mock.calls.length > 0)).toBe(false);
      vi.advanceTimersByTime(2000);
      expect(parts.every((made) => made.stop.mock.calls.length === 1)).toBe(true);
      // The next drive starts it again
      step();
      expect(parts).toHaveLength(2 * started);
    }
  );

  it("has an engine of its own for each tank that moves", () => {
    effects.setGear({ ...NOW, engine: "each" });
    const pitches = PLAYER_TANK_TYPES.filter((type) => type !== "bunker").map((type) => {
      parts = [];
      effects.driving(type);
      effects.silence();
      return JSON.stringify(parts.map((made) => made.frequency.setValueAtTime.mock.calls));
    });
    expect(new Set(pitches).size).toBe(pitches.length);
  });

  it("sounds lower the stronger the shield", () => {
    expect(shieldPitch(50)).toBeGreaterThan(shieldPitch(100));
    expect(shieldPitch(100)).toBe(1);
    expect(shieldPitch(200)).toBeLessThan(1);
  });

  it("keeps the chosen ones for the tab", () => {
    expect(loadGear()).toEqual(NOW);
    saveGear({ ...NOW, engine: "tracks", funky: "room" });
    expect(loadGear()).toEqual({ ...NOW, engine: "tracks", funky: "room" });
    window.sessionStorage.setItem("scorch.gear-sounds", '{"engine":"unknown"}');
    expect(loadGear()).toEqual(NOW);
  });
});
