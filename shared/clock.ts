/** The time and the timers the rules of a game run on. */
export interface Clock {
  /** The time in milliseconds, as Date.now(). */
  now(): number;
  /** Calls once, after a time in milliseconds. */
  after(run: () => void, ms: number): Timer;
  /** Calls again and again, with a time in milliseconds between the calls. */
  every(run: () => void, ms: number): Timer;
}

export interface Timer {
  cancel(): void;
}

/** The usual time, which nothing stops: that of the server. */
export const realClock: Clock = {
  now: () => Date.now(),
  after: (run, ms) => {
    const timer = setTimeout(run, ms);
    return { cancel: () => clearTimeout(timer) };
  },
  every: (run, ms) => {
    const timer = setInterval(run, ms);
    return { cancel: () => clearInterval(timer) };
  }
};

export interface PausableClock extends Clock {
  readonly paused: boolean;
  pause(): void;
  resume(): void;
}

/**
 * A clock that can be stopped, for a game with one person in it (client/solo). While it is stopped its time stands
 * still and none of its timers goes off; after it each has as much left as it had.
 */
export function createPausableClock(): PausableClock {
  /** How long the clock has been stopped in all, and since when it is now. */
  let lost = 0;
  let since: number | null = null;
  const waiting = new Set<{ start: () => void; stop: () => void }>();
  const now = () => (since ?? Date.now()) - lost;

  const schedule = (run: () => void, ms: number, again: boolean): Timer => {
    let due = now() + ms;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const job = {
      start: () => {
        timer = setTimeout(
          () => {
            if (again) {
              due += ms;
              job.start();
            } else waiting.delete(job);
            run();
          },
          Math.max(0, due - now())
        );
      },
      stop: () => clearTimeout(timer)
    };
    waiting.add(job);
    if (since === null) job.start();
    return {
      cancel: () => {
        job.stop();
        waiting.delete(job);
      }
    };
  };

  return {
    now,
    after: (run, ms) => schedule(run, ms, false),
    every: (run, ms) => schedule(run, ms, true),
    get paused() {
      return since !== null;
    },
    pause: () => {
      if (since !== null) return;
      since = Date.now();
      for (const job of waiting) job.stop();
    },
    resume: () => {
      if (since === null) return;
      lost += Date.now() - since;
      since = null;
      for (const job of waiting) job.start();
    }
  };
}
