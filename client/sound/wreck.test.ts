import { describe, expect, it, vi } from "vitest";

import { blowUp, Breakup, land, Steel, strain } from "./wreck";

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

describe("the steel of a tank that blows up", () => {
  it("breaks in another way, at another pitch and for another time than that of the tank before", () => {
    let last: Breakup | null = null;
    const openings = new Set<number>();
    for (let i = 0; i < 100; i++) {
      const { context, sources } = fakeContext();
      const drawn = blowUp(context, {} as AudioNode, buffer, steel, last, 1);
      if (last) {
        expect(Math.abs(drawn.pitch - last.pitch)).toBeGreaterThanOrEqual(2);
        expect(drawn.long).not.toBe(last.long);
        expect(drawn.opening).not.toBe(last.opening);
      }
      last = drawn;
      openings.add(drawn.opening);
      // It ends by itself: every part is stopped, and the last of them lets all of it go
      for (const made of sources) expect(made.stop.mock.calls[0][0]).toBeLessThan(10 + 3.5);
      expect(sources.filter((made) => made.onended)).toHaveLength(1);
    }
    expect(openings.size).toBe(4);
  });

  it("creaks from when the energy runs out, closer and closer, and is done when it breaks", () => {
    let early = 0;
    let late = 0;
    for (let i = 0; i < 100; i++) {
      const { context, sources } = fakeContext();
      strain(context, {} as AudioNode, buffer, steel, 1.15);
      const starts = sources.map((made) => made.start.mock.calls[0][0] as number);
      expect(starts[0]).toBe(10);
      expect(Math.max(...starts)).toBeGreaterThan(10.9);
      expect(Math.max(...starts)).toBeLessThan(11.15);
      const within = (from: number, to: number) => starts.filter((at) => at >= from && at < to).length;
      early += within(10.1, 10.5);
      late += within(10.75, 11.15);
      for (const made of sources) expect(made.stop.mock.calls[0][0]).toBeLessThan(11.4);
    }
    // By chance one tank may hold for a moment near the end, and have fewer creaks there than at first: it is true of many
    expect(late).toBeGreaterThan(early * 1.2);
  });

  it("clatters as a part of it lands, the turret with a thud under it", () => {
    const made = (turret: boolean) => {
      const { context, sources } = fakeContext();
      land(context, {} as AudioNode, buffer, steel, { turret, size: 0.5, hard: 1, first: true }, 1);
      expect(sources.filter((source) => source.onended)).toHaveLength(1);
      return sources.length;
    };
    // A strike and one to three rattles
    for (let i = 0; i < 20; i++) expect([2, 3, 4]).toContain(made(false));
    expect(made(true)).toBeGreaterThanOrEqual(5);
  });
});
