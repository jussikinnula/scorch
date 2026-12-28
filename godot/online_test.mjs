/**
 * Plays the online games and a hotseat game of the native game on a server that is started for it and stopped after it
 * (issue 529):
 *
 *   node godot/online_test.mjs <the Godot binary> [options of slice_test.gd, or of the engine before a --]
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import process from "node:process";

const PORT = "4197";
const [godot, ...given] = process.argv.slice(2);
if (!godot) throw new Error("Where is the Godot binary?");
const split = given.indexOf("--");
const [engine, options] = split < 0 ? [["--headless"], given] : [given.slice(0, split), given.slice(split + 1)];

// Only the origin of the game is let in, as in production, and both of its players make a game from this one address
const server = spawn(
  process.execPath,
  [
    createRequire(import.meta.url).resolve("ts-node/dist/bin.js"),
    "--transpile-only",
    "--project",
    "./tsconfig.server.json",
    "./server/index.ts"
  ],
  {
    env: { ...process.env, PORT, ALLOWED_ORIGINS: "scorch://game", MAX_ONLINE_ROOMS_PER_ADDRESS: "10" },
    stdio: ["ignore", "ignore", "inherit"]
  }
);
process.on("exit", () => server.kill());

let up = false;
for (let i = 0; i < 100 && !up; i++) {
  up = await fetch(`http://localhost:${PORT}/health`).then(
    () => true,
    () => new Promise((resolve) => setTimeout(() => resolve(false), 100))
  );
}
if (!up || server.exitCode !== null) throw new Error("The server did not start");
const test = spawn(
  godot,
  [
    ...["--path", "godot", "--script", "slice_test.gd", ...engine, "--"],
    ...["--part=online", `--api=ws://localhost:${PORT}`, ...options]
  ],
  { stdio: "inherit" }
);
test.on("exit", (code) => process.exit(code ?? 1));
