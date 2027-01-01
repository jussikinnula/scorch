/**
 * Runs all the tests of the native game that need no window, at the same time, as the CI does:
 *
 *   node godot/rules.mjs
 *   node godot/all_test.mjs <the Godot binary>
 *
 * A new *_test.gd is found by itself. What a test has told is shown only when it fails.
 */
import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import process from "node:process";
import { fileURLToPath } from "node:url";

/** The longest takes about a minute. One that waits for something that never comes would not end by itself. */
const LIMIT = 240_000;
/** These have parts of their own, below, or need a graphics card. */
const APART = [
  "slice_test.gd",
  "depth/plane_test.gd",
  "depth/clouds_test.gd",
  "depth/burnt_test.gd",
  "depth/buried_test.gd",
  "colours_test.gd"
];

const godot = process.argv[2];
if (!godot) throw new Error("Where is the Godot binary?");
const here = fileURLToPath(new URL(".", import.meta.url));

/** Runs a program to its end, and tells what is wrong with how it went, or nothing. It must not tell what is forbidden. */
function run(name, command, args, forbidden = /SCRIPT ERROR/) {
  return new Promise((resolve) => {
    const began = Date.now();
    let told = "";
    let late = false;
    // A group of its own, so that what it has started is stopped with it
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"], detached: true });
    const limit = setTimeout(() => {
      late = true;
      process.kill(-child.pid, "SIGKILL");
    }, LIMIT);
    child.stdout.on("data", (data) => (told += data));
    child.stderr.on("data", (data) => (told += data));
    child.on("error", (error) => (told += error));
    child.on("close", (code) => {
      clearTimeout(limit);
      // The engine goes on after an error in a script, and may still end well
      const problem = late
        ? "did not end"
        : code !== 0
          ? `ended with ${code}`
          : forbidden.test(told)
            ? "told of an error"
            : "";
      console.log(`${problem ? "FAILED" : "passed"}  ${name}, ${Math.round((Date.now() - began) / 1000)} s`);
      resolve({ name, problem, told });
    });
  });
}

const engine = (...args) => ["--headless", "--path", here, ...args];
const imported = await run("import", godot, engine("--import"));
const found = ["", "depth/"].flatMap((folder) =>
  readdirSync(`${here}${folder}`)
    .filter((file) => file.endsWith("_test.gd"))
    .map((file) => folder + file)
);
const results = imported.problem
  ? [imported]
  : await Promise.all([
      ...found.filter((file) => !APART.includes(file)).map((file) => run(file, godot, engine("--script", file))),
      ...["round", "game", "turns", "lessons"].map((part) =>
        run(`slice_test.gd, ${part}`, godot, engine("--script", "slice_test.gd", "--", `--part=${part}`))
      ),
      // What tries the packages (tools/godot/try.mjs) takes any error of the engine, also of what is left when it ends
      run("a game that ends", godot, engine("--quit-after", "600", "--", "--solo={}"), /^(SCRIPT )?ERROR:/m),
      // Only the packages for Mac are made with it, and not for each change
      run("materials.gd", godot, engine("--check-only", "--script", `${here}../tools/godot/materials.gd`)),
      run("online_test.mjs", process.execPath, [`${here}online_test.mjs`, godot])
    ]);

const failed = results.filter(({ problem }) => problem);
for (const { name, problem, told } of failed) console.log(`\n${name} ${problem}:\n${told}`);
console.log(`\n${results.length} tests, ${failed.length} failed`);
process.exit(failed.length > 0 ? 1 : 0);
