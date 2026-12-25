/**
 * Plays a recorded game (one line of JSON for each message: [milliseconds, message], as godot/record.mjs of pull request
 * 531 records them) to the web game in headless Chrome, with and without `?light=1` (client/lit), and to the web export
 * of the experiment in Godot when its folder is told, and takes pictures or measures the frames at the same moments:
 *
 *   API_URL=http://localhost:4198 npx vite build
 *   node tools/lit/compare.mjs game.jsonl pictures out/ 2.9,4.5,5.6 [godot folder]
 *   node tools/lit/compare.mjs game.jsonl frames 1280x720x1,3840x2160x4 [godot folder] [--chip] [--only=light] [--adapter=0,108511]
 *
 * A screen is its width, height and how many times the processor is slowed. With --chip it tells also how long the
 * graphics chip draws a frame of WebGL. An adapter is another graphics chip of the machine, by its id (LUID,
 * tools/perf/common.mjs). CHROME tells where Chrome is, when it is not where Windows has it. With --electron the web game
 * is played in the application of desktop/ instead, where `npm ci` has been run: its window is seen meanwhile.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import process from "node:process";
import { WebSocket, WebSocketServer } from "ws";

const PORT = 4198;
const DEBUG_PORT = 9377;
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
/** The seconds of the recording in which it is quiet, and in which the nuke of godot/example.jsonl burns. */
const QUIET = [1, 3.5];
const NUKE = [4, 7.4];

const options = process.argv.slice(2).filter((word) => word.startsWith("--"));
const [file, task, ...rest] = process.argv.slice(2).filter((word) => !word.startsWith("--"));
const wait = (time) => new Promise((done) => setTimeout(done, time));
const lines = readFileSync(file, "utf8").trim().split("\n").map(JSON.parse);
const protocol = Number(/PROTOCOL_VERSION = (\d+)/.exec(readFileSync("shared/protocol.ts", "utf8"))[1]);
const godot = task === "pictures" ? rest[2] : rest[1];

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm" };
const server = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, "http://x").pathname);
  const [root, name] = path.startsWith("/godot/") ? [godot, path.slice(7)] : ["dist", path.slice(1)];
  const full = join(resolve(root ?? "dist"), name || "index.html");
  if (!full.startsWith(resolve(root ?? "dist")) || !existsSync(full)) return response.writeHead(404).end();
  response.writeHead(200, { "Content-Type": TYPES[extname(full)] ?? "application/octet-stream" });
  response.end(readFileSync(full));
});
/** When the page asked to watch: the game is played to it from its start. */
let watched = null;
new WebSocketServer({ server, path: "/ws" }).on("connection", (client) => {
  let timers = [];
  client.send(JSON.stringify({ type: "hello", protocol }));
  client.on("close", () => timers.forEach(clearTimeout));
  client.on("message", (data) => {
    const { type } = JSON.parse(String(data));
    if (type === "ping") client.send(JSON.stringify({ type: "pong" }));
    if (type !== "watch") return;
    // The web game asks once more when its big screen is there: what was begun is then begun again
    timers.forEach(clearTimeout);
    watched = { first: watched?.first ?? Date.now(), at: Date.now() };
    timers = lines.map(([at, message]) => setTimeout(() => client.send(JSON.stringify(message)), at));
  });
});
await new Promise((done) => server.listen(PORT, done));

const electron = options.includes("--electron");
const HOME = electron ? "scorch://app" : `http://localhost:${PORT}`;
const PAGES = {
  // Without the 0 it would be the page that the application has open already, and not be loaded again
  canvas: `${HOME}/?light=0#/watch/aaaaaa`,
  light: `${HOME}/?light=1#/watch/aaaaaa`,
  ...(godot ? { godot: `http://localhost:${PORT}/godot/index.html?watch=aaaaaa&sound=0` } : {})
};
const only = options
  .find((option) => option.startsWith("--only="))
  ?.slice(7)
  .split(",");

/** Runs in the page: times all that WebGL draws in a frame, from its first command to the end of the frame. */
function timeChip() {
  window.chip_ = [];
  const made = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...more) {
    const gl = made.call(this, kind, ...more);
    if (kind !== "webgl2" || !gl || gl.timed_) return gl;
    gl.timed_ = true;
    const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    const asked = [];
    let running = false;
    for (const name of ["useProgram", "texSubImage2D", "bindFramebuffer"]) {
      const real = gl[name];
      gl[name] = function (...values) {
        if (timer && !running) {
          running = true;
          const query = gl.createQuery();
          gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
          queueMicrotask(() => {
            gl.endQuery(timer.TIME_ELAPSED_EXT);
            asked.push([performance.timeOrigin + performance.now(), query]);
            running = false;
            while (asked.length && gl.getQueryParameter(asked[0][1], gl.QUERY_RESULT_AVAILABLE)) {
              const [at, done] = asked.shift();
              window.chip_.push([at, gl.getQueryParameter(done, gl.QUERY_RESULT) / 1e6]);
              gl.deleteQuery(done);
            }
          });
        }
        return real.apply(gl, values);
      };
    }
    return gl;
  };
}

/** The program of the browser, and what it is started with before the options that all of them take. */
const [PROGRAM, ...FIRST] = electron
  ? [
      join("desktop/node_modules/electron/dist", process.platform === "win32" ? "electron.exe" : "electron"),
      "desktop",
      // A window that another one covers is drawn all the same
      "--disable-backgrounding-occluded-windows",
      "--disable-renderer-backgrounding"
    ]
  : [CHROME, "--headless=new"];

