// @vitest-environment node
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

describe("the package of the native game for Mac", () => {
  it("asks the engine to compile the shaders when they are needed, for a faster first start", () => {
    const presets = readFileSync("godot/export_presets.cfg", "utf8");
    const added = presets.match(/^application\/additional_plist_content="(.*)"$/m)[1];
    expect(added).toBe(
      "<key>LSEnvironment</key><dict><key>GODOT_MTL_SHADER_LOAD_STRATEGY</key><string>lazy</string></dict>"
    );
  });
});
