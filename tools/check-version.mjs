// Checks that a branch raises the version of each game that it changes, so that two builds of main that differ never
// have the same version. Which files are of which game is in sections.mjs; a change of neither, such as one of the site,
// the backend, the tests or the docs, raises nothing. The versions of main are those in its files: nothing else, such
// as a tag, stores them.
//
// Usage: node tools/check-version.mjs [base] [since]
//   base   whose versions are compared with, origin/main by default
//   since  what the changes are counted from, by default where the branch left the base
import { execFileSync } from "node:child_process";
import process from "node:process";
import { pathToFileURL } from "node:url";

import { changesBetween, show, versionedBy } from "./sections.mjs";

const VERSION = /^\d+\.\d+\.\d+$/;

/** Where each game has its version, and how it is read from there. */
export const VERSIONS = {
  web: {
    name: "the web game",
    file: "package.json",
    changelog: "CHANGELOG.md",
    where: "package.json and package-lock.json",
    read: (text) => JSON.parse(text).version
  },
  godot: {
    name: "the game in Godot",
    file: "godot/project.godot",
    changelog: "godot/CHANGELOG.md",
    where: "godot/project.godot",
    read: (text) => /^config\/version="(.*)"\r?$/m.exec(text)?.[1]
  }
};

/** Below zero when a is older than b, above when newer, zero when they are the same. */
function compare(a, b) {
  const [x, y] = [a, b].map((version) => version.split(".").map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

/**
 * What is wrong with the version of a game that has changed, null when nothing is.
 *
 * @param game One of VERSIONS.
 * @param own The version of the branch.
 * @param theirs The version of the base, undefined when the game had none there yet.
 */
export function problemOf(game, own, theirs) {
  if (!VERSION.test(own ?? ""))
    return `the version of ${game.name} in ${game.file}, "${own}", is not of the form 1.2.3`;
  if (theirs === undefined) return null;
  if (!VERSION.test(theirs)) return `the version of ${game.name} in the base, "${theirs}", is not of the form 1.2.3`;
  if (compare(own, theirs) > 0) return null;
  return (
    `this changes ${game.name}, whose version is ${own}, and the base already has ${theirs}. ` +
    `Add a release to ${game.changelog} and set the version in ${game.where} (see AGENTS.md).`
  );
}

function main() {
  const base = process.argv[2] ?? "origin/main";
  let changes, versions;
  try {
    const since = process.argv[3] ?? execFileSync("git", ["merge-base", base, "HEAD"], { encoding: "utf8" }).trim();
    changes = changesBetween(since, "HEAD");
    versions = Object.entries(VERSIONS).map(([key, game]) => {
      const [own, theirs] = ["HEAD", base].map((commit) => show(commit, game.file));
      return {
        key,
        game,
        own: own === null ? undefined : game.read(own),
        theirs: theirs ? game.read(theirs) : undefined
      };
    });
  } catch (error) {
    console.error(`check-version: could not compare with ${base}. Fetch it first: git fetch origin main\n${error}`);
    process.exit(1);
  }

  const changed = versionedBy(changes.changed, changes.dependencies);
  for (const { key, game, own, theirs } of versions) {
    if (!changed[key]) {
      console.log(`check-version: ${game.name} does not change, and needs no new version`);
      continue;
    }
    const problem = problemOf(game, own, theirs);
    if (problem) {
      console.error(`check-version: ${problem}`);
      process.exitCode = 1;
    } else console.log(`check-version: ${game.name} goes from ${theirs ?? "no version"} to ${own}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
