// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { changedSince, findGodot } from "./run.mjs";

describe("where Godot is", () => {
  const only =
    (...there) =>
    (path) =>
      there.includes(path);
  const inPath = join("/tools", "godot");
  const inApplications = join("/Applications", "Godot.app/Contents/MacOS/Godot");

  it("is what GODOT tells, before any other", () => {
    expect(findGodot({ GODOT: "/my/godot", PATH: "/tools" }, only("/my/godot", inPath))).toBe("/my/godot");
  });

  it("is in the application that GODOT tells", () => {
    const program = join("/my/Godot.app", "Contents/MacOS/Godot");
    expect(findGodot({ GODOT: "/my/Godot.app" }, only(program))).toBe(program);
  });

  it("is not another one when that of GODOT is not there", () => {
    expect(findGodot({ GODOT: "/my/godot", PATH: "/tools" }, only(inPath))).toBeNull();
  });

  it("is in the applications, and then in the path", () => {
    const env = { PATH: ["/bin", "/tools"].join(delimiter) };
    expect(findGodot(env, only(inApplications, inPath))).toBe(inApplications);
    expect(findGodot(env, only(inPath))).toBe(inPath);
    expect(findGodot(env, only())).toBeNull();
  });
});

describe("what has changed since the import", () => {
  let folder;
  const at = (path, seconds) => utimesSync(join(folder, path), seconds, seconds);

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "scorch-godot-"));
    mkdirSync(join(folder, "depth"));
    mkdirSync(join(folder, ".godot"));
    writeFileSync(join(folder, "depth/a.gd"), "");
    writeFileSync(join(folder, ".godot/cache"), "");
    for (const path of ["depth/a.gd", "depth", ""]) at(path, 1000);
  });
  afterEach(() => rmSync(folder, { recursive: true }));

  it("is nothing when only the cache of the engine is newer", () => {
    expect(changedSince(folder, 2_000_000)).toBe(false);
  });

  it("is a file in a folder", () => {
    at("depth/a.gd", 3000);
    expect(changedSince(folder, 2_000_000)).toBe(true);
  });

  it("is a file that was taken away", () => {
    rmSync(join(folder, "depth/a.gd"));
    expect(changedSince(folder, 2_000_000)).toBe(true);
  });
});
