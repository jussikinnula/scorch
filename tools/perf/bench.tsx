/**
 * The page of the bench (tools/perf/README.md): the real Screen (hotseat) or Play (online phone) view of a production
 * build, with the rules of the game in a worker in place of the server (stress.worker.ts), and what is measured. The
 * page itself (bench.html) is put into client/ of a copy of the source by build.sh; the scripts drive it with the
 * functions this puts on window.
 */
import React from "react";
import { createRoot } from "react-dom/client";

import type { Api } from "../../client/hooks/useApiConnection";
import { saveHostKey } from "../../client/session";
import Play from "../../client/views/Play";
import Screen from "../../client/views/Screen";
import { WEAPONS } from "../../shared/weapons";
import { SESSIONS } from "./scenes";
import type { FromStress, ToStress } from "./stress.worker";

/** What the scripts call, by window. */
interface Bench {
  SESSIONS: typeof SESSIONS;
  /** Every weapon of the game, for a long game that fires them all (memory.mjs). */
  WEAPONS: string[];
  open_(config: Omit<Extract<ToStress, { t: "create" }>, "t">): Promise<void>;
  begin_(ms: number): Promise<unknown>;
  record(ms: number): Promise<Recorded>;
  cmd(command: ToStress): void;
  tanks(): Promise<unknown>;
  clock(at: number): void;
  live(): { canvases: number; mb: number; workers: number; alive: number; sites?: Record<string, [number, number]> };
  traceCanvases(): void;
  canvasSize(): [number, number];
}
interface Recorded {
  /** The times of the frames from the start, the time of script in each, the long tasks, the large canvases made. */
  t: number[];
  js: number[];
  tasks: { at: number; ms: number }[];
  pictures: number;
}
const bench = window as unknown as Bench;
bench.SESSIONS = SESSIONS;
bench.WEAPONS = WEAPONS.map(({ id }) => id);

// --- What is measured ------------------------------------------------------------------------------------------------
// Every frame and how long the script of the frame took
const raf = window.requestAnimationFrame.bind(window);
let recording: null | { t: number[]; js: number[] } = null;
let job = 0;
window.requestAnimationFrame = (callback) =>
  raf((time) => {
    const from = performance.now();
    callback(time);
    job += performance.now() - from;
  });
