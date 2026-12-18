import React, { useEffect, useMemo, useRef, useState } from "react";

import { frameStats, recordFrames } from "../../tools/perf/frames";
import { Session, SESSIONS } from "../../tools/perf/scenes";
import type { FromStress, ToStress } from "../../tools/perf/stress.worker";
import type { Api } from "../hooks/useApiConnection";
import { QUALITY_NAMES } from "../components/QualityButton";
import {
  auto,
  canvasRatio,
  QUALITIES,
  QualityChoice,
  QualityLevel,
  QUALITY_LEVELS,
  setQualityChoice,
  useQuality
} from "../quality";
import { saveHostKey } from "../session";
import { MEASURED, MeasuredRow } from "./qualityMeasured";
import Play from "./Play";
import Screen from "./Screen";
import "./qualityPreview.css";

/** The scenes that can be played here: the hidden tab cannot be scripted in a page, so it is left out. */
const SHOWN = ["blast", "worst", "beams", "snow", "day", "storm", "aurora", "plain"];
const sessionOf = (name: string) => SESSIONS.find((session) => session.name === name)!;

/** One scene measured on this device, which is no screen of the bench. */
type Measured = Omit<MeasuredRow, "screen">;

/** The clock of the sky of the scenes: the real one moved, so that the sky is the same in every run. */
const realNow = Date.now.bind(Date);
let shift = 0;
const setClock = (at: number) => (shift = at - realNow());

/** A wide window shows the big screen of a hotseat game, a narrow one the field of an online player. */
const viewOf = (): "screen" | "play" =>
  window.matchMedia?.("(max-width: 899px), (max-height: 500px)")?.matches ? "play" : "screen";

/**
 * A round of a stress scene, played by the real rules in a worker (tools/perf/stress.worker.ts) and drawn as a game
 * is: its scenes are played one after another, each measured, and then `onDone` is told the numbers.
 */
function Stage({
  session,
  level,
  onDone
}: {
  session: Session;
  level: QualityLevel;
  onDone: (measured: Measured[]) => void;
}) {
  const [shown, setShown] = useState<{ room: string; playerKey?: string } | null>(null);
  const [view] = useState(viewOf);
  const listeners = useRef(new Set<(message: unknown) => void>());
  const worker = useRef<Worker | null>(null);
  const api = useMemo<Api>(
    () => ({
      connected: true,
      mismatch: null,
      send: (m) => {
        worker.current?.postMessage({ t: "send", m } satisfies ToStress);
        return true;
      },
      subscribe: (listener) => {
        listeners.current.add(listener as (message: unknown) => void);
        return () => void listeners.current.delete(listener as (message: unknown) => void);
      }
    }),
    []
  );

  useEffect(() => {
    let stopped = false;
    const one = new Worker(new URL("../../tools/perf/stress.worker.ts", import.meta.url), { type: "module" });
    worker.current = one;
    const tell = (message: ToStress) => one.postMessage(message);
    const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
    one.onmessage = ({ data }: MessageEvent<FromStress>) => {
      if ("m" in data) listeners.current.forEach((listener) => listener(data.m));
      else if ("ready" in data) {
        if (view === "screen") saveHostKey(data.ready.room, data.ready.hostKey);
        setShown({ room: data.ready.room, playerKey: data.ready.playerKey });
      }
    };
    const canvas = () => {
      const field = document.querySelector<HTMLCanvasElement>("canvas.field");
      return field ? `${field.width}×${field.height}` : "";
    };
    (async () => {
      setClock(session.clock);
      tell({ t: "create", view, ...session.open });
      await wait(600);
      const measured: Measured[] = [];
      const note = (scene: string, times: number[]) =>
        measured.push({ session: session.name, scene, level, canvas: canvas(), ...frameStats(times) });
      tell({ t: "begin" });
      note("start", await recordFrames(4000));
      await wait(1000);
      for (const scene of session.scenes) {
        if (stopped) return;
        if (scene.hidden) continue;
        if (scene.clock) setClock(scene.clock);
        (scene.cmds ?? []).forEach(tell);
        note(scene.name, await recordFrames(scene.ms));
      }
      if (!stopped) onDone(measured);
    })();
    return () => {
      stopped = true;
      one.terminate();
    };
  }, []);

  if (!shown) return <p role="status">Starting the round…</p>;
  return view === "screen" ? (
    <Screen api={api} room={shown.room} />
  ) : (
    <Play api={api} room={shown.room} localPlayerKey={shown.playerKey} />
  );
}

