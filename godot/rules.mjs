// Packs the rules of single player into one file for the program that runs them beside the game (rules/host.ts), in
// godot-dist/rules, which is not in the repository. Run again when the rules change: node godot/rules.mjs
import { fileURLToPath } from "node:url";

import { build } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));

// Each is a program of its own in one file, so they are packed one by one
for (const name of ["node", "qjs", "qjsRead"]) {
  await build({
    configFile: false,
    root,
    logLevel: "warn",
    build: {
      // For a program and not for a page: a page would have the Worker of client/solo/match.ts packed too (see host.ts)
      ssr: true,
      target: "es2023",
      outDir: "godot-dist/rules",
      emptyOutDir: false,
      rollupOptions: {
        input: { [name]: `${root}/godot/rules/${name}.ts` },
        external: /^qjs:/,
        output: { entryFileNames: "[name].mjs", codeSplitting: false }
      }
    },
    ssr: { noExternal: true }
  });
}