let tasks: { at: number; ms: number }[] = [];
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) tasks.push({ at: entry.startTime, ms: entry.duration });
}).observe({ entryTypes: ["longtask"] });
const loop = (time: number) => {
  if (recording) {
    recording.t.push(time);
    recording.js.push(job);
  }
  job = 0;
  raf(loop);
};
raf(loop);
// Every canvas that is made, for the memory and for how often large pictures are drawn anew
const canvases = new Set<WeakRef<HTMLCanvasElement>>();
const made: { at: number; canvas: WeakRef<HTMLCanvasElement> }[] = [];
// Where each canvas was made, when that is asked for (memory.mjs with BENCH_SITES): the functions that made it
let traced: WeakMap<HTMLCanvasElement, string> | null = null;
bench.traceCanvases = () => (traced = new WeakMap());
const site = () =>
  (new Error().stack ?? "")
    .split("\n")
    .slice(3, 6)
    .map((line) => /at (?:new )?(\S+) \(/.exec(line)?.[1] ?? "?")
    .join(" < ");
const create = document.createElement.bind(document);
document.createElement = ((tag: string, options?: ElementCreationOptions) => {
  const element = create(tag, options);
  if (tag === "canvas") {
    const ref = new WeakRef(element as HTMLCanvasElement);
    canvases.add(ref);
    traced?.set(element as HTMLCanvasElement, site());
    made.push({ at: performance.now(), canvas: ref });
  }
  return element;
}) as typeof document.createElement;
let [workers, alive] = [0, 0];
const NativeWorker = window.Worker;
window.Worker = class extends NativeWorker {
  constructor(url: string | URL, options?: WorkerOptions) {
    super(url, options);
    workers++;
    alive++;
  }
  terminate() {
    super.terminate();
    alive--;
  }
};
bench.live = () => {
  let [count, pixels] = [0, 0];
  // For each place: how many canvases, and their pixels in thousands
  const sites: Record<string, [number, number]> = {};
  for (const ref of canvases) {
    const canvas = ref.deref();
    if (!canvas) canvases.delete(ref);
    else {
      count++;
      pixels += canvas.width * canvas.height;
      const from = traced?.get(canvas);
      if (from) {
        const [had, size] = sites[from] ?? [0, 0];
        sites[from] = [had + 1, size + (canvas.width * canvas.height) / 1000];
      }
    }
  }
  // The worker of the rules is not the game's own
  const live = { canvases: count, mb: Math.round((pixels * 4) / 1048576), workers: workers - 1, alive: alive - 1 };
  return traced ? { ...live, sites } : live;
};
bench.canvasSize = () => {
  const field = document.querySelector<HTMLCanvasElement>("canvas.field");
  return [field?.width ?? 0, field?.height ?? 0];
};
// The clock of the sky, from a time that is chosen, so that every run has the same sky
const realNow = Date.now.bind(Date);
let shift = 0;
Date.now = () => realNow() + shift;
bench.clock = (at: number) => (shift = at - realNow());
const large = (from: number) =>
  made
    .slice(from)
    .map(({ canvas }) => canvas.deref())
    .filter((canvas) => canvas && canvas.width > 700).length;
bench.record = (ms: number) =>
  new Promise((done) => {
    const from = performance.now();
    const before = made.length;
    tasks = [];
    recording = { t: [], js: [] };
    setTimeout(() => {
      const { t, js } = recording!;
      recording = null;
      done({
        t: t.map((time) => +(time - from).toFixed(2)),
        js: js.map((ms) => +ms.toFixed(2)),
        tasks: tasks.map((task) => ({ at: Math.round(task.at - from), ms: Math.round(task.ms) })),
        pictures: large(before)
      });
    }, ms);
  });

// --- The game --------------------------------------------------------------------------------------------------------
let worker: Worker;
const listeners = new Set<(message: unknown) => void>();
const api: Api = {
  connected: true,
  mismatch: null,
  send: (m) => {
    worker.postMessage({ t: "send", m } satisfies ToStress);
    return true;
  },
  subscribe: (listener) => {
    listeners.add(listener as (message: unknown) => void);
    return () => void listeners.delete(listener as (message: unknown) => void);
  }
};
let asked: ((tanks: unknown) => void) | undefined;
let start: { field?: number } | null = null;
bench.open_ = (config) =>
  new Promise<void>((done) => {
    worker = new Worker(new URL("./stress.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<FromStress>) => {
      if ("m" in data) {
        if (data.m.type === "field" && start && !start.field) start.field = performance.now();
        listeners.forEach((listener) => listener(data.m));
      } else if ("ready" in data) {
        const { room, hostKey, playerKey } = data.ready;
        const screen = config.view === "screen";
        if (screen) saveHostKey(room, hostKey);
        createRoot(document.getElementById("root")!).render(
          <div className={`app app--${screen ? "screen" : "solo"}`}>
            <main>
              {screen ? <Screen api={api} room={room} /> : <Play api={api} room={room} localPlayerKey={playerKey} />}
            </main>
          </div>
        );
        setTimeout(done, 300);
      } else asked?.(data);
    };
    worker.postMessage({ ...config, t: "create" });
  });
bench.cmd = (command) => worker.postMessage(command);
bench.tanks = () => new Promise((done) => ((asked = done), worker.postMessage({ t: "tanks" } satisfies ToStress)));
/** Starts the round: from the telling of the field to the frame that shows it, and the frames and tasks after it. */
bench.begin_ = async (ms: number) => {
  start = {};
  const from = performance.now();
  const recorded = bench.record(ms);
  const first = new Promise<number>((done) => {
    const look = () => {
      if (document.querySelector("canvas.field")) raf(() => raf(() => done(performance.now())));
      else raf(look);
    };
    raf(look);
  });
  const before = made.length;
  worker.postMessage({ t: "begin" } satisfies ToStress);
  const shown = await first;
  const record = await recorded;
  const big = made.slice(before).filter(({ canvas }) => (canvas.deref()?.width ?? 0) > 700);
  const field = start.field ?? from;
  start = null;
  // The field has a canvas a frame or two before it is drawn on (it measures its place first), so the first frame
  // that shows the round is the end of the last long frame of the start: those are the ones that paint it
  const times = (record as { t: number[] }).t;
  const long = times.filter((time, i) => i > 0 && time - times[i - 1] > 100);
  return {
    first: long.length ? long[long.length - 1] + from - field : shown - field,
    sharp: big.length ? big[big.length - 1].at - field : 0,
    offset: field - from,
    ...record
  };
};
