import { afterEach, describe, expect, it, vi } from "vitest";

import { BLOW_SOUNDS, blowUp, END_SOUNDS, Last, loadWreck, NOW, saveWreck, Steel } from "./wreck";

const param = () => ({
  value: 0,
  setValueAtTime: vi.fn(),
  linearRampToValueAtTime: vi.fn(),
  exponentialRampToValueAtTime: vi.fn()
});

/** What a browser makes sound with, as far as the metal uses it. */
function fakeContext() {
  const sources: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; onended: unknown }[] = [];
  const node = () => ({
    gain: param(),
    frequency: param(),
    playbackRate: param(),
    Q: param(),
    connect: vi.fn((to: unknown) => to),
    disconnect: vi.fn()
  });
  const source = () => {
    const made = { ...node(), start: vi.fn(), stop: vi.fn(), onended: null };
    sources.push(made);
    return made;
  };
  const context = {
    currentTime: 10,
    createGain: node,
    createBiquadFilter: node,
    createOscillator: source,
    createBufferSource: source
  };
  return { context: context as unknown as AudioContext, sources };
}
const buffer = { duration: 0.5 } as AudioBuffer;
const steel: Steel = { plates: [buffer, buffer], hulls: [buffer] };
const SOUNDS = BLOW_SOUNDS.flatMap(({ id }) => (id === "now" ? [] : [id]));

describe("the trial of the sounds of a tank that blows up", () => {
  afterEach(() => window.sessionStorage.clear());

  it("is as the game is until something is chosen, and is kept for the tab", () => {
    expect(BLOW_SOUNDS[0].id).toBe("now");
    expect(END_SOUNDS[0].id).toBe("now");
    expect(loadWreck()).toEqual(NOW);
    saveWreck({ blow: "hull", end: "strain" });
    expect(loadWreck()).toEqual({ blow: "hull", end: "strain" });
    window.sessionStorage.setItem("scorch.trial.wreck", '{"blow":"nothing known"}');
    expect(loadWreck()).toEqual(NOW);
  });

  it.each(SOUNDS)("draws another pitch and another length than for the tank before (%s)", (sound) => {
    let last: Last | null = null;
    for (let i = 0; i < 60; i++) {
      const { context, sources } = fakeContext();
      const drawn = blowUp(sound, context, {} as AudioNode, buffer, steel, last, 1);
      if (last) {
        expect(Math.abs(drawn.pitch - last.pitch)).toBeGreaterThanOrEqual(2);
        expect(drawn.long).not.toBe(last.long);
        expect(drawn.opening).not.toBe(last.opening);
      }
      last = drawn;
      // It ends by itself: every part is stopped, and the last of them lets all of it go
      expect(sources.length).toBeGreaterThan(2);
      for (const made of sources) expect(made.stop.mock.calls[0][0]).toBeLessThan(10 + 3.5);
      expect(sources.filter((made) => made.onended)).toHaveLength(1);
    }
  });
});
