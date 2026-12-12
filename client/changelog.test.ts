import { describe, expect, it } from "vitest";

import { version } from "../package.json";
import lock from "../package-lock.json";
import { parseChangelog, RELEASES, VERSION, versionLabel } from "./changelog";

describe("the changelog", () => {
  it("is parsed into releases, groups and items", () => {
    const text = [
      "# Changelog",
      "",
      "- **Major**: not a change",
      "",
      "## 1.1.0 – 2026-12-04",
      "",
      "### Added",
      "",
      "- A page (`#/changelog`)",
      "- Another thing",
      "",
      "### Fixed",
      "",
      "- A bug",
      "",
      "## 1.0.0 – 2026-11-27",
      "",
      "### Added",
      "",
      "- The game"
    ].join("\n");
    expect(parseChangelog(text)).toEqual([
      {
        version: "1.1.0",
        date: "2026-12-04",
        groups: [
          { title: "Added", items: ["A page (#/changelog)", "Another thing"] },
          { title: "Fixed", items: ["A bug"] }
        ]
      },
      { version: "1.0.0", date: "2026-11-27", groups: [{ title: "Added", items: ["The game"] }] }
    ]);
  });

  it("has the version of the package as its newest release", () => {
    expect(VERSION).toBe(version);
    expect(lock.version).toBe(version);
    expect(lock.packages[""].version).toBe(version);
  });

  it("has its releases from the newest to the oldest, each with something in it", () => {
    const number = (release: { version: string }) =>
      release.version.split(".").reduce((sum, part) => sum * 1000 + Number(part), 0);
    expect(RELEASES.length).toBeGreaterThan(0);
    for (const [index, release] of RELEASES.entries()) {
      expect(release.groups.length).toBeGreaterThan(0);
      for (const group of release.groups) {
        expect(["Added", "Changed", "Fixed", "Removed"]).toContain(group.title);
        expect(group.items.length).toBeGreaterThan(0);
      }
      if (index > 0) {
        expect(number(release)).toBeLessThan(number(RELEASES[index - 1]));
        expect(release.date <= RELEASES[index - 1].date).toBe(true);
      }
    }
  });
});

describe("versionLabel", () => {
  it("is the version, and in a preview the version with the start of its commit", () => {
    expect(versionLabel("0.64.3", "")).toBe("v0.64.3");
    expect(versionLabel("0.64.3", "6583f0")).toBe("v0.64.3-6583f0");
  });
});
