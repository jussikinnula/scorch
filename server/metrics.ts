import { createHistogram, RecordableHistogram } from "perf_hooks";

import { Clock } from "../shared/clock";

/** One number of the state of the server. Its attributes come from short lists: never an address, a name or a room. */
export interface Metric {
  name: string;
  /** A count is what happened since the last time, a gauge is how things are. */
  kind: "count" | "gauge";
  value: number;
  unit?: "millisecond" | "byte";
  attributes?: Record<string, string>;
}

/**
 * Collects the numbers of the server between two reports: only how many and how much, nothing of who. It keeps as
 * little as it can, as it is always on: a number for each thing that is counted, and a histogram for each that is timed.
 */
export default class Metrics {
  private readonly counts = new Map<string, Metric>();
  private readonly highest = new Map<string, Metric>();
  private readonly times = new Map<string, RecordableHistogram>();
  private readonly sources: (() => Metric[])[] = [];

  /** Counts something that happened. The reason tells its kinds apart, e.g. why a connection was refused. */
  count(name: string, value = 1, reason?: string) {
    const key = `${name} ${reason ?? ""}`;
    const metric = this.counts.get(key);
    if (metric) metric.value += value;
    else this.counts.set(key, { name, kind: "count", value, ...(reason && { attributes: { reason } }) });
  }

  /** Remembers the highest of the values, which are in bytes. */
  high(name: string, value: number) {
    const metric = this.highest.get(name);
    if (!metric) this.highest.set(name, { name, kind: "gauge", value, unit: "byte" });
    else if (value > metric.value) metric.value = value;
  }

  /** Remembers how long something took, in milliseconds. */
  time(name: string, ms: number) {
    let histogram = this.times.get(name);
    if (!histogram) this.times.set(name, (histogram = createHistogram()));
    // The histogram takes whole numbers of at least one: microseconds
    histogram.record(Math.max(1, Math.round(ms * 1000)));
  }

  /** Adds a source of what is asked only when the numbers are taken, e.g. how many are connected. */
  observe(source: () => Metric[]) {
    this.sources.push(source);
  }

  /** The numbers since the last time. The counting starts again from nothing. */
  take(): Metric[] {
    const times = [...this.times].flatMap(([name, histogram]) => {
      const part = (suffix: string, us: number): Metric => ({
        name: `${name}.${suffix}`,
        kind: "gauge",
        value: us / 1000,
        unit: "millisecond"
      });
      return [part("p50", histogram.percentile(50)), part("p99", histogram.percentile(99)), part("max", histogram.max)];
    });
    const metrics = [
      ...this.sources.flatMap((source) => source()),
      ...this.counts.values(),
      ...this.highest.values(),
      ...times
    ];
    this.counts.clear();
    this.highest.clear();
    this.times.clear();
    return metrics;
  }
}

/**
 * A clock that tells how long each run of what it repeats took. The rooms repeat only one thing, the tick that moves
 * the shots of all of them, so it is timed without the rules of the game knowing of it: they run in the browser too.
 */
export function timedClock(clock: Clock, took: (ms: number) => void): Clock {
  return {
    now: () => clock.now(),
    after: (run, ms) => clock.after(run, ms),
    every: (run, ms) =>
      clock.every(() => {
        const start = performance.now();
        run();
        took(performance.now() - start);
      }, ms)
  };
}
