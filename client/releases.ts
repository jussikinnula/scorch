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
 *
 * It is in a file of its own, apart from the changelog of the game (client/changelog.ts), so that the build
 * can read it too, for the page What's new of the site (client/pages).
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
