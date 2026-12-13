// Tells whether what the server runs has changed since a commit, e.g. the one that is live on Render, so
// that the API is deployed only when it has. A deploy ends every game in progress, since the rooms are kept
// in memory alone, and every pull request raises the version in package.json: a deploy for that alone
// would end games several times a day for nothing.
//
// The version is left out of the comparison. The server uses it only as the release of its error reports,
// and there the version of its last deploy is the right one: it is the release of the code that runs.
//
// Usage: node tools/server-changed.mjs <base> [head]   (head is HEAD by default)
// Prints why, and writes deploy=true or deploy=false to $GITHUB_OUTPUT when it is set.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";

/** What the server consists of, besides package.json and package-lock.json, which are compared without the version. */
export const SERVER_PATHS = ["server/", "shared/", "tsconfig.server.json", ".node-version", "render.yaml"];

/** Whether a changed file is one that the server runs or is built with. Tests are not. */
export function isServerFile(file) {
  if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(file)) return false;
  return SERVER_PATHS.some((path) => (path.endsWith("/") ? file.startsWith(path) : file === path));
}

/** A package.json or package-lock.json without the version of the game, as text that compares equal when the rest is. */
export function withoutVersion(text) {
  if (text === null) return null;
  const json = JSON.parse(text);
  delete json.version;
  // package-lock.json has the version also in the entry of the package itself
  if (json.packages?.[""]) delete json.packages[""].version;
  return JSON.stringify(json);
}

/**
 * Why the server has to be deployed, or an empty list when it does not.
 *
 * @param changed The files that changed.
 * @param before The text of package.json and package-lock.json before, null for one that was not there.
 * @param after The same now.
 */
export function reasonsToDeploy(changed, before, after) {
  const reasons = changed.filter(isServerFile);
  for (const file of ["package.json", "package-lock.json"]) {
    if (withoutVersion(before[file]) !== withoutVersion(after[file])) reasons.push(`${file} (besides the version)`);
  }
  return reasons;
}

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

/** The text of a file at a commit, null when the file is not there. */
function show(commit, file) {
  try {
    return git("show", `${commit}:${file}`);
  } catch {
    return null;
  }
}

function main() {
  const [base, head = "HEAD"] = process.argv.slice(2);
  let reasons;
  if (!base) reasons = ["no commit to compare with was given"];
  else {
    try {
      git("cat-file", "-e", `${base}^{commit}`);
      const changed = git("diff", "--name-only", base, head).split("\n").filter(Boolean);
      const files = ["package.json", "package-lock.json"];
      const read = (commit) => Object.fromEntries(files.map((file) => [file, show(commit, file)]));
      reasons = reasonsToDeploy(changed, read(base), read(head));
    } catch {
      // E.g. a commit that is not in the history any more: deploying is the safe choice
      reasons = [`the commit ${base} could not be compared with`];
    }
  }

  if (reasons.length > 0) console.log(`server-changed: deploy, because of\n  ${reasons.join("\n  ")}`);
  else console.log(`server-changed: nothing the server runs has changed since ${base}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `deploy=${reasons.length > 0}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
