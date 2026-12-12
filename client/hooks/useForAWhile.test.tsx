import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useForAWhile } from "./useForAWhile";

describe("useForAWhile", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("is shown for the time from when it becomes true, and not after it", () => {
    const { result, rerender } = renderHook(({ on }) => useForAWhile(on, 4000), { initialProps: { on: false } });
    expect(result.current).toBe(false);
    rerender({ on: true });
    expect(result.current).toBe(true);
    act(() => vi.advanceTimersByTime(3999));
    expect(result.current).toBe(true);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe(false);
  });

  it("is shown again when it becomes true again", () => {
    const { result, rerender } = renderHook(({ on }) => useForAWhile(on, 4000), { initialProps: { on: true } });
    act(() => vi.advanceTimersByTime(4000));
    expect(result.current).toBe(false);
    rerender({ on: false });
    rerender({ on: true });
    expect(result.current).toBe(true);
  });
});
