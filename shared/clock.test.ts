import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createPausableClock } from "./clock";

describe("the clock that can be paused", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("stands still during a pause, and its timers have as much left after it as before", () => {
    const clock = createPausableClock();
    const once = vi.fn();
    const again = vi.fn();
    clock.after(once, 1000);
    clock.every(again, 400);
    vi.advanceTimersByTime(600);
    expect(again).toHaveBeenCalledTimes(1);

    const before = clock.now();
    clock.pause();
    vi.advanceTimersByTime(60000);
    expect(clock.now()).toBe(before);
    expect(once).not.toHaveBeenCalled();
    expect(again).toHaveBeenCalledTimes(1);

    clock.resume();
    vi.advanceTimersByTime(199);
    expect(again).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(again).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(200);
    expect(once).toHaveBeenCalledTimes(1);
    expect(clock.now()).toBe(before + 400);
  });

  it("starts a timer that was set during a pause after it, and none that was cancelled", () => {
    const clock = createPausableClock();
    const set = vi.fn();
    const cancelled = vi.fn();
    const timer = clock.after(cancelled, 100);
    clock.pause();
    clock.after(set, 100);
    timer.cancel();
    vi.advanceTimersByTime(1000);
    expect(set).not.toHaveBeenCalled();
    clock.resume();
    vi.advanceTimersByTime(100);
    expect(set).toHaveBeenCalledTimes(1);
    expect(cancelled).not.toHaveBeenCalled();
  });

  it("lets a repeated timer cancel itself", () => {
    const clock = createPausableClock();
    const run = vi.fn(() => timer.cancel());
    const timer = clock.every(run, 50);
    vi.advanceTimersByTime(500);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
