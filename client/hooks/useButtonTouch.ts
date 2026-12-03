import { RefObject, useEffect } from "react";

const TAP_INTERVAL = 350;
const TAP_DISTANCE = 24;
type Tap = { at: number; x: number; y: number };

const nearby = (a: Tap, b: Tap) => Math.hypot(a.x - b.x, a.y - b.y) <= TAP_DISTANCE;

/** Prevent the browser's second-tap zoom over game buttons while still activating both taps. */
export function useButtonTouch(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    let start: Tap | undefined;
    let previous: Tap | undefined;

    function reset() {
      start = previous = undefined;
    }

    function touchStart(event: TouchEvent) {
      if (event.touches.length !== 1 || !(event.target instanceof Element) || !event.target.closest("button")) {
        reset();
        return;
      }
      const touch = event.touches[0];
      start = { at: event.timeStamp, x: touch.clientX, y: touch.clientY };
    }

    function touchEnd(event: TouchEvent) {
      const touch = event.changedTouches[0];
      const button = event.target instanceof Element ? event.target.closest("button") : null;
      const tap = touch && { at: event.timeStamp, x: touch.clientX, y: touch.clientY };
      if (!button || !tap || !start || tap.at - start.at > TAP_INTERVAL || !nearby(start, tap)) {
        reset();
        return;
      }
      start = undefined;
      if (previous && tap.at - previous.at <= TAP_INTERVAL && nearby(previous, tap) && event.cancelable) {
        previous = undefined;
        event.preventDefault();
        button.click();
      } else {
        previous = tap;
      }
    }

    element.addEventListener("touchstart", touchStart, { passive: true });
    element.addEventListener("touchend", touchEnd, { passive: false });
    element.addEventListener("touchcancel", reset);
    return () => {
      element.removeEventListener("touchstart", touchStart);
      element.removeEventListener("touchend", touchEnd);
      element.removeEventListener("touchcancel", reset);
    };
  }, [root]);
}
