// The sections of the repository, and which of them a change concerns. The version check (check-version.mjs) and the
// workflows ask it from here, so that they agree.
//
// - The web game (client/, and desktop/ as its package) and the game in Godot (godot/) each have a version and a
//   changelog of their own. `versionedBy` tells whose version a change raises.
// - The backend (server/) has no version: the protocol has one (PROTOCOL_VERSION), and what is deployed is told by its
//   commit. deploy-api.yml asks tools/server-changed.mjs whether to deploy it.
// - The site (site/) has none either. It is published in one piece with the web game, which is at /play/ of it.
// - shared/ is a part of the web game, the backend and the game in Godot.
//
// Usage: node tools/sections.mjs <base> [head]   (head is HEAD by default)
// Prints what the changes since the base concern, and writes the same to $GITHUB_OUTPUT when it is set. The base is
// compared as it is. When it cannot be, e.g. as it is not known, everything is taken as changed.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";

import { withoutVersion } from "./server-changed.mjs";

const PACKAGE_FILES = ["package.json", "package-lock.json"];

/** The rules of the game, which the web game and the game in Godot run too. sections.test.mjs follows the imports. */
const RULES = ["shared/", "server/rooms.ts"];

/**
 * What each game is made of, besides its dependencies: a folder ends with a slash. sections.test.mjs fails when a game
 * imports something that is not here.
 */
export const PARTS = {
  web: ["client/", "desktop/", ...RULES, "vite.config.mts"],
  godot: [
    "godot/",
    ...RULES,
    // What godot/rules.mjs packs with the rules
    "client/api/connection.ts",
    "client/arsenal/demo.ts",
    "client/hooks/useApiConnection.ts",
    "client/releases.ts",
    "client/solo/",
    "client/tanks.ts",
    "client/tutorial/",
    // What godot/addons/beside puts beside the game
    "client/assets/",
    "client/front/hero.jpg"
  ]
};

/** The pages of the site that the web game shows too. It gets a new text with its next version, and needs none for it. */
export const TEXT_OF_SITE = ["site/src/content/pages/", "docs/screenshots/"];

/** What is published at scorch.mobile: the site, the web game in it and what the site reads (site/, tools/build-web.mjs). */
const PUBLISHED = [
  "site/",
  "client/",
  ...RULES,
  "vite.config.mts",
  "tools/build-web.mjs",
  "docs/screenshots/",
  "CHANGELOG.md",
  ".node-version"
];

/** What the checks of the CI are about, tests and all. */
const CHECKED = {
  // Its tests read the names of the files in the workflow of the packages, and the text and the downloads of the site
  web: [
    ...PARTS.web,
    ...TEXT_OF_SITE,
    "site/src/lib/downloads.ts",
    "CHANGELOG.md",
    ".github/workflows/",
    "test/",
    "tools/"
  ],
  backend: ["server/", "shared/", "test/", "render.yaml"],
  // The files that tests of the web game write for the one in Godot are in godot/ and in client/fixtures
  // Its online and hotseat games are tested on the real backend.
  godot: [...PARTS.godot, "server/", "client/fixtures/", "client/components/fixtures/", "client/godotControls.test.ts"],
  site: PUBLISHED
};

/** What every check depends on. */
const EVERYWHERE = [".node-version", ".github/workflows/ci.yml", "tools/sections.mjs", "tsconfig"];

const isIn = (file, paths) => paths.some((path) => (path.endsWith("/") ? file.startsWith(path) : file === path));

/** A test, or something only tests read. */
const isTest = (file) =>
  /\.(test|spec)\.[cm]?[jt]sx?$/.test(file) || /_test\.(gd|gd\.uid|mjs)$/.test(file) || file.includes("/fixtures/");

/** Words about the code and the pictures in them, which are in no build. */
const isDocs = (file) => file.endsWith(".md") || file.startsWith("godot/pictures/");

/**
 * The games whose version a change raises: those that it changes something of. Tests and docs are in no game.
 *
 * @param changed The files that changed.
 * @param dependencies Whether the dependencies of the web game did (dependenciesChanged).
 */
export function versionedBy(changed, dependencies = false) {
  const files = changed.filter((file) => !isTest(file) && !isDocs(file));
  return {
    web: dependencies || files.some((file) => isIn(file, PARTS.web)),
    godot: files.some((file) => isIn(file, PARTS.godot))
  };
}

/** Whether what is published at scorch.mobile has changed. */
export function publishes(changed, dependencies = false) {
  return (
    dependencies ||
    changed.some(
      (file) =>
        isIn(file, PUBLISHED) && !isTest(file) && (!isDocs(file) || file.startsWith("site/") || file === "CHANGELOG.md")
    )
  );
}

/** The parts of the CI that a change needs. */
export function checksFor(changed, packages = false) {
  const all = packages || changed.some((file) => EVERYWHERE.some((path) => file.startsWith(path)));
  return Object.fromEntries(
    Object.entries(CHECKED).map(([name, paths]) => [name, all || changed.some((file) => isIn(file, paths))])
  );
}

/** Whether package.json or package-lock.json has changed in something else than the version. */
export function packagesChanged(before, after) {
  return PACKAGE_FILES.some((file) => withoutVersion(before[file]) !== withoutVersion(after[file]));
}

/** The same, but also leaving out the scripts, which are for the developer: what is left are the dependencies. */
export function dependenciesChanged(before, after) {
  const withoutScripts = (text) => {
    if (text === null) return null;
    const json = JSON.parse(text);
    delete json.scripts;
    return JSON.stringify(json);
  };
  return packagesChanged(
    { ...before, "package.json": withoutScripts(before["package.json"]) },
    { ...after, "package.json": withoutScripts(after["package.json"]) }
  );
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

/** A file of a commit, null when it is not there. */
export function show(commit, file) {
  return git("ls-tree", "--name-only", commit, "--", file).trim() ? git("show", `${commit}:${file}`) : null;
}

/** The files that changed between two commits, and whether the packages and the dependencies did. */
export function changesBetween(base, head) {
  // Without looking for renames, so that a file that moved from a section to another is a change of both
  const changed = git("diff", "--name-only", "--no-renames", "-z", base, head, "--").split("\0").filter(Boolean);
  const read = (commit) => Object.fromEntries(PACKAGE_FILES.map((file) => [file, show(commit, file)]));
  const [before, after] = [read(base), read(head)];
  return {
    changed,
    packages: packagesChanged(before, after),
    dependencies: dependenciesChanged(before, after)
  };
}

function main() {
  const [base, head = "HEAD"] = process.argv.slice(2);
  let result = { web: true, backend: true, godot: true, site: true, publish: true };
  try {
    if (!base) throw new Error("no base");
    const { changed, packages, dependencies } = changesBetween(base, head);
    result = { ...checksFor(changed, packages), publish: publishes(changed, dependencies) };
  } catch {
    console.log(`sections: could not compare with "${base ?? ""}", so everything is taken as changed`);
  }
  const lines = Object.entries(result).map(([name, value]) => `${name}=${value}`);
  console.log(lines.join("\n"));
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join("\n")}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
