// Packs the rules of single player into one file for the program that runs them beside the game (rules/host.ts), in
// dist/rules, which is not in the repository. Run again when the rules change: node godot/rules.mjs
import { fileURLToPath } from "node:url";

import { build } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));

await build({
  configFile: false,
  root,
  logLevel: "warn",
  build: {
    // For a program and not for a page: a page would have the Worker of client/solo/match.ts packed too (see host.ts)
    ssr: true,
    target: "es2023",
    outDir: "dist/rules",
    emptyOutDir: false,
    rollupOptions: {
      input: { node: `${root}/godot/rules/node.ts` },
      output: { entryFileNames: "[name].mjs", codeSplitting: false }
    }
  },
  ssr: { noExternal: true }
});
