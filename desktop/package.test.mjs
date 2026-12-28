// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import builder from "./builder.mjs";
import { newestNotes } from "./notes.mjs";

describe("the packages of the application", () => {
  it("have the version of the game", () => {
    expect(builder.extraMetadata.version).toBe(JSON.parse(readFileSync("package.json", "utf8")).version);
  });

  it("have the names that the site links to and the workflow makes", () => {
    const page = readFileSync("site/src/lib/downloads.ts", "utf8");
    const workflow = readFileSync(".github/workflows/release-desktop.yml", "utf8");
    const names = [...page.matchAll(/\$\{NEWEST\}([^`]+)`/g)].map((match) => match[1]);
    expect(names).toEqual(["SCORCH-Setup.exe", "SCORCH-Apple-silicon.dmg", "SCORCH-Intel.dmg"]);
    expect(builder.nsis.artifactName.replace("${ext}", "exe")).toBe(names[0]);
    for (const name of names.slice(1)) expect(workflow).toMatch(new RegExp(`mv SCORCH-\\w+\\.dmg ${name}\n`));
  });

  it("have a zip for each processor, which the updater of the Mac tells apart by its name", () => {
    const zip = builder.mac.target.find((each) => each.target === "zip");
    expect(zip.arch).toEqual(["arm64", "x64"]);
    expect(builder.mac.artifactName).toContain("${arch}");
  });

  it("are made on our own computer, which no workflow of a pull request may use", () => {
    const own = readdirSync(".github/workflows").filter((name) =>
      readFileSync(`.github/workflows/${name}`, "utf8").includes("self-hosted")
    );
    expect(own).toEqual(["release-desktop.yml"]);
    // The repository is public: a pull request could run the code of anybody on it
    for (const name of own) {
      expect(readFileSync(`.github/workflows/${name}`, "utf8")).not.toMatch(/^\s*pull_request(_target)?:/m);
    }
  });

  it("are alone the latest release, which the updates and the links of the site lead to", () => {
    const releasing = readdirSync(".github/workflows").filter((name) =>
      /gh release (create|edit)/.test(readFileSync(`.github/workflows/${name}`, "utf8"))
    );
    // A release of another game has to have --latest=false, or the installed applications would look for updates in it
    for (const name of releasing.filter((each) => each !== "release-desktop.yml"))
      expect(readFileSync(`.github/workflows/${name}`, "utf8")).toContain("--latest=false");
    expect(readFileSync(".github/workflows/release-desktop.yml", "utf8")).toContain('gh release edit "$tag"');
    expect(readFileSync(".github/workflows/release-desktop.yml", "utf8")).toMatch(/tag="v\$\(/);
  });

  it("are told of with the newest release of the changelog", () => {
    const changelog =
      "# Changelog\n\nWords.\n\n## 1.1.0 – 2026-12-24\n\n### Added\n\n- One.\n\n## 1.0.0 – 2026-12-23\n\n- Two.\n";
    expect(newestNotes(changelog)).toBe("### Added\n\n- One.");
    expect(newestNotes(changelog.replaceAll("\n", "\r\n"))).toBe("### Added\n\n- One.");
    expect(() => newestNotes("# Changelog\n")).toThrow();
    expect(newestNotes(readFileSync("CHANGELOG.md", "utf8"))).toMatch(/^### /);
  });
});
