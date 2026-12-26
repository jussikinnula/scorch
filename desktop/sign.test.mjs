// @vitest-environment node
import { readFileSync } from "node:fs";
import process from "node:process";

import { afterEach, describe, expect, it, vi } from "vitest";

import { problem, PUBLISHERS } from "./sign.mjs";

describe("the signing of the Windows application", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  const build = async (tool) => {
    vi.stubEnv("SSIGN", tool);
    vi.resetModules();
    return (await import("./builder.mjs")).default;
  };

  it("is asked for only when there is the tool, and then there is no package without it", async () => {
    const plain = await build(undefined);
    expect(plain.win.signtoolOptions).toBeUndefined();
    expect(plain.win.forceCodeSigning).toBeUndefined();

    const signed = await build("ssign.exe");
    expect(signed.win.forceCodeSigning).toBe(true);
    // The installed application compares the publisher of an update with this
    expect(signed.win.signtoolOptions.publisherName).toEqual(PUBLISHERS);
    // Once for each file: electron-builder signs also with sha1 if it is not told
    expect(signed.win.signtoolOptions.signingHashAlgorithms).toEqual(["sha256"]);
  });

  it("runs the tool for the file, which uses its session and cannot sign in by itself", async () => {
    // Node in the place of the tool: it is given the arguments of the tool, and does not know them
    const signed = await build(process.execPath);
    const { sign } = signed.win.signtoolOptions;
    // electron-builder gives its packager as the second argument
    const failed = await sign({ path: "out/SCORCH-Setup.exe" }, {}).catch((error) => error);
    expect(failed.cmd).toContain("--name SCORCH --url https://scorch.mobile out/SCORCH-Setup.exe");
  });

  it("gives the secret to the step that signs in and to no other", () => {
    const workflow = readFileSync(".github/workflows/release-desktop.yml", "utf8");
    expect(workflow.match(/secrets\.CERTUM_OTP/g)).toHaveLength(1);
    const step = workflow.split(/\n\s*- (?=name:|run:|uses:)/).find((each) => each.includes("secrets.CERTUM_OTP"));
    expect(step).toContain("github.ref == 'refs/heads/main'");
    expect(step).not.toContain("npm");
  });

  it("is right only when it is valid, ours and has a timestamp", () => {
    const good = { status: "Valid", publisher: PUBLISHERS[0], stamped: true };
    expect(problem(good)).toBeNull();
    expect(problem({ ...good, status: "NotSigned", publisher: "" })).toMatch(/not valid/);
    expect(problem({ ...good, publisher: "Somebody Else" })).toMatch(/Somebody Else/);
    expect(problem({ ...good, stamped: false })).toMatch(/timestamp/);
  });
});
