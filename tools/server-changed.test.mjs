// @vitest-environment node
import { describe, expect, it } from "vitest";

import { isServerFile, reasonsToDeploy, withoutVersion } from "./server-changed.mjs";

const pkg = (version, extra = {}) => JSON.stringify({ name: "scorch", version, ...extra }, null, 2);
const lock = (version, express = "5.3.0") =>
  JSON.stringify({
    name: "scorch",
    version,
    lockfileVersion: 3,
    packages: { "": { name: "scorch", version }, "node_modules/express": { version: express } }
  });
const files = (version, options = {}) => ({
  "package.json": pkg(version, options.pkg),
  "package-lock.json": lock(version, options.express)
});

describe("isServerFile", () => {
  it("is a file of the server, the shared code or the settings it is run with", () => {
    for (const file of [
      "server/rooms.ts",
      "shared/sim/terrain.ts",
      "tsconfig.server.json",
      ".node-version",
      "render.yaml"
    ])
      expect(isServerFile(file)).toBe(true);
  });

  it("is not the frontend, the docs, the changelog, the workflows or a test", () => {
    for (const file of [
      "client/views/Screen.tsx",
      "docs/PLAN.md",
      "CHANGELOG.md",
      ".github/workflows/deploy-api.yml",
      "server/rooms.test.ts",
      "shared/sim/terrain.test.ts",
      "serverish.ts"
    ])
      expect(isServerFile(file)).toBe(false);
  });
});

describe("withoutVersion", () => {
  it("leaves out the version of package.json and both versions of package-lock.json", () => {
    expect(withoutVersion(pkg("0.84.2"))).toBe(withoutVersion(pkg("0.85.0")));
    expect(withoutVersion(lock("0.84.2"))).toBe(withoutVersion(lock("0.85.0")));
    expect(withoutVersion(lock("0.84.2"))).not.toBe(withoutVersion(lock("0.84.2", "5.4.0")));
  });

  it("is null for a file that is not there", () => {
    expect(withoutVersion(null)).toBeNull();
  });
});

describe("reasonsToDeploy", () => {
  it("is nothing when only the version, the frontend and the docs changed", () => {
    const changed = ["package.json", "package-lock.json", "CHANGELOG.md", "client/views/Screen.tsx"];
    expect(reasonsToDeploy(changed, files("0.84.2"), files("0.85.0"))).toEqual([]);
  });

  it("names the files of the server that changed", () => {
    const changed = ["package.json", "server/rooms.ts", "client/App.tsx"];
    expect(reasonsToDeploy(changed, files("0.84.2"), files("0.84.3"))).toEqual(["server/rooms.ts"]);
  });

  it("deploys when a dependency changed, even if no file of the server did", () => {
    const changed = ["package.json", "package-lock.json"];
    expect(reasonsToDeploy(changed, files("0.84.2"), files("0.84.3", { express: "5.4.0" }))).toEqual([
      "package-lock.json (besides the version)"
    ]);
    const scripts = { scripts: { start: "node ./server/index.js" } };
    expect(reasonsToDeploy(changed, files("0.84.2"), files("0.84.3", { pkg: scripts }))).toEqual([
      "package.json (besides the version)"
    ]);
  });
});
