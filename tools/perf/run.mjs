// run.mjs <out.jsonl> <builds> <configs> <sessions|all> <repeats> [headroom]
//
// Plays the stress scenes (scenes.ts) in builds (folders made by build.sh, e.g. dist-old,dist-new) on screens (e.g.
// phone-soft-4:performance,hd-gpu), by turns (A, B, A, B), and writes each scene as a line of JSON. A run is begun
// when the machine is quiet, and played again when others disturbed it. With "headroom" the frames are not held to
// the screen, to see how much time the graphics chip has left.
import { execFile } from "node:child_process";
import fs from "node:fs";
import process from "node:process";

import { buildDirs, busy, calm, closeSites, open, play } from "./common.mjs";
import { SESSIONS } from "./scenes.ts";

const [out, builds, configs, wanted, repeats, extra] = process.argv.slice(2);
const sessions = wanted === "all" ? SESSIONS : SESSIONS.filter((session) => wanted.split(",").includes(session.name));
/**
 * How busy the graphics chip is, in per cent: of all that use it, not of the bench alone. Read from ioreg on a Mac and
 * from nvidia-smi on Windows with an NVIDIA chip; -1 where neither tells.
 */
const gpuUse = () =>
  new Promise((done) =>
    process.platform === "win32"
      ? execFile("nvidia-smi", ["--query-gpu=utilization.gpu", "--format=csv,noheader,nounits"], (error, output) =>
          done(error ? -1 : +(/\d+/.exec(output ?? "")?.[0] ?? -1))
        )
      : execFile("ioreg", ["-r", "-d", "1", "-c", "IOAccelerator"], (error, output) =>
          done(+(/"Device Utilization %"=(\d+)/.exec(output ?? "")?.[1] ?? -1))
        )
  );

async function run(dir, config, session, rep) {
  const args = extra === "headroom" ? ["--disable-frame-rate-limit", "--disable-gpu-vsync"] : [];
  const x = await open(dir, config, "/bench.html", args);
  const lines = [];
  try {
    const used = async () => {
      const { processInfo } = await x.browserCdp.send("SystemInfo.getProcessInfo");
      const sum = { all: 0, renderer: 0, GPU: 0 };
      for (const one of processInfo) {
        sum.all += one.cpuTime;
        if (one.type in sum) sum[one.type] += one.cpuTime;
      }
      return sum;
    };
    await play(x, session, async (scene, work) => {
      const [before, othersBefore, from] = [await used(), busy(), Date.now()];
      const gpu = [];
      const sample = setInterval(() => gpuUse().then((use) => gpu.push(use)), 900);
      const result = await work();
      clearInterval(sample);
      const [after, othersAfter, seconds] = [await used(), busy(), (Date.now() - from) / 1000];
      const share = (key) => +((after[key] - before[key]) / seconds).toFixed(3);
      const live = await x.page.evaluate(() => ({ ...window.live(), canvas: window.canvasSize() }));
      lines.push({
        v: dir,
        config,
        session: session.name,
        scene,
        rep,
        extra,
        cpu: { renderer: share("renderer"), gpu: share("GPU"), all: share("all") },
        other: +((othersAfter - othersBefore) / seconds - share("all")).toFixed(2),
        gpu: +(gpu.reduce((sum, use) => sum + use, 0) / (gpu.length || 1)).toFixed(0),
        live,
        errors: x.errors.splice(0),
        ...result
      });
    });
  } finally {
    await x.browser.close();
  }
  return lines;
}

const dirs = buildDirs(builds);
const total = configs.split(",").length * sessions.length * +repeats * dirs.length;
let done = 0;
const started = Date.now();
for (let rep = 0; rep < +repeats; rep++)
  for (const config of configs.split(","))
    for (const session of sessions)
      for (const dir of dirs) {
        for (let attempt = 0; attempt < 4; attempt++) {
          await calm();
          let lines;
          try {
            lines = await run(dir, config, session, rep);
          } catch (error) {
            console.log("FAILED", dir, config, session.name, String(error).slice(0, 200));
            continue;
          }
          // More than five cores of other work: the run is kept only if it is the last try, marked as disturbed
          const other = Math.max(...lines.map((line) => line.other));
          const bad = other > 5;
          for (const line of lines)
            fs.appendFileSync(
              out,
              JSON.stringify({
                ...line,
                ...(bad && attempt < 3 ? { thrown: true } : {}),
                ...(bad ? { disturbed: true } : {})
              }) + "\n"
            );
          if (!bad) break;
          console.log("disturbed", dir, config, session.name, other);
        }
        if (++done % 10 === 0) console.log(done, "/", total, Math.round((Date.now() - started) / 1000), "s");
      }
closeSites();
