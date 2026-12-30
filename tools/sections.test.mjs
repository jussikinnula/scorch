// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path/posix";

import { describe, expect, it } from "vitest";

import { parseChangelog } from "../client/releases";
import { problemOf, VERSIONS } from "./check-version.mjs";
import {
  checksFor,
  dependenciesChanged,
  packagesChanged,
  PARTS,
  publishes,
  TEXT_OF_SITE,
  versionedBy
} from "./sections.mjs";

const none = { web: false, godot: false };

describe("the version that a change raises", () => {
  it("is that of the game it is in", () => {
    expect(versionedBy(["client/views/Screen.tsx"])).toEqual({ web: true, godot: false });
    expect(versionedBy(["desktop/main.mjs"])).toEqual({ web: true, godot: false });
    expect(versionedBy(["godot/main.gd", "godot/arsenal.json"])).toEqual({ web: false, godot: true });
  });

  it("is that of both games for the shared code and the rules", () => {
    for (const file of ["shared/sim/shots.ts", "server/rooms.ts", "client/solo/match.ts"])
      expect(versionedBy([file])).toEqual({ web: true, godot: true });
  });

  it("is none for the site, the rest of the backend, the tests, the docs and the tools", () => {
    const files = [
      "site/src/pages/index.astro",
      "server/socket.ts",
      "client/App.test.tsx",
      "client/fixtures/controls.json",
      "shared/protocol.test.ts",
      "godot/slice_test.gd",
      "godot/online_test.mjs",
      "godot/README.md",
      "godot/pictures/slice.jpg",
      "docs/PLAN.md",
      "docs/screenshots/online-phone.jpg",
      "tools/sections.mjs",
      ".github/workflows/ci.yml",
      "CHANGELOG.md"
    ];
    expect(versionedBy(files)).toEqual(none);
  });

  it("is that of the web game for its dependencies, not for the version or a script", () => {
    const files = (version, express, scripts = {}) => ({
      "package.json": JSON.stringify({ version, scripts, dependencies: { express } }),
      "package-lock.json": JSON.stringify({
        version,
        packages: { "": { version }, "node_modules/express": { express } }
      })
    });
    const before = files("0.1.0", "5.0.0");
    expect(versionedBy(["package.json"], true)).toEqual({ web: true, godot: false });
    expect(dependenciesChanged(before, files("0.1.0", "5.1.0"))).toBe(true);
    expect(dependenciesChanged(before, files("0.2.0", "5.0.0"))).toBe(false);
    expect(dependenciesChanged(before, files("0.1.0", "5.0.0", { dev: "vite" }))).toBe(false);
    expect(packagesChanged(before, files("0.1.0", "5.0.0", { dev: "vite" }))).toBe(true);
    expect(packagesChanged(before, files("0.2.0", "5.0.0"))).toBe(false);
  });

  it("has to be newer than that of the base", () => {
    expect(problemOf(VERSIONS.web, "0.160.0", "0.159.1")).toBeNull();
    expect(problemOf(VERSIONS.web, "0.159.1", "0.159.1")).toContain("CHANGELOG.md");
    expect(problemOf(VERSIONS.godot, "0.9.0", "0.10.0")).toContain("godot/CHANGELOG.md");
    expect(problemOf(VERSIONS.godot, "0.1.0", undefined)).toBeNull();
    expect(problemOf(VERSIONS.godot, undefined, "0.1.0")).toContain("not of the form");
  });

  it("is that of the newest release in the changelog of each game", () => {
    for (const { file, changelog, read } of Object.values(VERSIONS)) {
      const releases = parseChangelog(readFileSync(changelog, "utf8"));
      expect(releases[0].version).toBe(read(readFileSync(file, "utf8")));
      expect(releases[0].groups.every(({ items }) => items.length > 0)).toBe(true);
    }
  });
});

describe("the parts of a game", () => {
  /** Every file of the repository that a file imports, and what those import. */
  const importsOf = (entry) => {
    const found = new Set();
    const waiting = [entry];
    while (waiting.length > 0) {
      const file = waiting.pop();
      if (found.has(file)) continue;
      found.add(file);
      if (!/\.[cm]?[jt]sx?$/.test(file)) continue;
      const text = readFileSync(file, "utf8");
      for (const [, path] of text.matchAll(/(?:\bfrom|\bimport|\bnew URL)\s*\(?\s*["'](\.[^"']+)["']/g)) {
        const target = join(dirname(file), path.split("?")[0]);
        const tries = [target, `${target}.ts`, `${target}.tsx`, target.replace(/\.mjs$/, ".mts"), `${target}/index.ts`];
        const next = tries.find((each) => /\.\w+$/.test(each) && existsSync(each));
        expect(next, `${path} of ${file}`).toBeDefined();
        waiting.push(next);
      }
    }
    return [...found];
  };

  it("have everything that the web game imports, but for the text it shows from the site", () => {
    const files = importsOf("client/index.tsx");
    expect(files.length).toBeGreaterThan(200);
    // The changelog changes with the version
    const others = files.filter(
      (file) => file !== "CHANGELOG.md" && !TEXT_OF_SITE.some((path) => file.startsWith(path))
    );
    expect(others.filter((file) => !versionedBy([file]).web)).toEqual([]);
  });

  it("have everything that the rules of the game in Godot import", () => {
    const files = importsOf("godot/rules/host.ts");
    expect(files).toContain("server/rooms.ts");
    // The changelog changes with the version
    const others = files.filter((file) => file !== "godot/CHANGELOG.md");
    expect(others.filter((file) => !versionedBy([file]).godot)).toEqual([]);
  });

  it("are all there", () => {
    for (const path of Object.values(PARTS).flat()) expect(existsSync(path), path).toBe(true);
  });
});

describe("what is published at scorch.mobile", () => {
  it("is the site, the web game in it and what they read", () => {
    for (const file of [
      "site/src/content/pages/history.md",
      "client/arsenal/entries.ts",
      "shared/weapons.ts",
      "server/rooms.ts",
      "docs/screenshots/hotseat-phone.jpg",
      "CHANGELOG.md"
    ])
      expect(publishes([file]), file).toBe(true);
    expect(publishes(["package.json"], true)).toBe(true);
  });

  it("is not the application, the game in Godot, the backend, a test or the docs", () => {
    expect(
      publishes(["desktop/main.mjs", "godot/main.gd", "server/socket.ts", "client/App.test.tsx", "docs/PLAN.md"])
    ).toBe(false);
  });
});

describe("the checks of a change", () => {
  const checks = (...files) =>
    Object.entries(checksFor(files))
      .filter(([, needed]) => needed)
      .map(([name]) => name);

  it("are those of its section", () => {
    expect(checks("site/src/pages/index.astro")).toEqual(["site"]);
    expect(checks("godot/main.gd")).toEqual(["godot"]);
    expect(checks("desktop/main.mjs")).toEqual(["web"]);
    expect(checks("client/App.tsx")).toEqual(["web", "site"]);
    expect(checks("docs/PLAN.md")).toEqual([]);
  });

  it("are those of every section that uses it", () => {
    expect(checks("shared/weapons.ts")).toEqual(["web", "backend", "godot", "site"]);
    // The native game plays its online games on the backend in its tests
    expect(checks("server/socket.ts")).toEqual(["backend", "godot"]);
    expect(checks("site/src/content/pages/history.md")).toEqual(["web", "site"]);
    expect(checks("tsconfig.json")).toEqual(["web", "backend", "godot", "site"]);
    expect(Object.values(checksFor(["package.json"], true))).toEqual([true, true, true, true]);
  });
});
