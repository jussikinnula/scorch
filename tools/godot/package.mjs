/**
 * Makes the packages of the native game (godot/), on this computer as in the CI:
 *
 *   node tools/godot/package.mjs <the Godot binary> [Windows] [macOS] [--shaders]
 *
 * They come to godot-dist/windows and godot-dist/macos. The export templates of the same version of Godot have to be
 * installed. The program that runs the rules beside the game (QuickJS) is fetched to godot-dist/quickjs when it is not
 * there. Nothing is signed with a certificate, and nothing is released.
 *
 * With --shaders the package for Mac has its shaders compiled, for a faster first start. It needs a Mac with a screen
 * and the compiler of Metal, which comes with Xcode, and takes some five minutes.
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
    made: "godot-dist/windows/SCORCH.exe",
    quickjs: { "qjs-windows-x86_64.exe": "b1315b129faab4fd7fa466946289f33446917476e86cbb5ad523124318e6628c" }
  },
  macOS: {
    made: "godot-dist/macos/SCORCH.zip",
    quickjs: {
      "qjs-darwin-arm64": "7d5cb645b74e3c3f69b5b3b1c0467851d8d6e597c6edff12f60492a5af09e662",
      "qjs-darwin-x86_64": "e1238931b00aa6957cd47d87708d01004c316be42e35bc973e54b519f75ea0a1"
    }
  }
};

const [godot, ...options] = process.argv.slice(2);
const shaders = options.includes("--shaders");
const asked = options.filter((each) => each !== "--shaders");
if (!godot) throw new Error("Where is the Godot binary?");
const wanted = asked.length > 0 ? asked : Object.keys(PACKAGES);
for (const name of wanted) if (!PACKAGES[name]) throw new Error(`There is no package for ${name}`);
process.chdir(fileURLToPath(new URL("../..", import.meta.url)));

/**
 * Runs a program to its end and stops everything when it fails. The export tells of some errors only in its words.
 * Gives what it told.
 */
function run(command, ...args) {
  const { status, error, stdout, stderr } = spawnSync(command, args, { encoding: "utf8", maxBuffer: 1 << 28 });
  const told = `${stdout ?? ""}${stderr ?? ""}`;
  if (!error && status === 0 && !/^(SCRIPT )?ERROR:/m.test(told)) return told;
  console.error(told);
  throw error ?? new Error(`Failed: ${[command, ...args].join(" ")}`);
}

/** A program that goes into a package is always the one that was read about, also when it was there already. */
async function fetchQuickjs(name, sha256) {
  const file = `godot-dist/quickjs/${name}`;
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

/**
 * Exports the package for Mac with its shaders compiled. The engine leaves them out without a word when it has no window,
 * and has only their source when it finds no compiler, so what came out is looked at.
 */
function exportWithShaders(made) {
  run("/usr/bin/xcrun", "-sdk", "macosx", "metal", "--version");
  // The engine compiles the shaders of the materials that it finds in files. The limit is for an error in the script,
  // which would leave the engine running
  rmSync("godot/baked", { recursive: true, force: true });
  const script = fileURLToPath(new URL("materials.gd", import.meta.url));
  const found = run(godot, "--headless", "--path", "godot", "--quit-after", "600", "--script", script);
  const told = run(godot, "--path", "godot", "--export-release", "macOS");
  rmSync("godot/baked", { recursive: true });
  console.log(found.match(/^\d+ materials.*$/m)[0]);
  if (told.includes("Metal shader baking limited")) throw new Error("The engine found no compiler of Metal");
  // The names of the files are as they are in the package of the engine
  const pack = spawnSync("unzip", ["-p", made, "*.pck"], { maxBuffer: 1 << 28 }).stdout;
  const count = pack.toString("latin1").split(".metal.cache").length - 1;
  if (count < 100) throw new Error(`The package has only ${count} files of compiled shaders`);
  console.log(`macOS: ${count} files of compiled shaders`);
}

/** The engine fails now and then as it compiles many shaders at the same time (Godot issue 126040). */
function again(times, what) {
  try {
    what();
  } catch (error) {
    if (times <= 1) throw error;
    console.error(`${error.message}\nOnce more`);
    again(times - 1, what);
  }
}

mkdirSync("godot-dist/quickjs", { recursive: true });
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
  if (shaders && name === "macOS") again(3, () => exportWithShaders(made));
  else run(godot, "--headless", "--path", "godot", "--export-release", name);
  if (!existsSync(made)) throw new Error(`The export made no ${made}`);
  console.log(`${name}: ${made}`);
}
