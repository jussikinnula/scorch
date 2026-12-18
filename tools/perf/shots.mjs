// shots.mjs <build> <config> <session> <out dir> [every ms]: pictures of a session as it is played, to see that the
// scenes are what they say and to compare the qualities, e.g. phone-gpu:performance against phone-gpu:ultra.
import fs from "node:fs";
import process from "node:process";

import { closeSites, open, play } from "./common.mjs";
import { SESSIONS } from "./scenes.ts";

const [dir, config, name, outDir, every = 1000] = process.argv.slice(2);
const session = SESSIONS.find((one) => one.name === name);
fs.mkdirSync(outDir, { recursive: true });
const x = await open(dir, config);
const tag = config.replace(/[:]/g, "-");
await play(x, session, async (scene, work) => {
  const working = work();
  // While the scene plays, a picture now and then
  for (let k = 0, from = Date.now(); Date.now() - from < (scene === "start" ? 3000 : 6000); k++) {
    await x.page.screenshot({ path: `${outDir}/${name}-${scene}-${tag}-${k}.jpg`, type: "jpeg", quality: 80 });
    await x.page.waitForTimeout(+every);
  }
  await working;
});
if (x.errors.length) console.log("errors:", x.errors);
await x.browser.close();
closeSites();
