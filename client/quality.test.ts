import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  AUTO,
  auto as pageAuto,
  AutoQuality,
  canvasRatio,
  nextQualityChoice,
  QUALITIES,
  QUALITY_CHOICES,
  QUALITY_KEY,
  QUALITY_LEVELS,
  qualityOf,
  setQualityChoice,
  useQualityChoice
} from "./quality";

describe("the qualities of the graphics (issue 413)", () => {
  it("go from the lightest to the finest, never with more pixels, particles or light at a lower one", () => {
    expect(QUALITY_LEVELS).toEqual(["performance", "balanced", "ultra"]);
    for (let i = 1; i < QUALITY_LEVELS.length; i++) {
      const [lower, higher] = [QUALITIES[QUALITY_LEVELS[i - 1]], QUALITIES[QUALITY_LEVELS[i]]];
      expect(lower.ratio).toBeLessThanOrEqual(higher.ratio);
      expect(lower.megapixels).toBeLessThanOrEqual(higher.megapixels);
      expect(lower.particles).toBeLessThanOrEqual(higher.particles);
      expect(Number(lower.surfaceLight)).toBeLessThanOrEqual(Number(higher.surfaceLight));
      expect(Number(lower.shadows)).toBeLessThanOrEqual(Number(higher.shadows));
    }
  });

  it("draw at Ultra as the game was drawn before there was a choice: every pixel of the device", () => {
    const ultra = QUALITIES.ultra;
    expect(canvasRatio(3, 390, 844, ultra)).toBe(3);
    expect(canvasRatio(2, 2560, 1440, ultra)).toBe(2);
    expect(canvasRatio(1, 3840, 2160, ultra)).toBe(1);
    expect(ultra.particles).toBe(1);
  });

  it("draw no soft shadows under the tanks at Performance, which a slow phone needs its frames for (issue 465)", () => {
    expect(QUALITIES.performance.shadows).toBe(false);
    expect(QUALITIES.balanced.shadows).toBe(true);
  });

  it("draw a phone with three pixels to one at two at Balanced and one and a half at Performance", () => {
    expect(canvasRatio(3, 844, 390, QUALITIES.balanced)).toBe(2);
    expect(canvasRatio(3, 844, 390, QUALITIES.performance)).toBe(1.5);
  });

  it("keep a 4K screen sharp at Balanced, and draw it as about Full HD at Performance", () => {
    expect(canvasRatio(1, 3840, 2160, QUALITIES.balanced)).toBe(1);
    expect(canvasRatio(2, 1920, 1080, QUALITIES.balanced)).toBeCloseTo(2, 1);
    const performance = canvasRatio(1, 3840, 2160, QUALITIES.performance);
    expect(3840 * performance * 2160 * performance).toBeLessThanOrEqual(2.1e6 + 1);
    expect(performance).toBeGreaterThanOrEqual(QUALITIES.performance.least);
  });

  it("never draw more pixels than the device has, nor go under a pixel to one where the device has one", () => {
    for (const level of QUALITY_LEVELS)
      for (const device of [0, 0.5, 1, 1.5, 2, 3, 4]) {
        const ratio = canvasRatio(device, 1280, 720, QUALITIES[level]);
        expect(ratio).toBeLessThanOrEqual(Math.max(1, device));
        expect(ratio).toBeGreaterThan(0);
      }
    // A browser that does not tell its density has one pixel to one
    expect(canvasRatio(0, 1280, 720, QUALITIES.ultra)).toBe(1);
  });

  it("are drawn at the level chosen, and at the level of Auto when that is chosen", () => {
    expect(qualityOf("performance").level).toBe("performance");
    expect(qualityOf("ultra", "performance").level).toBe("ultra");
    expect(qualityOf("auto", "performance").level).toBe("performance");
    expect(qualityOf("auto", "balanced").level).toBe("balanced");
  });
});

describe("the choice of the quality", () => {
  afterEach(() => window.localStorage.clear());

  it("steps from Auto through the levels and back", () => {
    expect(QUALITY_CHOICES.map(nextQualityChoice)).toEqual(["performance", "balanced", "ultra", "auto"]);
  });

  it("is remembered on the device, and Auto forgets it", () => {
    const { result } = renderHook(() => useQualityChoice());
    expect(result.current).toBe("auto");
    act(() => setQualityChoice("performance"));
    expect(result.current).toBe("performance");
    expect(window.localStorage.getItem(QUALITY_KEY)).toBe("performance");
    act(() => setQualityChoice("auto"));
    expect(result.current).toBe("auto");
    expect(window.localStorage.getItem(QUALITY_KEY)).toBeNull();
  });

  it("is Auto when what is kept is not a choice", () => {
    window.localStorage.setItem(QUALITY_KEY, "potato");
    const { result } = renderHook(() => useQualityChoice());
    expect(result.current).toBe("auto");
  });
});