/** How many frames a second there were in the last second, and the longest frame of the last five. */
function useLiveMeter() {
  const [live, setLive] = useState({ fps: 0, longest: 0 });
  useEffect(() => {
    const times: number[] = [];
    let frame = 0;
    let shownAt = 0;
    const step = (time: number) => {
      times.push(time);
      while (times.length > 0 && times[0] < time - 5000) times.shift();
      if (time - shownAt > 500) {
        shownAt = time;
        const second = times.filter((at) => at > time - 1000).length;
        const longest = Math.max(0, ...times.slice(1).map((at, i) => at - times[i]));
        setLive({ fps: second, longest: Math.round(longest) });
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);
  return live;
}

const round = (value: number) => (value >= 10 ? Math.round(value) : Math.round(value * 10) / 10);

/** The numbers of scenes as a table: a row for each scene and quality. */
function Numbers({ rows, caption }: { rows: Measured[]; caption: string }) {
  return (
    <table className="quality__numbers">
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th>Scene</th>
          <th>Quality</th>
          <th title="Frames a second over the scene, and in its worst second">fps (worst s)</th>
          <th title="95 frames of 100 came within this many ms">p95 ms</th>
          <th title="The longest frame">longest</th>
          <th title="Frames over 33 ms: a stutter that can be seen">&gt;33</th>
          <th>Canvas</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i} className={`quality__row quality__row--${row.level.replace(/\./g, "-")}`}>
            <td>
              {row.session} {row.scene}
            </td>
            <td>{row.level === "0.123.0" ? row.level : QUALITY_NAMES[row.level]}</td>
            <td>
              {round(row.fps)} ({row.worst})
            </td>
            <td>{round(row.p95)}</td>
            <td>{Math.round(row.longest)}</td>
            <td>{row.over33}</td>
            <td>{row.canvas}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The results as text, to be sent from a phone or a TV. */
const asText = (rows: Measured[]) =>
  [
    `SCORCH quality trial, ${navigator.userAgent}`,
    `Page ${window.innerWidth}×${window.innerHeight} at ${window.devicePixelRatio}, ${navigator.hardwareConcurrency} cores`,
    ...rows.map(
      (row) =>
        `${row.session} ${row.scene} ${row.level}: ${round(row.fps)} fps (worst ${row.worst}), p95 ${round(row.p95)}, p99 ${round(row.p99)}, longest ${Math.round(row.longest)}, >33 ${row.over33}, >50 ${row.over50}, canvas ${row.canvas}`
    )
  ].join("\n");

/**
 * A trial of the qualities of the graphics (issue 413), at #/quality and not linked from anywhere: the stress scenes
 * of the performance test played here, at each quality, with the numbers of this device beside those measured in the
 * bench. Not part of the game: it is taken away when the qualities are chosen.
 */
export default function QualityPreview() {
  const { choice, quality } = useQuality();
  const [name, setName] = useState("blast");
  const [run, setRun] = useState<{ key: number; levels: QualityLevel[]; before: QualityChoice | null } | null>(null);
  // The round that was played last stays on the field, to be looked at, until another is played
  const [shown, setShown] = useState<{ key: number; level: QualityLevel } | null>(null);
  const [rows, setRows] = useState<Measured[]>([]);
  const [open, setOpen] = useState(true);
  const [copied, setCopied] = useState(false);
  const live = useLiveMeter();
  const session = sessionOf(name);

  // The clock of the sky of the scenes, only while this page is open
  useEffect(() => {
    Date.now = () => realNow() + shift;
    return () => {
      Date.now = realNow;
    };
  }, []);

  // All three are measured one after another, and then the choice of the device is what it was; one quality that is
  // measured stays chosen, so that it can be looked at
  const start = (levels: QualityLevel[]) => {
    const key = Date.now();
    setQualityChoice(levels[0]);
    setRun({ key, levels, before: levels.length > 1 ? choice : null });
    setShown({ key, level: levels[0] });
    setCopied(false);
  };
  const done = (measured: Measured[]) => {
    setRows((had) => [...had, ...measured]);
    if (!run) return;
    const [, ...left] = run.levels;
    if (left.length > 0) {
      setQualityChoice(left[0]);
      setRun({ ...run, key: run.key + 1, levels: left });
      setShown({ key: run.key + 1, level: left[0] });
    } else {
      if (run.before) setQualityChoice(run.before);
      setRun(null);
    }
  };
  const level = run ? run.levels[0] : quality.level;
  // While a scene is played the panel is only its first line, so that the field is seen
  const unfolded = open && !run;
  const ratio = canvasRatio(window.devicePixelRatio || 1, window.innerWidth, window.innerHeight, QUALITIES[level]);

  return (
    <div className="quality">
      {shown && <Stage key={shown.key} session={session} level={shown.level} onDone={done} />}
      <section className={`quality__panel${unfolded ? "" : " quality__panel--closed"}`} aria-label="Quality trial">
        {!run && (
          <button type="button" className="button button--small quality__toggle" onClick={() => setOpen(!open)}>
            {open ? "Hide" : "Quality trial"}
          </button>
        )}
        <p className="quality__live" role="status">
          {live.fps} fps · longest {live.longest} ms · {QUALITY_NAMES[level]}
          {choice === "auto" && !run ? " (Auto)" : ""} · {Math.round(ratio * 100) / 100}× of {window.devicePixelRatio}
        </p>
        {run && (
          <p role="status">
            Playing at {QUALITY_NAMES[run.levels[0]]}
            {run.levels.length > 1
              ? `, then ${run.levels
                  .slice(1)
                  .map((one) => QUALITY_NAMES[one])
                  .join(", ")}`
              : ""}
            …
          </p>
        )}
        {unfolded && (
          <>
            <h2>Graphics quality</h2>
            <p>
              The stress scenes of the performance test, played by the real rules on this device. A quality button plays
              the scene anew at it, measures it and leaves it chosen; Measure all three plays it at each in turn and
              then sets back what was chosen. The choice is that of this device, as in the System menu, where it can
              also be changed during a round.
            </p>
            <label className="quality__choose">
              Scene{" "}
              <select value={name} disabled={!!run} onChange={(event) => setName(event.target.value)}>
                {SHOWN.map((one) => (
                  <option key={one} value={one}>
                    {sessionOf(one).about}
                  </option>
                ))}
              </select>
            </label>
            <div className="quality__buttons">
              <button
                type="button"
                className="button button--primary"
                disabled={!!run}
                onClick={() => start([...QUALITY_LEVELS])}
              >
                Measure all three
              </button>
              {QUALITY_LEVELS.map((one) => (
                <button key={one} type="button" className="button" disabled={!!run} onClick={() => start([one])}>
                  {QUALITY_NAMES[one]}
                </button>
              ))}
            </div>
            {rows.length > 0 && (
              <>
                <Numbers rows={rows} caption="On this device" />
                <div className="quality__buttons">
                  <button
                    type="button"
                    className="button button--small"
                    onClick={() => navigator.clipboard?.writeText(asText(rows)).then(() => setCopied(true))}
                  >
                    {copied ? "Copied" : "Copy the numbers"}
                  </button>
                  <button type="button" className="button button--small" onClick={() => setRows([])}>
                    Clear
                  </button>
                </div>
              </>
            )}
            <details className="quality__bench">
              <summary>Measured in the bench</summary>
              <Numbers
                rows={MEASURED.filter((row) => row.screen === "phone-soft-4")}
                caption="A computer slowed four times to a phone, drawing without its graphics chip"
              />
              <Numbers
                rows={MEASURED.filter((row) => row.screen === "phone-gpu-4")}
                caption="A computer slowed four times to a phone, drawing with its graphics chip"
              />
              <Numbers rows={MEASURED.filter((row) => row.screen === "uhd-gpu")} caption="A 4K screen" />
            </details>
            <p className="quality__note">Auto is now at {QUALITY_NAMES[auto.level]}.</p>
          </>
        )}
      </section>
    </div>
  );
}
