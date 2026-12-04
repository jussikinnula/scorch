// Checks that the version of this branch is newer than that of the branch it is merged into, so that
// two builds of main never have the same version. The version of main is the one in its package.json:
// nothing else, such as a tag, stores it.
//
// Usage: node tools/check-version.mjs [base]   (base is origin/main by default)
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import process from "node:process";

const base = process.argv[2] ?? "origin/main";
const VERSION = /^\d+\.\d+\.\d+$/;

/** Below zero when a is older than b, above when newer, zero when they are the same. */
function compare(a, b) {
  const [x, y] = [a, b].map((version) => version.split(".").map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

function fail(message) {
  console.error(`check-version: ${message}`);
  process.exit(1);
}

const own = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
if (!VERSION.test(own)) fail(`the version of package.json, "${own}", is not of the form 1.2.3`);

let theirs;
try {
  theirs = JSON.parse(execFileSync("git", ["show", `${base}:package.json`], { encoding: "utf8" })).version;
} catch {
  fail(`package.json of ${base} could not be read. Fetch the branch first: git fetch origin main`);
}
if (!VERSION.test(theirs)) fail(`the version of ${base}, "${theirs}", is not of the form 1.2.3`);

if (compare(own, theirs) <= 0) {
  fail(
    `the version is ${own}, and ${base} already has ${theirs}. Every change that is merged raises the version: ` +
      "add a release to CHANGELOG.md and set the version in package.json and package-lock.json (see AGENTS.md)."
  );
}
console.log(`check-version: ${own} is newer than ${theirs} of ${base}`);
