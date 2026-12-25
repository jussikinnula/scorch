import { useEffect, useState } from "react";

/**
 * The game as an application of its own for Windows and Mac (issue 527, desktop/): the same page in a window of
 * Electron. What the page may ask of the application is the bridge below, which desktop/preload.cjs puts there. In a
 * browser there is none, and the game is the website.
 */

/** How an update of the application is going, as desktop/updates.mjs tells it. */
export type UpdateState =
  /** Nothing newer is known of. */
  | { status: "idle" }
  | { status: "checking" }
  /** A newer version is being downloaded, with how much of it is there, from 0 to 100. */
  | { status: "downloading"; percent: number }
  /** A newer version waits for the application to start again. */
  | { status: "ready"; version: string }
  /** The last look or download did not succeed. It is tried again. */
  | { status: "failed" };

export interface DesktopBridge {
  /** How the update is going now. */
  updateState: () => Promise<UpdateState>;
  /** Calls the listener with each change, until the returned function is called. */
  onUpdate: (listener: (state: UpdateState) => void) => () => void;
  /** Looks for an update now, unless one is being looked for, downloaded or ready. */
  checkForUpdate: () => void;
  /** Starts the application again in the version that is ready. */
  restart: () => void;
  /** Closes the application. */
  exit: () => void;
}

declare global {
  interface Window {
    scorchDesktop?: DesktopBridge;
  }
}

const bridge = () => (typeof window === "undefined" ? undefined : window.scorchDesktop);

/** Whether the page is in the application, not in a browser. */
export const isDesktop = () => bridge() !== undefined;

/** How the update of the application is going. In a browser it is always idle. */
export function useUpdate(): UpdateState {
  const [state, setState] = useState<UpdateState>({ status: "idle" });
  useEffect(() => {
    const desktop = bridge();
    if (!desktop) return;
    let told = false;
    let over = false;
    const stop = desktop.onUpdate((next) => {
      told = true;
      setState(next);
    });
    // A change told while this was being asked is the newer of the two
    void desktop.updateState().then((now) => {
      if (!told && !over) setState(now);
    });
    return () => {
      over = true;
      stop();
    };
  }, []);
  return state;
}

/**
 * How often an update is looked for while the server has a newer version of the API, in milliseconds. The
 * application comes out some minutes after the server, and there is no playing online before it.
 */
export const URGENT_CHECK_INTERVAL = 60_000;

/** Looks for an update at once and every minute after it, while `on` is true. */
export function useUrgentUpdate(on: boolean) {
  useEffect(() => {
    const desktop = bridge();
    if (!on || !desktop) return;
    desktop.checkForUpdate();
    const timer = window.setInterval(() => desktop.checkForUpdate(), URGENT_CHECK_INTERVAL);
    return () => window.clearInterval(timer);
  }, [on]);
}

export const restartToUpdate = () => bridge()?.restart();

/** Closes the application. A page in a browser cannot close itself, so there it does nothing. */
export const exitGame = () => bridge()?.exit();
