// Prints the notes of the newest release of CHANGELOG.md, for the release in GitHub: node desktop/notes.mjs
import { readFileSync } from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";

/** What the changelog tells of its newest release, without the heading. */
export function newestNotes(changelog) {
  const [, newest] = changelog.replaceAll("\r\n", "\n").split(/^## \d.*\n/m);
  if (!newest?.trim()) throw new Error("CHANGELOG.md has no release");
  return newest.trim();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(newestNotes(readFileSync(new URL("../CHANGELOG.md", import.meta.url), "utf8")));
}
