// stats.mjs <files.jsonl...>: a table of what run.mjs measured, a line for each screen and scene and a column for each
// build and quality: frames a second (in the worst second), the time 95 frames of 100 came within and the longest,
// and how many frames were over 33 ms. With repeats, the medians of them.
import fs from "node:fs";
import process from "node:process";

const quantile = (values, share) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] ?? 0;
};
export const median = (values) => quantile(values, 0.5);

/** The numbers of one scene. The same as tools/perf/frames.ts, and more: the script and processor time of it. */
export function frames(r) {
  const t = r.t;
  const gaps = t.slice(1).map((time, i) => time - t[i]);
  const end = t[t.length - 1];
  let worst = Infinity;
  for (let from = t[0], i = 0, j = 0; from + 1000 <= end; from += 100) {
    while (t[i] < from) i++;
    while (j < t.length && t[j] < from + 1000) j++;
    worst = Math.min(worst, j - i);
  }
  return {
    fps: (1000 * gaps.length) / (end - t[0]),
    worst,
    p95: quantile(gaps, 0.95),
    p99: quantile(gaps, 0.99),
    max: Math.max(...gaps),
    o33: gaps.filter((gap) => gap > 34).length,
    o50: gaps.filter((gap) => gap > 50.5).length,
    js: r.js.reduce((sum, ms) => sum + ms, 0) / r.js.length,
    js95: quantile(r.js, 0.95),
    renderer: r.cpu.renderer * 100,
    gpuProcess: r.cpu.gpu * 100,
    mb: r.live.mb,
    first: r.first
  };
}

export const read = (file) =>
  fs
    .readFileSync(file, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))
    .filter((r) => !r.thrown);

/** The medians of the repeats, by screen, session and scene, and by build and quality. */
export function table(files) {
  const groups = new Map();
  for (const file of files)
    for (const r of read(file)) {
      const [where, quality = ""] = r.config.split(":");
      const key = [where + (r.extra ? "+" : ""), r.session, r.scene].join("|");
      const column = `${r.v.replace(/^.*dist-/, "")}${quality ? ":" + quality : ""}`;
      const group = groups.get(key) ?? {};
      (group[column] ??= []).push(frames(r));
      groups.set(key, group);
    }
  return [...groups].map(([key, columns]) => ({
    key,
    columns: Object.fromEntries(
      Object.entries(columns).map(([column, runs]) => [
        column,
        {
          n: runs.length,
          ...Object.fromEntries(
            Object.keys(runs[0])
              .filter((name) => runs[0][name] !== undefined)
              .map((name) => [name, median(runs.map((one) => one[name]))])
          )
        }
      ])
    )
  }));
}

if (process.argv[1].endsWith("stats.mjs")) {
  const rows = table(process.argv.slice(2));
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row.columns)))].sort();
  const cell = (s) =>
    s
      ? `${s.fps.toFixed(1)}(${s.worst}) ${s.p95.toFixed(0)}/${s.max.toFixed(0)} ${s.o33}${s.first ? ` f${s.first.toFixed(0)}` : ""}${s.n > 1 ? ` n${s.n}` : ""}`
      : "-";
  console.log("fps(worst second) p95/longest ms, frames over 33 ms, f = first frame of a round in ms");
  console.log("".padEnd(32), columns.map((column) => column.padEnd(28)).join(""));
  for (const row of rows) console.log(row.key.padEnd(32), columns.map((c) => cell(row.columns[c]).padEnd(28)).join(""));
}
