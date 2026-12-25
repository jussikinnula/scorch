/**
 * Writes the sound effects of the web game as files for this screen (issue 529). The web game makes its effects as it
 * plays them (client/sound/effects.ts): here the same code makes each of them once, in a Chrome without a window.
 *
 *   node godot/sounds.mjs        (Chrome or the path in CHROME, and ffmpeg)
 *
 * What differs each time in the web game has a few versions here, name-1.ogg and so on. What goes on for as long as
 * something does, as an engine, is a loop: its end is faded into its start.
 */
import { Buffer } from "node:buffer";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { createServer } from "vite";
import { WebSocket } from "ws";

const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const OUT = join(import.meta.dirname, "sounds");
const RATE = 44100;

/** Runs in the page: makes every sound, and gives them as 16 bit samples in base64. */
async function makeSounds(rate) {
  const { Effects } = await import("/client/sound/effects.ts");
  const { chirp } = await import("/client/sound/events.ts");
  const { explosionTime, EXPLOSION_GROWTH } = await import("/shared/sim/shots.ts");
  const { TANK_TYPES } = await import("/shared/protocol.ts");

  // The same each time it is run
  let state = 1;
  Math.random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let context;
  let seconds;
  window.AudioContext = function () {
    context = new OfflineAudioContext(2, Math.ceil(rate * seconds), rate);
    // It is started by rendering it
    context.resume = () => Promise.resolve();
    return context;
  };

  const encode = (samples) => {
    const bytes = new Uint8Array(Int16Array.from(samples, (each) => Math.max(-1, Math.min(1, each)) * 32767).buffer);
    let text = "";
    for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(text);
  };
  const mono = (buffer) => {
    const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)];
    return left.map((each, i) => (each + right[i]) / 2);
  };
  const made = {};
  const once = async (name, long, play) => {
    seconds = long;
    const effects = new Effects();
    effects.setEnabled(true);
    play(effects);
    const samples = mono(await context.startRendering());
    let end = samples.length;
    while (end > 1 && Math.abs(samples[end - 1]) < 0.0004) end--;
    made[name] = encode(samples.subarray(0, Math.min(samples.length, end + 400)));
  };
  const versions = async (name, count, long, play) => {
    for (let i = 1; i <= count; i++) await once(`${name}-${i}`, long, play);
  };
  /** The held sounds of the effects are private: here they are asked for without the end they have in the game. */
  const loop = async (name, long, start) => {
    const fade = 0.4;
    seconds = long + fade + 0.3;
    const effects = new Effects();
    effects.setEnabled(true);
    const { context: audio, out } = effects.bare();
    const sound = start(effects, audio, out);
    sound.envelope.gain.setValueAtTime(sound.level, 0);
    sound.told?.(0, seconds);
    const all = mono(await audio.startRendering()).subarray(Math.round(0.3 * rate));
    const length = Math.round(long * rate);
    const samples = all.slice(0, length);
    for (let i = 0; i < fade * rate; i++) {
      const t = i / (fade * rate);
      samples[i] = samples[i] * Math.sqrt(t) + (all[length + i] ?? 0) * Math.sqrt(1 - t);
    }
    made[name] = encode(samples);
  };

  for (const each of ["pop", "shot", "heavy", "cluster", "roller", "earth", "napalm", "tracer"])
    await once(`launch-${each}`, 2, (effects) => effects.launch(each));
  for (const radius of [20, 40, 80, 150])
    await versions(`explosion-${radius}`, 3, 4, (effects) => effects.explode(radius));
  for (const radius of [80, 150])
    await once(`nuke-${radius}`, 5, (effects) => effects.nuke(radius, explosionTime(radius, "nuke") / 1000));
  await versions("funky", 2, 2, (effects) =>
    effects.funkyBall((explosionTime(40, "funky-bomb") * EXPLOSION_GROWTH) / 1000)
  );
  await once("plasma", 3, (effects) => effects.plasma(120));
  // By how high the Funky Bomb went off, from the top of the field
  for (const y of [100, 250, 400, 550, 700]) {
    const { time, sweeps } = chirp({ height: 720 }, y);
    await once(`chirp-${y}`, time + 0.1, (effects) => effects.chirp(time, sweeps));
  }
  await once("burn", 3, (effects) => effects.burn(false));
  await once("burn-hot", 3, (effects) => effects.burn(true));
  for (const [i, amount] of [0.1, 0.5, 1].entries()) await once(`dirt-${i + 1}`, 2, (effects) => effects.dirt(amount));
  for (const [i, time] of [0.15, 0.4, 0.8, 1.2].entries())
    await once(`fall-${i + 1}`, 2, (effects) => effects.fall(time));
  await versions("destroyed", 2, 2, (effects) => effects.destroyed());
  await versions("tank-blows", 3, 4, (effects) =>
    effects.tankBlows({ ball: false, plates: 4, turret: true, seen: false })
  );
  for (const [i, damage] of [10, 28, 50].entries())
    await once(`tank-hit-${i + 1}`, 3, (effects) => effects.tankHit(damage));
  await versions("shield-hit", 2, 1, (effects) => effects.shieldHit());
  await once("shield-up", 2, (effects) => effects.shieldUp(100));
  await once("shield-down", 2, (effects) => effects.shieldDown(100));
  for (const each of ["battery", "bounce", "push", "thunder", "struck", "zap", "click", "bubble"])
    await once(each, 3, (effects) => effects[each]());

  await loop("roll", 2, (effects, audio, out) => effects.roll(audio, out, 0, 0.5));
  await loop("dig", 2, (effects, audio, out) => effects.dig(audio, out, 0, 0.5));
  for (const type of TANK_TYPES)
    await loop(`drive-${type}`, 2, (effects, audio, out) => {
      effects.driver = type;
      return effects.drive(audio, out, 0);
    });
  return made;
}

