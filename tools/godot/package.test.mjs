// @vitest-environment node
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const presets = readFileSync("godot/export_presets.cfg", "utf8");

describe("the package of the native game for Mac", () => {
  it("has its shaders compiled, for which the oldest macOS is 14", () => {
    expect(presets).toMatch(/^shader_baker\/enabled=true$/m);
    // With an older one the game ends at its start (Godot issue 123266)
    expect(Number(presets.match(/^application\/min_macos_version_arm64="(.*)"$/m)[1])).toBeGreaterThanOrEqual(14);
    expect(readFileSync(".github/workflows/godot-packages.yml", "utf8")).toContain("options: macOS --shaders");
  });

  it("gives the materials that the game makes in code to the engine, which finds only those in files", () => {
    const script = readFileSync("tools/godot/package.mjs", "utf8");
    const found = script.indexOf('new URL("materials.gd"');
    expect(found).toBeGreaterThan(0);
    expect(script.indexOf('"--export-release", "macOS"')).toBeGreaterThan(found);
    expect(presets).not.toContain("baked");
  });

  it("asks the engine to compile the shaders when they are needed, for a faster first start", () => {
    const added = presets.match(/^application\/additional_plist_content="(.*)"$/m)[1];
    expect(added).toBe(
      "<key>LSEnvironment</key><dict><key>GODOT_MTL_SHADER_LOAD_STRATEGY</key><string>lazy</string></dict>"
    );
  });
});
