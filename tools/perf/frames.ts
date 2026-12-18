/**
 * The numbers of the frames of a scene (issue 413): not only how many there were in a second, but how evenly they
 * came, as one long frame is seen as a stutter even when the average is high.
 */

export interface FrameStats {
  /** Frames a second over the whole scene, and in its worst second. */
  fps: number;
  worst: number;
  /** The time between frames that 95 and 99 in a hundred of them were within, and the longest, in ms. */
  p95: number;
  p99: number;
  longest: number;
  /** How many frames were longer than two and three frames of a 60 Hz screen. */
  over33: number;
  over50: number;
}

const quantile = (sorted: number[], share: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] ?? 0;

/** The numbers of a scene from the times its frames were drawn at (requestAnimationFrame), in ms. */
export function frameStats(times: readonly number[]): FrameStats {
  const gaps = times.slice(1).map((time, i) => time - times[i]);
  if (gaps.length === 0) return { fps: 0, worst: 0, p95: 0, p99: 0, longest: 0, over33: 0, over50: 0 };
  const end = times[times.length - 1];
  // The fewest frames in any second of it, stepping a tenth of a second at a time
  let worst = Infinity;
  for (let from = times[0], i = 0, j = 0; from + 1000 <= end; from += 100) {
    while (times[i] < from) i++;
    while (j < times.length && times[j] < from + 1000) j++;
    worst = Math.min(worst, j - i);
  }
  const sorted = [...gaps].sort((a, b) => a - b);
  return {
    fps: (1000 * gaps.length) / (end - times[0]),
    worst: worst === Infinity ? gaps.length : worst,
    p95: quantile(sorted, 0.95),
    p99: quantile(sorted, 0.99),
    longest: sorted[sorted.length - 1],
    // A little over the frame, as the times of a 60 Hz screen are not exact
    over33: gaps.filter((gap) => gap > 34).length,
    over50: gaps.filter((gap) => gap > 50.5).length
  };
}

/** The times of the frames that are drawn over so many ms. */
export const recordFrames = (ms: number) =>
  new Promise<number[]>((done) => {
    const times: number[] = [];
    const from = performance.now();
    const step = (time: number) => {
      times.push(time);
      if (time - from < ms) requestAnimationFrame(step);
      else done(times);
    };
    requestAnimationFrame(step);
  });
