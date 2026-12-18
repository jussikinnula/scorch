import { useEffect } from "react";

/**
 * Keeps the screen of the device awake while `on` is true, with the Screen Wake Lock API (#421): the player of a
 * hotseat game looks at the big screen for long stretches, and a phone that locked between turns would have to be
 * unlocked when the turn comes.
 *
 * The browser drops the lock when the page is hidden, so it is asked for again when the page is visible again. It is
 * released when `on` becomes false or the view is left. Where the API is missing or the lock is refused (an old
 * browser, a page that is not HTTPS, low battery), nothing happens and nothing is told: the game works as without it.
 */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const wakeLock = (navigator as Partial<Navigator>).wakeLock;
    if (!wakeLock) return;
    let lock: WakeLockSentinel | null = null;
    let asking = false;
    let over = false;

    const ask = () => {
      if (asking || document.visibilityState !== "visible" || (lock && !lock.released)) return;
      asking = true;
      // In a promise, so that a browser that throws at once instead of refusing is no different
      Promise.resolve()
        .then(() => wakeLock.request("screen"))
        .then(
          (sentinel) => {
            asking = false;
            // The view may have been left while the lock was being asked for
            if (over) void sentinel.release().catch(() => {});
            else lock = sentinel;
          },
          () => {
            asking = false;
          }
        );
    };

    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", ask);
      if (lock && !lock.released) void lock.release().catch(() => {});
    };
  }, [on]);
}