/** Opens a page in a Chrome of its own, and calls `use` with what talks to it. */
async function visit(url, [width, height, slow], use) {
  const profile = mkdtempSync(join(tmpdir(), "lit-"));
  const chrome = spawn(PROGRAM, [
    ...FIRST,
    `--remote-debugging-port=${DEBUG_PORT}`,
    `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`,
    "--no-first-run",
    "--mute-audio",
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--autoplay-policy=no-user-gesture-required",
    ...options
      .filter((option) => option.startsWith("--adapter="))
      .map((option) => option.replace("adapter", "use-adapter-luid")),
    ...(electron ? [] : ["about:blank"])
  ]);
  try {
    let target;
    for (let i = 0; i < 80 && !target; i++) {
      await wait(100);
      const list = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`).then(
        (answer) => answer.json(),
        () => []
      );
      target = list.find(({ type }) => type === "page");
    }
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((done) => socket.once("open", done));
    const asked = new Map();
    let last = 0;
    socket.on("message", (data) => {
      const { id, result, error, method, params } = JSON.parse(String(data));
      if (id) asked.get(id)?.(result ?? error);
      if (method === "Runtime.exceptionThrown") console.error(params.exceptionDetails.exception?.description);
      if (method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(params.type))
        console.error(params.args.map(({ value, description }) => value ?? description).join(" "));
    });
    const ask = (method, params = {}) =>
      new Promise((done) => {
        asked.set(++last, done);
        socket.send(JSON.stringify({ id: last, method, params }));
      });
    const run = async (expression) =>
      (await ask("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result?.value;
    await ask("Runtime.enable");
    await ask("Page.enable");
    await ask("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    // When each frame was, and when the field was first drawn
    await ask("Page.addScriptToEvaluateOnNewDocument", {
      source: `window.frames_ = []; window.shown_ = {};
        const tick_ = () => {
          const now = performance.timeOrigin + performance.now();
          frames_.push(now);
          if (!shown_.canvas && document.querySelector("canvas.field")) shown_.canvas = now;
          if (!shown_.light && document.querySelector("canvas.field__light:not([hidden])")) shown_.light = now;
          requestAnimationFrame(tick_);
        };
        requestAnimationFrame(tick_);`
    });
    if (options.includes("--chip")) await ask("Page.addScriptToEvaluateOnNewDocument", { source: `(${timeChip})()` });
    if (slow > 1) await ask("Emulation.setCPUThrottlingRate", { rate: slow });
    watched = null;
    const opened = Date.now();
    await ask("Page.navigate", { url });
    while (!watched) await wait(5);
    // The second asking of the web game comes at once after the first
    await wait(300);
    return await use({ ask, run, opened, start: watched });
  } finally {
    const over = new Promise((done) => chrome.once("exit", done));
    chrome.kill();
    await over;
    await wait(200);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

for (const [name, url] of Object.entries(PAGES)) {
  if (only && !only.includes(name)) continue;
  if (task === "pictures") {
    const [folder, moments] = rest;
    mkdirSync(folder, { recursive: true });
    await visit(url, [1280, 720, 1], async ({ ask, start }) => {
      for (const moment of moments.split(",").map(Number)) {
        await wait(Math.max(0, start.at + moment * 1000 - Date.now()));
        const { data } = await ask("Page.captureScreenshot", { format: "png" });
        writeFileSync(join(folder, `${name}-${moment}.png`), data, "base64");
      }
    });
  } else
    for (const screen of rest[0].split(",")) {
      const size = screen.split("x").map(Number);
      await visit(url, size, async ({ run, opened, start }) => {
        await wait(start.at + NUKE[1] * 1000 + 200 - Date.now());
        const { frames, shown, drawn, chip } = await run(
          `({ frames: frames_, shown: shown_, chip: window.chip_ ?? [], drawn: [...document.querySelectorAll("canvas")].map((one) => one.width + "×" + one.height).join(" ") })`
        );
        const renderer = await run(
          `(() => { const gl = document.createElement("canvas").getContext("webgl2");
            return gl?.getParameter(gl.getExtension("WEBGL_debug_renderer_info")?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER); })()`
        );
        const told = [QUIET, NUKE].map(([from, to]) => {
          const within = frames.filter((at) => at >= start.at + from * 1000 && at < start.at + to * 1000);
          const gaps = within.slice(1).map((at, i) => at - within[i]);
          const times = chip
            .filter(([at]) => at >= start.at + from * 1000 && at < start.at + to * 1000)
            .map(([, time]) => time)
            .sort((a, b) => a - b);
          const [middle, high] = [0.5, 0.95].map((part) => times[Math.floor(times.length * part)]?.toFixed(1));
          const drew = times.length ? `, chip ${middle} ms (95 %: ${high} ms)` : "";
          return `${Math.round(within.length / (to - from))} fps, longest ${Math.round(Math.max(...gaps))} ms${drew}`;
        });
        const seen = Object.entries(shown).map(([what, at]) => `${what} seen ${Math.round(at - opened)} ms`);
        console.info(
          `${name} ${screen}: quiet ${told[0]}; nuke ${told[1]}; joined ${start.first - opened} ms; ${seen.join(", ")}; ${drawn}; ${renderer}`
        );
      });
    }
}
process.exit(0);
