// prof.mjs <build> <config> <session> [top]: where the time of each scene goes, by the profiler of V8, in a build made
// with MINIFY=false so that the functions have their names. "self" is the time in a function itself, "total" with
// what it calls, and "native by caller" the time of the calls of the canvas (drawImage and so on) by the function
// that made them: where the canvas draws on the processor, its work is mostly there.
import process from "node:process";

import { calm, closeSites, open, play } from "./common.mjs";
import { SESSIONS } from "./scenes.ts";

const [dir, config, name, top = 14] = process.argv.slice(2);
const session = SESSIONS.find((one) => one.name === name);

export function summary(profile) {
  const nodes = new Map(profile.nodes.map((node) => [node.id, node]));
  const parent = new Map();
  for (const node of profile.nodes) for (const child of node.children ?? []) parent.set(child, node.id);
  const label = (node) => node.callFrame.functionName + (node.callFrame.url ? "" : "*");
  const [self, total, by] = [new Map(), new Map(), new Map()];
  const add = (map, key, ms) => map.set(key, (map.get(key) ?? 0) + ms);
  profile.samples.forEach((id, i) => {
    const ms = (profile.timeDeltas[i] ?? 0) / 1000;
    const node = nodes.get(id);
    add(self, label(node), ms);
    const seen = new Set();
    for (let at = id; at !== undefined; at = parent.get(at)) {
      const one = label(nodes.get(at));
      if (!seen.has(one)) add(total, one, ms);
      seen.add(one);
    }
    if (label(node).endsWith("*") && !label(node).startsWith("(")) {
      const caller = nodes.get(parent.get(id));
      add(by, `${label(node)}<${caller ? label(caller) : "?"}`, ms);
    }
  });
  const sort = (map) => [...map].filter(([one]) => !/^\((idle|root)\)/.test(one)).sort((a, b) => b[1] - a[1]);
  return { self: sort(self), total: sort(total), by: sort(by) };
}

await calm();
const x = await open(dir, config);
await x.cdp.send("Profiler.enable");
await x.cdp.send("Profiler.setSamplingInterval", { interval: 500 });
await play(x, session, async (scene, work) => {
  await x.cdp.send("Profiler.start");
  const result = await work();
  const { profile } = await x.cdp.send("Profiler.stop");
  const s = summary(profile);
  const list = (entries, n) =>
    entries
      .slice(0, n)
      .map(([one, ms]) => `${one} ${ms.toFixed(0)}`)
      .join(", ");
  const gaps = result.t.slice(1).map((time, i) => time - result.t[i]);
  const fps = (1000 * gaps.length) / (result.t[result.t.length - 1] - result.t[0]);
  console.log(
    `## ${dir} ${config} ${name}/${scene}: ${fps.toFixed(1)} fps, longest ${Math.max(...gaps).toFixed(0)} ms`
  );
  console.log(` self (ms): ${list(s.self, +top)}`);
  console.log(` total (ms): ${list(s.total, +top * 2)}`);
  console.log(` native by caller (ms): ${list(s.by, +top)}`);
});
await x.browser.close();
closeSites();