describe("Auto", () => {
  /** Frames at a steady interval from a time, given to Auto; the time after the last. */
  const frames = (auto: AutoQuality, from: number, interval: number, ms: number) => {
    let at = from;
    for (; at < from + ms; at += interval) auto.frame(at);
    return at;
  };

  it("starts at Balanced", () => {
    expect(new AutoQuality().level).toBe("balanced");
  });

  it("stays where it is at 60 frames a second, and after a single long frame", () => {
    const auto = new AutoQuality();
    let at = frames(auto, 0, 1000 / 60, 10000);
    auto.frame((at += 200));
    frames(auto, at, 1000 / 60, 10000);
    expect(auto.level).toBe("balanced");
  });

  it("does not step down for a few slow seconds, as when a round starts or a large explosion goes off", () => {
    const auto = new AutoQuality();
    let at = frames(auto, 0, 1000 / 60, 4000);
    at = frames(auto, at, 40, AUTO.window * (AUTO.slowWindows - 1));
    frames(auto, at, 1000 / 60, 10000);
    expect(auto.level).toBe("balanced");
  });

  it("steps down to Performance when the device draws slowly for a while, once, and never back up", () => {
    const auto = new AutoQuality();
    let at = frames(auto, 0, 1000 / 60, 4000);
    at = frames(auto, at, 40, AUTO.window * (AUTO.slowWindows + 1));
    expect(auto.level).toBe("performance");
    at = frames(auto, at, 40, 30000);
    frames(auto, at, 1000 / 60, 60000);
    expect(auto.level).toBe("performance");
  });

  it("takes a hidden tab or a field that is taken away for no slowness, when it is told of it", () => {
    const auto = new AutoQuality();
    let at = 0;
    for (let k = 0; k < 60; k++) {
      at = frames(auto, at, 1000 / 60, 1000);
      auto.pause();
      at += 1000;
    }
    expect(auto.level).toBe("balanced");
  });

  it("is told by the page that the tab is hidden", () => {
    const visibility = vi.spyOn(document, "visibilityState", "get");
    let at = 0;
    for (let k = 0; k < 60; k++) {
      at = frames(pageAuto, at, 1000 / 60, 1000);
      visibility.mockReturnValue("hidden");
      document.dispatchEvent(new Event("visibilitychange"));
      at += 1000;
      visibility.mockReturnValue("visible");
      document.dispatchEvent(new Event("visibilitychange"));
    }
    visibility.mockRestore();
    expect(pageAuto.level).toBe("balanced");
  });

  it("steps down on a very slow device, whose every frame is longer than a quarter of a second (issue 509)", () => {
    const auto = new AutoQuality();
    frames(auto, 0, 300, 10000);
    expect(auto.level).toBe("performance");
    // One frame in three seconds: every window is one slow frame
    const slower = new AutoQuality();
    frames(slower, 0, 3000, 15000);
    expect(slower.level).toBe("performance");
  });

  it("steps down on slowness that comes in bursts between fast frames, as a blast on a slow TV (issue 509)", () => {
    const auto = new AutoQuality();
    // A quiet round at 126 frames a second, and most of a second at nine now and then: seven jerks each time
    let at = frames(auto, 0, 1000 / 126, 10000);
    at = frames(auto, at, 110, 770);
    at = frames(auto, at, 1000 / 126, 15000);
    expect(auto.level).toBe("balanced");
    at = frames(auto, at, 110, 770);
    frames(auto, at, 1000 / 126, 5000);
    expect(auto.level).toBe("performance");
  });

  it("stays at Balanced on a fast screen: eight jerks in a session, three of them as its round starts (issue 513)", () => {
    const auto = new AutoQuality();
    let at = 0;
    // The most that a fast desktop had in a session of the bench, every minute for ten minutes
    for (let k = 0; k < 10; k++) {
      for (const long of [400, 150, 60]) auto.frame((at += long));
      at = frames(auto, at, 1000 / 165, 5000);
      at = frames(auto, at, 60, 60 * 5);
      at = frames(auto, at, 1000 / 165, 54000);
    }
    expect(auto.level).toBe("balanced");
  });

  it("steps down on a TV in one heavy scene: a dozen jerks within half a minute (issue 513)", () => {
    const auto = new AutoQuality();
    let at = frames(auto, 0, 1000 / 126, 5000);
    for (const long of [600, 150, 60]) auto.frame((at += long));
    // A jerk every other second between fast frames, as when one large weapon after another goes off
    for (let k = 0; k < 9; k++) {
      at = frames(auto, at, 1000 / 126, 2000);
      auto.frame((at += 70));
    }
    expect(auto.level).toBe("performance");
  });

  it("forgets a burst after a minute: a blast now and then is not a slow device", () => {
    const auto = new AutoQuality();
    let at = 0;
    for (let k = 0; k < 10; k++) {
      at = frames(auto, at, 1000 / 60, AUTO.stutterTime);
      at = frames(auto, at, 110, 110 * (AUTO.stutters - 2));
    }
    expect(auto.level).toBe("balanced");
  });

  it("does not step down for one long frame alone, however long, nor for a few at the start of each round", () => {
    const auto = new AutoQuality();
    let at = frames(auto, 0, 1000 / 60, 10000);
    auto.frame((at += 5000));
    at = frames(auto, at, 1000 / 60, 10000);
    expect(auto.level).toBe("balanced");
    // The first sound and a round that starts: three long frames, every half a minute for ten minutes
    for (let k = 0; k < 20; k++) {
      for (const long of [600, 200, 120]) auto.frame((at += long));
      at = frames(auto, at, 1000 / 60, 30000);
    }
    expect(auto.level).toBe("balanced");
  });
});
