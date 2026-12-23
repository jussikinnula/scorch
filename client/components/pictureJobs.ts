/**
 * The pictures of a round that take long to work out, made beside the page (picture.worker.ts): the moon and the
 * stars of its sky, the face of its mountain and the shape of its snow clouds. They were made on the page in the
 * first frame of the round, which was then a second long on a TV (issue 508). Now what asks for one is told that it
 * is not ready, draws the round without it, and draws it again when the picture has come.
 *
 * Only what says so waits (`deferred`): everything else, and every page without a worker, gets its picture made on
 * the page at once, as before.
 */
import type { MountainKind } from "./mountainPicture";
import type { MoonPhase } from "./skyBodies";

/** What to make. The worker and the page make it with the same code, so the pixels are the same. */
export type PictureJob =
  | { t: "moon"; radius: number; phase: MoonPhase }
  | { t: "stars"; seed: number; columns: number; width: number; height: number; size: number }
  | {
      t: "mountain";
      kind: MountainKind;
      seed: number;
      columns: number;
      rows: number;
      fine: number;
      wide: number;
      high: number;
    }
  | { t: "snowCloud"; seed: number; across: number };

export interface PictureAsked {
  key: string;
  job: PictureJob;
}
export interface PictureMade {
  key: string;
  made: unknown;
}

/** The worker, or null where there is none or it failed; undefined before it was asked for. */
let worker: Worker | null | undefined;
/** What the worker has made, by its key: the latest few, as some of them are as large as the screen. */
const ready = new Map<string, unknown>();
const READY_MOST = 6;
/** What the worker is making. */
const pending = new Set<string>();
let [arrived, missed, deferring] = [0, 0, false];

function workerOf() {
  if (worker !== undefined) return worker;
  worker = null;
  if (typeof Worker === "undefined") return null;
  try {
    const made = new Worker(new URL("./picture.worker.ts", import.meta.url), { type: "module" });
    made.onmessage = ({ data }: MessageEvent<PictureMade>) => {
      pending.delete(data.key);
      ready.set(data.key, data.made);
      if (ready.size > READY_MOST) ready.delete(ready.keys().next().value!);
      arrived++;
    };
    // A worker that cannot start or fails: what waits for it is made on the page when it is asked for again
    made.onerror = () => {
      worker = null;
      pending.clear();
      arrived++;
    };
    worker = made;
  } catch {
    worker = null;
  }
  return worker;
}

/**
 * A picture by its key: what `onPage` makes, at once, or null where the picture is being made beside the page and has
 * not come yet. It is null only within `deferred`, and where there is a worker.
 *
 * @param keep Whether the picture is kept for the next that asks, once it was given. Not for one as large as the
 *   screen, which the one that asked keeps as it is drawn.
 */
export function ordered<T>(key: string, job: PictureJob, onPage: () => T, keep = true): T | null {
  if (ready.has(key)) {
    const made = ready.get(key) as T;
    if (!keep) ready.delete(key);
    return made;
  }
  const beside = deferring ? workerOf() : null;
  if (!beside) return onPage();
  if (!pending.has(key)) {
    pending.add(key);
    beside.postMessage({ key, job } satisfies PictureAsked);
  }
  missed++;
  return null;
}

/** Does `work` so that the pictures it asks for may be left out of it until they are made (see `ordered`). */
export function deferred<T>(work: () => T): T {
  const was = deferring;
  deferring = true;
  try {
    return work();
  } finally {
    deferring = was;
  }
}

/** How many pictures were asked for and not ready, so far: it grows while something is drawn that lacks one. */
export const picturesMissed = () => missed;
/** How many times a picture has come, or the worker failed: when it grows, what lacked a picture is drawn again. */
export const picturesArrived = () => arrived;
/** Whether no picture is being made. */
export const picturesIdle = () => pending.size === 0;

/** For tests: as when the page was loaded, with a worker of the test's own or none. */
export function resetPictureJobs() {
  worker = undefined;
  ready.clear();
  pending.clear();
  [arrived, missed, deferring] = [0, 0, false];
}
