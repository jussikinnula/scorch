/**
 * Starts a package of the native game without a window, and sees that a game against computers begins in it by the rules
 * and the QuickJS of the package:
 *
 *   node tools/godot/try.mjs <the program in the package>
 *
 * It tells nothing of how the game looks: that needs a window and a graphics card.
 */
import { spawnSync } from "node:child_process";
import process from "node:process";

const program = process.argv[2];
if (!program) throw new Error("Where is the program?");

// The settings and the games of the player are not touched when a game is started by --solo
const { status, signal, error, stdout, stderr } = spawnSync(
  program,
  ["--headless", "--quit-after", "1500", "--", "--solo={}"],
  { encoding: "utf8", timeout: 90_000, killSignal: "SIGKILL" }
);
const told = `${stdout ?? ""}${stderr ?? ""}`;
console.log(told.trim());
const problems = [
  error && `It could not be run: ${error.message}`,
  !error && status !== 0 && `It ended with ${status ?? signal}`,
  !/^Ready in \d+ ms, the rules in qjs-/m.test(told) && "The rules of the package did not answer",
  !told.includes("The code of the game: ") && "No game began",
  /^(SCRIPT )?ERROR:/m.test(told) && "The engine told of an error"
].filter(Boolean);
for (const problem of problems) console.error(`FAILED  ${problem}`);
if (problems.length === 0) console.log("passed  a game began by the rules of the package");
process.exit(problems.length > 0 ? 1 : 0);
