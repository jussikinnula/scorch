// memory.mjs <out.jsonl> <builds> <config> <rounds> [all]: a long game with everything in it, a round after another
// with random skies, and what is kept after each round once the garbage is collected: the heap of the script, the
// canvases (how many, and their pixels in MB) and the memory of the processes of the page and of the graphics chip
// (`footprint` of macOS). The tanks fire ten large weapons by turns; with `all` every weapon of the game, ten others in
// each round, which makes the most pictures of projectiles that a game can (issue 511).
// With BENCH_SITES=1, and a build that is not minified, also how many canvases each place of the code has alive.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import process from "node:process";

import { buildDirs, calm, closeSites, open } from "./common.mjs";

const [out, builds, config, rounds, which] = process.argv.slice(2);
const LARGE = [
  "nuke",
  "mirv",
  "funky-bomb",
  "hot-napalm",
  "deaths-head",
  "plasma-blast",
  "missile",
  "baby-nuke",
  "heavy-roller",
  "napalm"
];
const footprint = (pid) => {
  try {
    const text = execFileSync("footprint", ["-p", String(pid)], { stdio: ["ignore", "pipe", "ignore"] }).toString();
    const [, amount, unit] = /phys_footprint: ([\d.]+) (\w+)/.exec(text) ?? /Footprint: ([\d.]+) (\w+)/.exec(text);
    return Math.round(+amount * { KB: 1 / 1024, MB: 1, GB: 1024 }[unit]);
  } catch {
    return -1;
  }
};

for (const dir of buildDirs(builds)) {
  await calm();
  const x = await open(dir, config);
  await x.cdp.send("Performance.enable");
  if (process.env.BENCH_SITES) await x.page.evaluate(() => window.traceCanvases());
  const settings = { rounds: +rounds, sky: "random", scannedMountains: 30, maxWind: 200 };
  await x.page.evaluate((c) => window.open_(c), { view: x.view, seed: 100, endless: false, settings });
  await x.page.evaluate(() => window.cmd({ t: "begin" }));
  const weapons = which === "all" ? await x.page.evaluate(() => window.WEAPONS) : LARGE;
  const step = which === "all" ? 10 : 1;
  let last = null;
  for (let round = 1; round <= +rounds; round++) {
    // The next round, once it has begun
    let state;
    do {
      await x.page.waitForTimeout(500);
      state = await x.page.evaluate(() => window.tanks());
    } while (state.scenery.seed === last);
    last = state.scenery.seed;
    await x.page.waitForTimeout(1500);
    const shots = state.tanks.map((tank, i) => ({
      id: tank.id,
      weapon: weapons[(i + round * step) % weapons.length],
      angle: tank.x < state.w / 2 ? 75 : 105,
      power: 350,
      at: i * 250
    }));
    await x.page.evaluate((fire) => {
      window.cmd({ t: "heal" });
      window.cmd({ t: "fire", shots: fire });
    }, shots);
    await x.page.waitForTimeout(7000);
    // All but one blow up, and the round ends
    const ids = state.tanks.slice(1).map((tank) => tank.id);
    await x.page.evaluate((blown) => window.cmd({ t: "blow", ids: blown, spread: 1200 }), ids);
    await x.page.waitForTimeout(3500);
    await x.cdp.send("HeapProfiler.collectGarbage");
    await x.cdp.send("HeapProfiler.collectGarbage");
    const live = await x.page.evaluate(() => window.live());
    const { metrics } = await x.cdp.send("Performance.getMetrics");
    const metric = (name) => metrics.find((one) => one.name === name).value;
    const { processInfo } = await x.browserCdp.send("SystemInfo.getProcessInfo");
    const of = (type) => Math.max(0, ...processInfo.filter((one) => one.type === type).map((one) => footprint(one.id)));
    const line = {
      v: dir,
      config,
      round,
      sky: state.scenery.sky,
      mountain: state.scenery.mountain,
      heap: +(metric("JSHeapUsedSize") / 1048576).toFixed(1),
      nodes: metric("Nodes"),
      ...live,
      renderer: of("renderer"),
      gpu: of("GPU")
    };
    fs.appendFileSync(out, JSON.stringify(line) + "\n");
    console.log(JSON.stringify(line));
  }
  await x.browser.close();
}
closeSites();
