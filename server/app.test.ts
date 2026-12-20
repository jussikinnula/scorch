// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { Backend, startBackend } from "../test/backend";

describe("serving the frontend", () => {
  let folder: string;
  let backend: Backend | null = null;

  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), "scorch-app-"));
  });

  afterEach(async () => {
    await backend?.stop();
    backend = null;
    await rm(folder, { recursive: true, force: true });
  });

  /** A build of the frontend in `where`, under the temporary folder of the test. */
  async function build(where: string) {
    const frontend = path.join(folder, where);
    await mkdir(frontend, { recursive: true });
    await writeFile(path.join(frontend, "index.html"), "<!doctype html><title>SCORCH</title>");
    await writeFile(path.join(frontend, "app.js"), "console.log('scorch');");
    await writeFile(path.join(frontend, ".secret"), "not for anybody");
    return frontend;
  }

  // A worktree in .claude/worktrees is such a checkout (#424)
  it("serves the frontend from a folder under a dot-folder", async () => {
    backend = await startBackend({ frontend: await build(".claude/worktrees/x/dist") });

    const index = await fetch(`${backend.url}/`);
    expect(index.status).toBe(200);
    expect(await index.text()).toContain("<title>SCORCH</title>");

    const page = await fetch(`${backend.url}/some/page`);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain("<title>SCORCH</title>");

    const script = await fetch(`${backend.url}/app.js`);
    expect(script.status).toBe(200);
    expect(await script.text()).toContain("scorch");
  });

  it("does not serve the dotfiles inside the frontend", async () => {
    for (const where of ["dist", ".claude/dist"]) {
      backend = await startBackend({ frontend: await build(where) });
      const secret = await fetch(`${backend.url}/.secret`);
      expect(await secret.text()).not.toContain("not for anybody");
      await backend.stop();
      backend = null;
    }
  });
});
