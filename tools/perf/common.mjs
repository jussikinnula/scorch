// What the scripts of the bench share: Playwright, the screens and ways of drawing measured, a page of the bench
// opened on one of them, and a small server for the builds.
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import process from "node:process";

// Playwright is not a dependency of the game: it is installed apart (README.md), and found where PLAYWRIGHT_DIR says
const require = createRequire(path.join(process.env.PLAYWRIGHT_DIR ?? process.cwd(), "/"));
export const { chromium } = require("playwright");

/** The screens: the size of the page and how many pixels of the device there are to one of it. */
export const SCREENS = {
  // A phone held sideways and upright, as an iPhone 14
  phone: [844, 390, 3],
  upright: [390, 844, 3],
  // Full HD and 4K at one pixel to one, and Full HD at two (a 4K display at 200 %)
  hd: [1920, 1080, 1],
  uhd: [3840, 2160, 1],
  uhd2: [1920, 1080, 2],
  // An ultrawide desktop monitor (3440x1440, 21:9) at one pixel to one
  wide: [3440, 1440, 1],
  // 8K at one pixel to one
  uhd8: [7680, 4320, 1]
};

/**
 * With the graphics chip (Metal on a Mac, Direct3D 11 on Windows), or all drawing on the processor, as a phone that
 * has no GPU for it.
 */
const ANGLE = { darwin: "metal", win32: "d3d11" }[process.platform] ?? "default";
export const MODES = {
  gpu: [`--use-angle=${ANGLE}`, "--enable-gpu", "--ignore-gpu-blocklist"],
  soft: ["--disable-gpu"],
  // Another graphics chip of the machine, e.g. the integrated one beside a graphics card, chosen by its adapter id
  // (LUID), which chrome://gpu lists for each chip as LUID={high,low} and which changes when the machine restarts
  alt: [
    `--use-angle=${ANGLE}`,
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    `--use-adapter-luid=${process.env.BENCH_ADAPTER_LUID ?? ""}`
  ]
};

/** How many cores of the processor have been busy in all, in seconds: to see when others work on the machine. */
export const busy = () =>
  os.cpus().reduce((sum, cpu) => sum + cpu.times.user + cpu.times.sys + cpu.times.nice, 0) / 1000;

/** Waits, a while at most, for the machine to be quiet: fewer than 5 cores busy over a second. */
export async function calm() {
  for (let k = 0; k < 20; k++) {
    const before = busy();
    await new Promise((done) => setTimeout(done, 1000));
    if (busy() - before < 5) return;
    await new Promise((done) => setTimeout(done, 4000));
  }
}

const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".mp3": "audio/mpeg",
  ".webmanifest": "application/json"
};

/** Serves a folder on a port of its own on this machine. */
export const serve = (dir) =>
  new Promise((done) => {
    const server = http.createServer((request, response) => {
      let file = decodeURIComponent(new URL(request.url, "http://x").pathname);
      if (file.endsWith("/")) file += "index.html";
      const full = path.join(dir, file);
      if (!full.startsWith(dir) || !fs.existsSync(full)) {
        response.writeHead(404);
        return response.end();
      }
      response.writeHead(200, { "content-type": TYPES[path.extname(full)] ?? "application/octet-stream" });
      fs.createReadStream(full).pipe(response);
    });
    server.listen(0, "127.0.0.1", () =>
      done({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })
    );
  });

const sites = {};
/** The address of a build (a folder made by build.sh), served while the script runs. */
export const site = async (dir) => (sites[dir] ??= await serve(path.resolve(dir))).url;
export const closeSites = () => Object.values(sites).forEach((one) => one.close());

/**
 * The folders of a list of builds ("dist-old,dist-new"). A shell expands ~ only at the start of the list, so it is
 * expanded here for each; a folder that is no build of the bench stops the script before anything is measured.
 */
export function buildDirs(list) {
  const dirs = list.split(",").map((dir) => (dir.startsWith("~/") ? path.join(os.homedir(), dir.slice(2)) : dir));
  for (const dir of dirs)
    if (!fs.existsSync(path.join(dir, "bench.html"))) throw new Error(`no build of the bench in ${dir}`);
  return dirs;
}

/**
 * A page of the bench of a build on a screen, e.g. "phone-soft-4:performance": the phone with all drawing on the
 * processor, its main thread slowed four times (as a phone is slower than this machine), and the quality of the
 * graphics chosen as the System menu would. Without a quality the page is at the default (Auto).
 */
export async function open(dir, config, path = "/bench.html", args = []) {
  const [where, quality] = config.split(":");
  const [screen, mode, cpu = "1"] = where.split("-");
  // Without an adapter the browser would quietly draw with the default chip, or with none
  if (mode === "alt" && !process.env.BENCH_ADAPTER_LUID) throw new Error("alt needs BENCH_ADAPTER_LUID=high,low");
  const [width, height, ratio] = SCREENS[screen];
  const phone = ratio === 3;
  const browser = await chromium.launch({
    channel: "chromium",
    args: [...MODES[mode], "--autoplay-policy=no-user-gesture-required", "--mute-audio", ...args]
  });
  // A page that does not open must not leave its browser running: a script that tries again would gather them
  try {
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: ratio,
      isMobile: phone,
      hasTouch: phone
    });
    const page = await context.newPage();
    if (quality) await page.addInitScript((wanted) => localStorage.setItem("scorch.quality", wanted), quality);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const cdp = await context.newCDPSession(page);
    const browserCdp = await browser.newBrowserCDPSession();
    if (path) {
      await page.goto((await site(dir)) + path);
      if (path === "/bench.html") await page.waitForFunction(() => window.open_);
    }
    if (+cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: +cpu });
    return { browser, page, cdp, browserCdp, errors, view: phone || screen === "upright" ? "play" : "screen" };
  } catch (error) {
    await browser.close();
    throw error;
  }
}

/** Plays the scenes of a session on a page, calling `note` around each to measure it. */
export async function play(x, session, note) {
  await x.page.evaluate((at) => window.clock(at), session.clock);
  await x.page.evaluate((config) => window.open_(config), { view: x.view, ...session.open });
  await note("start", () => x.page.evaluate(() => window.begin_(4000)));
  await x.page.waitForTimeout(x.view === "play" ? 1000 : 1500);
  for (const scene of session.scenes) {
    if (scene.clock) await x.page.evaluate((at) => window.clock(at), scene.clock);
    // A tab that was hidden: frozen as a browser freezes a hidden tab, and measured from when it is shown again
    if (scene.hidden) {
      await x.cdp.send("Page.setWebLifecycleState", { state: "frozen" });
      await new Promise((done) => setTimeout(done, scene.hidden));
      await x.cdp.send("Page.setWebLifecycleState", { state: "active" });
    }
    await note(scene.name, () =>
      x.page.evaluate(
        ([commands, ms]) => {
          commands.forEach((command) => window.cmd(command));
          return window.record(ms);
        },
        [scene.cmds ?? [], scene.ms]
      )
    );
  }
}
