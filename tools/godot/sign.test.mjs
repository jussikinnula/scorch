// @vitest-environment node
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const workflow = readFileSync(".github/workflows/godot-packages.yml", "utf8");
/** The jobs by their names, each with its text. */
const jobs = Object.fromEntries(
  workflow
    .slice(workflow.indexOf("\njobs:\n"))
    .split(/\n(?= {2}[\w-]+:\n)/)
    .slice(1)
    .map((text) => [text.trim().split(":")[0], text])
);
const steps = (text) => text.split(/\n {6}- /).slice(1);

describe("the signing of the native game", () => {
  it("gives the secrets only to the jobs of main", () => {
    expect(Object.keys(jobs)).toEqual(["package", "try", "sign-mac", "sign-windows"]);
    for (const [name, text] of Object.entries(jobs)) {
      if (name.startsWith("sign-")) expect(text).toMatch(/^ {4}if: github\.ref == 'refs\/heads\/main'$/m);
      else expect(text).not.toContain("secrets.");
    }
    // And nowhere before the jobs, where every one of them would have them
    expect(workflow.slice(0, workflow.indexOf("\njobs:\n"))).not.toContain("secrets.");
  });

  it("gives what makes the codes of the signing to the tool alone", () => {
    const given = steps(jobs["sign-windows"]).filter((step) => step.includes("secrets.CERTUM_OTP"));
    expect(given).toHaveLength(1);
    expect(given[0]).not.toMatch(/\b(node|npm|npx) /);
  });

  it("uses the tool that was read through for the application of the web game", () => {
    const commit = (text) => text.match(/COMMIT: (\w{40})/)[1];
    expect(commit(workflow)).toBe(commit(readFileSync(".github/workflows/release-desktop.yml", "utf8")));
  });

  it("signs under the identifier of the package, which is not that of the application of the web game", () => {
    const identifier = readFileSync("godot/export_presets.cfg", "utf8").match(/bundle_identifier="(.+)"/)[1];
    expect(readFileSync("tools/godot/sign-mac.sh", "utf8")).toContain(`--identifier "${identifier}.`);
    expect(readFileSync("desktop/builder.mjs", "utf8")).not.toContain(`"${identifier}"`);
  });
});
