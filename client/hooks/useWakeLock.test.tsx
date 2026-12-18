import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useWakeLock } from "./useWakeLock";

/** A lock as the browser gives it: released by the page, or by the browser when the page is hidden. */
class Sentinel {
  released = false;
  release = vi.fn(async () => {
    this.released = true;
  });
}

let visibility: DocumentVisibilityState = "visible";
let locks: Sentinel[] = [];
const request = vi.fn(async (type: string) => {
  expect(type).toBe("screen");
  const lock = new Sentinel();
  locks.push(lock);
  return lock;
});

/** Hides or shows the page as the browser does, which drops the lock when the page is hidden. */
const setVisible = async (visible: boolean) => {
  visibility = visible ? "visible" : "hidden";
  if (!visible) for (const lock of locks) lock.released = true;
  await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
};

/** Lets the promises of the lock settle. */
const settle = () => act(async () => {});

const held = () => locks.filter((lock) => !lock.released);

describe("useWakeLock (#421)", () => {
  beforeEach(() => {
    visibility = "visible";
    locks = [];
    request.mockClear();
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibility });
    Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request } });
  });
  afterEach(() => {
    delete (document as { visibilityState?: unknown }).visibilityState;
    delete (navigator as { wakeLock?: unknown }).wakeLock;
  });

  it("asks for a screen lock while it is on, and not while it is off", async () => {
    const { rerender } = renderHook(({ on }) => useWakeLock(on), { initialProps: { on: false } });
    await settle();
    expect(request).not.toHaveBeenCalled();
    rerender({ on: true });
    await settle();
    expect(request).toHaveBeenCalledTimes(1);
    expect(held()).toHaveLength(1);
  });

  it("asks again when the page is visible again, as the browser dropped the lock", async () => {
    renderHook(() => useWakeLock(true));
    await settle();
    await setVisible(false);
    expect(request).toHaveBeenCalledTimes(1);
    expect(held()).toHaveLength(0);
    await setVisible(true);
    await settle();
    expect(request).toHaveBeenCalledTimes(2);
    expect(held()).toHaveLength(1);
  });

  it("does not ask again while it still holds a lock", async () => {
    renderHook(() => useWakeLock(true));
    await settle();
    await setVisible(true);
    await settle();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("releases the lock when it is turned off, and does not ask again on visibility", async () => {
    const { rerender } = renderHook(({ on }) => useWakeLock(on), { initialProps: { on: true } });
    await settle();
    rerender({ on: false });
    expect(locks[0].release).toHaveBeenCalled();
    expect(held()).toHaveLength(0);
    await setVisible(false);
    await setVisible(true);
    await settle();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("releases the lock when the view is left", async () => {
    const { unmount } = renderHook(() => useWakeLock(true));
    await settle();
    unmount();
    expect(held()).toHaveLength(0);
  });

  it("releases a lock that comes only after the view was left", async () => {
    const { unmount } = renderHook(() => useWakeLock(true));
    unmount();
    await settle();
    expect(request).toHaveBeenCalledTimes(1);
    expect(held()).toHaveLength(0);
  });

  it("asks only once the page is visible, when it is turned on in a hidden page", async () => {
    visibility = "hidden";
    renderHook(() => useWakeLock(true));
    await settle();
    expect(request).not.toHaveBeenCalled();
    await setVisible(true);
    await settle();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("does nothing where the API is missing", async () => {
    delete (navigator as { wakeLock?: unknown }).wakeLock;
    const { rerender, unmount } = renderHook(({ on }) => useWakeLock(on), { initialProps: { on: true } });
    await setVisible(false);
    await setVisible(true);
    rerender({ on: false });
    unmount();
    expect(request).not.toHaveBeenCalled();
  });

  it("goes on quietly where the lock is refused, and asks again when the page is visible again", async () => {
    request.mockRejectedValueOnce(new DOMException("Low battery", "NotAllowedError"));
    renderHook(() => useWakeLock(true));
    await settle();
    expect(held()).toHaveLength(0);
    await setVisible(false);
    await setVisible(true);
    await settle();
    expect(request).toHaveBeenCalledTimes(2);
    expect(held()).toHaveLength(1);
  });

  it("goes on quietly where asking throws at once", async () => {
    request.mockImplementationOnce(() => {
      throw new TypeError("Not supported");
    });
    renderHook(() => useWakeLock(true));
    await settle();
    expect(held()).toHaveLength(0);
  });
});
