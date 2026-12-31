/**
 * Makes the packages of the native game (godot/), on this computer as in the CI:
 *
 *   node tools/godot/package.mjs <the Godot binary> [Windows] [macOS]
 *
 * They come to dist/windows and dist/macos. The export templates of the same version of Godot have to be installed. The
 * program that runs the rules beside the game (QuickJS) is fetched to dist/quickjs when it is not there. Nothing is
 * signed with a certificate, and nothing is released.
 */
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import process from "node:process";
import { fileURLToPath } from "node:url";

const QUICKJS = "https://github.com/quickjs-ng/quickjs/releases/download/v0.19.0/";
/** What each package has, and the SHA-256 of the programs, from the page of the release. */
const PACKAGES = {
  Windows: {
    made: "dist/windows/SCORCH.exe",
    quickjs: { "qjs-windows-x86_64.exe": "b1315b129faab4fd7fa466946289f33446917476e86cbb5ad523124318e6628c" }
  },
  macOS: {
    made: "dist/macos/SCORCH.zip",
    quickjs: {
      "qjs-darwin-arm64": "7d5cb645b74e3c3f69b5b3b1c0467851d8d6e597c6edff12f60492a5af09e662",
      "qjs-darwin-x86_64": "e1238931b00aa6957cd47d87708d01004c316be42e35bc973e54b519f75ea0a1"
    }
  }
};

const [godot, ...asked] = process.argv.slice(2);
if (!godot) throw new Error("Where is the Godot binary?");
const wanted = asked.length > 0 ? asked : Object.keys(PACKAGES);
for (const name of wanted) if (!PACKAGES[name]) throw new Error(`There is no package for ${name}`);
process.chdir(fileURLToPath(new URL("../..", import.meta.url)));

/** Runs a program to its end and stops everything when it fails. The export tells of some errors only in its words. */
function run(command, ...args) {
  const { status, error, stdout, stderr } = spawnSync(command, args, { encoding: "utf8", maxBuffer: 1 << 28 });
  const told = `${stdout ?? ""}${stderr ?? ""}`;
  if (!error && status === 0 && !/^(SCRIPT )?ERROR:/m.test(told)) return;
  console.error(told);
  throw error ?? new Error(`Failed: ${[command, ...args].join(" ")}`);
}

/** A program that goes into a package is always the one that was read about, also when it was there already. */
async function fetchQuickjs(name, sha256) {
  const file = `dist/quickjs/${name}`;
  const there = existsSync(file);
  let program;
  if (there) {
    program = readFileSync(file);
  } else {
    const answer = await fetch(QUICKJS + name);
    if (!answer.ok) throw new Error(`${QUICKJS}${name} answered ${answer.status}`);
    program = Buffer.from(await answer.arrayBuffer());
  }
  if (createHash("sha256").update(program).digest("hex") !== sha256) {
    throw new Error(`${there ? file : QUICKJS + name} is not the QuickJS that belongs to the package`);
  }
  if (!there) writeFileSync(file, program, { mode: 0o755 });
}

mkdirSync("dist/quickjs", { recursive: true });
for (const name of wanted) {
  for (const [file, sha256] of Object.entries(PACKAGES[name].quickjs)) await fetchQuickjs(file, sha256);
}
run(process.execPath, "godot/rules.mjs");
run(godot, "--headless", "--path", "godot", "--import");
for (const name of wanted) {
  const { made } = PACKAGES[name];
  mkdirSync(made.slice(0, made.lastIndexOf("/")), { recursive: true });
  // Without it an older package would pass for the new one
  rmSync(made, { force: true });
  run(godot, "--headless", "--path", "godot", "--export-release", name);
  if (!existsSync(made)) throw new Error(`The export made no ${made}`);
  console.log(`${name}: ${made}`);
}
