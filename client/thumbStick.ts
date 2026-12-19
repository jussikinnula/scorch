import { useSyncExternalStore } from "react";

/**
 * The thumb stick of a phone held sideways (#378): pushed to the side it turns the turret, up and down it changes the
 * power. It sets the speed of the change, not the aim itself, and it never fires. This is our own: the original is
 * played with keys and a mouse.
 */

export const STICK = {
  /** Near the middle nothing happens: so much of the reach of the stick, from 0 to 1. */
  dead: 0.25,
  /** The speeds of the turret in degrees a second, and of the power in units a second: the slowest, at the edge of the dead zone, and the fastest. */
  angle: { slowest: 4, fastest: 90 },
  power: { slowest: 20, fastest: 500 },
  /** How long the stick is held before it can go at its fastest, in milliseconds. */
  ramp: 1500
};

export type StickAxis = "angle" | "power";

/**
 * What the stick does while it is held: told where the thumb is and how much time has passed, it gives the whole steps
 * of the angle and the power. A push locks to the way it goes first, so that the power does not change when only the
 * turret is turned, until the stick comes back to the middle.
 */
export class StickMotion {
  axis: StickAxis | null = null;
  /** -1 to 1 along the axis that is locked: how far the stick is pushed past the dead zone, with its way. */
  private push = 0;
  private heldFor = 0;
  private carried = 0;

  /**
   * Where the thumb is, from the middle of the stick, as parts of its reach: x to the right, y down, the length at most
   * 1. Returns the first step when the stick is pushed out of the dead zone, so that a short push is one degree or one
   * unit of power.
   */
  move(x: number, y: number): { angle?: number; power?: number } {
    const length = Math.hypot(x, y);
    if (length < STICK.dead) {
      this.release();
      return {};
    }
    const reach = Math.min(1, (length - STICK.dead) / (1 - STICK.dead));
    const first = this.axis === null;
    // Left turns the barrel to the left on the screen, as the button does: the angle grows. Up is more power
    if (first) this.axis = Math.abs(x) >= Math.abs(y) ? "angle" : "power";
    const along = this.axis === "angle" ? -x : -y;
    this.push = along === 0 ? 0 : (Math.sign(along) * reach * Math.abs(along)) / length;
    if (!first) return {};
    return this.push === 0 ? {} : { [this.axis!]: Math.sign(this.push) };
  }

  /**
   * How fast the locked axis goes now, in its units a second, with its way. It grows evenly with how far the stick is
   * pushed times how long it has been held: a light push stays slow for the last degree however long it is held, and a
   * push all the way starts calmly and then sweeps.
   */
  speed() {
    if (this.axis === null || this.push === 0) return 0;
    const { slowest, fastest } = STICK[this.axis];
    const far = Math.abs(this.push);
    const long = Math.min(1, this.heldFor / STICK.ramp);
    return Math.sign(this.push) * (slowest + (fastest - slowest) * far * long);
  }

  /** Lets the given time in milliseconds pass, and returns the whole steps it made. The rest is carried to the next. */
  tick(ms: number): { angle?: number; power?: number } {
    if (this.axis === null) return {};
    this.heldFor += ms;
    this.carried += (this.speed() * ms) / 1000;
    const steps = Math.trunc(this.carried);
    if (steps === 0) return {};
    this.carried -= steps;
    return { [this.axis]: steps };
  }

  /** The thumb is lifted, or the stick is back in the middle: it springs back, and the aim stays. */
  release() {
    this.axis = null;
    this.push = 0;
    this.heldFor = 0;
    this.carried = 0;
  }
}

export const STICK_KEY = "scorch.stick";

const listeners = new Set<() => void>();

/** Whether the stick is shown: on at first, and off on this device once it is turned off. */
function stored(): boolean {
  try {
    return window.localStorage.getItem(STICK_KEY) !== "off";
  } catch {
    // A browser that keeps nothing has the stick on
    return true;
  }
}

/** Turns the stick on or off, and remembers it on the device. */
export function setStickOn(on: boolean) {
  try {
    if (on) window.localStorage.removeItem(STICK_KEY);
    else window.localStorage.setItem(STICK_KEY, "off");
  } catch {
    // A browser that keeps nothing has the stick on again on the next visit
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // The stick is turned on or off in another tab of the game
  const storage = (event: StorageEvent) => event.key === STICK_KEY && listener();
  window.addEventListener("storage", storage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", storage);
  };
}

export function useStickOn(): boolean {
  return useSyncExternalStore(subscribe, stored, () => true);
}
