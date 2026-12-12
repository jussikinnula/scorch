/**
 * Records the living picture of the front page (client/front) as a video that loops: client/assets/front-loop.webm
 * and front-loop.mp4, which the trial of the front page plays as its background C (issue 219).
 *
 * The scene is a function of the time alone, so it is drawn frame by frame in a headless browser, with no
 * clock: every frame is exact, however slow the machine is. The end of the loop is blended into its start over
 * a second and a half, so that the fire and the smoke have no jump there, and the stretch of the scene is
 * chosen so that no tank fires in that time.
 *
 * It needs the dev server (`npx vite --port 5100`), ffmpeg and Playwright with its Chromium. Playwright is not a
 * dependency of the project: install it anywhere and tell where it is.
 *
 *   PLAYWRIGHT=/path/to/node_modules/playwright/index.mjs node tools/record-front-loop.mjs
 */
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const { chromium } = await import(process.env.PLAYWRIGHT ?? "playwright");

const SERVER = process.env.SERVER ?? "http://localhost:5100";
const WIDTH = 1280;
const HEIGHT = 720;
const RATE = 30;
/** A shot may be fired every 5200 ms (SLOT in client/front/scene.ts): the loop is three such stretches. */
const SLOT = 5200;
const LENGTH = 3 * SLOT;
/** The stretch from the 17th: napalm, a shot of each tank, no nuke, and no shot in the first 1.5 s of it or after it. */
const START = 17 * SLOT;
const BLEND = 1500;

const assets = fileURLToPath(new URL("../client/assets/", import.meta.url));
const frames = mkdtempSync(join(tmpdir(), "front-loop-"));
mkdirSync(frames, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
// Any page of the dev server will do: the modules of the scene are loaded into it
await page.goto(`${SERVER}/privacy/`);
await page.waitForTimeout(2000);
await page.evaluate(
  async ([width, height]) => {
    const effects = await import("/front/effects.ts");
    const scene = await import("/front/scene.ts");
    const image = new Image();
    image.src = "/assets/front.jpg";
    await image.decode();
    const sprites = effects.makeSprites(image);
    const cover = scene.coverOf(width, height);
    const sight = scene.visibleOf(width, height);
    const canvases = [0, 1].map(() => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      return canvas;
    });
    const [context, other] = canvases.map((canvas) => canvas.getContext("2d", { alpha: false }));
    const draw = (target, now) => {
      target.setTransform(cover.scale, 0, 0, cover.scale, cover.left, cover.top);
      target.globalAlpha = 1;
      effects.drawScene(target, sprites, now, sight);
    };
    /** A frame as a PNG. With a blend, the moment `after` is drawn over it, that much opaque. */
    window.frame = (now, after, blend) => {
      draw(context, now);
      if (blend > 0) {
        draw(other, after);
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.globalCompositeOperation = "source-over";
        context.globalAlpha = blend;
        context.drawImage(canvases[1], 0, 0);
      }
      return canvases[0].toDataURL("image/png").slice("data:image/png;base64,".length);
    };
  },
  [WIDTH, HEIGHT]
);

const count = Math.round((LENGTH * RATE) / 1000);
for (let index = 0; index < count; index++) {
  const time = (index * 1000) / RATE;
  // The first frames are what follows the end of the loop, turning into the start of it
  const blend = Math.min(1, time / BLEND);
  const png = await page.evaluate(
    ([now, after, part]) => window.frame(now, after, part),
    blend < 1 ? [START + LENGTH + time, START + time, blend] : [START + time, 0, 0]
  );
  writeFileSync(join(frames, `${String(index).padStart(4, "0")}.png`), Buffer.from(png, "base64"));
}
await browser.close();

const input = ["-y", "-v", "error", "-framerate", String(RATE), "-i", join(frames, "%04d.png"), "-an"];
const encode = (name, options) => {
  const file = join(assets, name);
  const done = spawnSync("ffmpeg", [...input, ...options, file], { stdio: "inherit" });
  if (done.status !== 0) throw new Error(`ffmpeg failed for ${name}`);
  console.log(`${name}: ${(statSync(file).size / 1e6).toFixed(2)} MB, ${count} frames, ${LENGTH / 1000} s`);
};
const webm = process.env.WEBM_CRF ?? "34";
const mp4 = process.env.MP4_CRF ?? "25";
encode("front-loop.webm", ["-c:v", "libvpx-vp9", "-b:v", "0", "-crf", webm, "-row-mt", "1", "-pix_fmt", "yuv420p"]);
encode("front-loop.mp4", [
  ...["-c:v", "libx264", "-crf", mp4, "-preset", "slow", "-profile:v", "high", "-pix_fmt", "yuv420p"],
  ...["-movflags", "+faststart"]
]);
if (process.env.KEEP_FRAMES) console.log(`frames: ${frames}`);
else rmSync(frames, { recursive: true });
