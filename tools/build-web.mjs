/**
 * Builds what is published at scorch.mobile, into dist-web: the site (site/, Astro) at the root, and the game at /play/.
 *
 *   npm run build:web
 *
 * SITE_BASE is the path it is served at, / by default: the previews of pull requests are at /pr-N/. The other variables
 * are those of the two builds (README.md, "Deploying"). `npm run build` still makes the game alone, for the application.
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import process from "node:process";

const root = fileURLToPath(new URL("..", import.meta.url));
const site = `/${process.env.SITE_BASE ?? "/"}/`.replace(/\/+/g, "/");

function run(command, folder, env) {
  // One line for a shell, as npm on Windows is a script of it. Nothing of it comes from outside
  const { status } = spawnSync(command, {
    cwd: `${root}${folder}`,
    env: { ...process.env, ...env },
    stdio: "inherit",
    shell: true
  });
  if (status !== 0) process.exit(status ?? 1);
}

// The site first: it empties dist-web
run("npm run build", "site", { SITE_BASE: site });
run("npx vite build --outDir ../dist-web/play --emptyOutDir", "", { BASE_HREF: `${site}play/` });
