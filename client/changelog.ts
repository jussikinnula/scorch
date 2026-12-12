import source from "../CHANGELOG.md?raw";

/** What changed in a version, in the groups of the changelog (Added, Changed, Fixed). */
export interface Release {
  version: string;
  /** The day of the release, e.g. 2026-12-04. */
  date: string;
  groups: { title: string; items: string[] }[];
}

const RELEASE = /^## (\d+\.\d+\.\d+) – (\d{4}-\d{2}-\d{2})$/;

/**
 * The releases of a changelog, in its order: the newest first. See CHANGELOG.md for the form. What
 * is before the first release (the introduction) is left out, and so is the marking of code.
 */
export function parseChangelog(text: string): Release[] {
  const releases: Release[] = [];
  for (const line of text.split("\n").map((row) => row.trim())) {
    const release = RELEASE.exec(line);
    const current = releases[releases.length - 1];
    if (release) releases.push({ version: release[1], date: release[2], groups: [] });
    else if (!current) continue;
    else if (line.startsWith("### ")) current.groups.push({ title: line.slice(4), items: [] });
    else if (line.startsWith("- "))
      current.groups[current.groups.length - 1]?.items.push(line.slice(2).replaceAll("`", ""));
  }
  return releases;
}

/** The releases of the game, the newest first. */
export const RELEASES = parseChangelog(source);

/** The version of the game: that of the newest release. A test keeps it the same as in package.json. */
export const VERSION = RELEASES[0]?.version ?? "";

/** The version as it is shown at the top of the pages, e.g. v0.64.3, and in a preview with its commit: v0.64.3-6583f0. */
export function versionLabel(version: string, commit: string): string {
  return commit ? `v${version}-${commit}` : `v${version}`;
}
