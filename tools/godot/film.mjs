/**
 * Writes the film behind the menu of the native game, godot/menu.ogv, from that of the web game:
 *
 *   node tools/godot/film.mjs <the Godot binary>
 *
 * The engine plays only Theora, which few builds of ffmpeg can write, so the engine writes it itself. It needs a screen
 * and ffmpeg, and is run again only when the film of the web game changes.
 */
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

if (!process.argv[2]) throw new Error("Where is the Godot binary?");
const godot = resolve(process.argv[2]);
process.chdir(fileURLToPath(new URL("../..", import.meta.url)));

function run(command, ...args) {
  const { status, error } = spawnSync(command, args, { stdio: ["ignore", "ignore", "inherit"] });
  if (error || status !== 0) throw error ?? new Error(`Failed: ${command}`);
}

const folder = mkdtempSync(join(tmpdir(), "scorch-film-"));
try {
  mkdirSync(join(folder, "frames"));
  run("ffmpeg", "-v", "error", "-i", "client/front/hero-720.h264.mp4", join(folder, "frames", "%04d.png"));
  // A project of its own, for the settings of the film are those of a project
  writeFileSync(
    join(folder, "project.godot"),
    "config_version=5\n" +
      "[display]\nwindow/size/viewport_width=1280\nwindow/size/viewport_height=720\n" +
      "[editor]\nmovie_writer/video_quality=0.8\nmovie_writer/ogv/encoding_speed=1\n"
  );
  cpSync("tools/godot/film.gd", join(folder, "film.gd"));
  const film = join(folder, "film.ogv");
  const options = ["--fixed-fps", "30", "--write-movie", film, "--script", "film.gd"];
  run(godot, "--path", folder, ...options, "--", join(folder, "frames"));
  // Without the silence that the engine writes beside it
  run("ffmpeg", "-v", "error", "-y", "-i", film, "-an", "-c", "copy", "godot/menu.ogv");
} finally {
  rmSync(folder, { recursive: true, force: true });
}
