/**
 * Plays or tests the native game from the repository, with its rules packed first:
 *
 *   npm run godot                        # plays it
 *   npm run godot -- --screen 1          # with options of the engine
 *   npm run godot -- -- --field=flat     # and with those of the game, after a second --
 *   npm run godot:test                   # all the tests that need no window
 *
 * Godot is the program that GODOT tells, or else the one in godot-dist/engine, /Applications or the PATH.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const IN_APP = "Godot.app/Contents/MacOS/Godot";

/** Where Godot is, or null. What GODOT tells is never passed over for another one. */
export function findGodot(env, isThere, home = homedir()) {
  if (env.GODOT) {
    const places = env.GODOT.endsWith(".app") ? [join(env.GODOT, "Contents/MacOS/Godot")] : [env.GODOT];
    return places.find(isThere) ?? null;
  }
  const engine = join(root, "godot-dist/engine");
  return (
    [
      join(engine, IN_APP),
      join(engine, "Godot.exe"),
      join(engine, "godot"),
      join("/Applications", IN_APP),
      join(home, "Applications", IN_APP),
      ...(env.PATH ?? "")
        .split(delimiter)
        .filter(Boolean)
        .flatMap((folder) => [join(folder, "godot"), join(folder, "godot.exe")])
    ].find(isThere) ?? null
  );
}

/** Whether something in the folder has changed since a time. The folders tell of what was taken away. */
export function changedSince(folder, time) {
  if (statSync(folder).mtimeMs > time) return true;
  return readdirSync(folder, { withFileTypes: true }).some((entry) => {
    if (entry.name === ".godot") return false;
    const path = join(folder, entry.name);
    return entry.isDirectory() ? changedSince(path, time) : statSync(path).mtimeMs > time;
  });
}

/** Runs a program to its end, and ends with it when it fails. */
function run(program, args) {
  const { status, error } = spawnSync(program, args, { cwd: root, stdio: "inherit" });
  if (error) console.error(`${program} could not be run: ${error.message}`);
  if (status !== 0) process.exit(status ?? 1);
}

function main() {
  const [what, ...options] = process.argv.slice(2);
  const godot = findGodot(process.env, (path) => existsSync(path) && statSync(path).isFile());
  if (!godot) {
    console.error(
      process.env.GODOT
        ? `There is no Godot in ${process.env.GODOT}, which GODOT tells.`
        : "Godot was not found. Get Godot 4.8 from https://godotengine.org/download/archive/4.8-stable/ and put it in " +
            "/Applications, or tell where it is: GODOT=<the program> npm run godot"
    );
    process.exit(1);
  }
  run(process.execPath, ["godot/rules.mjs"]);
  if (what === "test") return run(process.execPath, ["godot/all_test.mjs", godot, ...options]);

  // The engine knows a new class or picture only after an import, which a git pull can bring at any time
  const folder = join(root, "godot");
  const stamp = join(folder, ".godot/imported-by-run");
  if (!existsSync(stamp) || changedSince(folder, statSync(stamp).mtimeMs)) {
    console.log("Importing what has changed");
    run(godot, ["--headless", "--path", "godot", "--import"]);
    writeFileSync(stamp, "");
  }
  run(godot, ["--path", "godot", ...options]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