const vite = await createServer({
  configFile: false,
  root: join(import.meta.dirname, ".."),
  server: { port: 0, hmr: false },
  optimizeDeps: { noDiscovery: true },
  appType: "custom",
  logLevel: "error",
  plugins: [
    {
      name: "empty-page",
      configureServer: (server) =>
        void server.middlewares.use((request, response, next) =>
          request.url === "/" ? response.setHeader("Content-Type", "text/html").end("<!doctype html>") : next()
        )
    }
  ]
});
await vite.listen();
const address = `http://localhost:${vite.httpServer.address().port}/`;

const profile = mkdtempSync(join(tmpdir(), "scorch-sounds-"));
const chrome = spawn(CHROME, [
  "--headless=new",
  "--remote-debugging-port=0",
  `--user-data-dir=${profile}`,
  "--no-first-run",
  address
]);
try {
  const browser = await new Promise((resolve, reject) => {
    chrome.on("error", reject);
    chrome.stderr.on("data", (data) => {
      const found = String(data).match(/ws:\/\/[^/]+/);
      if (found) resolve(found[0]);
    });
  });
  let page;
  while (!page) {
    const list = await (await fetch(`${browser.replace("ws", "http")}/json`)).json();
    page = list.find(({ type, url }) => type === "page" && url === address);
  }
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve) => socket.on("open", resolve));
  let asked = 0;
  const evaluate = (expression) =>
    new Promise((resolve) => {
      const id = ++asked;
      socket.on("message", (data) => {
        const message = JSON.parse(String(data));
        if (message.id === id) resolve(message.result);
      });
      const params = { expression, awaitPromise: true, returnByValue: true };
      socket.send(JSON.stringify({ id, method: "Runtime.evaluate", params }));
    });
  // The page is listed a moment before it is there
  while ((await evaluate("location.href + document.readyState")).result.value !== `${address}complete`);
  const { result, exceptionDetails } = await evaluate(`(${makeSounds})(${RATE})`);
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);

  for (const each of readdirSync(OUT)) if (each.endsWith(".ogg")) rmSync(join(OUT, each));
  for (const [name, samples] of Object.entries(result.value)) {
    const input = Buffer.from(samples, "base64");
    const options = `-hide_banner -loglevel error -y -f s16le -ar ${RATE} -ac 1 -i - -c:a libvorbis -q:a 3 -bitexact`;
    const { status, stderr } = spawnSync("ffmpeg", [...options.split(" "), join(OUT, `${name}.ogg`)], { input });
    if (status !== 0) throw new Error(`${name}: ${stderr}`);
  }
  console.info(`${Object.keys(result.value).length} sounds`);
  socket.close();
} finally {
  const closed = new Promise((resolve) => chrome.on("exit", resolve));
  chrome.kill();
  await closed;
  await vite.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
process.exit(0);
